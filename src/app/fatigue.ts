// 피로도와 부상 (2026-10-23, 자료/계획/피로도와 부상 시스템.txt).
// - 배틀(3판2선도 1회) +10, 아르바이트 +10, 훈련 선택 N마리 각각 +5.
// - 부상은 행동 전 피로도 단계로 참여 포켓몬마다 판정하고, 종류별 1회까지 중첩된다.
// - 부상 랭크는 전투 시작부터 끝까지 유지(-2), 허리는 전투 최대 HP -20%.
// - 회복: 포켓몬센터 회복(피로도)·튼튼밀크, 부상은 센터 입원 뒤 퇴원할 때. 100이면 그 포켓몬만 행동에 참여 불가.
import { recordSponsorInjuries } from './sponsor';
import type { CareerSaveV1, InjuryType, OwnedPokemon } from '../shared/types';
import type { StatKey } from '../game/build';
import { withUpdatedAt } from './career';

export const FATIGUE_MAX = 100;
export const FATIGUE_COST = { battle: 10, partTime: 10, training: 5 } as const;

export type FatigueBandKey = 'fresh' | 'wary' | 'tired' | 'exhausted' | 'unable';

export interface FatigueBand {
  key: FatigueBandKey;
  label: string;
  color: string;
  /** 이 단계에서 부상 판정 확률 */
  chance: number;
}

export function fatigueBand(value: number): FatigueBand {
  const fatigue = Math.max(0, Math.min(FATIGUE_MAX, Math.floor(value) || 0));
  if (fatigue >= FATIGUE_MAX) return { key: 'unable', label: '행동불가', color: '#8b1e1e', chance: 0 };
  if (fatigue >= 80) return { key: 'exhausted', label: '위험', color: '#eb5757', chance: 0.15 };
  if (fatigue >= 50) return { key: 'tired', label: '피곤', color: '#f2994a', chance: 0.08 };
  if (fatigue >= 20) return { key: 'wary', label: '주의', color: '#f2c94c', chance: 0.05 };
  return { key: 'fresh', label: '정상', color: '#e8eef8', chance: 0.03 };
}

export function canParticipate(mon: OwnedPokemon): boolean {
  return (mon.fatigue ?? 0) < FATIGUE_MAX && (mon.hospitalTurns ?? 0) <= 0 && !mon.exploring;
}

/** 참여할 수 없을 때 화면에 보여 줄 이유 (입원이 피로도보다 먼저) */
export function participationBlockReason(mon: OwnedPokemon): string | null {
  if (mon.exploring) return '탐험중';
  if ((mon.hospitalTurns ?? 0) > 0) return `입원 ${mon.hospitalTurns}턴`;
  if ((mon.fatigue ?? 0) >= FATIGUE_MAX) return '피로도 100 · 행동불가';
  return null;
}

export interface InjuryDef {
  type: InjuryType;
  ko: string;
  /** -2 랭크가 붙는 능력치. 허리는 랭크가 아니라 최대 HP 배율 */
  stat?: StatKey;
  effect: string;
}

export const INJURY_DEFS: InjuryDef[] = [
  { type: 'leg', ko: '다리 부상', stat: 'spe', effect: '스피드 -2랭크' },
  { type: 'head', ko: '머리 부상', stat: 'spa', effect: '특수공격 -2랭크' },
  { type: 'body', ko: '몸통 부상', stat: 'def', effect: '방어 -2랭크' },
  { type: 'back', ko: '등 부상', stat: 'spd', effect: '특수방어 -2랭크' },
  { type: 'arm', ko: '팔 부상', stat: 'atk', effect: '공격 -2랭크' },
  { type: 'waist', ko: '허리 부상', effect: '전투 최대 HP -20%' },
];

const INJURY_TYPES = INJURY_DEFS.map((def) => def.type);

export function injuryDef(type: InjuryType): InjuryDef {
  return INJURY_DEFS.find((def) => def.type === type) ?? INJURY_DEFS[0];
}

export function normalizeInjuries(value: unknown): InjuryType[] {
  if (!Array.isArray(value)) return [];
  const out: InjuryType[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !INJURY_TYPES.includes(item as InjuryType)) continue;
    if (!out.includes(item as InjuryType)) out.push(item as InjuryType);
  }
  return out;
}

export function injuriesOf(mon: OwnedPokemon): InjuryType[] {
  return normalizeInjuries(mon.injuries);
}

/** 전투 시작 때 적용할 랭크 -2 (능력치별). 부상은 전투 중 계속 유지된다. */
export function injuryStages(mon: OwnedPokemon): Partial<Record<StatKey, number>> {
  const stages: Partial<Record<StatKey, number>> = {};
  for (const type of injuriesOf(mon)) {
    const stat = injuryDef(type).stat;
    if (!stat) continue;
    stages[stat] = Math.max(-6, (stages[stat] ?? 0) - 2);
  }
  return stages;
}

/** 허리 부상은 전투 최대 HP에만 -20% (현재는 종류별 1회) */
export function injuryHpScale(mon: OwnedPokemon): number {
  return injuriesOf(mon).includes('waist') ? 0.8 : 1;
}

/** 아직 없는 부상 중 하나를 무작위로. 모든 종류가 있으면 null (부상은 더 안 겹침). */
export function rollInjuryType(mon: OwnedPokemon, rng: () => number = Math.random): InjuryType | null {
  const have = new Set(injuriesOf(mon));
  const left = INJURY_TYPES.filter((type) => !have.has(type));
  if (left.length === 0) return null;
  return left[Math.min(left.length - 1, Math.floor(rng() * left.length))];
}

/**
 * 행동 완료 시 참여 포켓몬에게 피로도를 더하고 부상을 판정한다.
 * 부상 확률은 **행동 전** 피로도 단계로 굴린다 (사용자 결정 2026-10-23).
 */
export function applyActionFatigue(
  career: CareerSaveV1,
  monIds: string[],
  cost: number,
  rng: () => number = Math.random,
  now: number = Date.now(),
): { career: CareerSaveV1; injuries: Array<{ monId: string; type: InjuryType }> } {
  const ids = new Set(monIds);
  const gained: Array<{ monId: string; type: InjuryType }> = [];
  let changed = false;
  const owned = career.owned.map((mon) => {
    if (!ids.has(mon.id)) return mon;
    if (!canParticipate(mon)) return mon;
    const chance = fatigueBand(mon.fatigue ?? 0).chance;
    const injury = chance > 0 && rng() < chance ? rollInjuryType(mon, rng) : null;
    const injuries = injury ? [...injuriesOf(mon), injury] : injuriesOf(mon);
    const fatigue = Math.min(FATIGUE_MAX, (mon.fatigue ?? 0) + cost);
    if (!injury && fatigue === mon.fatigue) return mon;
    changed = true;
    if (injury) gained.push({ monId: mon.id, type: injury });
    const notices = injury
      ? { ...mon.notices, injury: { at: now, snoozed: false } }
      : mon.notices;
    return { ...mon, fatigue, injuries, notices };
  });
  const updated = changed ? withUpdatedAt({ ...career, owned }) : career;
  return {
    // 정규시즌의 부상은 스폰서 '포켓몬센터 연합' 미션에 센다 (2026-10-27)
    career: recordSponsorInjuries(updated, gained.length),
    injuries: gained,
  };
}
