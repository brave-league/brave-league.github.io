// 사파리존 업그레이드 (2026-10-23, 자료/계획/업그레이드2.txt).
// 기본: 몬스터볼 3개, 모든 맵 포켓몬 5마리.
import type { CareerSaveV1, SafariUpgrades } from '../shared/types';
import { withUpdatedAt } from './career';
import type { SafariBall } from './safariCatch';

export type SafariUpgradeId = 'balls' | 'ballTier' | 'habitat' | 'friendly';
export interface SafariLevel { level: number; effect: string; price: number; }
export interface SafariCategory { id: SafariUpgradeId; ko: string; desc: string; levels: SafariLevel[]; }

export const SAFARI_UPGRADE_CATEGORIES: SafariCategory[] = [
  {
    id: 'balls', ko: '볼 증량', desc: '던질 수 있는 볼의 수가 증가합니다.',
    levels: [
      { level: 0, effect: '볼 3개', price: 0 },
      { level: 1, effect: '볼 개수 +1 (4개)', price: 5000 },
      { level: 2, effect: '볼 개수 +2 (5개)', price: 10000 },
      { level: 3, effect: '볼 개수 +3 (6개)', price: 15000 },
    ],
  },
  {
    id: 'ballTier', ko: '볼 업그레이드', desc: '볼 등급을 업그레이드합니다.',
    levels: [
      { level: 0, effect: '몬스터볼', price: 0 },
      { level: 1, effect: '슈퍼볼', price: 15000 },
      { level: 2, effect: '하이퍼볼', price: 30000 },
    ],
  },
  {
    id: 'habitat', ko: '서식지 개편', desc: '포켓몬의 출현 수를 늘립니다.',
    levels: [
      { level: 0, effect: '출현 5마리', price: 0 },
      { level: 1, effect: '출현 +1 (6마리)', price: 5000 },
      { level: 2, effect: '출현 +2 (7마리)', price: 10000 },
      { level: 3, effect: '출현 +3 (8마리)', price: 15000 },
    ],
  },
  {
    id: 'friendly', ko: '친화력 증가', desc: '포켓몬이 도망갈 확률을 낮춥니다.',
    levels: [
      { level: 0, effect: '도주 확률 기본', price: 0 },
      { level: 1, effect: '도주 확률 -5%', price: 5000 },
      { level: 2, effect: '도주 확률 -10%', price: 10000 },
      { level: 3, effect: '도주 확률 -15%', price: 15000 },
    ],
  },
];

export function safariUpgradesOf(career: CareerSaveV1): SafariUpgrades {
  return career.safariUpgrades ?? { balls: 0, ballTier: 0, habitat: 0, friendly: 0 };
}

export function safariLevel(career: CareerSaveV1, id: SafariUpgradeId): number {
  return Math.max(0, Math.min(id === 'ballTier' ? 2 : 3, safariUpgradesOf(career)[id] ?? 0));
}

export function safariNextLevel(career: CareerSaveV1, id: SafariUpgradeId): SafariLevel | null {
  const category = SAFARI_UPGRADE_CATEGORIES.find((item) => item.id === id)!;
  return category.levels[safariLevel(career, id) + 1] ?? null;
}

export function buySafariUpgrade(career: CareerSaveV1, id: SafariUpgradeId): CareerSaveV1 | null {
  const next = safariNextLevel(career, id);
  if (!next || career.player.money < next.price) return null;
  const safariUpgrades: SafariUpgrades = { ...safariUpgradesOf(career), [id]: next.level };
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - next.price },
    safariUpgrades,
  });
}

export const SAFARI_DEFAULT_BALLS = 3;
export const SAFARI_DEFAULT_MON_COUNT = 5;

export function safariBallCount(career: CareerSaveV1): number {
  return SAFARI_DEFAULT_BALLS + safariLevel(career, 'balls');
}

export function safariBallType(career: CareerSaveV1): SafariBall {
  const level = safariLevel(career, 'ballTier');
  return level >= 2 ? 'ultraball' : level >= 1 ? 'greatball' : 'pokeball';
}

export function safariSpawnCount(career: CareerSaveV1): number {
  return SAFARI_DEFAULT_MON_COUNT + safariLevel(career, 'habitat');
}

export function safariFleeReduction(career: CareerSaveV1): number {
  return safariLevel(career, 'friendly') * 5;
}
