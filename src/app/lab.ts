// 훈련 > 연구소 (2026-10-26): 돈을 내고 목장 포켓몬의 특성·성격을 무작위로 바꾼다. 턴은 쓰지 않는다.
// - 특성 변경 3,000G: 그 종이 가질 수 있는 특성(기본·두 번째·숨겨진) 중 지금과 다른 것. 특성이 하나뿐이면 못 바꾼다.
// - 성격 변경 500G: 25가지 성격 중 지금과 다른 것.
import type { RosterEntry } from '../assets/roster';
import { NATURES } from '../game/build';
import { DATA } from '../game/data';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { withUpdatedAt } from './career';

export type LabService = 'ability' | 'nature';

export const LAB_PRICES: Record<LabService, number> = { ability: 3000, nature: 500 };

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
  return null;
}

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
}

/** 돈을 내고 특성/성격을 바꾼다. 돈이 모자라거나 바꿀 수 없으면 null */
export function useLab(
  career: CareerSaveV1,
  service: LabService,
  monId: string,
  byKey: Map<string, RosterEntry>,
  rng: () => number = Math.random,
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
  if (service === 'ability') {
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
