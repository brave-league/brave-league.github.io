// 게스트 세이브 → 구글 계정 이전 (2026-10-29).
// 설정 > [구글 계정으로 세이브 이전] → 구글 로그인(페이지를 떠났다 돌아온다) → 돌아오면 이어서 옮긴다.
// - 떠나기 전 '이전 중' 표시(어느 게스트 세이브인지)를 localStorage 에 남긴다. 30분이 지나면 버린다.
// - 계정에 세이브가 있으면 덮어쓰기 전에 그 세이브를 클라우드 BACKUP_SLOT 에 남긴다.
// - 옮긴 게스트 세이브는 지우지 않고 flags[MOVED_FLAG] 로 표시만 한다 (게스트로 계속해 두 갈래가 되지 않게 막는다).
import type { CareerSaveV1 } from '../shared/types';
import { rankLabel } from './ranks';
import { DEFAULT_SLOT, LocalCareerStore } from './save';
import { LOCAL_BACKUP_SLOT } from './cloudSave';
import { isSavingStopped, stillOwner, stopSaving } from './playSession';

const PENDING_KEY = 'pbl.guest-transfer-pending';
const NOTICE_KEY = 'pbl.login-notice';
const PENDING_TTL_MS = 30 * 60 * 1000;

/** 게스트 세이브에 적는 '계정으로 옮겨짐' 표시 (옮긴 시각 ISO) */
export const MOVED_FLAG = 'movedToAccount';
/** 덮어쓴 계정 세이브를 남겨 두는 클라우드 칸 (career_saves.slot 0~9, 게임은 0만 쓴다) */
export const BACKUP_SLOT = 9;

export interface GuestTransferPending {
  saveId: string;
  at: number;
}

export function markGuestTransfer(saveId: string): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ saveId, at: Date.now() } satisfies GuestTransferPending));
  } catch {
    // 저장소를 못 쓰면 돌아와서 이어 가지 못한다 (게스트 세이브는 그대로)
  }
}

export function readGuestTransfer(): GuestTransferPending | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<GuestTransferPending>;
    if (typeof value.saveId !== 'string' || typeof value.at !== 'number') return null;
    if (Date.now() - value.at > PENDING_TTL_MS) {
      localStorage.removeItem(PENDING_KEY);
      return null;
    }
    return { saveId: value.saveId, at: value.at };
  } catch {
    return null;
  }
}

export function clearGuestTransfer(): void {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // noop
  }
}

/** 새로고침 뒤 로그인 화면에 한 번 띄울 안내 */
export function setLoginNotice(text: string): void {
  try {
    sessionStorage.setItem(NOTICE_KEY, text);
  } catch {
    // noop
  }
}

export function takeLoginNotice(): string | null {
  try {
    const text = sessionStorage.getItem(NOTICE_KEY);
    sessionStorage.removeItem(NOTICE_KEY);
    return text;
  } catch {
    return null;
  }
}

export function isMovedGuest(career: CareerSaveV1 | null): boolean {
  return Boolean(career?.flags?.[MOVED_FLAG]);
}

export function markMoved(career: CareerSaveV1): CareerSaveV1 {
  return { ...career, flags: { ...career.flags, [MOVED_FLAG]: new Date().toISOString() } };
}

/** 계정으로 올리는 사본에는 '옮겨짐' 표시를 넣지 않는다 */
export function withoutMoved(career: CareerSaveV1): CareerSaveV1 {
  if (!(MOVED_FLAG in (career.flags ?? {}))) return career;
  const { [MOVED_FLAG]: _moved, ...flags } = career.flags;
  return { ...career, flags };
}

/**
 * 게스트 저장소. 저장된 세이브가 '옮겨짐'인데 같은 세이브를 표시 없이 저장하려 하면(다른 탭에 게스트 게임이 켜져 있던 경우)
 * 쓰지 않고 onMovedElsewhere 로 알린다 — 그 탭의 자동 저장이 표시를 지워 같은 세이브가 두 갈래로 진행되지 않게 (2026-10-29).
 * 다른 탭이 이 게스트 세이브로 들어와 끊긴 뒤(playSession)에도 세이브 칸에 쓰지 않고 백업 칸에만 둔다.
 */
export class GuestCareerStore extends LocalCareerStore {
  onMovedElsewhere: (() => void) | null = null;

  override async save(career: CareerSaveV1, slot = DEFAULT_SLOT): Promise<void> {
    if (isSavingStopped() || !stillOwner()) {
      await super.save(career, LOCAL_BACKUP_SLOT).catch(() => undefined);
      return;
    }
    if (!isMovedGuest(career)) {
      const stored = await this.load(slot).catch(() => null);
      if (stored && isMovedGuest(stored) && stored.saveId === career.saveId) {
        console.warn('구글 계정으로 옮긴 게스트 세이브라 저장하지 않습니다.');
        stopSaving();
        await super.save(career, LOCAL_BACKUP_SLOT).catch(() => undefined);
        this.onMovedElsewhere?.();
        return;
      }
    }
    await super.save(career, slot);
  }
}

/** 비교 창에 쓰는 한 줄 요약 */
export function describeCareer(career: CareerSaveV1): string {
  const p = career.player;
  return `${p.name} · ${rankLabel(p.rank)} · 시즌 ${p.season} · 포켓몬 ${career.owned.length}마리\n(마지막 저장 ${new Date(career.updatedAt).toLocaleString('ko-KR')})`;
}
