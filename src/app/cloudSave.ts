// 클라우드 세이브(Supabase)와 로컬 캐시(IndexedDB)를 잇는 계층.
//
// - 로그인한 사용자는 계정별 로컬 캐시 + Supabase `career_saves`를 함께 쓴다.
// - 저장은 항상 로컬에 먼저 쓰고, 서버에는 revision을 붙여 올린다.
//   다른 기기가 먼저 저장했으면 SaveConflictError를 던져 UI가 선택하게 한다.
// - 로그인 직후 sync()로 최신 세이브를 맞춘다. 오프라인이면 로컬에 남기고 다음 sync에서 재시도한다.
// - 서버에는 몰아서 올린다 (2026-11-03): 첫 저장 뒤 PUSH_DELAY_MS 가 지나면 그 사이 마지막 세이브만 올린다.
//   창을 내리거나 닫을 때·배틀을 시작할 때는 바로 올린다 (flush). 못 올린 채 꺼지면 다음 sync 가 더 최근인 로컬을 올린다.

import type { CareerSaveV1, SaveFile, SaveSummary } from '../shared/types';
import {
  DEFAULT_SLOT,
  SaveFormatError,
  nowIso,
  summaryOf,
  touchCareer,
  validateCareer,
  type CareerStore,
} from './save';
import { supabase } from './supabase';
import { isSavingStopped, stillOwner, stopSaving } from './playSession';
import { withDex } from './dex';

/**
 * 세이브 초기화 직후 표시. 클라우드의 옛 세이브를 sync 가 되살리지 않게 한다 (2026-10-26 버그 수정).
 * 2026-10-29: 값에 '지운 세이브의 saveId' 를 적는다 ({"ids":[...]}). 예전 값 '1' 은 어느 세이브인지 몰라
 * 브라우저 전체에 걸려, 초기화 뒤 게스트로만 하다 다른 계정·새로 시작한 계정에 로그인하면 그 계정의 클라우드 세이브까지 지웠다.
 * 이제 적힌 saveId 와 같은 세이브만 버린다. 예전 값 '1' 은 그대로 옛 규칙(로컬이 없으면 클라우드를 지움)을 따른다.
 */
const RESET_PENDING_KEY = 'pbl.save-reset-pending';
/**
 * 서버에 올리기를 몰아서 하는 간격 (ms). 2026-11-03 Supabase Disk IO 경고: 행동마다 세이브 전체(최대 512KB)를
 * 덮어써 디스크 쓰기가 저장 횟수 × 세이브 크기였다. 짧은 시간에 몰린 저장은 마지막 하나만 올린다.
 * 길수록 서버 부담이 줄고, 브라우저가 갑자기 꺼졌을 때 서버에 늦게 올라가는 진행이 늘어난다 (로컬에는 남는다).
 */
export const PUSH_DELAY_MS = 20_000;

/** 계정 로컬 캐시에서 '다른 세이브로 바뀐 서버 세이브'에 밀린 로컬 세이브를 남겨 두는 칸 (게임은 0만 쓴다) */
export const LOCAL_BACKUP_SLOT = 9;

export function markSaveReset(ids: readonly string[]): void {
  try {
    localStorage.setItem(RESET_PENDING_KEY, JSON.stringify({ ids: [...new Set(ids)] }));
  } catch {
    // 저장소를 못 쓰면 표시는 생략한다 (로컬 삭제는 그대로 진행).
  }
}

export function clearSaveReset(): void {
  try {
    localStorage.removeItem(RESET_PENDING_KEY);
  } catch {
    // noop
  }
}

/** 이 기기에서 초기화한 세이브 id 들. legacy = 예전 값 '1' (어느 세이브인지 모름) */
function localResetMark(): { legacy: boolean; ids: string[] } {
  try {
    const raw = localStorage.getItem(RESET_PENDING_KEY);
    if (!raw) return { legacy: false, ids: [] };
    if (raw === '1') return { legacy: true, ids: [] };
    const value = JSON.parse(raw) as { ids?: unknown };
    const ids = Array.isArray(value?.ids) ? value.ids.filter((id): id is string => typeof id === 'string') : [];
    return { legacy: false, ids };
  } catch {
    return { legacy: false, ids: [] };
  }
}

export interface RemoteSave {
  career: CareerSaveV1;
  revision: number;
  /** 서버가 찍은 updated_at (ISO) */
  updatedAt: string;
}

/**
 * 올리기 전 확인에 필요한 것만 (2026-11-02, Supabase egress 초과).
 * 예전에는 저장할 때마다 세이브 전체(data, 수백 KB)를 내려받아 이 세 값만 봤다.
 */
export interface RemoteHead {
  revision: number;
  /** 서버 세이브의 saveId */
  saveId: string;
  /** 서버 세이브 안의 updatedAt (서버 updated_at 이 아니라 세이브가 찍은 값 — 응답만 끊긴 내 저장을 알아본다) */
  careerUpdatedAt: string;
}

const headOf = (remote: RemoteSave): RemoteHead => ({
  revision: remote.revision,
  saveId: remote.career.saveId,
  careerUpdatedAt: remote.career.updatedAt,
});

export interface RemoteCareerStore {
  list(): Promise<SaveSummary[]>;
  load(slot: number): Promise<RemoteSave | null>;
  /** revision·saveId·updatedAt 만 (세이브 전체를 받지 않는다). 없으면 load 로 대신한다 */
  head?(slot: number): Promise<RemoteHead | null>;
  /**
   * expectedRevision이 undefined면 캐시된 revision을 쓴다.
   * null이면 새 행(insert), 숫자면 그 revision에서만 update한다.
   */
  save(career: CareerSaveV1, slot?: number, expectedRevision?: number | null): Promise<RemoteSave>;
  delete(slot: number): Promise<void>;
  /** 이 계정에서 초기화한 세이브의 saveId 목록 (2026-10-29). 못 읽으면 빈 목록 */
  resetSaveIds?(): Promise<string[]>;
  /** 초기화한 세이브의 saveId 를 계정에 적는다 — 다른 기기의 옛 로컬 캐시가 되살리지 못하게 */
  addResetSaveIds?(ids: readonly string[]): Promise<void>;
}

/** 계정(user_metadata)에 남겨 두는 초기화한 세이브 id 수 (오래된 것부터 버린다) */
const RESET_IDS_MAX = 20;

/**
 * 이 기기가 마지막으로 맞춘 서버 세이브 (2026-10-29 동시 실행 방지).
 * rev = 그 서버 revision, sent = 최근에 올리려던 세이브들의 updatedAt (응답만 끊긴 내 저장을 알아보게).
 * 메모리에 두고 localStorage 에도 적어, 새로고침 뒤 동기화도 '그 사이 다른 곳에서 저장했는지' 안다.
 */
interface SyncMark {
  rev: number | null;
  sent: string[];
}
const SYNC_MARK_PREFIX = 'pbl.sync-mark.';
const SENT_KEEP = 5;

/**
 * 로그인이 풀려 서버에 요청하지 않았다 (2026-11-05 Supabase 장애: 토큰 갱신이 실패해 세션을 잃은 기기가
 * 20초마다 로그인 없이 career_saves 를 읽어 42501 오류를 쌓았다). 로컬 세이브는 그대로 두고 다시 로그인을 안내한다.
 */
export class SignedOutError extends Error {
  constructor() {
    super('로그인이 만료되었습니다. 다시 로그인해 주세요.');
    this.name = 'SignedOutError';
  }
}

/** 다른 기기에서 먼저 저장했을 때 */
export class SaveConflictError extends Error {
  constructor(readonly remote: RemoteSave | null) {
    super('다른 기기에서 더 최근에 저장한 세이브가 있습니다.');
    this.name = 'SaveConflictError';
  }
}

function parseTime(iso: string): number {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? time : 0;
}

/** Supabase `career_saves` 구현. RLS가 본인 행만 보이게 한다. */
export class SupabaseCareerStore implements RemoteCareerStore {
  private readonly revisions = new Map<number, number>();

  private client() {
    if (!supabase) throw new Error('Supabase 연결이 설정되지 않았습니다.');
    return supabase;
  }

  /** 로그인한 사용자 id. 세션이 없으면(만료·갱신 실패) 서버에 묻지 않고 SignedOutError */
  private async userId(): Promise<string> {
    const { data } = await this.client().auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new SignedOutError();
    return id;
  }

  async list(): Promise<SaveSummary[]> {
    await this.userId();
    const { data, error } = await this.client()
      .from('career_saves')
      .select('slot, schema_version, revision, data, updated_at')
      .order('slot', { ascending: true });
    if (error) throw new Error(`클라우드 세이브 목록을 읽지 못했습니다: ${error.message}`);
    return (data ?? []).map((row) => {
      if (row.schema_version !== 1) throw new SaveFormatError('지원하지 않는 세이브 버전입니다.');
      validateCareer(row.data);
      this.revisions.set(row.slot, row.revision);
      return summaryOf(row.slot, row.data);
    });
  }

  async load(slot = DEFAULT_SLOT): Promise<RemoteSave | null> {
    await this.userId();
    const { data, error } = await this.client()
      .from('career_saves')
      .select('slot, schema_version, revision, data, updated_at')
      .eq('slot', slot)
      .maybeSingle();
    if (error) throw new Error(`클라우드 세이브를 읽지 못했습니다: ${error.message}`);
    if (!data) return null;
    if (data.schema_version !== 1) throw new SaveFormatError('지원하지 않는 세이브 버전입니다.');
    validateCareer(data.data);
    this.revisions.set(slot, data.revision);
    return { career: data.data, revision: data.revision, updatedAt: data.updated_at };
  }

  async head(slot = DEFAULT_SLOT): Promise<RemoteHead | null> {
    await this.userId();
    const { data, error } = await this.client()
      .from('career_saves')
      .select('revision, save_id:data->>saveId, career_updated_at:data->>updatedAt')
      .eq('slot', slot)
      .maybeSingle();
    if (error) throw new Error(`클라우드 세이브를 읽지 못했습니다: ${error.message}`);
    if (!data) return null;
    const row = data as { revision: number; save_id: string | null; career_updated_at: string | null };
    this.revisions.set(slot, row.revision);
    return { revision: row.revision, saveId: row.save_id ?? '', careerUpdatedAt: row.career_updated_at ?? '' };
  }

  async save(
    career: CareerSaveV1,
    slot = DEFAULT_SLOT,
    expectedRevision?: number | null,
  ): Promise<RemoteSave> {
    validateCareer(career);
    const client = this.client();
    const userId = await this.userId();
    const expected =
      expectedRevision === undefined ? (this.revisions.get(slot) ?? null) : expectedRevision;

    if (expected === null) {
      const { data, error } = await client
        .from('career_saves')
        .insert({
          user_id: userId,
          slot,
          schema_version: career.version,
          revision: 0,
          data: career,
        })
        .select('revision, updated_at')
        .single();
      if (error) {
        if (error.code === '23505') throw new SaveConflictError(await this.load(slot));
        throw new Error(`클라우드에 세이브를 올리지 못했습니다: ${error.message}`);
      }
      this.revisions.set(slot, data.revision);
      return { career, revision: data.revision, updatedAt: data.updated_at };
    }

    const { data, error } = await client
      .from('career_saves')
      .update({
        schema_version: career.version,
        revision: expected + 1,
        data: career,
      })
      .eq('user_id', userId)
      .eq('slot', slot)
      .eq('revision', expected)
      .select('revision, updated_at')
      .maybeSingle();
    if (error) throw new Error(`클라우드 세이브를 갱신하지 못했습니다: ${error.message}`);
    if (!data) throw new SaveConflictError(await this.load(slot));
    this.revisions.set(slot, data.revision);
    return { career, revision: data.revision, updatedAt: data.updated_at };
  }

  async delete(slot = DEFAULT_SLOT): Promise<void> {
    await this.userId();
    const { error } = await this.client().from('career_saves').delete().eq('slot', slot);
    if (error) throw new Error(`클라우드 세이브를 지우지 못했습니다: ${error.message}`);
    this.revisions.delete(slot);
  }

  /**
   * 초기화 기록은 표를 새로 만들지 않고 로그인 계정의 user_metadata.pblResetSaveIds 에 둔다 (2026-10-29).
   * getUser 는 서버에 물어 최신 값을 받는다 (다른 기기에서 방금 초기화한 것도 보이게).
   */
  async resetSaveIds(): Promise<string[]> {
    const { data, error } = await this.client().auth.getUser();
    if (error) throw new Error(`계정 정보를 읽지 못했습니다: ${error.message}`);
    const ids: unknown = data.user?.user_metadata?.pblResetSaveIds;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  }

  async addResetSaveIds(ids: readonly string[]): Promise<void> {
    const before = await this.resetSaveIds();
    const next = [...before.filter((id) => !ids.includes(id)), ...ids].slice(-RESET_IDS_MAX);
    const { error } = await this.client().auth.updateUser({ data: { pblResetSaveIds: next } });
    if (error) throw new Error(`초기화 기록을 남기지 못했습니다: ${error.message}`);
  }
}

/**
 * 로컬 캐시 + 클라우드를 함께 쓰는 저장소.
 * 저장은 로컬에 먼저 하고, 네트워크 오류면 pending에 남겨 다음 sync에서 재시도한다.
 */
export class SyncedCareerStore implements CareerStore {
  private readonly pending = new Set<number>();
  /**
   * 서버 세이브가 다른 곳에서 바뀌어 이 기기의 저장을 올리지 않았을 때 (main.ts 가 끊김 화면).
   * 다른 세이브로 바뀜(이전·초기화·새로 시작) 또는 같은 세이브를 다른 기기(창)가 그 사이 저장함 (2026-10-29).
   */
  onReplaced: (() => void) | null = null;
  /**
   * 로그인이 풀려 서버에 올리지 못했을 때 (main.ts 가 '다시 로그인' 안내). 로컬 저장은 계속되고,
   * 세션이 저절로 돌아오면 다음 올리기부터 다시 올라간다. 다시 로그인하면 sync 가 더 최근인 로컬을 올린다.
   */
  onSignedOut: (() => void) | null = null;
  private readonly marks = new Map<number, SyncMark>();
  /** 올리기를 한 줄로 세운다 — 겹쳐 올리면 revision 이 엇갈려 내 저장을 남의 저장으로 잘못 볼 수 있다 */
  private readonly pushing = new Map<number, Promise<void>>();

  /** 아직 서버에 올리지 않은 칸별 최신 세이브와, 그것을 올릴 타이머 (몰아서 올리기, 2026-11-03) */
  private readonly queued = new Map<number, CareerSaveV1>();
  private readonly timers = new Map<number, number>();

  /**
   * syncKey: 이 계정 로컬 캐시의 이름(accountDbName). 주면 맞춘 표시를 localStorage 에도 둔다.
   * pushDelayMs: 서버에 몰아서 올리는 간격. 0 이면 저장할 때마다 바로 올린다 (예전 동작, probe 용).
   */
  constructor(
    private readonly local: CareerStore,
    private readonly remote: RemoteCareerStore,
    private readonly syncKey: string | null = null,
    private readonly pushDelayMs = PUSH_DELAY_MS,
  ) {
    if (pushDelayMs > 0 && typeof window !== 'undefined') {
      // 창을 내리거나(모바일 앱 전환 포함) 닫을 때는 기다리지 않고 바로 올린다
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') void this.flush();
      });
      window.addEventListener('pagehide', () => void this.flush());
    }
  }

  /**
   * 몰아 둔 세이브를 지금 올린다 (창을 내릴 때·배틀을 시작할 때). 몰아 둔 것이 없으면 진행 중인 올리기만 기다린다.
   * 올리기 실패는 pushNow 가 로컬에 남기고 다음 sync 에서 다시 올리므로 여기서 던지지 않는다.
   */
  async flush(slot?: number): Promise<void> {
    const slots = slot === undefined ? [...new Set([...this.queued.keys(), ...this.pushing.keys()])] : [slot];
    await Promise.all(
      slots.map((each) => {
        const career = this.takeQueued(each);
        return career ? this.push(career, each) : (this.pushing.get(each) ?? Promise.resolve());
      }),
    );
  }

  /** 몰아 둔 세이브를 꺼내고 타이머를 멈춘다 (없으면 null) */
  private takeQueued(slot: number): CareerSaveV1 | null {
    const timer = this.timers.get(slot);
    if (timer !== undefined) window.clearTimeout(timer);
    this.timers.delete(slot);
    const career = this.queued.get(slot) ?? null;
    this.queued.delete(slot);
    return career;
  }

  private mark(slot: number): SyncMark | null {
    const cached = this.marks.get(slot);
    if (cached) return cached;
    if (!this.syncKey) return null;
    try {
      const raw = localStorage.getItem(`${SYNC_MARK_PREFIX}${this.syncKey}.${slot}`);
      if (!raw) return null;
      const value = JSON.parse(raw) as Partial<SyncMark>;
      const mark: SyncMark = {
        rev: typeof value.rev === 'number' ? value.rev : null,
        sent: Array.isArray(value.sent) ? value.sent.filter((v): v is string => typeof v === 'string') : [],
      };
      this.marks.set(slot, mark);
      return mark;
    } catch {
      return null;
    }
  }

  private setMark(slot: number, mark: SyncMark | null): void {
    if (mark) this.marks.set(slot, mark);
    else this.marks.delete(slot);
    if (!this.syncKey) return;
    try {
      const key = `${SYNC_MARK_PREFIX}${this.syncKey}.${slot}`;
      if (mark) localStorage.setItem(key, JSON.stringify(mark));
      else localStorage.removeItem(key);
    } catch {
      // 저장소를 못 쓰면 메모리에만 둔다
    }
  }

  /** 서버 revision 을 맞췄다 (올리기 성공·내려받기) */
  private matched(slot: number, rev: number): void {
    this.setMark(slot, { rev, sent: [] });
  }

  /**
   * 마지막으로 맞춘 뒤 서버 세이브를 다른 곳(기기·창)이 저장했는가.
   * 기준이 없으면(이 기기에서 한 번도 못 맞춤) 모른다 → false (예전처럼 올린다).
   */
  private savedElsewhere(slot: number, remote: RemoteHead | null): boolean {
    const mark = this.mark(slot);
    if (!remote || !mark || mark.rev === null) return false;
    if (remote.revision === mark.rev) return false;
    // 올렸는데 응답만 끊긴 내 저장
    if (mark.sent.includes(remote.careerUpdatedAt)) return false;
    return true;
  }

  /** 올리기 전 확인용 서버 상태 — head 가 있으면 세이브 전체를 받지 않는다 */
  private async remoteHead(slot: number): Promise<RemoteHead | null> {
    if (this.remote.head) return this.remote.head(slot);
    const remote = await this.remote.load(slot);
    return remote ? headOf(remote) : null;
  }

  /**
   * 이 기기의 저장이 밀렸다: 진행은 로컬 백업 칸에, 계정 캐시는 서버 세이브로 바꾸고 저장을 멈춘다.
   * 계정 캐시를 그대로 두면 다음 로그인 동기화가 '더 최근'이라며 밀린 진행을 서버에 올려 버린다.
   */
  private async becameStale(slot: number, career: CareerSaveV1, remote: RemoteSave | null): Promise<void> {
    stopSaving();
    await this.local.save(career, LOCAL_BACKUP_SLOT).catch((error) => console.warn('밀린 세이브를 백업하지 못했습니다', error));
    if (remote) {
      await this.local.save(remote.career, slot).catch((error) => console.warn('서버 세이브를 내려받지 못했습니다', error));
      this.matched(slot, remote.revision);
    }
    this.pending.delete(slot);
    this.onReplaced?.();
  }

  async list(): Promise<SaveSummary[]> {
    return this.local.list();
  }

  async load(slot = DEFAULT_SLOT): Promise<CareerSaveV1 | null> {
    return this.local.load(slot);
  }

  async save(career: CareerSaveV1, slot = DEFAULT_SLOT): Promise<void> {
    // 도감 기록을 더한 세이브를 로컬·서버에 같이 올린다 (2026-10-29)
    const stamped = touchCareer(withDex(career));
    // 끊긴 화면(다른 기기·창이 들어옴, 그 사이 다른 곳이 저장함)에서는 계정 캐시·서버에 쓰지 않고 백업 칸에만 둔다
    if (isSavingStopped() || !stillOwner()) {
      await this.local.save(stamped, LOCAL_BACKUP_SLOT).catch(() => undefined);
      return;
    }
    await this.local.save(stamped, slot);
    // 새 세이브를 만들었으니 '초기화 직후' 표시는 지운다.
    clearSaveReset();
    if (this.pushDelayMs <= 0) {
      await this.push(stamped, slot);
      return;
    }
    // 몰아서 올리기: 마지막 세이브만 들고 있다가, 첫 저장에서 pushDelayMs 가 지나면 올린다.
    // (저장할 때마다 미루지 않는다 — 계속 플레이해도 그 간격마다 한 번은 올라간다)
    this.queued.set(slot, stamped);
    if (!this.timers.has(slot)) {
      this.timers.set(slot, window.setTimeout(() => void this.flush(slot), this.pushDelayMs));
    }
  }

  async delete(slot = DEFAULT_SLOT): Promise<void> {
    // 지우는 세이브를 나중에 올리지 않는다
    this.takeQueued(slot);
    const ids = new Set<string>();
    const local = await this.local.load(slot).catch(() => null);
    if (local?.saveId) ids.add(local.saveId);
    const remote = await this.remote.load(slot).catch(() => null);
    if (remote?.career.saveId) ids.add(remote.career.saveId);
    // 초기화 도중 클라우드 삭제가 실패해도, 다음 sync 가 옛 세이브를 되살리지 않게 지우는 세이브 id 를 표시한다.
    markSaveReset([...ids]);
    // 위 표시는 이 기기에만 남는다. 지우는 세이브의 id 를 계정에도 적어, 같은 계정으로 플레이했던 다른 기기·브라우저의
    // 옛 로컬 캐시를 sync 가 클라우드에 다시 올리지 않게 한다 (2026-10-29). 못 적어도 초기화는 계속한다.
    if (ids.size > 0 && this.remote.addResetSaveIds) {
      await this.remote.addResetSaveIds([...ids]).catch((error) => console.warn('초기화 기록을 계정에 남기지 못했습니다', error));
    }
    await this.local.delete(slot);
    this.pending.delete(slot);
    this.setMark(slot, null);
    try {
      await this.remote.delete(slot);
    } catch (error) {
      console.warn('클라우드 세이브 삭제 실패', error);
    }
  }

  async export(slot = DEFAULT_SLOT): Promise<SaveFile> {
    const career = await this.local.load(slot);
    if (career) {
      return { kind: 'pbl-save', formatVersion: 1, exportedAt: nowIso(), career };
    }
    const remote = await this.remote.load(slot);
    if (!remote) throw new SaveFormatError('내보낼 세이브가 없습니다.');
    return { kind: 'pbl-save', formatVersion: 1, exportedAt: nowIso(), career: remote.career };
  }

  async import(file: SaveFile, slot = DEFAULT_SLOT): Promise<CareerSaveV1> {
    this.takeQueued(slot);
    const career = await this.local.import(file, slot);
    const remote = await this.remote.load(slot);
    const saved = await this.remote.save(career, slot, remote?.revision ?? null);
    this.matched(slot, saved.revision);
    this.pending.delete(slot);
    return career;
  }

  /**
   * 로그인 직후 로컬/클라우드를 맞춘다.
   * 둘 다 있으면 updatedAt이 더 최신인 쪽을 쓰고, 한쪽만 있으면 그쪽을 복사한다.
   */
  async sync(slot = DEFAULT_SLOT): Promise<CareerSaveV1 | null> {
    // 몰아 둔 세이브는 이미 로컬에 있어, 아래에서 로컬과 서버를 맞출 때 함께 다룬다 (따로 올리지 않는다)
    this.takeQueued(slot);
    let local = await this.local.load(slot);
    let remote: RemoteSave | null = null;
    try {
      // 이 기기 캐시가 서버 세이브와 같으면(같은 saveId·updatedAt) 세이브 전체를 받지 않는다 (2026-11-05 egress 초과:
      // 로그인마다 수백 KB 를 받던 것이 PostgREST egress 의 대부분이었다). 초기화한 세이브면 아래 원래 길로 지운다.
      if (local && this.remote.head) {
        const head = await this.remote.head(slot);
        if (head && head.saveId === local.saveId && head.careerUpdatedAt === local.updatedAt && !(await this.resetIds()).has(local.saveId)) {
          this.matched(slot, head.revision);
          return local;
        }
      }
      remote = await this.remote.load(slot);
    } catch (error) {
      // 오프라인이면 로컬로 계속 플레이하고 다음에 다시 시도한다.
      console.warn('클라우드 세이브를 읽지 못했습니다. 로컬 세이브로 계속합니다.', error);
      return local;
    }
    // 다른 기기에서 초기화한 세이브 (2026-10-29): 이 기기의 옛 로컬 캐시나, 이미 되살아난 클라우드 행이면 버린다.
    // 초기화 뒤 새로 시작한 세이브·가져온 게스트 세이브는 saveId 가 달라 건드리지 않는다.
    const resetIds = await this.resetIds();
    if (local && resetIds.has(local.saveId)) {
      await this.local.delete(slot);
      this.pending.delete(slot);
      this.setMark(slot, null);
      local = null;
    }
    if (remote && resetIds.has(remote.career.saveId)) {
      try {
        await this.remote.delete(slot);
      } catch (error) {
        console.warn('초기화한 클라우드 세이브를 지우지 못했습니다', error);
      }
      remote = null;
    }

    if (!local && !remote) return null;
    if (!local && remote) {
      // 세이브 초기화 직후에는 클라우드의 옛 세이브(스토리 '한 번만' 완료 포함)를 복원하지 않는다.
      // 새 표시(지운 saveId)는 위 resetIds 에서 이미 걸렀다. 여기는 어느 세이브인지 모르는 예전 표시 '1' 만.
      if (localResetMark().legacy) {
        try {
          await this.remote.delete(slot);
        } catch (error) {
          console.warn('초기화한 클라우드 세이브를 지우지 못했습니다', error);
        }
        return null;
      }
      await this.local.save(remote.career, slot);
      this.matched(slot, remote.revision);
      return remote.career;
    }
    if (local && !remote) {
      try {
        const saved = await this.remote.save(local, slot, null);
        this.matched(slot, saved.revision);
        this.pending.delete(slot);
      } catch (error) {
        if (error instanceof SaveConflictError) throw error;
        this.pending.add(slot);
        console.warn('클라우드에 세이브를 올리지 못했습니다. 로컬에 보관합니다.', error);
      }
      return local;
    }

    if (!local || !remote) return local;

    // 서로 다른 세이브(saveId)인데 어느 쪽도 초기화한 세이브가 아니면 서버 쪽을 따른다 (2026-10-29).
    // 예: 다른 기기에서 게스트 세이브로 덮어쓴 계정을 옛 캐시가 남은 기기에서 열 때, 오프라인 로그인으로 새로 시작한 세이브.
    // 예전에는 더 최근 것이 이겨 옛 캐시가 옮긴 세이브를 덮어쓸 수 있었다. 밀린 로컬 세이브는 로컬 백업 칸에 남긴다.
    if (local.saveId !== remote.career.saveId) {
      await this.local.save(local, LOCAL_BACKUP_SLOT).catch((error) => console.warn('밀린 로컬 세이브를 백업하지 못했습니다', error));
      await this.local.save(remote.career, slot);
      this.matched(slot, remote.revision);
      this.pending.delete(slot);
      console.warn('서버 세이브가 다른 세이브로 바뀌어 서버 쪽을 따릅니다 (이 기기의 세이브는 로컬 백업 칸에).');
      return remote.career;
    }

    const localTime = parseTime(local.updatedAt);
    const remoteTime = parseTime(remote.updatedAt);
    // 이 기기에 못 올린 진행이 있는데, 그 사이 다른 기기(창)도 서버에 저장했다 (2026-10-29).
    // 더 최근 것을 올리면 다른 기기의 진행이 백업 없이 사라지므로 서버 쪽을 따르고, 이 기기의 진행은 로컬 백업 칸에 둔다.
    if (localTime > remoteTime && this.savedElsewhere(slot, headOf(remote))) {
      await this.local.save(local, LOCAL_BACKUP_SLOT).catch((error) => console.warn('밀린 로컬 세이브를 백업하지 못했습니다', error));
      await this.local.save(remote.career, slot);
      this.matched(slot, remote.revision);
      this.pending.delete(slot);
      console.warn('이 기기의 못 올린 진행과 다른 곳의 저장이 겹쳐 서버 쪽을 따릅니다 (이 기기의 진행은 로컬 백업 칸에).');
      return remote.career;
    }
    if (localTime > remoteTime) {
      try {
        const saved = await this.remote.save(local, slot, remote.revision);
        this.matched(slot, saved.revision);
        this.pending.delete(slot);
      } catch (error) {
        if (error instanceof SaveConflictError) throw error;
        this.pending.add(slot);
        console.warn('최신 로컬 세이브를 올리지 못했습니다.', error);
      }
      return local;
    }

    // 서버 쪽이 더 최근이면 내려받는다. 이 기기 캐시가 서버와 다르면(못 올린 진행) 덮기 전에 로컬 백업 칸에 둔다
    if (local.updatedAt !== remote.career.updatedAt) {
      await this.local.save(local, LOCAL_BACKUP_SLOT).catch((error) => console.warn('로컬 세이브를 백업하지 못했습니다', error));
    }
    await this.local.save(remote.career, slot);
    this.matched(slot, remote.revision);
    return remote.career;
  }

  /**
   * 게스트 세이브를 계정으로 가져온다.
   * 클라우드에 이미 세이브가 있고 overwrite=false면 SaveConflictError를 던진다.
   * 덮어쓸 때 expectedRevision 을 주면, 서버 세이브가 그 revision(사용자가 비교 창에서 본 그 세이브)일 때만 덮어쓴다 —
   * 그 사이 다른 기기가 저장했으면 SaveConflictError (백업 없이 사라지지 않게, 2026-10-29).
   * 클라우드에 먼저 올리고 성공해야 계정 로컬 캐시에 쓴다 — 올리다 실패한 사본이 다음 sync 에서
   * 몰래 올라가 '취소한 이전'이 되살아나지 않게 (2026-10-29 게스트 세이브 이전).
   */
  async promote(
    localCareer: CareerSaveV1,
    slot = DEFAULT_SLOT,
    overwrite = false,
    expectedRevision?: number | null,
  ): Promise<CareerSaveV1> {
    this.takeQueued(slot);
    const remote = await this.remote.load(slot);
    if (remote && !overwrite) throw new SaveConflictError(remote);
    if (overwrite && expectedRevision !== undefined && (remote?.revision ?? null) !== expectedRevision) {
      throw new SaveConflictError(remote);
    }
    const stamped = touchCareer(localCareer);
    const saved = await this.remote.save(stamped, slot, remote?.revision ?? null);
    await this.local.save(stamped, slot);
    this.matched(slot, saved.revision);
    this.pending.delete(slot);
    return stamped;
  }

  private push(career: CareerSaveV1, slot: number): Promise<void> {
    const before = this.pushing.get(slot) ?? Promise.resolve();
    const run = before.catch(() => undefined).then(() => this.pushNow(career, slot));
    this.pushing.set(slot, run);
    return run;
  }

  private async pushNow(career: CareerSaveV1, slot: number): Promise<void> {
    if (isSavingStopped()) return;
    try {
      // 확인에는 revision·saveId·updatedAt 만 받는다 (2026-11-02 egress). 밀렸을 때만 세이브 전체를 받아 이 기기에 내려 둔다.
      const remote = await this.remoteHead(slot);
      // 서버 세이브가 다른 세이브로 바뀌었으면(다른 기기의 게스트 세이브 이전·초기화·새로 시작) 덮어쓰지 않는다 (2026-10-29).
      // 예전에는 최신 revision 을 받아 그대로 덮어써, 켜 둔 다른 기기가 방금 옮긴 세이브를 옛 세이브로 되돌렸다.
      if (await this.replacedElsewhere(career, remote)) {
        console.warn('서버 세이브가 다른 세이브로 바뀌어 이 기기의 세이브를 올리지 않습니다.');
        await this.becameStale(slot, career, remote ? await this.remote.load(slot) : null);
        return;
      }
      // 같은 세이브라도 마지막으로 맞춘 뒤 다른 기기(창)가 저장했으면 덮어쓰지 않는다 (2026-10-29 동시 실행)
      if (this.savedElsewhere(slot, remote)) {
        console.warn('다른 기기(창)에서 이 세이브를 저장해 이 기기의 세이브를 올리지 않습니다.');
        await this.becameStale(slot, career, await this.remote.load(slot));
        return;
      }
      const mark = this.mark(slot);
      this.setMark(slot, { rev: mark?.rev ?? null, sent: [...(mark?.sent ?? []), career.updatedAt].slice(-SENT_KEEP) });
      const saved = await this.remote.save(career, slot, remote?.revision ?? null);
      this.matched(slot, saved.revision);
      this.pending.delete(slot);
    } catch (error) {
      if (error instanceof SaveConflictError) {
        // 읽고 올리는 사이 다른 곳이 저장했다
        console.warn('다른 기기(창)가 방금 저장해 이 기기의 세이브를 올리지 않습니다.');
        await this.becameStale(slot, career, error.remote);
        return;
      }
      if (error instanceof SignedOutError) {
        this.pending.add(slot);
        this.onSignedOut?.();
        return;
      }
      // 충돌이 아닌 네트워크 오류는 로컬 세이브를 지키고 다음 sync에서 재시도한다.
      this.pending.add(slot);
      console.warn('클라우드 세이브 저장 실패. 로컬에 보관합니다.', error);
    }
  }

  /** 계정 기록 + 이 기기 기록의 초기화한 세이브 id. 계정 기록을 못 읽으면 이 기기 기록만 */
  private async resetIds(): Promise<Set<string>> {
    const account = await (this.remote.resetSaveIds?.() ?? Promise.resolve([] as string[])).catch(() => [] as string[]);
    return new Set([...account, ...localResetMark().ids]);
  }

  /**
   * 올리려는 세이브가 서버에서 밀려났는가.
   * - 서버가 다른 세이브(saveId)인데 그게 초기화한 세이브가 아니면 → 밀려남 (다른 기기가 이전·새로 시작)
   * - 서버가 비었는데 올리려는 세이브가 초기화한 세이브면 → 밀려남 (다른 기기가 초기화)
   */
  private async replacedElsewhere(career: CareerSaveV1, remote: RemoteHead | null): Promise<boolean> {
    if (remote && remote.saveId === career.saveId) return false;
    const ids = await this.resetIds();
    if (!remote) return ids.has(career.saveId);
    return !ids.has(remote.saveId);
  }
}
