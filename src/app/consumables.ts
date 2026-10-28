// 농장 생산품 사용 (2026-10-24).
// - 튼튼밀크: 피로도 -20
// - 푹신한털: 친밀도 +20
// - 기술머신: 그 종이 배울 수 있는 기술 1개 (이미 배운 기술 제외, 4개면 교체)
// - 경험사탕 XS/S/M: 경험치 100/800/3000 (탐험 확정 보상, 2026-10-26). 등급 성장 제한까지만 오른다.
// - 은색병뚜껑: 고른 능력치 하나의 개체값을 최대(V)로 · 금색병뚜껑: 모든 개체값을 최대로 (2026-10-28).
//   상점에서 팔지 않고 탐험에서만 나온다(kind 'consumable'). 이미 V 인 능력치·모두 V 인 포켓몬에는 못 쓴다.
import type { RosterEntry } from '../assets/roster';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { DATA } from '../game/data';
import { EXP_LEVEL_MAX, expForLevel } from '../game/exp';
import { normalizeOwned, withUpdatedAt } from './career';
import { grantExp } from './freeBattle';
import { levelCapOf, rankOf } from './ranks';
import { clampFriendship, FRIENDSHIP_ITEM } from './friendship';
import { inventoryOf, removeInventory } from './inventory';
import { IV_MAX, ivChoices, ivOf } from './lab';
import { STAT_KEYS, type StatKey } from '../game/build';

export type ExpCandyId = 'expcandyxs' | 'expcandys' | 'expcandym';
export type BottleCapId = 'bottlecap' | 'goldbottlecap';
export type ConsumableId = 'milk' | 'pluffyfur' | 'movemc' | ExpCandyId | BottleCapId;

export function isBottleCap(id: string): id is BottleCapId {
  return id === 'bottlecap' || id === 'goldbottlecap';
}

/** 경험사탕 하나가 주는 경험치 */
export const EXP_CANDY: Record<ExpCandyId, number> = { expcandyxs: 100, expcandys: 800, expcandym: 3000 };

export function isExpCandy(id: string): id is ExpCandyId {
  return id in EXP_CANDY;
}

export function isConsumable(id: string): id is ConsumableId {
  return id === 'milk' || id === 'pluffyfur' || id === 'movemc' || isExpCandy(id) || isBottleCap(id);
}

/** 등급 성장 제한에 닿아 경험치를 더 받을 수 없는지 */
export function atExpCap(career: CareerSaveV1, entry: RosterEntry, mon: OwnedPokemon): boolean {
  const cap = Math.min(levelCapOf(rankOf(career.player.rank)), EXP_LEVEL_MAX);
  return normalizeOwned(mon, entry).exp >= expForLevel(entry.no, cap);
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

/** moveId: 기술머신이면 가르칠 기술 id, 은색병뚜껑이면 올릴 능력치 키(hp·atk…) */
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
  if (isBottleCap(itemId)) {
    if (ivChoices(mon).length === 0) return null;
    const ivs = Object.fromEntries(STAT_KEYS.map((key) => [key, ivOf(mon, key)])) as Record<StatKey, number>;
    if (itemId === 'bottlecap') {
      const stat = moveId as StatKey | null;
      if (!stat || !STAT_KEYS.includes(stat) || ivs[stat] >= IV_MAX) return null;
      ivs[stat] = IV_MAX;
    } else {
      for (const key of STAT_KEYS) ivs[key] = IV_MAX;
    }
    const next = removeInventory(career, itemId);
    return withUpdatedAt({
      ...next,
      owned: next.owned.map((row) => (row.id === monId ? { ...row, ivs } : row)),
    });
  }
  if (isExpCandy(itemId)) {
    // 제한에 닿아 하나도 못 받으면 쓰지 않는다 (사탕을 버리지 않게)
    const granted = grantExp(career, byKey, monId, EXP_CANDY[itemId]);
    if (!granted || granted.row.gain <= 0) return null;
    return withUpdatedAt(removeInventory(granted.career, itemId));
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
