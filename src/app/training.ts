// 훈련 규칙 (2026-10-20, 사용자 결정): 샌드백을 치는 연출 뒤 결과에 따라 노력치를 받고, 플레이어가 여섯 능력치에 나눠 넣는다.
// - 결과: 대성공 20% → 30 / 성공 60% → 10 / 실패 20% → 5
// - 한도: 능력치당 252 · 합계 510 (원작). 받은 점수는 다 나눠야 하고, 한도 때문에 더 넣을 곳이 없으면 남은 점수는 사라진다.
// - 턴: 결과 창을 닫을 때 main.ts 가 advanceTime 으로 한 번 넘긴다 (훈련 시작 전에 그만두면 턴 없음).
// - 파워 시리즈 (2026-10-27 사용자 지시): 지닌 채 훈련하면 결과(실패 포함)와 상관없이 해당 능력치 노력치 +8.
//   나눠 넣는 점수와 별도로 먼저 들어가고, 한도(252/510)를 넘는 몫은 버린다.
// 화면은 src/ui/trainingScreen.ts.
import type { RosterEntry } from '../assets/roster';
import { STAT_KEYS, type StatBlock, type StatKey } from '../game/build';
import type { CareerSaveV1, OwnedPokemon, StatSpread } from '../shared/types';
import { normalizeOwned, ownedStats, withUpdatedAt } from './career';

export const EV_STAT_MAX = 252;
export const EV_TOTAL_MAX = 510;

export type TrainingGrade = 'great' | 'good' | 'fail';

export interface TrainingRoll {
  grade: TrainingGrade;
  /** 받은 노력치 */
  points: number;
}

export const TRAINING_GRADES: Record<TrainingGrade, { label: string; points: number; chance: number }> = {
  great: { label: '대성공!', points: 30, chance: 0.2 },
  good: { label: '성공!', points: 10, chance: 0.6 },
  fail: { label: '실패...', points: 5, chance: 0.2 },
};

/** 결과를 뽑는다: rng() < 0.2 대성공, < 0.8 성공, 나머지 실패 */
export const WEATHER_SUCCESS_PENALTY = 0.15;
export const WEATHER_BONUS_MULTIPLIER = 2;

/**
 * 결과를 굴린다: rng() < 0.2 대성공, < 0.8 성공, 나머지 실패.
 * successPenalty 는 성공(GOOD) 확률에서 빼고, successBonus(안전 교육)는 더한다. 대성공 확률은 유지한다.
 */
export function rollTraining(
  rng: () => number = Math.random,
  successPenalty = 0,
  successBonus = 0,
): TrainingRoll {
  const r = rng();
  const goodChance = Math.max(
    0,
    Math.min(
      1 - TRAINING_GRADES.great.chance,
      TRAINING_GRADES.good.chance - Math.max(0, successPenalty) + Math.max(0, successBonus),
    ),
  );
  const grade: TrainingGrade = r < TRAINING_GRADES.great.chance ? 'great' : r < TRAINING_GRADES.great.chance + goodChance ? 'good' : 'fail';
  return { grade, points: TRAINING_GRADES[grade].points };
}

/** 파워 시리즈 → 노력치가 오르는 능력치 */
export const POWER_ITEM_STAT: Record<string, StatKey> = {
  powerweight: 'hp',
  powerbracer: 'atk',
  powerbelt: 'def',
  powerlens: 'spa',
  powerband: 'spd',
  poweranklet: 'spe',
};
export const POWER_ITEM_BONUS = 8;

/** 지닌 파워 시리즈로 이번 훈련에 자동으로 붙는 노력치 (한도로 자른 값, 없으면 null) */
export function powerBonus(mon: OwnedPokemon): { item: string; stat: StatKey; points: number } | null {
  const item = mon.item ?? '';
  const stat = POWER_ITEM_STAT[item];
  if (!stat) return null;
  const evs = evsOf(mon);
  const points = Math.max(0, Math.min(POWER_ITEM_BONUS, EV_STAT_MAX - (evs[stat] ?? 0), EV_TOTAL_MAX - evTotal(evs)));
  return { item, stat, points };
}

/** 파워 시리즈 몫을 먼저 더한 노력치 (나눠 넣기는 이 값 위에서 한도를 잰다) */
export function evsWithPower(mon: OwnedPokemon): StatSpread {
  const evs = { ...evsOf(mon) };
  const bonus = powerBonus(mon);
  if (bonus) evs[bonus.stat] += bonus.points;
  return evs;
}

/** 이번에 나눠 넣을 노력치 (능력치별) */
export type EvPlan = Record<StatKey, number>;

export function emptyPlan(): EvPlan {
  return { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
}

export function evsOf(mon: OwnedPokemon): StatSpread {
  return mon.evs ?? { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
}

export function evTotal(evs: StatSpread | EvPlan): number {
  return STAT_KEYS.reduce((sum, key) => sum + (evs[key] ?? 0), 0);
}

/** 지금 노력치 + 계획에서 이 능력치에 더 넣을 수 있는 최대값 (능력치 한도·합계 한도 중 작은 쪽) */
export function roomFor(evs: StatSpread, plan: EvPlan, stat: StatKey): number {
  const statRoom = EV_STAT_MAX - (evs[stat] ?? 0) - plan[stat];
  const totalRoom = EV_TOTAL_MAX - evTotal(evs) - evTotal(plan);
  return Math.max(0, Math.min(statRoom, totalRoom));
}

/** 이번에 받은 점수 중 아직 나누지 않은 것 */
export function pointsLeft(points: number, plan: EvPlan): number {
  return Math.max(0, points - evTotal(plan));
}

/** 이 능력치에 n 만큼 더할 수 있는지 (남은 점수·한도 안) */
export function canAdd(evs: StatSpread, plan: EvPlan, points: number, stat: StatKey, n: number): boolean {
  return n > 0 && n <= pointsLeft(points, plan) && n <= roomFor(evs, plan, stat);
}

/** 남은 점수를 더 넣을 곳이 하나도 없는지 (한도에 막힘) */
export function blockedByCap(evs: StatSpread, plan: EvPlan): boolean {
  return STAT_KEYS.every((key) => roomFor(evs, plan, key) <= 0);
}

/** [완료]를 누를 수 있는지: 다 나눴거나, 남았지만 한도 때문에 넣을 곳이 없다 */
export function canFinish(evs: StatSpread, plan: EvPlan, points: number): boolean {
  return pointsLeft(points, plan) === 0 || blockedByCap(evs, plan);
}

/**
 * 노력치 재분배 (2026-10-30 사용자, 포켓몬 목록): 가진 노력치를 빼거나 초기화해 다른 능력치로 옮긴다.
 * 합계는 지금보다 늘 수 없고(옮기기만), 능력치당 한도는 그대로. 턴·돈은 쓰지 않는다. 최대 HP 가 바뀌면 지금 HP 도 그만큼.
 */
export function redistributeEvs(career: CareerSaveV1, monId: string, evs: StatSpread, entry: RosterEntry): CareerSaveV1 | null {
  const raw = career.owned.find((mon) => mon.id === monId);
  if (!raw) return null;
  const before = normalizeOwned(raw, entry);
  const next = { ...evsOf(before) };
  for (const key of STAT_KEYS) {
    const value = Math.floor(evs[key] ?? 0);
    if (!Number.isFinite(value) || value < 0 || value > EV_STAT_MAX) return null;
    next[key] = value;
  }
  if (evTotal(next) > evTotal(evsOf(before))) return null;
  const statsBefore = ownedStats(entry, before);
  const after: OwnedPokemon = { ...before, evs: next };
  const statsAfter = ownedStats(entry, after);
  after.hp = Math.max(0, Math.min(statsAfter.hp, before.hp + (statsAfter.hp - statsBefore.hp)));
  return withUpdatedAt({ ...career, owned: career.owned.map((mon) => (mon.id === monId ? after : mon)) });
}

export interface TrainingOutcome {
  career: CareerSaveV1;
  mon: OwnedPokemon;
  evsBefore: StatSpread;
  evsAfter: StatSpread;
  statsBefore: StatBlock;
  statsAfter: StatBlock;
}

/**
 * 계획대로 노력치를 더한 세이브를 만든다 (한도로 한 번 더 자른다). 최대 HP 가 늘면 지금 HP 도 그만큼 늘린다.
 * 턴은 넘기지 않는다 (결과 창을 닫을 때 main.ts).
 */
export function applyTraining(career: CareerSaveV1, monId: string, plan: EvPlan, entry: RosterEntry): TrainingOutcome | null {
  const raw = career.owned.find((mon) => mon.id === monId);
  if (!raw) return null;
  const before = normalizeOwned(raw, entry);
  const evsBefore = { ...evsOf(before) };
  const evsAfter = evsWithPower(before);
  let total = evTotal(evsBefore);
  for (const key of STAT_KEYS) {
    const add = Math.max(0, Math.min(Math.floor(plan[key] ?? 0), EV_STAT_MAX - evsAfter[key], EV_TOTAL_MAX - total));
    evsAfter[key] += add;
    total += add;
  }
  const statsBefore = ownedStats(entry, before);
  const after: OwnedPokemon = { ...before, evs: evsAfter };
  const statsAfter = ownedStats(entry, after);
  after.hp = Math.max(0, Math.min(statsAfter.hp, before.hp + (statsAfter.hp - statsBefore.hp)));
  const next = withUpdatedAt({
    ...career,
    owned: career.owned.map((mon) => (mon.id === monId ? after : mon)),
  });
  return { career: next, mon: after, evsBefore, evsAfter, statsBefore, statsAfter };
}
