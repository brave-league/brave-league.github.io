// 레벨업 진화와 목장 알림(머리 위 말풍선·오른쪽 세로 아이콘).
// - 진화 대상 자료는 scripts/fetch-exp.mjs 가 PokeAPI pokemon_evolution.csv 에서 받아 pokemon_exp.json 의 evo 에 넣는다.
// - 알림은 두 가지다: learn(새 기술, 전구) · evolve(진화 가능, 별).
//   알림이 '있는지'는 pendingMoves 와 진화 조건으로 정하고, OwnedPokemon.notices 에는 생긴 순서(at)와 '나중에'만 둔다.
// - 말풍선은 한 마리에 하나: '나중에'를 누르지 않은 알림 중 가장 늦게 생긴 것. 같은 때면 진화가 먼저다.
import type { RosterEntry } from '../assets/roster';
import { DATA } from '../game/data';
import { expProfileOf } from '../game/exp';
import type { CareerSaveV1, OwnedPokemon, PokemonNoticeKind } from '../shared/types';
import { normalizeOwned, ownedStats, withUpdatedAt } from './career';
import { injuriesOf } from './fatigue';

/** id 문자열을 0 이상의 정수로 (개체마다 같은 값: 개미숲 같은 '무작위' 갈래를 개체별로 고정한다) */
function idHash(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash;
}

/** 연결의끈으로만 진화하는 포켓몬 (dataId). */
const LINKING_CORD_EVOLUTIONS: Record<string, string> = {
  kadabra: 'alakazam',
  machoke: 'machamp',
  graveler: 'golem',
  haunter: 'gengar',
};

/**
 * 진화의 돌 등 '지니면 진화'하는 도구 (2026-10-26 사용자 보고: 도구를 지녀도 진화 표시가 안 뜸).
 * 도구 id → { 진화 전 dataId: 진화 후 dataId }. 성별 조건은 ITEM_EVOLUTION_GENDER 에.
 * 진화하면 지닌 도구를 소모한다 (연결의끈과 같다). 레벨 조건은 없다.
 */
const ITEM_EVOLUTIONS: Record<string, Record<string, string>> = {
  linkingcord: LINKING_CORD_EVOLUTIONS,
  thunderstone: { pikachu: 'raichu', eevee: 'jolteon', eelektrik: 'eelektross', charjabug: 'vikavolt', tadbulb: 'bellibolt' },
  firestone: { vulpix: 'ninetales', growlithe: 'arcanine', eevee: 'flareon', pansear: 'simisear', capsakid: 'scovillain' },
  waterstone: { poliwhirl: 'poliwrath', shellder: 'cloyster', staryu: 'starmie', eevee: 'vaporeon', lombre: 'ludicolo', panpour: 'simipour' },
  leafstone: { gloom: 'vileplume', weepinbell: 'victreebel', exeggcute: 'exeggutor', nuzleaf: 'shiftry', pansage: 'simisage', eevee: 'leafeon' },
  moonstone: { nidorina: 'nidoqueen', nidorino: 'nidoking', clefairy: 'clefable', jigglypuff: 'wigglytuff', skitty: 'delcatty', munna: 'musharna' },
  sunstone: { gloom: 'bellossom', sunkern: 'sunflora', cottonee: 'whimsicott', petilil: 'lilligant', helioptile: 'heliolisk' },
  shinystone: { togetic: 'togekiss', roselia: 'roserade', minccino: 'cinccino', floette: 'florges' },
  duskstone: { murkrow: 'honchkrow', misdreavus: 'mismagius', lampent: 'chandelure', doublade: 'aegislash' },
  dawnstone: { kirlia: 'gallade', snorunt: 'froslass' },
  icestone: { sandshrewalola: 'sandslashalola', vulpixalola: 'ninetalesalola', eevee: 'glaceon', darumakagalar: 'darmanitangalar', cetoddle: 'cetitan', crabrawler: 'crabominable' },
  ovalstone: { happiny: 'chansey' },
  prismscale: { feebas: 'milotic' },
  sweetapple: { applin: 'appletun' },
  tartapple: { applin: 'flapple' },
  syrupyapple: { applin: 'dipplin' },
  crackedpot: { sinistea: 'polteageist' },
  chippedpot: { sinistea: 'polteageist' },
  unremarkableteacup: { poltchageist: 'sinistcha' },
  masterpieceteacup: { poltchageist: 'sinistcha' },
  metalalloy: { duraludon: 'archaludon' },
  auspiciousarmor: { charcadet: 'armarouge' },
  maliciousarmor: { charcadet: 'ceruledge' },
};
/** 도구 진화의 성별 조건 (도구:진화 전 → 성별) */
const ITEM_EVOLUTION_GENDER: Record<string, 'male' | 'female'> = {
  'dawnstone:kirlia': 'male',
  'dawnstone:snorunt': 'female',
};

/** 지닌 도구로 진화할 종 (없으면 null) */
function itemEvolutionTarget(
  entry: RosterEntry,
  mon: OwnedPokemon,
  byKey: Map<string, RosterEntry>,
): RosterEntry | null {
  if (!mon.item) return null;
  const from = entry.dataId ?? '';
  const targetDataId = ITEM_EVOLUTIONS[mon.item]?.[from];
  if (!targetDataId) return null;
  const gender = ITEM_EVOLUTION_GENDER[`${mon.item}:${from}`];
  if (gender && mon.gender !== gender) return null;
  return [...byKey.values()].find((candidate) => candidate.dataId === targetDataId && candidate.available) ?? null;
}

/** 이 도구를 지니면 진화하는 종이 있는 도구인가 */
export function isItemEvolutionItem(itemId: string | null | undefined): boolean {
  return Boolean(itemId && ITEM_EVOLUTIONS[itemId]);
}

/**
 * 지금 레벨업 진화를 할 수 있으면 진화할 종을 돌려준다 (없으면 null).
 * - 레벨이 닿은 대상 중 성별(도롱충이·세꿀버리 등)과 공격-방어 조건(배루키)을 맞는 것만 남긴다.
 * - 그래도 둘 이상이면(개무소 → 실쿤/카스쿤) 개체 id 로 하나를 고정해 고른다.
 * - 날씨·시간대 같은 나머지 조건은 이 게임에 없으므로 보지 않는다.
 */
export function evolutionTarget(
  entry: RosterEntry,
  mon: OwnedPokemon,
  byKey: Map<string, RosterEntry>,
): RosterEntry | null {
  const itemTarget = itemEvolutionTarget(entry, mon, byKey);
  if (itemTarget) return itemTarget;
  const options = expProfileOf(entry).evo ?? [];
  if (options.length === 0) return null;
  let stats: ReturnType<typeof ownedStats> | null = null;
  const fits = options.filter(([to, level, gender, physical]) => {
    if (mon.level < level || !byKey.has(to)) return false;
    if (gender === 1 && mon.gender !== 'female') return false;
    if (gender === 2 && mon.gender !== 'male') return false;
    if (physical !== null) {
      stats ??= ownedStats(entry, mon);
      if (Math.sign(stats.atk - stats.def) !== physical) return false;
    }
    return true;
  });
  if (fits.length === 0) return null;
  const chosen = fits.length === 1 ? fits[0] : fits[idHash(mon.id) % fits.length];
  return byKey.get(chosen[0]) ?? null;
}

/** 이 개체에 지금 걸려 있는 알림 종류 (말풍선·세로 아이콘 공통) */
export function activeNotices(
  entry: RosterEntry | undefined,
  mon: OwnedPokemon,
  byKey: Map<string, RosterEntry>,
): PokemonNoticeKind[] {
  const kinds: PokemonNoticeKind[] = [];
  if (entry && evolutionTarget(entry, mon, byKey)) kinds.push('evolve');
  if ((mon.pendingMoves ?? []).length > 0) kinds.push('learn');
  if (injuriesOf(mon).length > 0) kinds.push('injury');
  return kinds;
}

/**
 * 머리 위에 띄울 말풍선 하나: '나중에'를 누르지 않은 알림 중 가장 늦게 생긴 것.
 * 기록(notices)이 없는 알림은 옛 세이브라 가장 오래된 것(at 0)으로 본다. 같은 때면 진화가 먼저다.
 */
export function bubbleNotice(
  entry: RosterEntry | undefined,
  mon: OwnedPokemon,
  byKey: Map<string, RosterEntry>,
): PokemonNoticeKind | null {
  let best: PokemonNoticeKind | null = null;
  let bestAt = -1;
  for (const kind of activeNotices(entry, mon, byKey)) {
    const notice = mon.notices?.[kind];
    if (notice?.snoozed) continue;
    const at = notice?.at ?? 0;
    if (at > bestAt) {
      best = kind;
      bestAt = at;
    }
  }
  return best;
}

/** 알림을 새로 생긴 것으로 적는다 ('나중에'도 풀린다). */
export function withNotice(mon: OwnedPokemon, kind: PokemonNoticeKind, at: number = Date.now()): OwnedPokemon {
  return { ...mon, notices: { ...mon.notices, [kind]: { at, snoozed: false } } };
}

/** '나중에': 그 알림을 말풍선에서 내린다 (세로 아이콘 목록에는 남는다). */
export function snoozeNotice(career: CareerSaveV1, monId: string, kind: PokemonNoticeKind): CareerSaveV1 {
  let changed = false;
  const owned = career.owned.map((mon) => {
    if (mon.id !== monId) return mon;
    const notice = mon.notices?.[kind];
    if (notice?.snoozed) return mon;
    changed = true;
    return { ...mon, notices: { ...mon.notices, [kind]: { at: notice?.at ?? 0, snoozed: true } } };
  });
  return changed ? withUpdatedAt({ ...career, owned }) : career;
}

export interface EvolveResult {
  career: CareerSaveV1;
  /** 진화한 뒤의 개체 */
  mon: OwnedPokemon;
  from: RosterEntry;
  to: RosterEntry;
  /** 진화하면서 새로 배울 수 있게 된 기술 (진화 기술 + 지금 레벨에 배우는 기술) */
  newMoves: string[];
}

/**
 * 진화시킨다.
 * - 종만 바꾸고 개체값·노력치·성격·성별·이로치·기술·PP·친밀도·경험치는 그대로 둔다.
 * - 특성은 같은 칸(첫째·둘째·숨겨진)을 이어받는다. 그 칸이 없으면 첫째 특성.
 * - 최대 HP 가 늘어난 만큼 지금 HP 도 늘린다.
 * - 진화 기술(레벨 0)과 지금 레벨에 배우는 기술을 기술 대기열에 넣는다 (있으면 전구 알림이 새로 생긴다).
 */
export function evolveOwned(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
  monId: string,
  now: number = Date.now(),
): EvolveResult | null {
  const source = career.owned.find((mon) => mon.id === monId);
  const from = source ? byKey.get(source.speciesKey) : undefined;
  if (!source || !from) return null;
  const before = normalizeOwned(source, from);
  const itemTarget = itemEvolutionTarget(from, before, byKey);
  const to = evolutionTarget(from, before, byKey);
  if (!to) return null;

  const slot = Math.max(0, from.abilities.findIndex((ability) => ability.id === before.ability));
  const ability = to.abilities[slot]?.id ?? to.abilities[0]?.id ?? before.ability;
  const oldMax = ownedStats(from, before).hp;
  let mon: OwnedPokemon = normalizeOwned(
    {
      ...before,
      speciesKey: to.key,
      formKey: undefined,
      ability,
      // 도구(연결의끈·진화의 돌 등)로 진화하면 그 도구를 소모한다.
      ...(itemTarget ? { item: null } : {}),
    },
    to,
  );
  const newMax = ownedStats(to, mon).hp;
  mon.hp = Math.max(0, Math.min(newMax, before.hp + Math.max(0, newMax - oldMax)));

  const table = to.dataId ? (DATA.levelup[to.dataId] ?? []) : [];
  const pending = [...(mon.pendingMoves ?? [])];
  const newMoves: string[] = [];
  for (const [at, move] of table) {
    if (at !== 0 && at !== mon.level) continue;
    if (!DATA.moves[move]?.usable || mon.moves.includes(move) || pending.includes(move) || newMoves.includes(move)) continue;
    newMoves.push(move);
  }
  pending.push(...newMoves);
  mon = { ...mon, pendingMoves: pending, notices: { ...mon.notices } };
  delete mon.notices!.evolve;
  if (newMoves.length > 0) mon = withNotice(mon, 'learn', now);
  // 진화한 종도 바로 다음 진화가 가능하면(레벨이 이미 넘었으면) 새 별 알림
  if (evolutionTarget(to, mon, byKey)) mon = withNotice(mon, 'evolve', now + 1);

  const owned = career.owned.map((item) => (item.id === monId ? mon : item));
  return { career: withUpdatedAt({ ...career, owned }), mon, from, to, newMoves };
}
