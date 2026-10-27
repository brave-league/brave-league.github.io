// 리그 데이터 (2026-10-21, 리그 1단계). 이 게임에서 '팀'은 곧 트레이너다(사용자 지시: 팀 = 트레이너, 이름도 트레이너 이름 하나).
// 리그 5개(주니어 → 슈퍼 → 하이퍼 → 마스터 → 브레이브, 챔피언 리그는 없고 브레이브가 마지막 — 사용자 지시).
// 인원은 주니어 8 · 슈퍼 8 · 하이퍼 12 · 마스터 12 · 브레이브 12 = 52칸 (하이퍼부터 12명, 사용자 결정). 플레이어가 한 칸을 차지하므로 CPU 트레이너는 51명이고,
// 트레이너들은 리그 사이를 오간다(사용자: 내가 없는 리그에서도 승강이 일어나고 뉴스로 들린다). 그래서 리그에 묶이지 않은 한 목록이고,
//  - startLeague: 처음 시작하는 리그 (주니어 7명 + 플레이어, 슈퍼 8, 하이퍼 12, 마스터 12, 브레이브 12)
//  - rosters: 리그별 로스터 5칸(주니어~브레이브, 최대 6마리). 빈 칸이면 바로 아래 리그 로스터를 레벨만 올려 쓴다 (rosterFor).
// CPU 트레이너는 사용자가 개발자 모드 '리그 설정'(src/ui/leagueEditor.ts)에서 직접 입력한다.
//  원본: scripts/league-settings.json (개발 서버 POST /__dev/league-settings, vite.config.ts)
//  게임이 읽는 곳: public/assets/data/leagues.json (같이 쓰고, copy-assets 도 복사한다)
//  트레이너 그림: 자료/league/trainers/<트레이너id>.<확장자> → public/assets/league/trainers/ (POST /__dev/league-image)
// 이 파일은 브라우저 자료(DATA)에 기대지 않는다 — vite.config.ts 가 저장할 때 같은 normalize 로 거른다.
// 2단계(등록·일정·경기·승강·뉴스)는 따로 만든다. 사용자 결정:
//  - 여름·겨울 리그, 그 전 계절(프리시즌)에 로스터 등록. 정규 3판 2선(판마다 6마리 중 3마리), 결승 5판 3선.
//  - 모든 리그가 같은 달력 (2026-10-27 한 계절 14일): 월·수·금 6라운드(1·2주), 2주차 토(13일) 휴식, 2주차 일(14일) 1·2위 결승.
//  - 8명 리그(주니어·슈퍼)는 7명 중 6명과 한 번씩.
//  - 12명 리그(하이퍼·마스터·브레이브)는 스위스 방식 7라운드: 1라운드는 무작위로 짝, 2라운드부터 승점(승 3·무 1, 동점이면 판 득실)이
//    비슷한 사람끼리 붙이고 이미 만난 상대는 피한다. 11명 중 6명과 싸우고, 6라운드 순위 1·2위가 결승. (지금 경기표는 원형 라운드로빈의 앞 6라운드)
//  - 경계마다 상위 2명 승급·하위 2명 강등(주니어 강등 없음) → 리그 인원이 유지된다. 브레이브 1등은 챔피언 등급. (2026-10-27 적용: leagueFixtures.ts seasonMembership)
//  - CPU 로스터 레벨은 리그 최대(등급 성장 제한 20/30/40/50/65)를 넘지 않는다. 경기는 시작할 때 Lv.50 을 넘는 포켓몬을 50 으로 맞춰 싸운다(보이는 레벨 50, 양쪽, 사용자 지시 2026-10-21).

export const LEAGUE_IDS = ['junior', 'super', 'hyper', 'master', 'brave'] as const;
export type LeagueId = (typeof LEAGUE_IDS)[number];
export const LEAGUE_KO: Record<LeagueId, string> = {
  junior: '주니어 리그',
  super: '슈퍼 리그',
  hyper: '하이퍼 리그',
  master: '마스터 리그',
  brave: '브레이브 리그',
};
/**
 * 트레이너 등급은 리그와 같은 이름에 '챔피언'이 하나 더 있다 (src/app/ranks.ts RANKS).
 * 챔피언 리그는 없고, **브레이브 리그에서 1등을 하면 챔피언 등급**이 된다 (사용자 결정 2026-10-21, 2단계에서 적용).
 */
export const CHAMPION_RANK = '챔피언';

/** 리그마다 트레이너 수 (플레이어 포함). 하이퍼부터 12명 */
export const LEAGUE_SIZES: Record<LeagueId, number> = { junior: 8, super: 8, hyper: 12, master: 12, brave: 12 };
/** CPU 트레이너 수 = 8 + 8 + 12 + 12 + 12 − 플레이어 1 = 51 */
export const CPU_TRAINER_COUNT = LEAGUE_IDS.reduce((sum, id) => sum + LEAGUE_SIZES[id], 0) - 1;
/** 시작할 때 리그별 CPU 트레이너 수 (주니어는 플레이어가 한 칸) */
export const START_COUNTS: Record<LeagueId, number> = { junior: 7, super: 8, hyper: 12, master: 12, brave: 12 };
/** 한 시즌 정규 라운드 수 (모든 리그 같다, 2026-10-27: 7 → 6, 13일은 쉬고 14일 결승) */
export const LEAGUE_ROUNDS = 6;
/** 내 경기 형식: 정규는 3판 2선, 결승은 5판 3선 (2026-10-23 사용자 결정) */
export const LEAGUE_MATCH_FORMAT = 'best-of-3';
export const LEAGUE_FINAL_FORMAT = 'best-of-5';
/**
 * 리그별 기준 레벨 = 그 등급의 성장 레벨 제한 (주니어 20 · 슈퍼 30 · 하이퍼 40 · 마스터 50 · 브레이브 65, src/app/ranks.ts).
 * 빈 로스터를 다른 리그 로스터로 채울 때 이 차이만큼 레벨을 옮긴다 (예: 주니어 Lv.20 로스터 → 슈퍼에서 Lv.30).
 */
export const LEAGUE_BASE_LEVEL: Record<LeagueId, number> = { junior: 20, super: 30, hyper: 40, master: 50, brave: 65 };
/** 트레이너 로스터 최대 마리 수 */
export const MAX_MEMBERS = 6;
export const MAX_MOVES = 4;
const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
export type LeagueStats = Record<(typeof STAT_KEYS)[number], number>;

export interface LeagueMember {
  /** roster key (예: '0006', '0006-0001') */
  species: string;
  level: number;
  nature: string;
  ability: string;
  moves: string[];
  item: string | null;
  /** 비우면 31 */
  ivs: LeagueStats | null;
  /** 비우면 0 */
  evs: LeagueStats | null;
  shiny: boolean;
  gender: 'male' | 'female' | 'none' | null;
}

export interface LeagueTrainer {
  /** trainer-1 … trainer-51 */
  id: string;
  /** 트레이너 이름 (= 팀 이름) */
  name: string;
  /** assets 기준 그림 경로 (예: league/trainers/trainer-1.png), 없으면 null */
  image: string | null;
  /** 트레이너 색 (#rrggbb, 순위표·일정에서 쓴다) */
  color: string;
  /** 처음 시작하는 리그 */
  startLeague: LeagueId;
  /** 리그별 로스터 (빈 배열이면 아래 리그 로스터를 레벨만 올려 쓴다) */
  rosters: Record<LeagueId, LeagueMember[]>;
}

export interface LeagueSettings {
  trainers: LeagueTrainer[];
  /** 리그별로 쓸 맵 key (maps.json). 빈 문자열이면 현재 맵을 쓴다 */
  maps: Record<LeagueId, string>;
}

/** 리그별 맵 기본값 (비어 있음 = 현재 맵) */
export function emptyLeagueMaps(): Record<LeagueId, string> {
  return { junior: '', super: '', hyper: '', master: '', brave: '' };
}

const DEFAULT_COLORS = ['#d83a3a', '#2f7fd8', '#2e9e4f', '#e0a51c', '#8a4fd6', '#e06b1c', '#2bb3b3', '#c2477f'];

export function trainerId(index: number): string {
  return `trainer-${index + 1}`;
}

/** n번째 트레이너의 기본 시작 리그 (주니어 7 → 슈퍼 8 → …) */
export function defaultStartLeague(index: number): LeagueId {
  let left = index;
  for (const id of LEAGUE_IDS) {
    if (left < START_COUNTS[id]) return id;
    left -= START_COUNTS[id];
  }
  return 'brave';
}

function emptyRosters(): Record<LeagueId, LeagueMember[]> {
  return { junior: [], super: [], hyper: [], master: [], brave: [] };
}

export function emptyTrainer(index: number): LeagueTrainer {
  return {
    id: trainerId(index),
    name: '',
    image: null,
    color: DEFAULT_COLORS[index % DEFAULT_COLORS.length],
    startLeague: defaultStartLeague(index),
    rosters: emptyRosters(),
  };
}

export function emptyMember(species = ''): LeagueMember {
  return { species, level: 50, nature: 'hardy', ability: '', moves: [], item: null, ivs: null, evs: null, shiny: false, gender: null };
}

export function emptyLeagueSettings(): LeagueSettings {
  return {
    trainers: Array.from({ length: CPU_TRAINER_COUNT }, (_, i) => emptyTrainer(i)),
    maps: emptyLeagueMaps(),
  };
}

/**
 * 이 트레이너가 이 리그에서 쓰는 로스터: 그 리그 로스터가 있으면 그대로, 비었으면 바로 아래 리그부터 내려가며 찾은 로스터를
 * 두 리그 기준 레벨(LEAGUE_BASE_LEVEL) 차이만큼 레벨을 올려 쓴다(1~100). 아래에도 없으면 위 리그 것을 레벨을 내려 쓴다.
 */
export function rosterFor(trainer: LeagueTrainer, league: LeagueId): { members: LeagueMember[]; from: LeagueId | null } {
  const index = LEAGUE_IDS.indexOf(league);
  if (trainer.rosters[league].length > 0) return { members: trainer.rosters[league], from: league };
  const order = [
    ...LEAGUE_IDS.slice(0, index).reverse(),
    ...LEAGUE_IDS.slice(index + 1),
  ];
  for (const other of order) {
    const members = trainer.rosters[other];
    if (members.length === 0) continue;
    const shift = LEAGUE_BASE_LEVEL[league] - LEAGUE_BASE_LEVEL[other];
    return { members: members.map((m) => ({ ...m, level: Math.max(1, Math.min(100, m.level + shift)) })), from: other };
  }
  return { members: [], from: null };
}

/** 리그별 시작 트레이너 수 (편집기 경고용) */
export function startCounts(settings: LeagueSettings): Record<LeagueId, number> {
  const counts = { junior: 0, super: 0, hyper: 0, master: 0, brave: 0 } as Record<LeagueId, number>;
  for (const trainer of settings.trainers) counts[trainer.startLeague] += 1;
  return counts;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown, max = 40): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const clampInt = (value: unknown, low: number, high: number, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(low, Math.min(high, Math.round(n))) : fallback;
};

function normalizeStats(value: unknown, high: number, fallback: number): LeagueStats | null {
  if (!isObject(value)) return null;
  const out = {} as LeagueStats;
  for (const key of STAT_KEYS) out[key] = clampInt(value[key], 0, high, fallback);
  return out;
}

/** 그림 경로는 league/trainers/<이름>.<png|webp|jpg|jpeg|gif> 만 받는다 */
const IMAGE_PATH = /^league\/trainers\/[a-z0-9-]+\.(png|webp|jpg|jpeg|gif)$/i;

export function normalizeMember(value: unknown): LeagueMember | null {
  if (!isObject(value)) return null;
  const species = str(value.species, 20);
  if (!species) return null;
  const moves = Array.isArray(value.moves) ? value.moves.map((m) => str(m, 40)).filter(Boolean).slice(0, MAX_MOVES) : [];
  const gender = value.gender === 'male' || value.gender === 'female' || value.gender === 'none' ? value.gender : null;
  return {
    species,
    level: clampInt(value.level, 1, 100, 50),
    nature: str(value.nature, 20) || 'hardy',
    ability: str(value.ability, 40),
    moves,
    item: str(value.item, 40) || null,
    ivs: normalizeStats(value.ivs, 31, 31),
    evs: normalizeStats(value.evs, 252, 0),
    shiny: value.shiny === true,
    gender,
  };
}

function normalizeRoster(value: unknown): LeagueMember[] {
  return Array.isArray(value) ? value.map(normalizeMember).filter((m): m is LeagueMember => m !== null).slice(0, MAX_MEMBERS) : [];
}

export function normalizeTrainer(value: unknown, index: number): LeagueTrainer {
  const base = emptyTrainer(index);
  if (!isObject(value)) return base;
  const color = typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : base.color;
  const image = typeof value.image === 'string' && IMAGE_PATH.test(value.image) ? value.image : null;
  const startLeague = LEAGUE_IDS.includes(value.startLeague as LeagueId) ? (value.startLeague as LeagueId) : base.startLeague;
  const rosters = emptyRosters();
  if (isObject(value.rosters)) for (const id of LEAGUE_IDS) rosters[id] = normalizeRoster(value.rosters[id]);
  return { id: base.id, name: str(value.name, 30), image, color, startLeague, rosters };
}

/** 저장 파일·요청 본문을 믿지 않고 맞춘다: CPU 트레이너 51명, 리그별 로스터 6마리·기술 4개, 레벨 1~100 */
export function normalizeLeagueSettings(value: unknown): LeagueSettings {
  const raw = isObject(value) && Array.isArray(value.trainers) ? (value.trainers as unknown[]) : [];
  const maps = emptyLeagueMaps();
  if (isObject(value) && isObject(value.maps)) {
    for (const id of LEAGUE_IDS) maps[id] = str(value.maps[id], 80);
  }
  return {
    trainers: Array.from({ length: CPU_TRAINER_COUNT }, (_, i) => normalizeTrainer(raw[i], i)),
    maps,
  };
}

/** 게임이 읽는 리그 데이터 (public/assets/data/leagues.json). 파일이 없으면 빈 틀 */
export async function loadLeagueSettings(base: string): Promise<LeagueSettings> {
  try {
    const response = await fetch(`${base}data/leagues.json`, { cache: 'no-store' });
    if (!response.ok) return emptyLeagueSettings();
    return normalizeLeagueSettings(await response.json());
  } catch {
    return emptyLeagueSettings();
  }
}
