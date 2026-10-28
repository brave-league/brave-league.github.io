// 훈련 > 연구소 (2026-10-26): 돈을 내고 목장 포켓몬의 특성·성격을 무작위로 바꾼다. 턴은 쓰지 않는다.
// - 특성 변경 3,000G: 그 종이 가질 수 있는 특성(기본·두 번째·숨겨진) 중 지금과 다른 것. 특성이 하나뿐이면 못 바꾼다.
// - 성격 변경 500G: 25가지 성격 중 지금과 다른 것.
// - 개체값 상승 10,000G (2026-10-28 사용자 지시): 고른 능력치 하나의 개체값을 최대(31, V)로. 이미 V 인 능력치는 못 고른다.
import type { RosterEntry } from '../assets/roster';
import { NATURES, STAT_KEYS, type StatKey } from '../game/build';
import { DATA } from '../game/data';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { withUpdatedAt } from './career';

export type LabService = 'ability' | 'nature' | 'iv';

export const LAB_PRICES: Record<LabService, number> = { ability: 3000, nature: 500, iv: 10000 };

export const IV_MAX = 31;
export const STAT_KO: Record<StatKey, string> = { hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' };

/** 개체값 (세이브에 없으면 최대로 친다 — buildOfOwned 와 같다) */
export function ivOf(mon: OwnedPokemon, stat: StatKey): number {
  const value = mon.ivs?.[stat];
  return value === undefined ? IV_MAX : Math.max(0, Math.min(IV_MAX, Math.floor(value)));
}

/** 올릴 수 있는 능력치 (V 가 아닌 것) */
export function ivChoices(mon: OwnedPokemon): StatKey[] {
  return STAT_KEYS.filter((stat) => ivOf(mon, stat) < IV_MAX);
}

export interface LabResult {
  career: CareerSaveV1;
  /** 바뀌기 전·후 이름 (한글) */
  from: string;
  to: string;
}

export function abilityName(id: string): string {
  return DATA.abilities[id]?.ko ?? id;
}

export function natureName(id: string | undefined): string {
  return NATURES.find((nature) => nature.id === id)?.ko ?? id ?? '—';
}

/** 지금 것을 빼고 고를 수 있는 특성 (중복 id 는 한 번만) */
export function abilityChoices(entry: RosterEntry, mon: OwnedPokemon): string[] {
  return [...new Set(entry.abilities.map((ability) => ability.id))].filter((id) => id && id !== mon.ability);
}

/** 이 포켓몬에게 이 서비스를 쓸 수 없는 이유 (쓸 수 있으면 null) */
export function labBlockReason(career: CareerSaveV1, service: LabService, mon: OwnedPokemon, entry: RosterEntry | undefined): string | null {
  if (mon.exploring || career.exploration?.monId === mon.id || career.explorations?.some((state) => state.monId === mon.id)) return '탐험 중';
  if (service === 'ability' && (!entry || abilityChoices(entry, mon).length === 0)) return '바꿀 수 있는 특성이 없음';
  if (service === 'iv' && ivChoices(mon).length === 0) return '모든 개체값이 최대(V)';
  return null;
}

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
}

/** 돈을 내고 특성/성격을 바꾸거나 개체값 하나(stat)를 최대로 올린다. 돈이 모자라거나 바꿀 수 없으면 null */
export function useLab(
  career: CareerSaveV1,
  service: LabService,
  monId: string,
  byKey: Map<string, RosterEntry>,
  rng: () => number = Math.random,
  stat?: StatKey,
): LabResult | null {
  const price = LAB_PRICES[service];
  if (career.player.money < price) return null;
  const mon = career.owned.find((entry) => entry.id === monId);
  if (!mon || !career.party.includes(mon.id)) return null;
  const entry = byKey.get(mon.speciesKey);
  if (labBlockReason(career, service, mon, entry)) return null;
  let changed: OwnedPokemon;
  let from: string;
  let to: string;
  if (service === 'iv') {
    if (!stat || !STAT_KEYS.includes(stat) || ivOf(mon, stat) >= IV_MAX) return null;
    const ivs = Object.fromEntries(STAT_KEYS.map((key) => [key, ivOf(mon, key)])) as Record<StatKey, number>;
    from = `${STAT_KO[stat]} ${ivs[stat]}`;
    ivs[stat] = IV_MAX;
    changed = { ...mon, ivs };
    to = `${STAT_KO[stat]} ${IV_MAX} (V)`;
  } else if (service === 'ability') {
    const next = pick(abilityChoices(entry!, mon), rng);
    changed = { ...mon, ability: next };
    from = abilityName(mon.ability);
    to = abilityName(next);
  } else {
    const choices = NATURES.filter((nature) => nature.id !== mon.nature);
    const next = pick(choices, rng);
    changed = { ...mon, nature: next.id };
    from = natureName(mon.nature);
    to = next.ko;
  }
  return {
    career: withUpdatedAt({
      ...career,
      player: { ...career.player, money: career.player.money - price },
      owned: career.owned.map((entry) => (entry.id === monId ? changed : entry)),
    }),
    from,
    to,
  };
}
