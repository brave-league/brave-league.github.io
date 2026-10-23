// 아르바이트 업그레이드 (2026-10-23, 자료/계획/업그레이드2.txt).
// - 경력: 기본 시급 +10/20/30%
// - 기술: 성공률 +5/10/15%
// - 노하우: 아르바이트 피로도 증가 -5/-10/-15
import type { CareerSaveV1, PartTimeUpgrades } from '../shared/types';
import type { RosterEntry } from '../assets/roster';
import { withUpdatedAt } from './career';
import { isPreferred, type PartTimeJob } from './partTime';

export type PartTimeUpgradeId = 'career' | 'skill' | 'knowhow';
export interface PartTimeLevel { level: number; effect: string; price: number; }
export interface PartTimeCategory { id: PartTimeUpgradeId; ko: string; desc: string; levels: PartTimeLevel[]; }

export const PART_TIME_UPGRADE_CATEGORIES: PartTimeCategory[] = [
  {
    id: 'career', ko: '경력 쌓기', desc: '시급이 증가합니다.',
    levels: [
      { level: 0, effect: '기본 시급', price: 0 },
      { level: 1, effect: '기본 시급 +10%', price: 5000 },
      { level: 2, effect: '기본 시급 +20%', price: 10000 },
      { level: 3, effect: '기본 시급 +30%', price: 15000 },
    ],
  },
  {
    id: 'skill', ko: '기술 연마', desc: '아르바이트의 성공률이 올라갑니다.',
    levels: [
      { level: 0, effect: '기본 성공률', price: 0 },
      { level: 1, effect: '성공률 +5%', price: 5000 },
      { level: 2, effect: '성공률 +10%', price: 10000 },
      { level: 3, effect: '성공률 +15%', price: 15000 },
    ],
  },
  {
    id: 'knowhow', ko: '노하우 증진', desc: '아르바이트로 쌓이는 피로도가 감소합니다.',
    levels: [
      { level: 0, effect: '피로도 +20', price: 0 },
      { level: 1, effect: '피로도 증가 -5 (15)', price: 10000 },
      { level: 2, effect: '피로도 증가 -10 (10)', price: 20000 },
      { level: 3, effect: '피로도 증가 -15 (5)', price: 30000 },
    ],
  },
];

export function partTimeUpgradesOf(career: CareerSaveV1): PartTimeUpgrades {
  return career.partTimeUpgrades ?? { career: 0, skill: 0, knowhow: 0 };
}

export function partTimeLevel(career: CareerSaveV1, id: PartTimeUpgradeId): number {
  return Math.max(0, Math.min(3, partTimeUpgradesOf(career)[id] ?? 0));
}

export function partTimeNextLevel(career: CareerSaveV1, id: PartTimeUpgradeId): PartTimeLevel | null {
  const category = PART_TIME_UPGRADE_CATEGORIES.find((item) => item.id === id)!;
  return category.levels[partTimeLevel(career, id) + 1] ?? null;
}

export function buyPartTimeUpgrade(career: CareerSaveV1, id: PartTimeUpgradeId): CareerSaveV1 | null {
  const next = partTimeNextLevel(career, id);
  if (!next || career.player.money < next.price) return null;
  const partTimeUpgrades: PartTimeUpgrades = { ...partTimeUpgradesOf(career), [id]: next.level };
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - next.price },
    partTimeUpgrades,
  });
}

/** 기본 시급에 더하는 비율: 타입 우대 20% + 경력 10/20/30% (사용자 결정: 합산) */
export function partTimeWageBonus(career: CareerSaveV1, entry: RosterEntry, job: PartTimeJob): number {
  return (isPreferred(entry, job) ? 0.2 : 0) + partTimeLevel(career, 'career') * 0.1;
}

export function partTimeWageMultiplier(career: CareerSaveV1, entry: RosterEntry, job: PartTimeJob): number {
  return 1 + partTimeWageBonus(career, entry, job);
}

export function partTimeSkillBonus(career: CareerSaveV1): number {
  return partTimeLevel(career, 'skill') * 0.05;
}

/** 아르바이트 기본 피로도 20에서 노하우 레벨*5를 뺀다 (최소 5) */
export function partTimeFatigueCost(career: CareerSaveV1): number {
  return Math.max(5, 20 - partTimeLevel(career, 'knowhow') * 5);
}
