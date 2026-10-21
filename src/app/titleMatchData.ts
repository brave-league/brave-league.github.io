// 타이틀 매치 데이터 모양과 정규화 (2026-10-21). 브라우저 자료(DATA)에 기대지 않는다 — vite.config.ts 가 저장할 때도 같은 normalize 로 거른다.
// 원본 scripts/title-matches.json (처음엔 scripts/import-title-matches.mjs 가 자료/ui/타이틀매치 json 에서 만들었다)
//  → 게임 public/assets/data/title_matches.json (copy-assets, 개발자 모드 '타이틀 매치' 탭 저장 POST /__dev/title-matches)
// 매치: 계절(봄·여름·가을·겨울)마다 순서대로, 난이도 ★1~5, 형식(정규전·일기토·핸디캡·보스전), 출전 수 내 쪽:상대 쪽, 규정, 상대 팀.
// 팀원 모양은 리그 로스터(LeagueMember)와 같다. 게임 규칙(출전 자격·레벨 보정·보상)은 src/app/titleMatch.ts.
import { normalizeMember, type LeagueMember } from './league';

export const TITLE_SEASONS = ['봄', '여름', '가을', '겨울'] as const;
export type TitleSeason = (typeof TITLE_SEASONS)[number];
export const TITLE_KINDS = ['정규전', '일기토', '핸디캡', '보스전'] as const;
export type TitleKind = (typeof TITLE_KINDS)[number];
export const TITLE_STARS = [1, 2, 3, 4, 5] as const;
/** 한 팀 최대 마리 수 (내 쪽 출전 수도 이것까지) */
export const TITLE_MAX_TEAM = 3;

/** 출전 규정. 레벨 고정만 양쪽 공통, 나머지는 플레이어 쪽 조건 */
export interface TitleRules {
  /** 이 레벨 이하만 출전 */
  maxLevel?: number;
  /** 양쪽 모두 이 레벨로 고정 */
  fixedLevel?: number;
  /** 이 타입 중 하나라도 가진 포켓몬만 */
  allowTypes?: string[];
  /** 이 타입을 하나라도 가진 포켓몬은 안 됨 */
  banTypes?: string[];
  /** 메가스톤을 지닌 포켓몬 금지 */
  noMega?: boolean;
  /** 도구 없이 싸운다 (출전은 되고, 경기에서 도구를 뺀다) */
  noItems?: boolean;
  /** 전설·환상 금지 */
  noLegend?: boolean;
}

export interface TitleMatch {
  /** 예: spring_01 */
  id: string;
  season: TitleSeason;
  /** 계절 안 순서 (1부터) */
  order: number;
  name: string;
  stars: number;
  kind: TitleKind;
  playerCount: number;
  enemyCount: number;
  rules: TitleRules;
  desc: string;
  /** 배틀장(맵) 키 (public/assets/map/maps.json, src/game/maps.ts). 비우면 지금 고른 맵 (2026-10-21) */
  map?: string;
  team: LeagueMember[];
}

export interface TitleMatchSettings {
  matches: TitleMatch[];
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown, max = 40): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const clampInt = (value: unknown, low: number, high: number, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(low, Math.min(high, Math.round(n))) : fallback;
};
const ID = /^[a-z0-9_-]{1,40}$/;

function normalizeRules(value: unknown): TitleRules {
  if (!isObject(value)) return {};
  const rules: TitleRules = {};
  if (value.maxLevel !== undefined && value.maxLevel !== null && value.maxLevel !== '') rules.maxLevel = clampInt(value.maxLevel, 1, 100, 50);
  if (value.fixedLevel !== undefined && value.fixedLevel !== null && value.fixedLevel !== '') rules.fixedLevel = clampInt(value.fixedLevel, 1, 100, 50);
  const types = (list: unknown): string[] =>
    Array.isArray(list) ? [...new Set(list.map((t) => str(t, 20)).filter(Boolean))].slice(0, 18) : [];
  const allow = types(value.allowTypes);
  const ban = types(value.banTypes);
  if (allow.length > 0) rules.allowTypes = allow;
  if (ban.length > 0) rules.banTypes = ban;
  if (value.noMega === true) rules.noMega = true;
  if (value.noItems === true) rules.noItems = true;
  if (value.noLegend === true) rules.noLegend = true;
  return rules;
}

export function normalizeMatch(value: unknown, index: number): TitleMatch | null {
  if (!isObject(value)) return null;
  const season = TITLE_SEASONS.includes(value.season as TitleSeason) ? (value.season as TitleSeason) : '봄';
  const id = typeof value.id === 'string' && ID.test(value.id) ? value.id : `match_${index + 1}`;
  const team = Array.isArray(value.team)
    ? value.team.map(normalizeMember).filter((m): m is LeagueMember => m !== null).slice(0, TITLE_MAX_TEAM)
    : [];
  return {
    id,
    season,
    order: clampInt(value.order, 1, 999, index + 1),
    name: str(value.name, 30),
    stars: clampInt(value.stars, 1, 5, 1),
    kind: TITLE_KINDS.includes(value.kind as TitleKind) ? (value.kind as TitleKind) : '정규전',
    playerCount: clampInt(value.playerCount, 1, TITLE_MAX_TEAM, 3),
    enemyCount: clampInt(value.enemyCount, 1, TITLE_MAX_TEAM, Math.max(1, team.length)),
    rules: normalizeRules(value.rules),
    desc: str(value.desc, 200),
    ...(str(value.map, 60) ? { map: str(value.map, 60) } : {}),
    team,
  };
}

/** 저장 파일·요청 본문을 믿지 않고 맞춘다. id 가 겹치면 뒤의 것에 번호를 붙인다. 계절·순서로 정렬 */
export function normalizeTitleMatches(value: unknown): TitleMatchSettings {
  const raw = isObject(value) && Array.isArray(value.matches) ? (value.matches as unknown[]) : [];
  const seen = new Set<string>();
  const matches: TitleMatch[] = [];
  raw.forEach((item, i) => {
    const match = normalizeMatch(item, i);
    if (!match) return;
    let id = match.id;
    for (let n = 2; seen.has(id); n++) id = `${match.id}_${n}`;
    seen.add(id);
    matches.push({ ...match, id });
  });
  matches.sort((a, b) => TITLE_SEASONS.indexOf(a.season) - TITLE_SEASONS.indexOf(b.season) || a.order - b.order);
  return { matches };
}

/** 게임이 읽는 타이틀 매치 (public/assets/data/title_matches.json). 파일이 없으면 빈 목록 */
export async function loadTitleMatches(base: string): Promise<TitleMatchSettings> {
  try {
    const response = await fetch(`${base}data/title_matches.json`, { cache: 'no-store' });
    if (!response.ok) return { matches: [] };
    return normalizeTitleMatches(await response.json());
  } catch {
    return { matches: [] };
  }
}
