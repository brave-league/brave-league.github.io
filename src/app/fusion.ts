// 합체 (2026-10-29 사용자): 유대의고삐 — 버드렉스 + 블리자포스(백마 탄 모습) / 레이스포스(흑마 탄 모습),
// 유전자쐐기 — 큐레무 + 제크로무(블랙큐레무) / 레시라무(화이트큐레무). 도구는 써도 없어지지 않는다(사용자 결정).
// - 합체: 가방에서 도구를 버드렉스·큐레무에게 쓰고 함께할 포켓몬(목장·박스)을 고른다. 상대 포켓몬은 owned·목장·박스에서
//   빠져 합체한 포켓몬의 fusedWith 에 그대로(레벨·기술·도구·id) 들어간다. 합체한 포켓몬은 원래 자리·레벨·개체값 그대로 모습만 바뀐다.
// - 분리: 합체한 포켓몬에게 같은 도구를 다시 쓴다. 상대는 목장에 자리가 있으면 목장, 없으면 박스로 돌아온다 (박스는 꽉 차면 새로 생겨서 막히지 않는다).
// - 기술 (원작대로): 버드렉스는 합체하면 블리자드랜스/아스트랄비트를 배우고(4칸이면 잊을 기술을 고른다) 분리하면 잊는다
//   (기술이 하나도 안 남으면 염동력). 큐레무는 얼어붙은세계 ↔ 프리즈볼트/콜드플레어, 겁나는얼굴 ↔ 크로스썬더/크로스플레임 (알고 있을 때만).
// - 특성: 합체 모습의 특성(혼연일체·터보블레이즈·테라볼티지), 분리하면 원래 모습의 같은 칸 특성.
// - 막는 때: 탐험중·입원중인 포켓몬, 첫 파트너를 상대로, 리그 로스터·벤치에 등록한 포켓몬(합체하는 쪽·상대 모두, 분리도) —
//   등록해 둔 포켓몬의 종·능력치가 바뀌거나 사라지지 않게 (사용자 요청).
import type { RosterEntry } from '../assets/roster';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { DATA } from '../game/data';
import { normalizeBoxes, putInBox } from './boxStorage';
import { isOnlineRoster } from './onlineRoster';
import { normalizeOwned, withUpdatedAt } from './career';
import { registeredIds } from './leagueEntry';
import { starterIdOf } from './release';
import { ranchCapacity } from './safariCatch';

export type FusionToolId = 'reinsofunity' | 'dnasplicers';

/** 합체 하나: base(버드렉스·큐레무) + partner → fused. 목록의 key */
export interface FusionDef {
  base: string;
  partner: string;
  fused: string;
  /** 합체 모습 이름 */
  ko: string;
  /** 합체하면 배우는 전용기 (버드렉스) — 분리하면 잊는다 */
  signature?: string;
  /** 분리 뒤 기술이 하나도 없을 때 배우는 기술 */
  fallback?: string;
  /** 알고 있으면 바꾸는 기술 (원래 → 합체), 분리하면 거꾸로 (큐레무) */
  swaps?: Record<string, string>;
}

export const FUSIONS: Record<FusionToolId, ReadonlyArray<FusionDef>> = {
  reinsofunity: [
    { base: '0898', partner: '0896', fused: '0898-0001', ko: '백마 탄 모습', signature: 'glaciallance', fallback: 'confusion' },
    { base: '0898', partner: '0897', fused: '0898-0002', ko: '흑마 탄 모습', signature: 'astralbarrage', fallback: 'confusion' },
  ],
  dnasplicers: [
    { base: '0646', partner: '0644', fused: '0646-0001', ko: '블랙큐레무', swaps: { glaciate: 'freezeshock', scaryface: 'fusionbolt' } },
    { base: '0646', partner: '0643', fused: '0646-0002', ko: '화이트큐레무', swaps: { glaciate: 'iceburn', scaryface: 'fusionflare' } },
  ],
};

export function isFusionTool(id: string): id is FusionToolId {
  return id in FUSIONS;
}

/** 이 도구로 이 포켓몬이 지금 할 수 있는 것: 합체(기본 모습) · 분리(이 도구로 합체한 모습) · 없음 */
export function fusionRole(toolId: FusionToolId, mon: OwnedPokemon): 'fuse' | 'unfuse' | null {
  if (mon.fusedWith) return FUSIONS[toolId].some((def) => def.fused === mon.speciesKey) ? 'unfuse' : null;
  return FUSIONS[toolId].some((def) => def.base === mon.speciesKey) ? 'fuse' : null;
}

/** 합체한 포켓몬의 합체 정의 */
export function fusionOf(mon: OwnedPokemon): FusionDef | null {
  if (!mon.fusedWith) return null;
  for (const defs of Object.values(FUSIONS)) {
    const def = defs.find((row) => row.fused === mon.speciesKey);
    if (def) return def;
  }
  return null;
}

function exploring(career: CareerSaveV1, mon: OwnedPokemon): boolean {
  return Boolean(mon.exploring || career.exploration?.monId === mon.id || career.explorations?.some((state) => state.monId === mon.id));
}

/** 합체하는 쪽(버드렉스·큐레무)이 지금 합체·분리할 수 없는 까닭 (되면 null) */
export function fusionTargetBlock(career: CareerSaveV1, mon: OwnedPokemon): string | null {
  if (exploring(career, mon)) return '탐험중에는 합체·분리할 수 없습니다';
  if ((mon.hospitalTurns ?? 0) > 0) return '입원중에는 합체·분리할 수 없습니다';
  if (registeredIds(career).includes(mon.id)) return '리그 로스터·벤치에 등록한 포켓몬은 합체·분리할 수 없습니다';
  if (isOnlineRoster(career, mon.id)) return '온라인 리그 로스터에 등록한 포켓몬은 합체·분리할 수 없습니다';
  return null;
}

/** 이 포켓몬을 합체 상대로 쓸 수 없는 까닭 (되면 null) */
export function fusionPartnerBlock(career: CareerSaveV1, partner: OwnedPokemon): string | null {
  if (partner.fusedWith) return '이미 합체한 포켓몬입니다';
  if (exploring(career, partner)) return '탐험중';
  if ((partner.hospitalTurns ?? 0) > 0) return '입원중';
  if (registeredIds(career).includes(partner.id)) return '리그 로스터·벤치에 등록됨';
  if (isOnlineRoster(career, partner.id)) return '온라인 리그 로스터에 등록됨';
  if (starterIdOf(career) === partner.id) return '첫 파트너는 합체 상대로 쓸 수 없음';
  return null;
}

/** 이 포켓몬과 합체할 수 있는 상대 후보 (목장·박스, 쓸 수 없는 것도 까닭과 함께) */
export function fusionPartners(
  career: CareerSaveV1,
  toolId: FusionToolId,
  mon: OwnedPokemon,
): Array<{ mon: OwnedPokemon; def: FusionDef; place: 'ranch' | 'box'; block: string | null }> {
  const defs = FUSIONS[toolId].filter((def) => def.base === mon.speciesKey);
  const boxed = new Set(career.boxes.flat());
  return career.owned.flatMap((other) => {
    const def = defs.find((row) => row.partner === other.speciesKey);
    if (!def || other.id === mon.id) return [];
    return [{ mon: other, def, place: boxed.has(other.id) ? ('box' as const) : ('ranch' as const), block: fusionPartnerBlock(career, other) }];
  });
}

/** 기술 칸 (pp 함께) */
interface MovePlan {
  moves: string[];
  pp: number[];
  needsReplace: boolean;
}

const ppOf = (id: string): number => DATA.moves[id]?.pp ?? 0;

/** 합체할 때의 기술. 전용기를 배울 칸이 없으면 replaceIndex 가 필요하다 */
export function fusedMoves(mon: OwnedPokemon, def: FusionDef, replaceIndex: number | null = null): MovePlan {
  const moves = [...mon.moves];
  const pp = moves.map((id, index) => mon.pp?.[index] ?? ppOf(id));
  for (const [from, to] of Object.entries(def.swaps ?? {})) {
    const at = moves.indexOf(from);
    if (at >= 0 && !moves.includes(to)) {
      moves[at] = to;
      pp[at] = ppOf(to);
    }
  }
  if (def.signature && !moves.includes(def.signature)) {
    if (moves.length < 4) {
      moves.push(def.signature);
      pp.push(ppOf(def.signature));
    } else if (replaceIndex === null) {
      return { moves, pp, needsReplace: true };
    } else if (replaceIndex >= 0 && replaceIndex < moves.length) {
      moves[replaceIndex] = def.signature;
      pp[replaceIndex] = ppOf(def.signature);
    }
  }
  return { moves, pp, needsReplace: false };
}

/** 분리할 때의 기술: 전용기를 잊고, 바꿨던 기술은 되돌린다 */
export function unfusedMoves(mon: OwnedPokemon, def: FusionDef): MovePlan {
  let moves = [...mon.moves];
  let pp = moves.map((id, index) => mon.pp?.[index] ?? ppOf(id));
  for (const [from, to] of Object.entries(def.swaps ?? {})) {
    const at = moves.indexOf(to);
    if (at >= 0 && !moves.includes(from)) {
      moves[at] = from;
      pp[at] = ppOf(from);
    }
  }
  if (def.signature) {
    const keep = moves.map((id) => id !== def.signature);
    moves = moves.filter((_, index) => keep[index]);
    pp = pp.filter((_, index) => keep[index]);
  }
  if (moves.length === 0 && def.fallback) {
    moves = [def.fallback];
    pp = [ppOf(def.fallback)];
  }
  return { moves, pp, needsReplace: false };
}

/** 특성: 같은 칸(기본·두 번째·숨겨진)의 특성으로, 그 모습에 그 칸이 없으면 첫 특성 (폼 체인지 도구와 같다) */
function abilityFor(from: RosterEntry, to: RosterEntry, ability: string): string {
  const slot = from.abilities.find((row) => row.id === ability)?.slot;
  return to.abilities.find((row) => row.slot === slot)?.id ?? to.abilities[0]?.id ?? ability;
}

export type FusionResult = { career: CareerSaveV1; place?: 'ranch' | 'box' } | { error: string } | { needsReplace: true };

/** 합체: monId(버드렉스·큐레무) + partnerId */
export function fuse(
  career: CareerSaveV1,
  toolId: FusionToolId,
  byKey: Map<string, RosterEntry>,
  monId: string,
  partnerId: string,
  replaceIndex: number | null = null,
): FusionResult {
  const mon = career.owned.find((row) => row.id === monId);
  const partner = career.owned.find((row) => row.id === partnerId);
  if (!mon || !partner || mon.id === partner.id) return { error: '포켓몬을 찾지 못했습니다' };
  if (fusionRole(toolId, mon) !== 'fuse') return { error: '이 도구로 합체할 수 없는 포켓몬입니다' };
  const def = FUSIONS[toolId].find((row) => row.base === mon.speciesKey && row.partner === partner.speciesKey);
  if (!def) return { error: '함께 합체할 수 없는 포켓몬입니다' };
  const block = fusionTargetBlock(career, mon) ?? fusionPartnerBlock(career, partner);
  if (block) return { error: block };
  const from = byKey.get(mon.speciesKey);
  const to = byKey.get(def.fused);
  if (!from || !to) return { error: '합체한 모습의 그림·자료가 없습니다' };
  const plan = fusedMoves(mon, def, replaceIndex);
  if (plan.needsReplace) return { needsReplace: true };
  const fused = normalizeOwned(
    { ...mon, speciesKey: def.fused, ability: abilityFor(from, to, mon.ability), moves: plan.moves, pp: plan.pp, fusedWith: partner },
    to,
  );
  // 상대는 목장·박스·리그 등록(프리시즌에 미리 고른 것 포함 — 등록돼 있으면 위에서 막지만 혹시 남은 것)에서 뺀다
  const boxes = normalizeBoxes(career).map((box) => box.map((id) => (id === partner.id ? '' : id)));
  const entry = career.leagueEntry
    ? { ...career.leagueEntry, roster: career.leagueEntry.roster.filter((id) => id !== partner.id), bench: career.leagueEntry.bench.filter((id) => id !== partner.id) }
    : career.leagueEntry;
  return {
    career: withUpdatedAt({
      ...career,
      owned: career.owned.filter((row) => row.id !== partner.id).map((row) => (row.id === mon.id ? fused : row)),
      party: career.party.filter((id) => id !== partner.id),
      boxes,
      ...(entry ? { leagueEntry: entry } : {}),
    }),
  };
}

/** 분리: 합체한 포켓몬에서 상대를 꺼내 목장(자리가 없으면 박스)으로 */
export function unfuse(career: CareerSaveV1, toolId: FusionToolId, byKey: Map<string, RosterEntry>, monId: string): FusionResult {
  const mon = career.owned.find((row) => row.id === monId);
  if (!mon) return { error: '포켓몬을 찾지 못했습니다' };
  if (fusionRole(toolId, mon) !== 'unfuse' || !mon.fusedWith) return { error: '이 도구로 분리할 수 없는 포켓몬입니다' };
  const def = FUSIONS[toolId].find((row) => row.fused === mon.speciesKey);
  if (!def) return { error: '합체 정보를 찾지 못했습니다' };
  const block = fusionTargetBlock(career, mon);
  if (block) return { error: block };
  const partner = mon.fusedWith;
  // 같은 id 가 이미 있으면(있으면 안 되는 일) 겹쳐 넣지 않는다
  if (career.owned.some((row) => row.id === partner.id)) return { error: '돌아올 포켓몬과 같은 개체가 이미 있습니다' };
  const from = byKey.get(mon.speciesKey);
  const to = byKey.get(def.base);
  if (!from || !to) return { error: '원래 모습의 자료가 없습니다' };
  const plan = unfusedMoves(mon, def);
  const { fusedWith: _, ...rest } = mon;
  const base = normalizeOwned({ ...rest, speciesKey: def.base, ability: abilityFor(from, to, mon.ability), moves: plan.moves, pp: plan.pp }, to);
  const back = byKey.get(partner.speciesKey);
  const returned = back ? normalizeOwned(partner, back) : partner;
  const owned = [...career.owned.map((row) => (row.id === mon.id ? base : row)), returned];
  if (career.party.length < ranchCapacity(career.player.rank)) {
    return { career: withUpdatedAt({ ...career, owned, party: [...career.party, returned.id] }), place: 'ranch' };
  }
  return { career: withUpdatedAt({ ...career, owned, boxes: putInBox(normalizeBoxes(career), returned.id) }), place: 'box' };
}
