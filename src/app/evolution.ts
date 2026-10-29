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
  graveleralola: 'golemalola',
  haunter: 'gengar',
};

/**
 * 진화의 돌 등 '지니면 진화'하는 도구 (2026-10-26 사용자 보고: 도구를 지녀도 진화 표시가 안 뜸).
 * 도구 id → { 진화 전 dataId: 진화 후 dataId }. 성별 조건은 ITEM_EVOLUTION_GENDER 에.
 * 진화하면 지닌 도구를 소모한다 (연결의끈과 같다). 레벨 조건은 없다.
 */
const ITEM_EVOLUTIONS: Record<string, Record<string, string>> = {
  linkingcord: LINKING_CORD_EVOLUTIONS,
  // 레어코일·코코파스: 8세대부터 천둥의돌로 진화 (2026-10-26 사용자 보고: 레어코일에 천둥의돌을 지녀도 진화 표시가 없었다)
  thunderstone: {
    pikachu: 'raichu',
    eevee: 'jolteon',
    eelektrik: 'eelektross',
    charjabug: 'vikavolt',
    tadbulb: 'bellibolt',
    magneton: 'magnezone',
    nosepass: 'probopass',
  },
  firestone: { vulpix: 'ninetales', growlithe: 'arcanine', growlithehisui: 'arcaninehisui', eevee: 'flareon', pansear: 'simisear', capsakid: 'scovillain' },
  waterstone: { poliwhirl: 'poliwrath', shellder: 'cloyster', staryu: 'starmie', eevee: 'vaporeon', lombre: 'ludicolo', panpour: 'simipour' },
  leafstone: { voltorbhisui: 'electrodehisui', gloom: 'vileplume', weepinbell: 'victreebel', exeggcute: 'exeggutor', nuzleaf: 'shiftry', pansage: 'simisage', eevee: 'leafeon' },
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
  // 치고마 족자 (2026-10-28 사용자, 폼 체인지): 악의 족자 → 일격의 태세 · 물의 족자 → 연격의 태세 우라오스
  scrollofdarkness: { kubfu: 'urshifu' },
  scrollofwaters: { kubfu: 'urshifurapidstrike' },
  chippedpot: { sinistea: 'polteageist' },
  unremarkableteacup: { poltchageist: 'sinistcha' },
  masterpieceteacup: { poltchageist: 'sinistcha' },
  metalalloy: { duraludon: 'archaludon' },
  auspiciousarmor: { charcadet: 'armarouge' },
  maliciousarmor: { charcadet: 'ceruledge' },
  // 원작에서 '도구를 지니고 통신교환'으로 진화하는 포켓몬 — 이 게임에는 교환이 없어 지니면 진화한다 (2026-10-26 사용자 지시)
  metalcoat: { onix: 'steelix', scyther: 'scizor' },
  dragonscale: { seadra: 'kingdra' },
  upgrade: { porygon: 'porygon2' },
  dubiousdisc: { porygon2: 'porygonz' },
  protector: { rhydon: 'rhyperior' },
  electirizer: { electabuzz: 'electivire' },
  magmarizer: { magmar: 'magmortar' },
  reapercloth: { dusclops: 'dusknoir' },
  kingsrock: { poliwhirl: 'politoed', slowpoke: 'slowking' },
  galaricacuff: { slowpokegalar: 'slowbrogalar' },
  galaricawreath: { slowpokegalar: 'slowkinggalar' },
  // 원작은 지니고 밤에 레벨업 (포푸니 → 포푸니라, 글라이거 → 글라이온). 히스이 포푸니는 낮에 → 오로스 (ITEM_EVOLUTION_PERIODS)
  razorclaw: { sneasel: 'weavile', sneaselhisui: 'sneasler' },
  razorfang: { gligar: 'gliscor' },
};
/** 도구 진화의 시간대 조건 (도구:진화 전 → 그 시간대에만). 시간대는 게임의 낮·황혼·밤 */
const ITEM_EVOLUTION_PERIODS: Record<string, DayPeriod[]> = {
  'razorclaw:sneasel': ['밤'],
  'razorfang:gligar': ['밤'],
  'razorclaw:sneaselhisui': ['낮', '황혼'],
};
/** 도구 진화의 성별 조건 (도구:진화 전 → 성별) */
const ITEM_EVOLUTION_GENDER: Record<string, 'male' | 'female'> = {
  'dawnstone:kirlia': 'male',
  'dawnstone:snorunt': 'female',
};

/**
 * 시간대·친밀도로 갈리는 진화 (2026-10-26 사용자 지시). 진화 전 dataId → 후보 (위에서부터 먼저 맞는 것).
 * 이 표에 있는 종은 pokemon_exp.json 의 레벨 진화 대신 이 표만 본다. 시간대는 게임의 낮·황혼·밤.
 * - 루가루암: 낮 = 한낮의 모습, 밤 = 한밤중의 모습, 황혼 = 황혼의 모습 (원작의 '마이페이스' 조건은 없다)
 * - 이브이: 친밀도 160 + 페어리 기술 → 님피아 / 친밀도 160 + 낮·황혼 → 에브이 / 밤 → 블래키 (진화의 돌이 우선)
 * - 코스모움: 낮·황혼 → 솔가레오, 밤 → 루나아라
 * - 친밀도 진화(피츄·리오르 등): 친밀도 160 (+ 원작의 낮/밤 조건)
 */
export const FRIENDSHIP_EVOLVE_MIN = 160;
type DayPeriod = '낮' | '황혼' | '밤';
interface SpecialEvolution {
  to: string;
  level?: number;
  friendship?: number;
  periods?: DayPeriod[];
  /** 페어리 타입 기술을 하나 이상 알고 있어야 한다 (님피아) */
  fairyMove?: boolean;
  /** 이 기술을 기술 칸에 알고 있어야 한다 (메꾸리 → 맘모꾸리: 원시의힘, 2026-10-29) */
  knowsMove?: string;
}
/**
 * 배틀 한 판 안에서 급소를 crits 번 맞히면 진화 조건을 채우는 포켓몬 (2026-10-29 사용자, 원작 가라르파오리).
 * 상대가 쓰러져도 그 판이 끝날 때까지 센다. 채우면 OwnedPokemon.critEvolveReady 가 남아 진화할 때까지 유지된다.
 */
export const CRIT_EVOLUTIONS: Record<string, { to: string; crits: number }> = {
  farfetchdgalar: { to: 'sirfetchd', crits: 3 },
};
const F = FRIENDSHIP_EVOLVE_MIN;
const SPECIAL_EVOLUTIONS: Record<string, SpecialEvolution[]> = {
  rockruff: [
    { to: 'lycanroc', level: 25, periods: ['낮'] },
    { to: 'lycanrocmidnight', level: 25, periods: ['밤'] },
    { to: 'lycanrocdusk', level: 25, periods: ['황혼'] },
  ],
  cosmoem: [
    { to: 'solgaleo', level: 53, periods: ['낮', '황혼'] },
    { to: 'lunala', level: 53, periods: ['밤'] },
  ],
  eevee: [
    { to: 'sylveon', friendship: F, fairyMove: true },
    { to: 'espeon', friendship: F, periods: ['낮', '황혼'] },
    { to: 'umbreon', friendship: F, periods: ['밤'] },
  ],
  // ── 지역폼 (2026-10-29 사용자: 원작대로). 진화 자료(pokemon_exp.json evo)는 도감 번호 하나에 묶여 있어
  // 지역폼도 일반 진화형으로 진화했고, 번호에 진화형이 둘이면(나옹 → 페르시온/나이킹 등) 개체마다 아무거나 골랐다.
  // 여기 적은 종은 아래 규칙만 쓴다 (빈 배열 = 레벨업 진화 없음: 도구로만 진화하거나 아직 조건이 없는 종).
  rattataalola: [{ to: 'raticatealola', level: 20, periods: ['밤'] }],
  diglettalola: [{ to: 'dugtrioalola', level: 26 }],
  meowth: [{ to: 'persian', level: 28 }],
  meowthalola: [{ to: 'persianalola', friendship: F }],
  meowthgalar: [{ to: 'perrserker', level: 28 }],
  geodudealola: [{ to: 'graveleralola', level: 25 }],
  graveleralola: [], // 연결의끈 → 알로라딱구리
  grimeralola: [{ to: 'mukalola', level: 38 }],
  ponytagalar: [{ to: 'rapidashgalar', level: 40 }],
  mrmime: [], // 마임꽁꽁은 가라르마임맨만
  mrmimegalar: [{ to: 'mrrime', level: 42 }],
  wooper: [{ to: 'quagsire', level: 20 }],
  wooperpaldea: [{ to: 'clodsire', level: 20 }],
  corsola: [], // 산호르곤은 가라르코산호만
  corsolagalar: [{ to: 'cursola', level: 38 }],
  zigzagoongalar: [{ to: 'linoonegalar', level: 20 }],
  linoone: [], // 가로막구리는 가라르직구리만
  linoonegalar: [{ to: 'obstagoon', level: 35, periods: ['밤'] }],
  zoruahisui: [{ to: 'zoroarkhisui', level: 30 }],
  sliggoohisui: [{ to: 'goodrahisui', level: 50 }],
  // 도구로만 진화: 알로라모래두지·알로라식스테일·가라르달막화(얼음의돌), 가라르야돈(가라두구팔찌·머리장식),
  // 히스이가디(불꽃의돌), 히스이찌리리공(리프의돌). 가라르데스마스(데스판)는 원작 조건이 아직 없다.
  sandshrewalola: [],
  vulpixalola: [],
  darumakagalar: [],
  slowpokegalar: [],
  growlithehisui: [],
  voltorbhisui: [],
  yamaskgalar: [],
  // 원작처럼 원시의힘을 알고 있으면 진화 (레벨 조건 없음, 2026-10-29 사용자)
  piloswine: [{ to: 'mamoswine', knowsMove: 'ancientpower' }],
  pichu: [{ to: 'pikachu', friendship: F }],
  cleffa: [{ to: 'clefairy', friendship: F }],
  igglybuff: [{ to: 'jigglypuff', friendship: F }],
  golbat: [{ to: 'crobat', friendship: F }],
  chansey: [{ to: 'blissey', friendship: F }],
  togepi: [{ to: 'togetic', friendship: F }],
  azurill: [{ to: 'marill', friendship: F }],
  buneary: [{ to: 'lopunny', friendship: F }],
  woobat: [{ to: 'swoobat', friendship: F }],
  swadloon: [{ to: 'leavanny', friendship: F }],
  munchlax: [{ to: 'snorlax', friendship: F }],
  riolu: [{ to: 'lucario', friendship: F, periods: ['낮', '황혼'] }],
  budew: [{ to: 'roselia', friendship: F, periods: ['낮', '황혼'] }],
  chingling: [{ to: 'chimecho', friendship: F, periods: ['밤'] }],
  snom: [{ to: 'frosmoth', friendship: F, periods: ['밤'] }],
};

/** 지금 게임 시간대 (진화 판정용). 화면이 HUD 를 갱신할 때·진화시킬 때 맞춘다 */
let evolutionPeriod: DayPeriod = '낮';
export function setEvolutionPeriod(period: string | null | undefined): void {
  if (period === '낮' || period === '황혼' || period === '밤') evolutionPeriod = period;
}

/** 시간대·친밀도 진화표로 진화할 종. 표에 없는 종이면 undefined, 표에 있지만 지금 조건이 안 맞으면 null */
function specialEvolutionTarget(
  entry: RosterEntry,
  mon: OwnedPokemon,
  byKey: Map<string, RosterEntry>,
): RosterEntry | null | undefined {
  const rules = SPECIAL_EVOLUTIONS[entry.dataId ?? ''];
  if (!rules) return undefined;
  const friendship = Math.floor(mon.friendship ?? 0);
  for (const rule of rules) {
    if (rule.level !== undefined && mon.level < rule.level) continue;
    if (rule.friendship !== undefined && friendship < rule.friendship) continue;
    if (rule.periods && !rule.periods.includes(evolutionPeriod)) continue;
    if (rule.fairyMove && !mon.moves.some((id) => DATA.moves[id]?.type === 'Fairy')) continue;
    if (rule.knowsMove && !mon.moves.includes(rule.knowsMove)) continue;
    const target = [...byKey.values()].find((candidate) => candidate.dataId === rule.to && candidate.available);
    if (target) return target;
  }
  return null;
}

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
  const periods = ITEM_EVOLUTION_PERIODS[`${mon.item}:${from}`];
  if (periods && !periods.includes(evolutionPeriod)) return null;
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
  const special = specialEvolutionTarget(entry, mon, byKey);
  if (special !== undefined) return special;
  const crit = CRIT_EVOLUTIONS[entry.dataId ?? ''];
  if (crit) {
    if (!mon.critEvolveReady) return null;
    return [...byKey.values()].find((candidate) => candidate.dataId === crit.to && candidate.available) ?? null;
  }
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

/**
 * 배틀 한 판이 끝난 뒤: 그 판에서 급소를 정해진 수 이상 맞힌 개체는 급소 진화 조건을 채운다 (진화 알림).
 * landed: 세이브 개체 id → 그 판에서 맞힌 급소 수. 출전하지 않은 id(대여 등)는 무시한다.
 */
export function recordCritEvolution(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
  landed: Map<string, number>,
  now: number = Date.now(),
): CareerSaveV1 {
  let changed = false;
  const owned = career.owned.map((mon) => {
    const rule = CRIT_EVOLUTIONS[byKey.get(mon.speciesKey)?.dataId ?? ''];
    if (!rule || mon.critEvolveReady || (landed.get(mon.id) ?? 0) < rule.crits) return mon;
    changed = true;
    return withNotice({ ...mon, critEvolveReady: true }, 'evolve', now);
  });
  return changed ? withUpdatedAt({ ...career, owned }) : career;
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
  setEvolutionPeriod(career.player.period);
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
      // 급소 진화 조건은 진화하면 다 쓴 것
      critEvolveReady: undefined,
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
