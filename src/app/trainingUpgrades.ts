// 훈련장 업그레이드 (2026-10-23, 자료/계획/업그레이드 계획.txt + 사용자 선택).
// - 훈련 팝업의 [업그레이드]에서 기구 추가·안전 교육·시설 확장을 산다. 구매 즉시 저장한다.
// - 기구: 성공(대성공/성공) 시 노력치 +5/10/15/20. 날씨 2배와는 (기본+기구)×날씨.
// - 안전: 훈련 성공(GOOD) 확률 +5/10/15%p. 날씨 -15%p와 상쇄된다.
// - 확장: 한 번에 훈련하는 포켓몬 1 → 2 → 3마리. 각자 결과를 받는다.
import type { CareerSaveV1, TrainingUpgrades } from '../shared/types';
import { withUpdatedAt } from './career';

export type TrainingUpgradeId = 'gear' | 'safety' | 'space';

export interface TrainingUpgradeLevel {
  level: number;
  /** 화면에 보여 주는 효과 (LV.0은 기본값) */
  effect: string;
  /** 이 단계에 오르는 가격 (LV.0은 0) */
  price: number;
}

export interface TrainingUpgradeDef {
  id: TrainingUpgradeId;
  ko: string;
  desc: string;
  levels: TrainingUpgradeLevel[];
}

export const TRAINING_UPGRADE_DEFS: TrainingUpgradeDef[] = [
  {
    id: 'gear',
    ko: '기구 추가',
    desc: '훈련의 효율이 증가합니다.',
    levels: [
      { level: 0, effect: '기본값', price: 0 },
      { level: 1, effect: '성공 시 노력치 +5', price: 5000 },
      { level: 2, effect: '성공 시 노력치 +10', price: 10000 },
      { level: 3, effect: '성공 시 노력치 +15', price: 15000 },
      { level: 4, effect: '성공 시 노력치 +20', price: 20000 },
    ],
  },
  {
    id: 'safety',
    ko: '안전 교육',
    desc: '훈련의 성공률이 올라갑니다.',
    levels: [
      { level: 0, effect: '기본값', price: 0 },
      { level: 1, effect: '훈련 성공률 +5%', price: 5000 },
      { level: 2, effect: '훈련 성공률 +10%', price: 10000 },
      { level: 3, effect: '훈련 성공률 +15%', price: 15000 },
    ],
  },
  {
    id: 'space',
    ko: '시설 확장',
    desc: '동시에 훈련 가능한 포켓몬의 수가 증가합니다.',
    levels: [
      { level: 0, effect: '훈련 가능 포켓몬 1마리', price: 0 },
      { level: 1, effect: '훈련 가능 포켓몬 2마리', price: 10000 },
      { level: 2, effect: '훈련 가능 포켓몬 3마리', price: 20000 },
    ],
  },
];

export function trainingUpgradesOf(career: CareerSaveV1): TrainingUpgrades {
  return career.training ?? { gear: 0, safety: 0, space: 0 };
}

export function upgradeDef(id: TrainingUpgradeId): TrainingUpgradeDef {
  const found = TRAINING_UPGRADE_DEFS.find((def) => def.id === id);
  if (!found) throw new Error(`알 수 없는 업그레이드: ${id}`);
  return found;
}

export function upgradeLevel(career: CareerSaveV1, id: TrainingUpgradeId): number {
  return Math.max(0, Math.min(upgradeDef(id).levels.length - 1, trainingUpgradesOf(career)[id] ?? 0));
}

export function nextUpgradeLevel(career: CareerSaveV1, id: TrainingUpgradeId): TrainingUpgradeLevel | null {
  const def = upgradeDef(id);
  const next = upgradeLevel(career, id) + 1;
  return def.levels[next] ?? null;
}

/** 기구 보너스 (0/5/10/15/20) */
export function gearBonus(career: CareerSaveV1): number {
  return upgradeLevel(career, 'gear') * 5;
}

/** 안전 교육 성공률 보너스 (0/0.05/0.10/0.15) */
export function safetyBonus(career: CareerSaveV1): number {
  return upgradeLevel(career, 'safety') * 0.05;
}

/** 한 번에 훈련할 수 있는 수 (1/2/3) */
export function trainingCapacity(career: CareerSaveV1): number {
  return 1 + upgradeLevel(career, 'space');
}

/**
 * 다음 단계를 산다. 최대 레벨이거나 돈이 모자라면 null.
 * 구매한 세이브는 updatedAt을 새로 찍는다.
 */
export function buyTrainingUpgrade(
  career: CareerSaveV1,
  id: TrainingUpgradeId,
): { career: CareerSaveV1; level: number; price: number } | null {
  const next = nextUpgradeLevel(career, id);
  if (!next) return null;
  if (career.player.money < next.price) return null;
  const current = trainingUpgradesOf(career);
  const training: TrainingUpgrades = { ...current, [id]: next.level };
  return {
    career: withUpdatedAt({
      ...career,
      player: { ...career.player, money: career.player.money - next.price },
      training,
    }),
    level: next.level,
    price: next.price,
  };
}
