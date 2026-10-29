// 탐험 업그레이드 (2026-10-24, 사용자 지시).
// - 탐사 장치 강화: 레어 이상 아이템 확률 +5/10/15%p (레어 4 : 유니크 1)
// - 빠른 발걸음: 날짜가 바뀔 때마다 즉시 귀환할 확률 +10/20/30%
// - 동료 모집 (2026-10-26, 수분 보충 자리): 동시에 탐험 보낼 수 있는 포켓몬 수 +1/+2 (10,000 / 20,000G)
//   예전 수분 보충은 없앴다 — 산 세이브는 쓴 돈을 한 번 돌려준다 (refundWaterUpgrade). 탐험 피로도는 늘 +20.
// - 냄새 탐지: 알 발견 확률 +10/20/30%p (2026-10-29 사용자: 3/6/9 → 10/20/30)
import type { CareerSaveV1, ExplorationUpgrades } from '../shared/types';
import { withUpdatedAt } from './career';

export type ExplorationUpgradeId = 'device' | 'quick' | 'party' | 'smell';

export interface ExplorationUpgradeLevel {
  level: number;
  effect: string;
  price: number;
}

export interface ExplorationUpgradeCategory {
  id: ExplorationUpgradeId;
  ko: string;
  desc: string;
  levels: ExplorationUpgradeLevel[];
}

export const EXPLORATION_UPGRADE_CATEGORIES: ExplorationUpgradeCategory[] = [
  {
    id: 'device',
    ko: '탐사 장치 강화',
    desc: '좋은 아이템을 가져 올 확률을 늘립니다.',
    levels: [
      { level: 0, effect: '기본값', price: 0 },
      { level: 1, effect: '레어 +4% · 유니크 +1%', price: 10000 },
      { level: 2, effect: '레어 +8% · 유니크 +2%', price: 20000 },
      { level: 3, effect: '레어 +12% · 유니크 +3%', price: 30000 },
    ],
  },
  {
    id: 'quick',
    ko: '빠른 발걸음',
    desc: '포켓몬이 즉시 귀환할 확률을 늘립니다. 한 마리라도 즉시 귀환하면 탐험 중인 포켓몬이 모두 함께 돌아옵니다.',
    levels: [
      { level: 0, effect: '기본값', price: 0 },
      { level: 1, effect: '즉시 귀환 확률 +10%', price: 5000 },
      { level: 2, effect: '즉시 귀환 확률 +20%', price: 10000 },
      { level: 3, effect: '즉시 귀환 확률 +30%', price: 15000 },
    ],
  },
  {
    id: 'party',
    ko: '동료 모집',
    desc: '탐험에 보낼 수 있는 포켓몬의 수를 늘립니다.',
    levels: [
      { level: 0, effect: '기본값', price: 0 },
      { level: 1, effect: '탐험 가능 포켓몬 수 +1', price: 10000 },
      { level: 2, effect: '탐험 가능 포켓몬 수 +2', price: 20000 },
    ],
  },
  {
    id: 'smell',
    ko: '냄새 탐지',
    desc: '포켓몬 알을 가져올 확률을 높입니다.',
    levels: [
      { level: 0, effect: '기본값', price: 0 },
      { level: 1, effect: '알 발견 확률 +10%', price: 5000 },
      { level: 2, effect: '알 발견 확률 +20%', price: 10000 },
      { level: 3, effect: '알 발견 확률 +30%', price: 15000 },
    ],
  },
];

export function explorationUpgradesOf(career: CareerSaveV1): ExplorationUpgrades {
  return career.explorationUpgrades ?? { device: 0, quick: 0, water: 0, smell: 0, party: 0 };
}

export function explorationLevel(career: CareerSaveV1, id: ExplorationUpgradeId): number {
  const max = (EXPLORATION_UPGRADE_CATEGORIES.find((item) => item.id === id)?.levels.length ?? 4) - 1;
  return Math.max(0, Math.min(max, explorationUpgradesOf(career)[id] ?? 0));
}

/** 동시에 탐험 보낼 수 있는 포켓몬 수 (1 + 동료 모집 레벨) */
export function explorationCapacity(career: CareerSaveV1): number {
  return 1 + explorationLevel(career, 'party');
}

/** 예전 수분 보충 단계별 값 (돌려줄 때만 쓴다) */
const WATER_PRICES = [5000, 10000, 15000];

/**
 * 없앤 수분 보충을 산 세이브: 산 단계만큼 돈을 한 번 돌려주고 0 으로 둔다 (2026-10-26).
 * 돌려준 돈이 없으면 career 그대로.
 */
export function refundWaterUpgrade(career: CareerSaveV1): { career: CareerSaveV1; refund: number } {
  const level = Math.max(0, Math.min(3, Math.floor(career.explorationUpgrades?.water ?? 0)));
  if (level <= 0) return { career, refund: 0 };
  const refund = WATER_PRICES.slice(0, level).reduce((sum, price) => sum + price, 0);
  return {
    career: withUpdatedAt({
      ...career,
      player: { ...career.player, money: career.player.money + refund },
      explorationUpgrades: { ...explorationUpgradesOf(career), water: 0 },
    }),
    refund,
  };
}

export function explorationNextLevel(
  career: CareerSaveV1,
  id: ExplorationUpgradeId,
): ExplorationUpgradeLevel | null {
  const category = EXPLORATION_UPGRADE_CATEGORIES.find((item) => item.id === id)!;
  return category.levels[explorationLevel(career, id) + 1] ?? null;
}

export function buyExplorationUpgrade(career: CareerSaveV1, id: ExplorationUpgradeId): CareerSaveV1 | null {
  const next = explorationNextLevel(career, id);
  if (!next || career.player.money < next.price) return null;
  const explorationUpgrades: ExplorationUpgrades = {
    ...explorationUpgradesOf(career),
    [id]: next.level,
  };
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - next.price },
    explorationUpgrades,
  });
}

/**
 * 탐사 장치 보너스: 합계 +5/10/15%p를 레어 4 : 유니크 1로 나눈다.
 * (레어 +4/8/12%p, 유니크 +1/2/3%p)
 */
export function explorationRateBonus(career: CareerSaveV1): { rare: number; unique: number } {
  const level = explorationLevel(career, 'device');
  return { rare: level * 0.04, unique: level * 0.01 };
}

/** 날짜가 바뀔 때마다 굴리는 즉시 귀환 확률 (0 / 0.10 / 0.20 / 0.30) */
export function explorationEarlyReturnChance(career: CareerSaveV1): number {
  return explorationLevel(career, 'quick') * 0.1;
}

/** 냄새 탐지로 더해지는 알 발견 확률 (0 / 0.1 / 0.2 / 0.3) */
export function explorationEggBonus(career: CareerSaveV1): number {
  return explorationLevel(career, 'smell') * 0.1;
}

/** 탐험 피로도 증가량 (수분 보충을 없애 늘 20, 2026-10-26) */
export function explorationFatigueCost(_career: CareerSaveV1): number {
  return 20;
}
