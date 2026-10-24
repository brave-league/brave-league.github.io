// 농장 생산품 사용 (2026-10-24).
// - 튼튼밀크: 피로도 -20
// - 푹신한털: 친밀도 +20
// - 기술머신: 그 종이 배울 수 있는 기술 1개 (이미 배운 기술 제외, 4개면 교체)
import type { RosterEntry } from '../assets/roster';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { DATA } from '../game/data';
import { normalizeOwned, withUpdatedAt } from './career';
import { clampFriendship, FRIENDSHIP_ITEM } from './friendship';
import { inventoryOf, removeInventory } from './inventory';

export type ConsumableId = 'milk' | 'pluffyfur' | 'movemc';

export function isConsumable(id: string): id is ConsumableId {
  return id === 'milk' || id === 'pluffyfur' || id === 'movemc';
}

export function isTm(id: string): boolean {
  return id === 'movemc';
}

/** 기술머신으로 가르칠 수 있는 기술: 종의 learnset 중 usable, 아직 안 배운 것. */
export function tmMovesFor(entry: RosterEntry, mon: OwnedPokemon): string[] {
  const learnset = entry.dataId ? DATA.learnsets[entry.dataId] : undefined;
  if (!learnset) return [];
  const known = new Set(mon.moves);
  return [...new Set(learnset)]
    .filter((id) => !known.has(id) && DATA.moves[id]?.usable)
    .sort((a, b) => (DATA.moves[a]?.ko ?? a).localeCompare(DATA.moves[b]?.ko ?? b, 'ko'));
}

export function useConsumable(
  career: CareerSaveV1,
  itemId: ConsumableId,
  byKey: Map<string, RosterEntry>,
  monId: string,
  moveId: string | null = null,
  replaceIndex: number | null = null,
): CareerSaveV1 | null {
  if ((inventoryOf(career)[itemId] ?? 0) <= 0) return null;
  const mon = career.owned.find((entry) => entry.id === monId);
  if (!mon) return null;
  const entry = byKey.get(mon.speciesKey);
  if (!entry) return null;
  if (itemId === 'milk') {
    const fatigue = Math.max(0, Math.floor(mon.fatigue) || 0);
    if (fatigue <= 0) return null;
    const next = removeInventory(career, itemId);
    return withUpdatedAt({
      ...next,
      owned: next.owned.map((row) =>
        row.id === monId ? { ...row, fatigue: Math.max(0, fatigue - 20) } : row,
      ),
    });
  }
  if (itemId === 'pluffyfur') {
    const before = clampFriendship(mon.friendship ?? 0);
    if (before >= 255) return null;
    const next = removeInventory(career, itemId);
    return withUpdatedAt({
      ...next,
      owned: next.owned.map((row) =>
        row.id === monId ? { ...row, friendship: clampFriendship(before + FRIENDSHIP_ITEM) } : row,
      ),
    });
  }
  if (!moveId) return null;
  const learnable = tmMovesFor(entry, mon);
  if (!learnable.includes(moveId)) return null;
  const move = DATA.moves[moveId];
  if (!move) return null;
  let moves: string[];
  let pp: number[];
  if (mon.moves.length >= 4) {
    if (replaceIndex === null || replaceIndex < 0 || replaceIndex >= mon.moves.length) return null;
    moves = [...mon.moves];
    moves[replaceIndex] = moveId;
    pp = [...(mon.pp ?? [])];
    pp[replaceIndex] = move.pp;
  } else {
    moves = [...mon.moves, moveId];
    pp = [...(mon.pp ?? []), move.pp];
  }
  const next = removeInventory(career, itemId);
  return withUpdatedAt({
    ...next,
    owned: next.owned.map((row) =>
      row.id === monId ? normalizeOwned({ ...row, moves, pp }, entry) : row,
    ),
  });
}
