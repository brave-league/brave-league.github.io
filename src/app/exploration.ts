// 탐험 (2026-10-24, 자료/계획/탐험.txt).
// - 외출 > 탐험에서 간단(1일)/보통(2일)/어려운(3일) 중 하나를 보낸다.
// - 보낸 날을 1일로 세고, 날짜가 바뀔 때마다 하루씩. 예: 2일에 어려운 탐험 → 5일 귀환.
// - 피로도 기본 +20 (수분 보충 업그레이드로 감소), 한 번에 하나만. 탐험중인 포켓몬은 canParticipate가 막는다.
// - 귀환하면 등급 확률로 아이템 1개를 가방에 넣는다.
// - 확정 보상 (2026-10-26): 간단 경험사탕XS ×3 · 보통 경험사탕S ×1 · 어려운 경험사탕M ×1.
import type { RosterEntry } from '../assets/roster';
import type { CareerSaveV1, ExplorationKind, ExplorationState } from '../shared/types';
import { DATA } from '../game/data';
import { withUpdatedAt } from './career';
import { explorationCapacity, explorationEggBonus, explorationFatigueCost, explorationRateBonus } from './explorationUpgrades';
import { isExpCandy, type ExpCandyId } from './consumables';
import { addInventory } from './inventory';
import { isMonsterBallItem, type ItemGrade, type ItemGrades } from './itemPrices';

export interface ExplorationDef {
  id: ExplorationKind;
  ko: string;
  place: string;
  art: string;
  days: number;
  rates: { normal: number; rare: number; unique: number };
  /** 알을 함께 가져올 기본 확률 */
  eggRate: number;
  /** 귀환하면 반드시 받는 경험사탕 */
  candy: { id: ExpCandyId; qty: number };
}

export const EXPLORATIONS: ExplorationDef[] = [
  {
    id: 'simple',
    ko: '간단한 탐험',
    place: '숲',
    art: 'forest',
    days: 1,
    rates: { normal: 0.85, rare: 0.12, unique: 0.03 },
    eggRate: 0.05,
    candy: { id: 'expcandyxs', qty: 3 },
  },
  {
    id: 'normal',
    ko: '보통 탐험',
    place: '동굴',
    art: 'cave',
    days: 2,
    rates: { normal: 0.7, rare: 0.22, unique: 0.08 },
    eggRate: 0.1,
    candy: { id: 'expcandys', qty: 1 },
  },
  {
    id: 'hard',
    ko: '어려운 탐험',
    place: '화산',
    art: 'volcano',
    days: 3,
    rates: { normal: 0.56, rare: 0.32, unique: 0.12 },
    eggRate: 0.15,
    candy: { id: 'expcandym', qty: 1 },
  },
];

export function explorationDef(kind: ExplorationKind): ExplorationDef {
  return EXPLORATIONS.find((entry) => entry.id === kind) ?? EXPLORATIONS[0];
}

/**
 * 탐사 장치 강화만큼 일반 확률을 레어·유니크로 옮긴다 (레어 4 : 유니크 1).
 * '레어 이상' 합계는 레벨당 +5%p.
 */
export function explorationRates(
  career: CareerSaveV1,
  kind: ExplorationKind,
): { normal: number; rare: number; unique: number } {
  const base = explorationDef(kind).rates;
  const bonus = explorationRateBonus(career);
  return {
    normal: Math.max(0, base.normal - bonus.rare - bonus.unique),
    rare: base.rare + bonus.rare,
    unique: base.unique + bonus.unique,
  };
}

export function explorationEggChance(career: CareerSaveV1, kind: ExplorationKind): number {
  return Math.min(1, explorationDef(kind).eggRate + explorationEggBonus(career));
}

export function explorationRateText(career: CareerSaveV1, kind: ExplorationKind): string {
  const rates = explorationRates(career, kind);
  const candy = explorationDef(kind).candy;
  return `확정: ${DATA.items[candy.id]?.ko ?? candy.id} ${candy.qty}개 · 일반 ${Math.round(rates.normal * 100)}% · 레어 ${Math.round(rates.rare * 100)}% · 유니크 ${Math.round(rates.unique * 100)}% · 알 ${Math.round(explorationEggChance(career, kind) * 100)}%`;
}

/** 진행 중인 탐험들 (예전 세이브의 exploration 하나도 함께 읽는다, 2026-10-26) */
export function explorationsOf(career: CareerSaveV1): ExplorationState[] {
  if (Array.isArray(career.explorations)) return career.explorations;
  return career.exploration ? [career.exploration] : [];
}

function withExplorations(career: CareerSaveV1, list: ExplorationState[]): CareerSaveV1 {
  return { ...career, explorations: list, exploration: undefined };
}

/** 지금 더 보낼 수 있는가 (동료 모집 레벨만큼 동시에) */
export function canSendMoreExploration(career: CareerSaveV1): boolean {
  return explorationsOf(career).length < explorationCapacity(career);
}

/** 그 포켓몬의 탐험 귀환까지 남은 일수 (탐험 중이 아니면 null). 돌아오는 날 아침에 귀환하므로 최소 1 (2026-10-26) */
export function explorationDaysLeft(career: CareerSaveV1, monId?: string): number | null {
  const state = monId ? explorationsOf(career).find((entry) => entry.monId === monId) : explorationsOf(career)[0];
  if (!state) return null;
  if (career.player.season !== state.season) return 1;
  return Math.max(1, state.returnDay - career.player.day);
}

export function isExploring(career: CareerSaveV1, monId: string): boolean {
  return explorationsOf(career).some((state) => state.monId === monId);
}

/** 탐험을 보낸다. 이미 탐험중이거나 참여할 수 없는 포켓몬이면 null. */
export function sendExploration(
  career: CareerSaveV1,
  monId: string,
  kind: ExplorationKind,
  now: number = Date.now(),
): CareerSaveV1 | null {
  if (!canSendMoreExploration(career) || isExploring(career, monId)) return null;
  const source = career.owned.find((mon) => mon.id === monId);
  if (!source || source.exploring || (source.hospitalTurns ?? 0) > 0 || (source.fatigue ?? 0) >= 100) return null;
  const def = explorationDef(kind);
  const state: ExplorationState = {
    kind,
    monId,
    season: career.player.season,
    departDay: career.player.day,
    returnDay: career.player.day + def.days,
  };
  const fatigue = explorationFatigueCost(career);
  const owned = career.owned.map((mon) =>
    mon.id === monId
      ? { ...mon, exploring: true, fatigue: Math.min(100, (mon.fatigue ?? 0) + fatigue) }
      : mon,
  );
  return withUpdatedAt({
    ...withExplorations(career, [...explorationsOf(career), state]),
    owned,
    updatedAt: new Date(now).toISOString(),
  });
}

export interface ExplorationReturn {
  monId: string;
  monName: string;
  kind: ExplorationKind;
  itemId: string;
  grade: ItemGrade;
  /** 확정 보상 경험사탕 */
  candyId: ExpCandyId;
  candyQty: number;
  /** 함께 가져온 포켓몬 알 */
  egg: boolean;
  /** 빠른 발걸음으로 귀환일 전에 돌아왔다 */
  early: boolean;
}

function pickGrade(rates: { normal: number; rare: number; unique: number }, rng: () => number): ItemGrade {
  const roll = rng();
  if (roll < rates.normal) return 'normal';
  if (roll < rates.normal + rates.rare) return 'rare';
  return 'unique';
}

/**
 * 날짜가 바뀐 뒤 호출. 진행 중인 탐험마다 귀환을 따진다 (동시에 여러 개, 2026-10-26). 돌아온 것이 없으면 null.
 * 빠른 발걸음(즉시 귀환): 아직 돌아올 날이 아닌 탐험마다 굴려 한 마리라도 당첨되면, 탐험 중인 포켓몬이 전부 함께 돌아온다 (2026-10-29 사용자).
 */
export function resolveExplorations(
  career: CareerSaveV1,
  grades: ItemGrades,
  byKey: Map<string, RosterEntry>,
  rng: () => number = Math.random,
  earlyChance = 0,
): { career: CareerSaveV1; results: ExplorationReturn[] } | null {
  let next = career;
  const results: ExplorationReturn[] = [];
  const { season, day } = career.player;
  const notDue = explorationsOf(career).filter((state) => season === state.season && day < state.returnDay);
  let allBack = false;
  if (earlyChance > 0) {
    for (const _ of notDue) {
      if (rng() < earlyChance) {
        allBack = true;
        break;
      }
    }
  }
  for (const state of explorationsOf(career)) {
    const returned = resolveExploration(next, grades, byKey, rng, 0, state, allBack);
    if (!returned) continue;
    next = returned.career;
    results.push(returned.result);
  }
  return results.length > 0 ? { career: next, results } : null;
}

/**
 * 탐험 하나의 귀환. 귀환일이면 보상을 가방에 넣고 그 탐험을 지운다.
 * 귀환일 전에도 earlyChance(빠른 발걸음) 판정에 성공하면 즉시 귀환한다.
 */
export function resolveExploration(
  career: CareerSaveV1,
  grades: ItemGrades,
  byKey: Map<string, RosterEntry>,
  rng: () => number = Math.random,
  /** 날짜가 바뀔 때마다 굴리는 즉시 귀환 확률 (0~1) */
  earlyChance = 0,
  /** 귀환을 따질 탐험 (없으면 첫 탐험) */
  target: ExplorationState | undefined = explorationsOf(career)[0],
  /** 다른 탐험의 즉시 귀환이 당첨돼 함께 돌아온다 (판정 없이 즉시 귀환, 2026-10-29) */
  forceEarly = false,
): { career: CareerSaveV1; result: ExplorationReturn } | null {
  const state = target;
  if (!state) return null;
  const sameSeason = career.player.season === state.season;
  if (!sameSeason && career.player.season < state.season) return null;
  let early = false;
  if (sameSeason && career.player.day < state.returnDay) {
    if (!forceEarly && (earlyChance <= 0 || rng() >= earlyChance)) return null;
    early = true;
  }
  const grade = pickGrade(explorationRates(career, state.kind), rng);
  let candidates = Object.entries(DATA.items)
    .filter(
      ([id, info]) =>
        id !== 'egg' &&
        // 목장 시설(울타리)은 탐험 보상이 아니다 (2026-10-26)
        info.kind !== 'facility' &&
        !isMonsterBallItem(id) &&
        !isExpCandy(id) &&
        (grades[id] ?? (info.kind === 'megaStone' ? 'unique' : 'normal')) === grade,
    )
    .map(([id]) => id);
  if (candidates.length === 0) candidates = Object.keys(DATA.items).filter((id) => id !== 'egg' && DATA.items[id]?.kind !== 'facility' && !isMonsterBallItem(id) && !isExpCandy(id));
  if (candidates.length === 0) return null;
  const itemId = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))];
  const gotEgg = rng() < explorationEggChance(career, state.kind);
  const mon = career.owned.find((entry) => entry.id === state.monId);
  const entry = mon ? byKey.get(mon.speciesKey) : undefined;
  const monName = mon?.nickname || entry?.ko || '포켓몬';
  let next: CareerSaveV1 = {
    ...withExplorations(
      career,
      explorationsOf(career).filter((entry) => entry.monId !== state.monId),
    ),
    owned: career.owned.map((entryMon) =>
      entryMon.id === state.monId ? { ...entryMon, exploring: false } : entryMon,
    ),
  };
  next = addInventory(next, itemId);
  const { candy } = explorationDef(state.kind);
  next = addInventory(next, candy.id, candy.qty);
  if (gotEgg) next = addInventory(next, 'egg');
  next = withUpdatedAt(next);
  return {
    career: next,
    result: { monId: state.monId, monName, kind: state.kind, itemId, grade, candyId: candy.id, candyQty: candy.qty, egg: gotEgg, early },
  };
}
