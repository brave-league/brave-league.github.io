// 친밀도 (2026-10-24, 자료/계획/친밀도, 농장 시스템.txt).
// - 0~255. 새로 얻는 포켓몬은 0부터, 기존 세이브 값은 그대로 둔다.
// - 배틀 승리 +10 / 패배 -5 (무승부 0). 메가진화는 200 이상.
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { FRIENDSHIP_MAX, FRIENDSHIP_MIN } from '../game/build';
import { withUpdatedAt } from './career';

export const FRIENDSHIP_MEGA_MIN = 200;
export const FRIENDSHIP_WIN = 10;
export const FRIENDSHIP_LOSS = 5;
export const FRIENDSHIP_ITEM = 20;

export function clampFriendship(value: number): number {
  return Math.max(FRIENDSHIP_MIN, Math.min(FRIENDSHIP_MAX, Math.round(value)));
}

export function canMegaWithFriendship(friendship: number | undefined): boolean {
  return (friendship ?? 0) >= FRIENDSHIP_MEGA_MIN;
}

export function withFriendshipDelta(mon: OwnedPokemon, delta: number): OwnedPokemon {
  if (delta === 0) return mon;
  const before = clampFriendship(mon.friendship ?? 0);
  const after = clampFriendship(before + delta);
  if (after === before) return mon;
  return { ...mon, friendship: after };
}

/** 배틀에 나간 포켓몬들의 친밀도를 한꺼번에 바꾼다. */
export function adjustFriendship(
  career: CareerSaveV1,
  ids: readonly string[],
  delta: number,
): CareerSaveV1 {
  if (delta === 0 || ids.length === 0) return career;
  const set = new Set(ids);
  let changed = false;
  const owned = career.owned.map((mon) => {
    if (!set.has(mon.id)) return mon;
    const next = withFriendshipDelta(mon, delta);
    if (next !== mon) changed = true;
    return next;
  });
  return changed ? withUpdatedAt({ ...career, owned }) : career;
}
