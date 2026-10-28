// 클라우드 세이브(Supabase)와 로컬 캐시(IndexedDB)를 잇는 계층.
//
// - 로그인한 사용자는 계정별 로컬 캐시 + Supabase `career_saves`를 함께 쓴다.
// - 저장은 항상 로컬에 먼저 쓰고, 서버에는 revision을 붙여 올린다.
//   다른 기기가 먼저 저장했으면 SaveConflictError를 던져 UI가 선택하게 한다.
// - 로그인 직후 sync()로 최신 세이브를 맞춘다. 오프라인이면 로컬에 남기고 다음 sync에서 재시도한다.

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

/** 세이브 초기화 직후 표시. 클라우드의 옛 세이브를 sync 가 되살리지 않게 한다 (2026-10-26 버그 수정). */
const RESET_PENDING_KEY = 'pbl.save-reset-pending';

export function markSaveReset(): void {
  try {
    localStorage.setItem(RESET_PENDING_KEY, '1');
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

function saveResetPending(): boolean {
  try {
    return localStorage.getItem(RESET_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

export interface RemoteSave {
  career: CareerSaveV1;
  revision: number;
  /** 서버가 찍은 updated_at (ISO) */
  updatedAt: string;
}

export interface RemoteCareerStore {
  list(): Promise<SaveSummary[]>;
  load(slot: number): Promise<RemoteSave | null>;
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

  async list(): Promise<SaveSummary[]> {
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

  async save(
    career: CareerSaveV1,
    slot = DEFAULT_SLOT,
    expectedRevision?: number | null,
  ): Promise<RemoteSave> {
    validateCareer(career);
    const client = this.client();
    const { data: sessionData } = await client.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) throw new Error('Google 로그인이 필요합니다.');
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

  constructor(
    private readonly local: CareerStore,
    private readonly remote: RemoteCareerStore,
  ) {}

  async list(): Promise<SaveSummary[]> {
    return this.local.list();
  }

  async load(slot = DEFAULT_SLOT): Promise<CareerSaveV1 | null> {
    return this.local.load(slot);
  }

  async save(career: CareerSaveV1, slot = DEFAULT_SLOT): Promise<void> {
    const stamped = touchCareer(career);
    await this.local.save(stamped, slot);
    // 새 세이브를 만들었으니 '초기화 직후' 표시는 지운다.
    clearSaveReset();
    await this.push(stamped, slot);
  }

  async delete(slot = DEFAULT_SLOT): Promise<void> {
    // 초기화 도중 클라우드 삭제가 실패해도, 다음 sync 가 옛 세이브를 되살리지 않게 표시한다.
    markSaveReset();
    // 위 표시는 이 기기에만 남는다. 지우는 세이브의 id 를 계정에도 적어, 같은 계정으로 플레이했던 다른 기기·브라우저의
    // 옛 로컬 캐시를 sync 가 클라우드에 다시 올리지 않게 한다 (2026-10-29). 못 적어도 초기화는 계속한다.
    const ids = new Set<string>();
    const local = await this.local.load(slot).catch(() => null);
    if (local?.saveId) ids.add(local.saveId);
    const remote = await this.remote.load(slot).catch(() => null);
    if (remote?.career.saveId) ids.add(remote.career.saveId);
    if (ids.size > 0 && this.remote.addResetSaveIds) {
      await this.remote.addResetSaveIds([...ids]).catch((error) => console.warn('초기화 기록을 계정에 남기지 못했습니다', error));
    }
    await this.local.delete(slot);
    this.pending.delete(slot);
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
    const career = await this.local.import(file, slot);
    const remote = await this.remote.load(slot);
    await this.remote.save(career, slot, remote?.revision ?? null);
    this.pending.delete(slot);
    return career;
  }

  /**
   * 로그인 직후 로컬/클라우드를 맞춘다.
   * 둘 다 있으면 updatedAt이 더 최신인 쪽을 쓰고, 한쪽만 있으면 그쪽을 복사한다.
   */
  async sync(slot = DEFAULT_SLOT): Promise<CareerSaveV1 | null> {
    let local = await this.local.load(slot);
    let remote: RemoteSave | null = null;
    try {
      remote = await this.remote.load(slot);
    } catch (error) {
      // 오프라인이면 로컬로 계속 플레이하고 다음에 다시 시도한다.
      console.warn('클라우드 세이브를 읽지 못했습니다. 로컬 세이브로 계속합니다.', error);
      return local;
    }
    // 다른 기기에서 초기화한 세이브 (2026-10-29): 이 기기의 옛 로컬 캐시나, 이미 되살아난 클라우드 행이면 버린다.
    // 초기화 뒤 새로 시작한 세이브·가져온 게스트 세이브는 saveId 가 달라 건드리지 않는다.
    const resetIds = new Set(await (this.remote.resetSaveIds?.() ?? Promise.resolve([])).catch(() => [] as string[]));
    if (local && resetIds.has(local.saveId)) {
      await this.local.delete(slot);
      this.pending.delete(slot);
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
      if (saveResetPending()) {
        try {
          await this.remote.delete(slot);
        } catch (error) {
          console.warn('초기화한 클라우드 세이브를 지우지 못했습니다', error);
        }
        return null;
      }
      await this.local.save(remote.career, slot);
      return remote.career;
    }
    if (local && !remote) {
      try {
        await this.remote.save(local, slot, null);
        this.pending.delete(slot);
      } catch (error) {
        if (error instanceof SaveConflictError) throw error;
        this.pending.add(slot);
        console.warn('클라우드에 세이브를 올리지 못했습니다. 로컬에 보관합니다.', error);
      }
      return local;
    }

    if (!local || !remote) return local;

    const localTime = parseTime(local.updatedAt);
    const remoteTime = parseTime(remote.updatedAt);
    if (localTime > remoteTime) {
      try {
        await this.remote.save(local, slot, remote.revision);
        this.pending.delete(slot);
      } catch (error) {
        if (error instanceof SaveConflictError) throw error;
        this.pending.add(slot);
        console.warn('최신 로컬 세이브를 올리지 못했습니다.', error);
      }
      return local;
    }

    await this.local.save(remote.career, slot);
    return remote.career;
  }

  /**
   * 게스트 세이브를 계정으로 가져온다.
   * 클라우드에 이미 세이브가 있고 overwrite=false면 SaveConflictError를 던진다.
   */
  async promote(localCareer: CareerSaveV1, slot = DEFAULT_SLOT, overwrite = false): Promise<CareerSaveV1> {
    const remote = await this.remote.load(slot);
    if (remote && !overwrite) throw new SaveConflictError(remote);
    const stamped = touchCareer(localCareer);
    await this.local.save(stamped, slot);
    await this.remote.save(stamped, slot, remote?.revision ?? null);
    this.pending.delete(slot);
    return stamped;
  }

  private async push(career: CareerSaveV1, slot: number): Promise<void> {
    try {
      const remote = await this.remote.load(slot);
      await this.remote.save(career, slot, remote?.revision ?? null);
      this.pending.delete(slot);
    } catch (error) {
      if (error instanceof SaveConflictError) throw error;
      // 충돌이 아닌 네트워크 오류는 로컬 세이브를 지키고 다음 sync에서 재시도한다.
      this.pending.add(slot);
      console.warn('클라우드 세이브 저장 실패. 로컬에 보관합니다.', error);
    }
  }
}
