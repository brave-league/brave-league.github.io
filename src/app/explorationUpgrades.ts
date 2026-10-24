// 탐험 업그레이드 (2026-10-24, 사용자 지시).
// - 탐사 장치 강화: 레어 이상 아이템 확률 +5/10/15%p (레어 4 : 유니크 1)
// - 빠른 발걸음: 날짜가 바뀔 때마다 즉시 귀환할 확률 +10/20/30%
// - 수분 보충: 탐험 피로도 증가 -5/-10/-15
// - 냄새 탐지: 알 발견 확률 +3/6/9%p
import type { CareerSaveV1, ExplorationUpgrades } from '../shared/types';
import { withUpdatedAt } from './career';

export type ExplorationUpgradeId = 'device' | 'quick' | 'water' | 'smell';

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
    desc: '포켓몬이 즉시 귀환할 확률을 늘립니다.',
    levels: [
      { level: 0, effect: '기본값', price: 0 },
      { level: 1, effect: '즉시 귀환 확률 +10%', price: 5000 },
      { level: 2, effect: '즉시 귀환 확률 +20%', price: 10000 },
      { level: 3, effect: '즉시 귀환 확률 +30%', price: 15000 },
    ],
  },
  {
    id: 'water',
    ko: '수분 보충',
    desc: '탐험 후 쌓이는 피로도를 줄입니다.',
    levels: [
      { level: 0, effect: '피로도 +20', price: 0 },
      { level: 1, effect: '피로도 증가 -5 (15)', price: 5000 },
      { level: 2, effect: '피로도 증가 -10 (10)', price: 10000 },
      { level: 3, effect: '피로도 증가 -15 (5)', price: 15000 },
    ],
  },
  {
    id: 'smell',
    ko: '냄새 탐지',
    desc: '포켓몬 알을 가져올 확률을 높입니다.',
    levels: [
      { level: 0, effect: '기본값', price: 0 },
      { level: 1, effect: '알 발견 확률 +3%', price: 5000 },
      { level: 2, effect: '알 발견 확률 +6%', price: 10000 },
      { level: 3, effect: '알 발견 확률 +9%', price: 15000 },
    ],
  },
];

export function explorationUpgradesOf(career: CareerSaveV1): ExplorationUpgrades {
  return career.explorationUpgrades ?? { device: 0, quick: 0, water: 0, smell: 0 };
}

export function explorationLevel(career: CareerSaveV1, id: ExplorationUpgradeId): number {
  return Math.max(0, Math.min(3, explorationUpgradesOf(career)[id] ?? 0));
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

/** 냄새 탐지로 더해지는 알 발견 확률 (0 / 0.03 / 0.06 / 0.09) */
export function explorationEggBonus(career: CareerSaveV1): number {
  return explorationLevel(career, 'smell') * 0.03;
}

/** 탐험 피로도 증가량 (20 / 15 / 10 / 5) */
export function explorationFatigueCost(career: CareerSaveV1): number {
  return Math.max(0, 20 - explorationLevel(career, 'water') * 5);
}
