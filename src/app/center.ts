// 포켓몬센터 (2026-10-23, 자료/계획/포켓몬센터.txt).
// - 회복: 무료, 턴 없음. 피로도 80 + 시설 개선 보너스.
// - 입원: 무료, 턴 없음. 부상을 치료하고 3턴 동안 행동 불가(간호순 LV.4는 2턴).
// - 입원 중 매 턴 간호순 확률로 즉시 퇴원 판정.
import type { CareerSaveV1, CenterUpgrades, OwnedPokemon } from '../shared/types';
import { withUpdatedAt } from './career';

export type CenterUpgradeId = 'facility' | 'nurse';

export interface CenterLevel {
  level: number;
  effect: string;
  price: number;
}

export interface CenterCategory {
  id: CenterUpgradeId;
  ko: string;
  desc: string;
  levels: CenterLevel[];
}

export const CENTER_CATEGORIES: CenterCategory[] = [
  {
    id: 'facility',
    ko: '시설 개선',
    desc: '피로도 회복수치를 높입니다.',
    levels: [
      { level: 0, effect: '기본 회복 50', price: 0 },
      { level: 1, effect: '회복수치 +5 (55)', price: 5000 },
      { level: 2, effect: '회복수치 +10 (60)', price: 10000 },
      { level: 3, effect: '회복수치 +15 (65)', price: 15000 },
    ],
  },
  {
    id: 'nurse',
    ko: '간호순 영입',
    desc: '입원 기간이 단축될 확률을 높입니다.',
    levels: [
      { level: 0, effect: '즉시 퇴원 0%', price: 0 },
      { level: 1, effect: '즉시 퇴원 +10%', price: 5000 },
      { level: 2, effect: '즉시 퇴원 +20%', price: 10000 },
      { level: 3, effect: '즉시 퇴원 +30%', price: 20000 },
      { level: 4, effect: '즉시 퇴원 +35% · 입원 -1턴', price: 30000 },
    ],
  },
];

export function centerUpgradesOf(career: CareerSaveV1): CenterUpgrades {
  return career.center ?? { facility: 0, nurse: 0 };
}

export function centerLevel(career: CareerSaveV1, id: CenterUpgradeId): number {
  const max = id === 'facility' ? 3 : 4;
  return Math.max(0, Math.min(max, centerUpgradesOf(career)[id] ?? 0));
}

export function centerNextLevel(career: CareerSaveV1, id: CenterUpgradeId): CenterLevel | null {
  const category = CENTER_CATEGORIES.find((item) => item.id === id)!;
  return category.levels[centerLevel(career, id) + 1] ?? null;
}

export function buyCenterUpgrade(career: CareerSaveV1, id: CenterUpgradeId): CareerSaveV1 | null {
  const next = centerNextLevel(career, id);
  if (!next || career.player.money < next.price) return null;
  const center: CenterUpgrades = { ...centerUpgradesOf(career), [id]: next.level };
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - next.price },
    center,
  });
}

export function centerHealAmount(career: CareerSaveV1): number {
  return 50 + centerLevel(career, 'facility') * 5;
}

/** 간호순 즉시 퇴원 확률 (0 / 10 / 20 / 30 / 35%) */
export function nurseDischargeChance(career: CareerSaveV1): number {
  return [0, 0.1, 0.2, 0.3, 0.35][centerLevel(career, 'nurse')] ?? 0;
}

/** 입원 기본 3턴, 간호순 LV.4면 2턴 */
export function hospitalTurnsFor(career: CareerSaveV1): number {
  return centerLevel(career, 'nurse') >= 4 ? 2 : 3;
}

export function healAtCenter(career: CareerSaveV1, monId: string): CareerSaveV1 | null {
  return healAtCenterMany(career, [monId]);
}

/** 회복은 한 번에 최대 3마리까지. 선택한 포켓몬 각각의 피로도를 회복량만큼 줄인다. */
export function healAtCenterMany(career: CareerSaveV1, monIds: readonly string[]): CareerSaveV1 | null {
  const ids = new Set(monIds);
  if (ids.size === 0) return null;
  const amount = centerHealAmount(career);
  let changed = false;
  const owned = career.owned.map((item) => {
    if (!ids.has(item.id) || item.fatigue <= 0) return item;
    changed = true;
    return { ...item, fatigue: Math.max(0, Math.min(100, item.fatigue - amount)) };
  });
  return changed ? withUpdatedAt({ ...career, owned }) : null;
}

export function hospitalizeAtCenter(career: CareerSaveV1, monId: string): CareerSaveV1 | null {
  const mon = career.owned.find((item) => item.id === monId);
  if (!mon) return null;
  const turns = hospitalTurnsFor(career);
  return withUpdatedAt({
    ...career,
    owned: career.owned.map((item) =>
      // 2026-10-26 사용자 지시: 부상은 입원하자마자가 아니라 퇴원할 때 사라진다 (tickHospital)
      item.id === monId ? { ...item, hospitalTurns: turns } : item,
    ),
  });
}

export function isHospitalized(mon: OwnedPokemon): boolean {
  return (mon.hospitalTurns ?? 0) > 0;
}

/**
 * 한 턴이 지날 때마다 입원 포켓몬의 조기 퇴원을 굴리고 남은 턴을 줄인다.
 * 남은 턴이 2턴 이상일 때 성공해야 '조기' 퇴원이며, 그 포켓몬 id를 팝업 대기열에 남긴다.
 */
export function tickHospital(career: CareerSaveV1, rng: () => number = Math.random): CareerSaveV1 {
  const chance = nurseDischargeChance(career);
  let changed = false;
  const early: string[] = [];
  const normal: string[] = [];
  const owned = career.owned.map((mon) => {
    const turns = Math.max(0, Math.floor(mon.hospitalTurns ?? 0));
    if (turns <= 0) return mon;
    changed = true;
    if (chance > 0 && rng() < chance) {
      if (turns > 1) early.push(mon.id);
      else normal.push(mon.id);
      return { ...mon, hospitalTurns: 0, injuries: [] };
    }
    if (turns === 1) {
      normal.push(mon.id);
      return { ...mon, hospitalTurns: 0, injuries: [] };
    }
    return { ...mon, hospitalTurns: turns - 1 };
  });
  if (!changed) return career;
  const next: CareerSaveV1 = { ...career, owned };
  if (early.length > 0) {
    next.pendingEarlyDischarges = [...new Set([...(career.pendingEarlyDischarges ?? []), ...early])];
  }
  if (normal.length > 0) {
    next.pendingNormalDischarges = [...new Set([...(career.pendingNormalDischarges ?? []), ...normal])];
  }
  return next;
}
