// 온라인 리그 시즌 설정 (2026-10-30, 사용자 결정). 시즌 = 한국 시간 ISO 주('2026-W45'), 월요일 0시에 바뀐다.
//  원본: scripts/online-league.json (개발자 모드 '온라인 리그' 탭 저장 POST /__dev/online-league, vite.config.ts)
//  게임이 읽는 곳: public/assets/data/online_league.json (같이 쓴다)
// 각 설정은 from 주부터 다음 설정 전까지 적용된다 (미리 다음 시즌을 예약할 수 있다).
// 규정(전설·환상·울트라비스트·패러독스 금지, 같은 포켓몬·같은 도구 금지, 금지 도구)과 보상표(구간별)를 시즌마다 둔다.
// 이 파일은 브라우저 자료(DATA)에 기대지 않는다 — vite.config.ts 가 저장할 때 같은 normalize 로 거른다.

export interface OnlineLeagueRules {
  banLegendary: boolean;
  banMythical: boolean;
  banUltraBeast: boolean;
  banParadox: boolean;
  /** 같은 포켓몬(전국도감 번호가 같으면 같은 포켓몬) 2마리 이상 금지 */
  speciesClause: boolean;
  /** 같은 도구 2개 이상 금지 */
  itemClause: boolean;
  /** 금지 도구 id */
  bannedItems: string[];
}

export interface RewardItem {
  id: string;
  qty: number;
}

/**
 * 보상 구간 하나. 목록 위에서부터 처음 맞는 구간 하나를 준다.
 *  - rank: from위 ~ to위
 *  - rating: 최종 점수 min 이상
 */
export interface RewardBracket {
  label: string;
  kind: 'rank' | 'rating';
  from: number;
  to: number;
  min: number;
  money: number;
  items: RewardItem[];
  /** 가구·트로피 (furnitureCatalog id · 개수). 여러 개 줄 수 있다 (2026-10-30 사용자: 1~3위에 트로피 + 견고라스 동상) */
  furniture: RewardItem[];
}

export interface OnlineSeasonConfig {
  /** 이 주부터 적용 ('2026-W45') */
  from: string;
  title: string;
  note: string;
  rules: OnlineLeagueRules;
  rewards: RewardBracket[];
}

export interface OnlineLeagueData {
  seasons: OnlineSeasonConfig[];
}

/** 전설·환상·울트라비스트·패러독스 (public/assets/data/special_species.json, 전국도감 번호) */
export interface SpecialSpecies {
  legendary: number[];
  mythical: number[];
  ultraBeast: number[];
  paradox: number[];
}
export type SpecialKind = keyof SpecialSpecies;
export const SPECIAL_KO: Record<SpecialKind, string> = {
  legendary: '전설',
  mythical: '환상',
  ultraBeast: '울트라비스트',
  paradox: '패러독스',
};

export const SEASON_PATTERN = /^\d{4}-W\d{2}$/;
const MAX_BRACKETS = 20;
/** 구간 하나에 넣을 수 있는 도구·가구 종류 수 */
export const MAX_REWARD_KINDS = 10;

export function emptyRules(): OnlineLeagueRules {
  return {
    banLegendary: false,
    banMythical: false,
    banUltraBeast: false,
    banParadox: false,
    speciesClause: false,
    itemClause: false,
    bannedItems: [],
  };
}

export function emptyBracket(kind: 'rank' | 'rating' = 'rank'): RewardBracket {
  return { label: '', kind, from: 1, to: 1, min: 1000, money: 0, items: [], furniture: [] };
}

/** 처음 보상표 (사용자가 개발자 모드에서 바꾼다) */
export function defaultRewards(): RewardBracket[] {
  return [
    { ...emptyBracket('rank'), label: '1위', from: 1, to: 1, money: 100000, items: [{ id: 'goldbottlecap', qty: 3 }], furniture: [{ id: 'online_trophy_1', qty: 1 }] },
    { ...emptyBracket('rank'), label: '2위', from: 2, to: 2, money: 50000, items: [{ id: 'goldbottlecap', qty: 2 }], furniture: [{ id: 'online_trophy_2', qty: 1 }] },
    { ...emptyBracket('rank'), label: '3위', from: 3, to: 3, money: 50000, items: [{ id: 'goldbottlecap', qty: 2 }], furniture: [{ id: 'online_trophy_3', qty: 1 }] },
    { ...emptyBracket('rank'), label: '4~10위', from: 4, to: 10, money: 30000, items: [{ id: 'goldbottlecap', qty: 1 }] },
    { ...emptyBracket('rating'), label: '1200점 이상', min: 1200, money: 20000, items: [{ id: 'bottlecap', qty: 3 }] },
    { ...emptyBracket('rating'), label: '참가', min: 0, money: 5000 },
  ];
}

export function defaultSeasonConfig(from: string): OnlineSeasonConfig {
  return { from, title: '온라인 리그', note: '', rules: emptyRules(), rewards: defaultRewards() };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function int(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function idText(value: unknown): string {
  const text = str(value, 60);
  return /^[a-z0-9:_-]+$/i.test(text) ? text : '';
}

export function normalizeRules(value: unknown): OnlineLeagueRules {
  const raw = isObject(value) ? value : {};
  const bannedItems = Array.isArray(raw.bannedItems)
    ? [...new Set(raw.bannedItems.map(idText).filter(Boolean))].slice(0, 200)
    : [];
  return {
    banLegendary: raw.banLegendary === true,
    banMythical: raw.banMythical === true,
    banUltraBeast: raw.banUltraBeast === true,
    banParadox: raw.banParadox === true,
    speciesClause: raw.speciesClause === true,
    itemClause: raw.itemClause === true,
    bannedItems,
  };
}

export function normalizeBracket(value: unknown): RewardBracket | null {
  if (!isObject(value)) return null;
  const kind = value.kind === 'rating' ? 'rating' : 'rank';
  const from = int(value.from, 1, 100000, 1);
  return {
    label: str(value.label, 20),
    kind,
    from,
    to: Math.max(from, int(value.to, 1, 100000, from)),
    min: int(value.min, 0, 10000, 1000),
    money: int(value.money, 0, 10_000_000, 0),
    items: rewardList(value.items),
    // 예전 파일은 가구 id 하나('online_trophy_1')였다
    furniture: rewardList(typeof value.furniture === 'string' ? (value.furniture ? [{ id: value.furniture, qty: 1 }] : []) : value.furniture),
  };
}

/** [{ id, qty }] 목록 (같은 id 는 개수를 합친다, 종류 MAX_REWARD_KINDS 까지) */
function rewardList(value: unknown): RewardItem[] {
  if (!Array.isArray(value)) return [];
  const out: RewardItem[] = [];
  for (const raw of value) {
    if (!isObject(raw)) continue;
    const id = idText(raw.id);
    if (!id) continue;
    const qty = int(raw.qty, 1, 99, 1);
    const same = out.find((item) => item.id === id);
    if (same) same.qty = Math.min(99, same.qty + qty);
    else if (out.length < MAX_REWARD_KINDS) out.push({ id, qty });
  }
  return out;
}

export function normalizeSeasonConfig(value: unknown): OnlineSeasonConfig | null {
  if (!isObject(value)) return null;
  const from = str(value.from, 8);
  if (!SEASON_PATTERN.test(from)) return null;
  const rewards = Array.isArray(value.rewards)
    ? value.rewards.map(normalizeBracket).filter((b): b is RewardBracket => Boolean(b)).slice(0, MAX_BRACKETS)
    : defaultRewards();
  return {
    from,
    title: str(value.title, 30) || '온라인 리그',
    note: str(value.note, 200),
    rules: normalizeRules(value.rules),
    rewards,
  };
}

/** 같은 from 은 뒤의 것만 남기고 from 순으로 */
export function normalizeOnlineLeague(value: unknown): OnlineLeagueData {
  const raw = isObject(value) && Array.isArray(value.seasons) ? value.seasons : [];
  const byFrom = new Map<string, OnlineSeasonConfig>();
  for (const item of raw) {
    const config = normalizeSeasonConfig(item);
    if (config) byFrom.set(config.from, config);
  }
  return { seasons: [...byFrom.values()].sort((a, b) => a.from.localeCompare(b.from)) };
}

export async function loadOnlineLeague(base: string): Promise<OnlineLeagueData> {
  try {
    const response = await fetch(`${base}data/online_league.json`, { cache: 'no-store' });
    if (!response.ok) return { seasons: [] };
    return normalizeOnlineLeague(await response.json());
  } catch {
    return { seasons: [] };
  }
}

export async function loadSpecialSpecies(base: string): Promise<SpecialSpecies> {
  const empty: SpecialSpecies = { legendary: [], mythical: [], ultraBeast: [], paradox: [] };
  try {
    const response = await fetch(`${base}data/special_species.json`);
    if (!response.ok) return empty;
    const raw = (await response.json()) as Partial<SpecialSpecies>;
    const list = (value: unknown) => (Array.isArray(value) ? value.map(Number).filter(Number.isFinite) : []);
    return { legendary: list(raw.legendary), mythical: list(raw.mythical), ultraBeast: list(raw.ultraBeast), paradox: list(raw.paradox) };
  } catch {
    return empty;
  }
}

/** 이 시즌에 적용되는 설정 (from 이 시즌 이하인 것 중 마지막, 없으면 기본값) */
export function seasonConfigFor(data: OnlineLeagueData, season: string): OnlineSeasonConfig {
  let found: OnlineSeasonConfig | null = null;
  for (const config of data.seasons) {
    if (config.from <= season) found = config;
  }
  return found ?? data.seasons[0] ?? defaultSeasonConfig(season);
}

// ---- 시즌 (한국 시간 ISO 주) ----

const KST_MS = 9 * 60 * 60 * 1000;

/** 한국 시간 날짜 (UTC 0시 기준의 Date, 계산용) */
function kstDate(now: Date): Date {
  const shifted = new Date(now.getTime() + KST_MS);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
}

/** 그 날짜가 속한 ISO 주 → '2026-W45' (서버 to_char(d, 'IYYY-"W"IW') 와 같다) */
export function isoWeekOf(day: Date): string {
  const d = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
  const weekday = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function seasonIdAt(now: Date = new Date()): string {
  return isoWeekOf(kstDate(now));
}

/** 시즌의 월요일 (UTC 0시 Date, 화면에 날짜를 적을 때) */
export function seasonMonday(season: string): Date | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(season);
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() || 7) - 1) + (week - 1) * 7);
  return monday;
}

/** 시즌을 n주 옮긴다 */
export function shiftSeason(season: string, weeks: number): string {
  const monday = seasonMonday(season);
  if (!monday) return season;
  monday.setUTCDate(monday.getUTCDate() + weeks * 7);
  return isoWeekOf(monday);
}

/** '11월 2일(월) ~ 11월 8일(일)' */
export function seasonRangeText(season: string): string {
  const monday = seasonMonday(season);
  if (!monday) return season;
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const day = (d: Date) => `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
  return `${day(monday)}(월) ~ ${day(sunday)}(일)`;
}

// ---- 규정 ----

/** 규정 한 줄씩 (화면에 보여 줄 글) */
export function rulesText(rules: OnlineLeagueRules, itemKo: (id: string) => string = (id) => id): string[] {
  const out: string[] = ['양측 Lv.50 고정', '3판 2선승 (판마다 6마리 중 3마리)'];
  const bans = (['banLegendary', 'banMythical', 'banUltraBeast', 'banParadox'] as const)
    .filter((key) => rules[key])
    .map((key) => SPECIAL_KO[({ banLegendary: 'legendary', banMythical: 'mythical', banUltraBeast: 'ultraBeast', banParadox: 'paradox' } as const)[key]]);
  if (bans.length) out.push(`${bans.join('·')} 금지`);
  if (rules.speciesClause) out.push('같은 포켓몬 금지');
  if (rules.itemClause) out.push('같은 도구 금지');
  if (rules.bannedItems.length) out.push(`금지 도구: ${rules.bannedItems.map(itemKo).join(', ')}`);
  return out;
}

export interface RosterRuleLookup {
  /** 전국도감 번호 (없으면 NaN) */
  dexNo: (species: string) => number;
  /** 화면 이름 */
  speciesKo: (species: string) => string;
  itemKo: (id: string) => string;
  special: SpecialSpecies;
}

export function specialKindOf(dexNo: number, special: SpecialSpecies): SpecialKind | null {
  for (const kind of ['legendary', 'mythical', 'ultraBeast', 'paradox'] as const) {
    if (special[kind].includes(dexNo)) return kind;
  }
  return null;
}

/** 로스터가 규정을 어기는 까닭 (없으면 빈 배열) */
export function rosterViolations(
  team: Array<{ species: string; item: string | null }>,
  rules: OnlineLeagueRules,
  lookup: RosterRuleLookup,
): string[] {
  const out: string[] = [];
  const banKind: Record<SpecialKind, boolean> = {
    legendary: rules.banLegendary,
    mythical: rules.banMythical,
    ultraBeast: rules.banUltraBeast,
    paradox: rules.banParadox,
  };
  for (const member of team) {
    const kind = specialKindOf(lookup.dexNo(member.species), lookup.special);
    if (kind && banKind[kind]) out.push(`${lookup.speciesKo(member.species)}: ${SPECIAL_KO[kind]} 금지`);
    if (member.item && rules.bannedItems.includes(member.item)) out.push(`${lookup.speciesKo(member.species)}: 금지 도구 ${lookup.itemKo(member.item)}`);
  }
  if (rules.speciesClause) {
    const seen = new Map<number, number>();
    for (const member of team) {
      const no = lookup.dexNo(member.species);
      seen.set(no, (seen.get(no) ?? 0) + 1);
    }
    for (const [no, count] of seen) {
      if (count < 2) continue;
      const name = lookup.speciesKo(team.find((m) => lookup.dexNo(m.species) === no)!.species);
      out.push(`같은 포켓몬 ${name} ${count}마리`);
    }
  }
  if (rules.itemClause) {
    const seen = new Map<string, number>();
    for (const member of team) if (member.item) seen.set(member.item, (seen.get(member.item) ?? 0) + 1);
    for (const [id, count] of seen) if (count >= 2) out.push(`같은 도구 ${lookup.itemKo(id)} ${count}개`);
  }
  return out;
}

// ---- 보상 ----

export interface SeasonClaim {
  rank: number | null;
  rating: number | null;
}

/** 이 결과가 받는 보상 구간 (위에서부터 처음 맞는 것) */
export function rewardFor(claim: SeasonClaim, config: OnlineSeasonConfig): RewardBracket | null {
  for (const bracket of config.rewards) {
    if (bracket.kind === 'rank') {
      if (claim.rank !== null && claim.rank >= bracket.from && claim.rank <= bracket.to) return bracket;
    } else if (claim.rating !== null && claim.rating >= bracket.min) {
      return bracket;
    }
  }
  return null;
}

/** '1위' 처럼 이름이 비었으면 조건으로 */
export function bracketLabel(bracket: RewardBracket): string {
  if (bracket.label) return bracket.label;
  if (bracket.kind === 'rating') return `${bracket.min}점 이상`;
  return bracket.from === bracket.to ? `${bracket.from}위` : `${bracket.from}~${bracket.to}위`;
}
