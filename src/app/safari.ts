// 사파리존: 맵 목록·해금, 들어갈 때 나오는 야생 (기본 10마리, 야생의 들판 5마리 — safariMonCount).
// - 맵 자료는 자료/ui/safari zone/map info.json → copy-assets 가 public/assets/data/safari_maps.json 으로 굽는다
//   (타입은 영문 키, '전체'는 'all').
// - 야생 레벨은 트레이너 등급에 따라 5 ~ 상한. 기본 모습만, 전설·환상·울트라비스트·패러독스 제외 — 단 브레이브·챔피언 등급이면
//   맵 타입에 맞는 전설류가 마리마다 3% 로 나온다(2026-10-27). 도구·친밀도로 진화한 종은 나오지 않는다(아기 진화 제외, safariBan).
//
//   진화 단계는 레벨에 맞춰 (wildEligible: 진화 레벨이 지났는데 진화 전 / 레벨이 안 됐는데 진화체 → 둘 다 안 나온다).
// - 맵 타입이 하나라도 걸치면 나온다 (전기·비행 맵에 비행/노말 가능). 'all' 이면 타입 제한 없음.
// - 개체는 프리배틀 야생과 같은 createWildOwned (개체값·성격·특성·성별 랜덤, 그 레벨에 배우는 기술 중 무작위 4개).
//   마리마다 1/512 로 이로치.
// - 해금은 세이브 flags['safari:<id>'] 에 적는다. 가격 0 인 맵(야생의 들판)은 처음부터 열려 있다.
// - 챔피언의 들판 (2026-10-29 사용자): 목록 맨 끝, 챔피언 트레이너가 되면 열린다(돈으로 못 연다, 등급으로 판단해 따로 적지 않는다).
//   야생의 들판 그림을 쓰고 모든 타입이 나오며(종족값 제한 없음) 전설·환상·울트라비스트·패러독스가 마리마다 5%.
import { rankColumn, rankOf } from './ranks';
import { ASSET_BASE, type RosterEntry } from '../assets/roster';
import { expProfileOf, wildEligible } from '../game/exp';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { createWildOwned, withUpdatedAt } from './career';

export interface SafariMap {
  id: string;
  name: string;
  tier: number;
  /** 해금 가격 (G). 0 이면 처음부터 열림 */
  price: number;
  /** 영문 타입 키 2개, 또는 ['all'] */
  types: string[];
  /** 그림을 빌려 오는 맵 id (없으면 자기 id) — 챔피언의 들판은 야생의 들판 그림 */
  image?: string;
  /** 이 등급이 되면 열린다 (돈으로 해금하지 않는다) */
  rank?: string;
  /** 전설류가 마리마다 나올 확률 (없으면 SAFARI_SPECIAL_RATE) */
  specialRate?: number;
}

/** 챔피언의 들판 (2026-10-29): 자료의 맵 목록(map info.json)에 없는 맵이라 여기서 덧붙인다 */
export const CHAMPION_FIELD: SafariMap = {
  id: 'map_champion',
  name: '챔피언의 들판',
  tier: 4,
  price: 0,
  types: ['all'],
  image: 'map_01',
  rank: '챔피언',
  specialRate: 0.05,
};

/** 한 번 들어가면 나오는 야생 수 (기본 5 — 2026-10-23 사용자 지시) */
export const SAFARI_MON_COUNT = 5;
/** 이로치로 나올 확률 (사용자 지정 2026-10-20: 1/512) */
export const SAFARI_SHINY_RATE = 1 / 512;
/** 모든 맵 기본 5마리 + 서식지 업그레이드 보너스 */
export function safariMonCount(_map: SafariMap, bonus = 0): number {
  return SAFARI_MON_COUNT + Math.max(0, bonus);
}
/** 야생 최소 레벨 */
export const SAFARI_MIN_LEVEL = 5;
/** 트레이너 등급 → 야생 최대 레벨 (주니어 10 · 슈퍼 20 · 하이퍼 30 · 마스터 40 · 브레이브 50 · 챔피언 65, 표는 src/app/ranks.ts) */
export const SAFARI_MAX_LEVEL: Record<string, number> = rankColumn('safariMax');

let mapsTask: Promise<SafariMap[]> | null = null;

/** 맵 목록 (한 번만 받는다) */
export function loadSafariMaps(): Promise<SafariMap[]> {
  mapsTask ??= fetch(`${ASSET_BASE}data/safari_maps.json`).then((response) => {
    if (!response.ok) throw new Error(`사파리 맵 목록을 읽지 못했습니다 (HTTP ${response.status}, npm run assets).`);
    return (response.json() as Promise<SafariMap[]>).then((maps) => [...maps.filter((map) => map.id !== CHAMPION_FIELD.id), CHAMPION_FIELD]);
  });
  mapsTask.catch(() => {
    mapsTask = null;
  });
  return mapsTask;
}

/** 목록 순서: 가격 오름차순, 같으면 id 순. 등급으로 열리는 맵(챔피언의 들판)은 맨 끝 */
export function sortSafariMaps(maps: SafariMap[]): SafariMap[] {
  return [...maps].sort((a, b) => Number(Boolean(a.rank)) - Number(Boolean(b.rank)) || a.price - b.price || a.id.localeCompare(b.id));
}

export function safariMapImage(map: SafariMap): string {
  return `${ASSET_BASE}safari/${map.image ?? map.id}.webp`;
}

export function safariThumb(map: SafariMap): string {
  return `${ASSET_BASE}safari/thumb/${map.image ?? map.id}.webp`;
}

/** 등급에 따른 야생 레벨 범위 [최소, 최대]. 모르는 등급(옛 세이브)은 주니어 */
export function safariLevelRange(rank: string | undefined): [number, number] {
  return [SAFARI_MIN_LEVEL, SAFARI_MAX_LEVEL[rank ?? ''] ?? SAFARI_MAX_LEVEL['주니어']];
}

const flagOf = (map: SafariMap): string => `safari:${map.id}`;

export function isSafariUnlocked(career: CareerSaveV1, map: SafariMap): boolean {
  if (map.rank) return rankOf(career.player.rank) === map.rank;
  return map.price <= 0 || career.flags[flagOf(map)] === true;
}

/** 해금: 돈을 내고 flags 에 적는다. 이미 열렸거나 돈이 모자라면 null */
export function unlockSafari(career: CareerSaveV1, map: SafariMap): CareerSaveV1 | null {
  if (map.rank || isSafariUnlocked(career, map) || career.player.money < map.price) return null;
  return withUpdatedAt({
    ...career,
    player: { ...career.player, money: career.player.money - map.price },
    flags: { ...career.flags, [flagOf(map)]: true },
  });
}

/** 이 맵·레벨에 나올 수 있는 종 */
export function safariPool(roster: RosterEntry[], map: SafariMap, level: number): RosterEntry[] {
  const any = map.types.includes('all');
  const maxBase = SAFARI_MAP_RULES[map.id]?.maxBaseTotal ?? Infinity;
  return roster.filter(
    (entry) =>
      entry.key === entry.no &&
      wildEligible(entry, level) &&
      !expProfileOf(entry).safariBan &&
      (any || entry.types.some((type) => map.types.includes(type))) &&
      baseTotal(entry) <= maxBase,
  );
}

/** 브레이브·챔피언 등급에서 마리마다 전설류가 나올 확률 (2026-10-27) */
export const SAFARI_SPECIAL_RATE = 0.03;

/** 전설류가 나오는 등급인지 (브레이브·챔피언) */
export function safariSpecialUnlocked(rank: string | undefined): boolean {
  const value = rankOf(rank);
  return value === '브레이브' || value === '챔피언';
}

/** 이 맵에 나올 수 있는 전설·환상·울트라비스트·패러독스 (기본 모습, 맵 타입·종족값 규칙은 같다) */
export function safariSpecialPool(roster: RosterEntry[], map: SafariMap): RosterEntry[] {
  const any = map.types.includes('all');
  const maxBase = SAFARI_MAP_RULES[map.id]?.maxBaseTotal ?? Infinity;
  return roster.filter(
    (entry) =>
      entry.key === entry.no &&
      Boolean(expProfileOf(entry).special) &&
      (any || entry.types.some((type) => map.types.includes(type))) &&
      baseTotal(entry) <= maxBase,
  );
}

/** 종족값 합 (6개). 값이 없으면 0 으로 본다 */
export function baseTotal(entry: RosterEntry): number {
  return (entry.base ?? []).reduce((sum, value) => sum + value, 0);
}

/**
 * 맵마다 덧붙는 출현 규칙 (사용자 지시 2026-10-21). note 는 맵 목록 설명 뒤에 붙는다.
 *  - 야생의 들판(map_01): 종족값 합 350 이하만 — 약한 포켓몬들만 출현한다.
 */
export const SAFARI_MAP_RULES: Record<string, { maxBaseTotal?: number; note?: string }> = {
  map_01: { maxBaseTotal: 350, note: '약한 포켓몬들만 출현합니다.' },
  // 챔피언의 들판 (2026-10-29): 종족값 제한 없음, 전설류 5%
  map_champion: { note: '전설·환상·울트라비스트·패러독스 포켓몬 출현률 5%' },
};

const randomInt = (low: number, high: number): number => low + Math.floor(Math.random() * (high - low + 1));

/**
 * 들어갈 때 나오는 야생: 마리마다 레벨을 범위에서 뽑고, 그 레벨의 후보에서 종을 고른다.
 * 그 레벨에 후보가 없으면(예: 높은 레벨에만 나오는 타입) 레벨을 다시 뽑는다.
 */
/**
 * 정해진 종으로 야생을 세운다 (스토리 예외 규칙 '사파리 출현 고정', 2026-10-25 튜토리얼).
 * 레벨·개체값·성격·이로치는 기본 사파리와 똑같이 무작위다. 게임에 없는 종은 건너뛴다.
 */
export function rollSafariFixed(
  byKey: Map<string, RosterEntry>,
  keys: readonly string[],
  rank: string | undefined,
  shinyRate = SAFARI_SHINY_RATE,
): { entry: RosterEntry; owned: OwnedPokemon }[] {
  const [low, high] = safariLevelRange(rank);
  const out: { entry: RosterEntry; owned: OwnedPokemon }[] = [];
  for (const key of keys) {
    const entry = byKey.get(key);
    if (!entry) continue;
    const owned = createWildOwned(entry, randomInt(low, high));
    owned.shiny = Math.random() < shinyRate;
    out.push({ entry, owned });
  }
  return out;
}

export function rollSafariMons(
  roster: RosterEntry[],
  map: SafariMap,
  rank: string | undefined,
  count = safariMonCount(map),
  shinyRate = SAFARI_SHINY_RATE,
  specialRate = map.specialRate ?? SAFARI_SPECIAL_RATE,
): { entry: RosterEntry; owned: OwnedPokemon }[] {
  const [low, high] = safariLevelRange(rank);
  const pools = new Map<number, RosterEntry[]>();
  const poolAt = (level: number): RosterEntry[] => {
    let pool = pools.get(level);
    if (!pool) {
      pool = safariPool(roster, map, level);
      pools.set(level, pool);
    }
    return pool;
  };
  const out: { entry: RosterEntry; owned: OwnedPokemon }[] = [];
  const special = safariSpecialUnlocked(rank) ? safariSpecialPool(roster, map) : [];
  for (let i = 0; i < count; i++) {
    // 브레이브·챔피언: 마리마다 3%(챔피언의 들판 5%) 로 전설류 (레벨은 같은 범위에서)
    if (special.length > 0 && Math.random() < specialRate) {
      const entry = special[Math.floor(Math.random() * special.length)];
      const owned = createWildOwned(entry, randomInt(low, high));
      owned.shiny = Math.random() < shinyRate;
      out.push({ entry, owned });
      continue;
    }
    for (let tries = 0; tries < 40; tries++) {
      const level = randomInt(low, high);
      const pool = poolAt(level);
      if (pool.length === 0) continue;
      const entry = pool[Math.floor(Math.random() * pool.length)];
      const owned = createWildOwned(entry, level);
      // 마리마다 1/512 로 이로치 (그림이 없는 종이어도 artOf 가 일반 그림으로 대신한다)
      owned.shiny = Math.random() < shinyRate;
      out.push({ entry, owned });
      break;
    }
  }
  return out;
}
