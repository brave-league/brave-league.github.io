// 온라인 리그 로스터 안전장치 (2026-10-30 사용자: 등록한 포켓몬은 놓아주기·합체만 막는다).
// 서버에는 등록한 순간의 사본이 올라가지만, 세이브에도 어느 포켓몬을 올렸는지 남겨 둔다 (flags.onlineRoster = { season, ids }).
// 키우기·도구·진화는 자유 (리그 팀은 사본이라 바뀌지 않는다). release.ts · fusion.ts 가 쓴다.
import type { CareerSaveV1 } from '../shared/types';

export const ONLINE_ROSTER_FLAG = 'onlineRoster';

export function onlineRosterIds(career: CareerSaveV1): string[] {
  const raw = career.flags?.[ONLINE_ROSTER_FLAG];
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw) as { ids?: unknown };
    return Array.isArray(parsed.ids) ? parsed.ids.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function withOnlineRoster(career: CareerSaveV1, season: string, ids: string[]): CareerSaveV1 {
  return { ...career, flags: { ...career.flags, [ONLINE_ROSTER_FLAG]: JSON.stringify({ season, ids }) } };
}

export function isOnlineRoster(career: CareerSaveV1, monId: string): boolean {
  return onlineRosterIds(career).includes(monId);
}
