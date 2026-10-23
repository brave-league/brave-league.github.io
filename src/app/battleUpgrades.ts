// 배틀 업그레이드 (2026-10-23, 자료/계획/업그레이드2.txt).
import type { BattleUpgrades, CareerSaveV1 } from '../shared/types';
import type { FreeBattleTierGroup } from './freeBattle';
import { withUpdatedAt } from './career';

export type BattleUpgradeId = 'intermediate' | 'advanced' | 'exp' | 'stamina';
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
  {
    id: 'stamina', ko: '체력 배분', desc: '배틀 후 쌓이는 피로도를 줄입니다.',
    levels: [
      { level: 0, effect: '피로도 +20', price: 0 },
      { level: 1, effect: '피로도 증가 -5 (15)', price: 10000 },
      { level: 2, effect: '피로도 증가 -10 (10)', price: 20000 },
      { level: 3, effect: '피로도 증가 -15 (5)', price: 30000 },
    ],
  },
];

export function battleUpgradesOf(career: CareerSaveV1): BattleUpgrades {
  return career.battleUpgrades ?? { intermediate: false, advanced: false, exp: 0, stamina: 0 };
}

export function battleLevel(career: CareerSaveV1, id: BattleUpgradeId): number {
  const value = battleUpgradesOf(career);
  if (id === 'intermediate') return value.intermediate ? 1 : 0;
  if (id === 'advanced') return value.advanced ? 1 : 0;
  return Math.max(0, Math.min(3, value[id]));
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
    stamina: id === 'stamina' ? next.level : value.stamina,
  };
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - next.price },
    battleUpgrades,
  });
}

export function battleGroupUnlocked(career: CareerSaveV1, group: FreeBattleTierGroup): boolean {
  if (group === 'beginner') return true;
  return group === 'intermediate' ? battleUpgradesOf(career).intermediate : battleUpgradesOf(career).advanced;
}

export function battleExpMultiplier(career: CareerSaveV1): number {
  return 1 + battleLevel(career, 'exp') * 0.1;
}

/** 기본 20에서 체력 배분 레벨*5를 뺀다 (최소 5) */
export function battleFatigueCost(career: CareerSaveV1): number {
  return Math.max(5, 20 - battleLevel(career, 'stamina') * 5);
}
