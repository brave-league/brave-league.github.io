// 배틀 업그레이드 (2026-10-23, 자료/계획/업그레이드2.txt).
import type { BattleUpgrades, CareerSaveV1 } from '../shared/types';
import type { FreeBattleTierGroup } from './freeBattle';
import { withUpdatedAt } from './career';
import { rankOf } from './ranks';

export type BattleUpgradeId = 'intermediate' | 'advanced' | 'exp';
export interface BattleLevel { level: number; effect: string; price: number; }
export interface BattleCategory { id: BattleUpgradeId; ko: string; desc: string; levels: BattleLevel[]; }

export const BATTLE_UPGRADE_CATEGORIES: BattleCategory[] = [
  {
    id: 'intermediate', ko: '중급 배틀 해금', desc: '중급 프리배틀을 열어 줍니다.',
    levels: [
      { level: 0, effect: '잠김', price: 0 },
      { level: 1, effect: '중급 배틀 해금', price: 10000 },
    ],
  },
  {
    id: 'advanced', ko: '고급 배틀 해금', desc: '고급 프리배틀을 열어 줍니다.',
    levels: [
      { level: 0, effect: '잠김', price: 0 },
      { level: 1, effect: '고급 배틀 해금', price: 20000 },
    ],
  },
  {
    id: 'exp', ko: '효율적인 싸움', desc: '배틀 획득 경험치를 늘립니다.',
    levels: [
      { level: 0, effect: '기본 경험치', price: 0 },
      { level: 1, effect: '경험치 +10%', price: 10000 },
      { level: 2, effect: '경험치 +20%', price: 20000 },
      { level: 3, effect: '경험치 +30%', price: 30000 },
    ],
  },
];

export function battleUpgradesOf(career: CareerSaveV1): BattleUpgrades {
  return career.battleUpgrades ?? { intermediate: false, advanced: false, exp: 0 };
}

export function battleLevel(career: CareerSaveV1, id: BattleUpgradeId): number {
  const value = battleUpgradesOf(career);
  if (id === 'intermediate') return value.intermediate ? 1 : 0;
  if (id === 'advanced') return value.advanced ? 1 : 0;
  return Math.max(0, Math.min(3, value.exp));
}

export function battleNextLevel(career: CareerSaveV1, id: BattleUpgradeId): BattleLevel | null {
  const category = BATTLE_UPGRADE_CATEGORIES.find((item) => item.id === id)!;
  return category.levels[battleLevel(career, id) + 1] ?? null;
}

export function buyBattleUpgrade(career: CareerSaveV1, id: BattleUpgradeId): CareerSaveV1 | null {
  const next = battleNextLevel(career, id);
  if (!next || career.player.money < next.price) return null;
  const value = battleUpgradesOf(career);
  const battleUpgrades: BattleUpgrades = {
    ...value,
    intermediate: id === 'intermediate' ? true : value.intermediate,
    advanced: id === 'advanced' ? true : value.advanced,
    exp: id === 'exp' ? next.level : value.exp,
  };
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - next.price },
    battleUpgrades,
  });
}

export function battleGroupUnlocked(career: CareerSaveV1, group: FreeBattleTierGroup): boolean {
  if (group === 'beginner') return true;
  const rank = rankOf(career.player.rank);
  const order = ['주니어', '슈퍼', '하이퍼', '마스터', '브레이브', '챔피언'];
  const index = Math.max(0, order.indexOf(rank));
  // 슈퍼 승급은 중급, 하이퍼 승급은 고급을 해금한다 (구매 업그레이드도 유지).
  if (group === 'intermediate') return battleUpgradesOf(career).intermediate || index >= 1;
  return battleUpgradesOf(career).advanced || index >= 2;
}

export function battleExpMultiplier(career: CareerSaveV1): number {
  return 1 + battleLevel(career, 'exp') * 0.1;
}

/** 배틀 1회 피로도 +10 (체력 배분 항목 삭제, 2026-10-24) */
export function battleFatigueCost(_career: CareerSaveV1): number {
  return 10;
}
