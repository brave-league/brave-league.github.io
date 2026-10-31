// 커리어 세이브와 소유 포켓몬(개체)을 만드는 곳.
// - 첫 시작: 봄 0일 · 낮 · 500G · 주니어 트레이너, 고른 파트너 한 마리 (ui/starterScreen.ts)
// - 소유 포켓몬은 개체값·노력치·성격·특성·성별·기술·PP 를 모두 세이브에 적는다 (OwnedPokemon).
//   첫 파트너: Lv.5 · 개체값 6V(전부 31) · 성격/성별 랜덤 · 첫 번째 특성 · Lv.5 까지 레벨업으로 배우는 기술 (마지막 4개)
//   개발 홈에서 불러오는 포켓몬: Lv.50 · 개체값 0~31 랜덤 · 성격/성별/특성(숨겨진 특성 포함) 랜덤 · 배울 수 있는 기술 중 4개 랜덤

import type { RosterEntry } from '../assets/roster';
import { calcStats, defaultBuild, LEVEL_MAX, NATURES, STAT_KEYS, toStatBlock, type Build, type StatBlock } from '../game/build';
import { DATA, levelUpMovesAt } from '../game/data';
import { expForLevel, levelForExp } from '../game/exp';
import { rollGender } from '../game/gender';
import { normalizeTactics } from '../game/tactics';
import type { CareerSaveV1, OwnedPokemon, StatSpread } from '../shared/types';
import { nowIso } from './save';
import { favoritesFirst } from './favorites';

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // 아주 오래된 환경을 위한 대체 ID. 저장 안에서만 유일하면 된다.
  return `save-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface CreateCareerOptions {
  playerName: string;
  now?: Date;
}

/** 새 게임 세이브. 플레이어 이름은 화면에서 이미 검증해 넘긴다. */
export function createCareer(options: CreateCareerOptions): CareerSaveV1 {
  const name = options.playerName.trim();
  if (name.length === 0) throw new Error('플레이어 이름을 입력해 주세요.');
  const at = (options.now ?? new Date()).toISOString();
  return {
    version: 1,
    saveId: newId(),
    createdAt: at,
    updatedAt: at,
    player: {
      name,
      money: 0,
      day: 1,
      season: 1,
      reputation: 0,
      battleSpeed: 1,
    },
    owned: [],
    party: [],
    boxes: [],
    inventory: {},
    inventoryOrder: [],
    league: {
      season: 1,
      week: 1,
      schedule: [],
      standings: {},
    },
    // 새 세이브는 처음부터 14일 달력 (src/app/seasonMigration.ts SEASON14_FLAG — 순환 import 를 피해 글자로 둔다)
    flags: { 'season14:v1': true },
    // 스토리 '한 번만' 완료 기록은 세이브(스토리 진행)에만 둔다 — 새 세이브는 항상 비어 있다.
    story: { active: null, done: {} },
    news: { items: [], lastWeekKey: '', lastSeenKey: '', champion: '레드' },
    training: { gear: 0, safety: 0, space: 0 },
    center: { facility: 0, nurse: 0 },
    partTimeUpgrades: { career: 0, skill: 0, knowhow: 0 },
    safariUpgrades: { balls: 0, ballTier: 0, habitat: 0, friendly: 0 },
    battleUpgrades: { intermediate: false, advanced: false, exp: 0 },
    explorationUpgrades: { device: 0, quick: 0, water: 0, smell: 0 },
    pendingEarlyDischarges: [],
    pendingNormalDischarges: [],
    hatchery: { eggs: [] },
    hatcheryUpgrades: { temperature: 0, nest: 0, environment: 0 },
    ranch: {
      animals: [{ id: 'ranch-miltank-1', kind: 'miltank', slot: 0, ready: false }],
    },
  };
}

/** 저장 직전에 항상 updatedAt을 새로 찍는다. */
export function withUpdatedAt(career: CareerSaveV1): CareerSaveV1 {
  return { ...career, updatedAt: nowIso() };
}

/**
 * roster 항목 하나로 세이브에 넣을 포켓몬 한 마리를 만든다. 능력·기술은 선택 화면의 기본값(defaultBuild)과 같고,
 * 성별은 종의 성비로 뽑는다. 이로치는 아니고 HP 는 가득 찬 채다.
 */
/** 첫 파트너의 레벨 */
export const STARTER_LEVEL = 5;
/** 개발 홈에서 불러오는 포켓몬의 레벨 */
export const DEV_LEVEL = 50;
/** 개체값 최대 */
const IV_MAX = 31;

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** 목록에서 겹치지 않게 n 개를 무작위로 */
function sample<T>(list: readonly T[], n: number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

const spread = (value: (key: string) => number): StatSpread => toStatBlock(STAT_KEYS.map((key) => value(key))) as StatSpread;

/** 소유 포켓몬을 배틀용 Build 로 (기술은 세이브 값, 작전은 개체별 저장값 — 없으면 기본값) */
export function buildOfOwned(entry: RosterEntry, mon: OwnedPokemon): Build {
  const base = defaultBuild(entry);
  return {
    ...base,
    level: mon.level,
    nature: mon.nature ?? base.nature,
    ev: (mon.evs as StatBlock | undefined) ?? base.ev,
    iv: (mon.ivs as StatBlock | undefined) ?? toStatBlock(STAT_KEYS.map(() => IV_MAX)),
    ability: mon.ability || base.ability,
    moves: [...mon.moves],
    tactics: normalizeTactics(mon.tactics),
    friendship: mon.friendship,
    item: mon.item,
  };
}

/** 소유 포켓몬의 실제 능력치 (레벨·개체값·노력치·성격) */
export function ownedStats(entry: RosterEntry, mon: OwnedPokemon): StatBlock {
  return calcStats(entry, buildOfOwned(entry, mon));
}

/** 개체 하나를 만든다 (모든 필드를 채운다). HP 는 가득 */
function makeOwned(
  entry: RosterEntry,
  fields: Pick<OwnedPokemon, 'level' | 'ivs' | 'nature' | 'ability' | 'moves' | 'gender'>,
  now: Date,
): OwnedPokemon {
  const mon: OwnedPokemon = {
    id: newId(),
    speciesKey: entry.key,
    level: fields.level,
    exp: expForLevel(entry.no, fields.level),
    ivs: fields.ivs,
    evs: spread(() => 0),
    nature: fields.nature,
    ability: fields.ability,
    moves: fields.moves,
    pp: fields.moves.map((id) => DATA.moves[id]?.pp ?? 0),
    item: null,
    friendship: 0,
    gender: fields.gender,
    shiny: false,
    hp: 1,
    status: 'none',
    fatigue: 0,
    acquiredAt: now.toISOString(),
  };
  mon.hp = ownedStats(entry, mon).hp;
  return mon;
}

/**
 * 첫 파트너: Lv.5 · 개체값 전부 31 · 성격/성별 랜덤 · 첫 번째 특성.
 * 기술은 Lv.5 까지 레벨업으로 배우는 기술 중 마지막 4개 (원작처럼 최근에 배운 것이 남는다).
 * 레벨업 표가 없으면 그 레벨의 기본 기술(선택 화면의 추천 기술)을 쓴다.
 */
export function createStarterOwned(entry: RosterEntry, now: Date = new Date()): OwnedPokemon {
  const learned = levelUpMovesAt(entry.dataId, STARTER_LEVEL).slice(-4);
  return makeOwned(
    entry,
    {
      level: STARTER_LEVEL,
      ivs: spread(() => IV_MAX),
      nature: pick(NATURES).id,
      ability: entry.abilities[0]?.id ?? '',
      moves: learned.length > 0 ? learned : defaultBuild(entry).moves,
      gender: rollGender(entry.genderRate),
    },
    now,
  );
}

/**
 * 개발 홈에서 불러오는 포켓몬: Lv.50 · 개체값 0~31 각각 랜덤 · 성격/성별 랜덤 · 특성은 가질 수 있는 것 중 랜덤
 * (숨겨진 특성 포함) · 기술은 배울 수 있는 기술 중 이 게임에 있는 것에서 4개 랜덤. 노력치 0, 이로치 아님.
 */
export function createDevOwned(entry: RosterEntry, now: Date = new Date()): OwnedPokemon {
  const learnable = (entry.dataId ? (DATA.learnsets[entry.dataId] ?? []) : []).filter((id) => DATA.moves[id]);
  const moves = sample(learnable, 4);
  return makeOwned(
    entry,
    {
      level: DEV_LEVEL,
      ivs: spread(() => Math.floor(Math.random() * (IV_MAX + 1))),
      nature: pick(NATURES).id,
      ability: entry.abilities.length > 0 ? pick(entry.abilities).id : '',
      moves: moves.length > 0 ? moves : defaultBuild(entry).moves,
      gender: rollGender(entry.genderRate),
    },
    now,
  );
}

/** 공격기(변화기가 아닌 기술)인지 */
function isAttackMove(id: string): boolean {
  const move = DATA.moves[id];
  return Boolean(move?.usable) && move.category !== 'Status';
}

/** 변화기만 남았을 때 마지막 한 칸을 채울 공격기 후보 */
const FALLBACK_ATTACKS = ['tackle', 'scratch', 'pound', 'watergun', 'ember', 'vinewhip'];

/**
 * 야생이 그 레벨에 들고 나올 기술: 레벨업으로 배우는 사용 가능 기술 중 무작위 4개.
 * - 4개가 모두 변화기면 공격기 하나로 바꾼다 (사용자 규칙: 전부 변화기인 야생은 없다).
 * - 그 레벨에 공격기가 하나도 없으면 가장 기본적인 공격기로 한 칸을 채운다.
 * - 배울 기술이 4개 미만이면 있는 만큼만 쓴다.
 */
function wildMovesAt(entry: RosterEntry, level: number): string[] {
  const learned = levelUpMovesAt(entry.dataId, level).filter((id) => DATA.moves[id]?.usable);
  const fallback = defaultBuild(entry).moves.filter((id) => DATA.moves[id]?.usable);
  const pool = learned.length > 0 ? learned : fallback;
  const moves = sample(pool, Math.min(4, pool.length));
  if (moves.length === 0) {
    const attack = FALLBACK_ATTACKS.find((id) => isAttackMove(id));
    return attack ? [attack] : moves;
  }
  if (moves.every((id) => !isAttackMove(id))) {
    const attack = [...pool, ...fallback, ...FALLBACK_ATTACKS].find(
      (id) => isAttackMove(id) && !moves.includes(id),
    );
    if (attack) moves[moves.length - 1] = attack;
  }
  return moves;
}

/**
 * 프리배틀의 야생 포켓몬: 지정한 레벨 · 개체값 0~31 랜덤 · 노력치 0 · 성격/성별/특성 랜덤.
 * 기술은 그 레벨에 배우는 기술 중 무작위 4개 (전부 변화기가 되지 않게).
 * 이로치·도구는 없고, HP 는 가득 찬 채로 시작한다.
 */
export function createWildOwned(entry: RosterEntry, level: number, now: Date = new Date()): OwnedPokemon {
  const capped = Math.max(1, Math.min(LEVEL_MAX, Math.floor(level)));
  const mon = makeOwned(
    entry,
    {
      level: capped,
      ivs: spread(() => Math.floor(Math.random() * (IV_MAX + 1))),
      nature: pick(NATURES).id,
      ability: entry.abilities.length > 0 ? pick(entry.abilities).id : '',
      moves: wildMovesAt(entry, capped),
      gender: rollGender(entry.genderRate),
    },
    now,
  );
  mon.friendship = 0;
  return mon;
}

/** 옛 세이브의 소유 포켓몬에 빠진 값을 채운다 (개체값이 없으면 31, 노력치가 없으면 0) */
export function normalizeOwned(mon: OwnedPokemon, entry?: RosterEntry): OwnedPokemon {
  const moves = [...mon.moves];
  const pp = moves.map((id, i) => {
    const value = mon.pp?.[i];
    return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : (DATA.moves[id]?.pp ?? 0);
  });
  // 레벨업 대기 기술: 이 게임에서 쓸 수 있고 아직 모르는 기술만 남긴다 (중복 제거).
  const hasMoveData = Object.keys(DATA.moves).length > 0;
  const pending = (mon.pendingMoves ?? []).filter((id, i, list) => {
    if (list.indexOf(id) !== i || moves.includes(id)) return false;
    return hasMoveData ? Boolean(DATA.moves[id]?.usable) : true;
  });
  let level = Math.max(1, Math.min(LEVEL_MAX, Math.floor(mon.level) || 1));
  let exp = Number.isFinite(mon.exp) ? Math.max(0, Math.floor(mon.exp)) : 0;
  // 옛 세이브는 exp 가 0 이었다. 지금 레벨의 시작 경험치보다 작지 않게 맞추고,
  // 쌓인 경험치가 다음 레벨을 넘었으면 레벨도 따라 올린다.
  if (entry) {
    exp = Math.max(exp, expForLevel(entry.no, level));
    level = levelForExp(entry.no, exp);
  }
  const learnedMoves = [...new Set([...(mon.learnedMoves ?? []), ...moves, ...pending])].filter((id) =>
    hasMoveData ? Boolean(DATA.moves[id]?.usable) : true,
  );
  return {
    ...mon,
    level,
    exp,
    ivs: mon.ivs ?? spread(() => IV_MAX),
    evs: mon.evs ?? spread(() => 0),
    nature: mon.nature ?? 'hardy',
    moves,
    pp,
    pendingMoves: pending,
    learnedMoves,
    // 옛 세이브에는 없던 값이라 기본 작전으로 채운다 (선택 화면의 '맡김·맡김·보통').
    tactics: normalizeTactics(mon.tactics),
  };
}

/** 첫 시작 세이브: 봄 0일 · 낮 · 500G · 주니어 트레이너, 고른 파트너 한 마리. '파트너를 골랐다'고 적는다. */
export function createStarterCareer(
  playerName: string,
  partner: RosterEntry,
  now: Date = new Date(),
  portrait?: 'male' | 'female',
): CareerSaveV1 {
  const career = createCareer({ playerName, now });
  const mon = createStarterOwned(partner, now);
  return {
    ...career,
    player: {
      ...career.player,
      season: 1,
      day: 1,
      period: '낮',
      rank: '주니어',
      money: 500,
      ...(portrait ? { portrait } : {}),
    },
    owned: [mon],
    party: [mon.id],
    flags: { ...career.flags, starterChosen: true },
  };
}

/** 파트너를 이미 골랐는지 (첫 시작 화면을 건너뛸지) */
export function hasChosenStarter(career: CareerSaveV1 | null): boolean {
  return Boolean(career?.flags.starterChosen) && (career?.party.length ?? 0) > 0;
}

/** 세이브의 파티에 있는 포켓몬들 (파티 순서, 빠진 값은 채운다) */
export function partyMons(career: CareerSaveV1, byKey?: Map<string, RosterEntry>): OwnedPokemon[] {
  return ranchOrder(career).map((mon) => normalizeOwned(mon, byKey?.get(mon.speciesKey)));
}

/**
 * 목장 포켓몬을 박스 화면 목장 칸에 넣어 둔 순서(career.party)대로, 즐겨찾기를 앞으로 (세이브 속 개체 그대로).
 * 2026-10-31 사용자: 어떤 메뉴든 고르는 포켓몬은 이 순서로. 잡은 순서(career.owned)로 늘어놓던 탐험·연구소·도구 사용도 이것을 쓴다.
 */
export function ranchOrder(career: CareerSaveV1): OwnedPokemon[] {
  const byId = new Map(career.owned.map((mon) => [mon.id, mon]));
  return favoritesFirst(career.party.map((id) => byId.get(id)).filter((mon): mon is OwnedPokemon => Boolean(mon)));
}

/**
 * 포켓몬 목록 [▲][▼] (2026-10-31 사용자): 보이는 순서(ranchOrder)에서 바로 앞/뒤 포켓몬과 자리를 바꾼다.
 * 즐겨찾기 묶음과 아닌 묶음 사이는 넘지 않는다(넘어도 즐겨찾기가 앞으로 다시 모이므로). 못 옮기면 null.
 * career.party 에서는 두 자리만 맞바꿔 박스 화면 목장 칸의 나머지 순서는 그대로 둔다.
 */
export function moveInRanch(career: CareerSaveV1, monId: string, step: -1 | 1): CareerSaveV1 | null {
  const shown = ranchOrder(career);
  const at = shown.findIndex((mon) => mon.id === monId);
  const other = shown[at + step];
  if (at < 0 || !other || Boolean(other.favorite) !== Boolean(shown[at].favorite)) return null;
  const party = [...career.party];
  const a = party.indexOf(monId);
  const b = party.indexOf(other.id);
  if (a < 0 || b < 0) return null;
  [party[a], party[b]] = [party[b], party[a]];
  return withUpdatedAt({ ...career, party });
}

/**
 * 배틀이 끝난 뒤 파티 전원을 회복한다: HP 최대, PP 최대, 상태이상 없음.
 * (프리배틀은 저장된 HP/PP와 무관하게 항상 가득 찬 상태로 시작하고, 끝나면 이 함수로 회복한다.)
 */
export function healParty(career: CareerSaveV1, byKey: Map<string, RosterEntry>): CareerSaveV1 {
  const party = new Set(career.party);
  return withUpdatedAt({
    ...career,
    owned: career.owned.map((mon) => {
      if (!party.has(mon.id)) return mon;
      const entry = byKey.get(mon.speciesKey);
      const normalized = normalizeOwned(mon, entry);
      const hp = entry ? ownedStats(entry, normalized).hp : normalized.hp;
      return {
        ...normalized,
        hp,
        pp: normalized.moves.map((id) => DATA.moves[id]?.pp ?? 0),
        status: 'none',
      };
    }),
  });
}
