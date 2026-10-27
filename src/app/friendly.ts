// 봄·가을 친선전 (2026-10-21 사용자 규칙).
// - 봄/가을 1·2주차 토요일(6·13일) 낮·황혼에 1회 (2026-10-27 한 계절 14일). 3v3 3판 2선, 승리 1,000G, 1주 1회. 끝나면 그날 저녁까지.
// - 주니어~마스터: 상대 로스터 레벨 1주차 -10 / 2주차 0 (2026-10-27, 예전 -10 / -5 / 0). 레벨 미달 진화는 전 단계로, 그 레벨에 못 배우는 기술은 뺀다.
// - 브레이브: 로스터 그대로, 양쪽 Lv.50 상한만. 퇴화·기술 삭제 없음.
// - 상대는 플레이어의 현재 리그 트레이너 중 시드 셔플로 3명. 같은 세이브·시즌이면 같은 상대.
import type { RosterEntry } from '../assets/roster';
import type { WildOpponent } from './freeBattle';
import { friendlyDoneKey } from './matchDay';
import { WEEKS_PER_SEASON } from './gameTime';
import { seasonMembership } from './leagueFixtures';
import { withUpdatedAt } from './career';
import {
  rosterFor,
  type LeagueId,
  type LeagueMember,
  type LeagueSettings,
  type LeagueTrainer,
} from './league';
import { devolve, sameSlotAbility } from './leagueFill';
import { rankOf } from './ranks';
import { enemyOwned } from './titleMatch';
import { DATA } from '../game/data';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';

/** 주차별 상대 레벨 하락 (1주차 -10, 2주차 0) */
export const FRIENDLY_DROPS = [10, 0] as const;
export const FRIENDLY_WIN_GOLD = 1000;
export const FRIENDLY_SQUAD_SIZE = 6;
export const FRIENDLY_TEAM_SIZE = 3;
/** 6마리를 다 채우지 않아도 확정 가능. 2026-10-26 사용자 지시: 1마리만 내보내는 경기도 가능 → 스쿼드도 1마리부터 */
export const FRIENDLY_SQUAD_MIN = 1;
/** 경기에 내보낼 수 있는 최소 마리 (튜토리얼 시험은 화면에서 3마리를 요구한다) */
export const FRIENDLY_TEAM_MIN = 1;

export { friendlyStatus, friendlyStatusText, type FriendlyStatus } from './matchDay';
export type { FriendlyStatusKind } from './matchDay';

export interface FriendlyWeekPlan {
  week: number;
  league: LeagueId;
  /** 상대 로스터에서 뺀 레벨 (브레이브는 0) */
  drop: number;
  trainer: LeagueTrainer;
  /** 변환(레벨·퇴화·기술)을 마친 상대 로스터 6마리 */
  members: LeagueMember[];
}

/** 친선전 3판 2선 — 한 경기 결과와 그 경기 출전 3마리(피로도는 시리즈 끝에 한 번). */
export type FriendlyGameResult = 'W' | 'L' | 'D';
export interface FriendlySeries {
  results: FriendlyGameResult[];
  teams: string[][];
}
export interface FriendlySeriesScore {
  wins: number;
  losses: number;
  draws: number;
  total: number;
  done: boolean;
  winner: 'player' | 'foe' | null;
}
const friendlySeriesKey = (season: number, week: number): string => `friendlySeries:${season}:${week}`;

export function friendlySeries(career: CareerSaveV1, season: number, week: number): FriendlySeries {
  const raw = career.flags[friendlySeriesKey(season, week)];
  if (typeof raw !== 'string' || !raw) return { results: [], teams: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<FriendlySeries>;
    const results = Array.isArray(parsed.results)
      ? parsed.results.filter((value): value is FriendlyGameResult => value === 'W' || value === 'L' || value === 'D').slice(0, 3)
      : [];
    const teams = Array.isArray(parsed.teams)
      ? parsed.teams
          .map((team) => (Array.isArray(team) ? team.filter((id): id is string => typeof id === 'string') : []))
          .slice(0, 3)
      : [];
    return { results, teams };
  } catch {
    return { results: [], teams: [] };
  }
}

export function friendlySeriesScore(results: FriendlyGameResult[]): FriendlySeriesScore {
  const wins = results.filter((result) => result === 'W').length;
  const losses = results.filter((result) => result === 'L').length;
  const draws = results.filter((result) => result === 'D').length;
  const done = wins >= 2 || losses >= 2 || results.length >= 3;
  return {
    wins,
    losses,
    draws,
    total: 3,
    done,
    winner: done ? (wins >= 2 ? 'player' : losses >= 2 ? 'foe' : null) : null,
  };
}

/** 한 경기 결과를 시리즈에 남긴다. 시리즈는 3경기(2승 선취)까지. */
export function recordFriendlyGame(
  career: CareerSaveV1,
  season: number,
  week: number,
  result: FriendlyGameResult,
  teamIds: string[],
): { career: CareerSaveV1; series: FriendlySeries } {
  const before = friendlySeries(career, season, week);
  const series: FriendlySeries = {
    results: [...before.results, result].slice(0, 3),
    teams: [...before.teams, teamIds].slice(0, 3),
  };
  return {
    career: withUpdatedAt({
      ...career,
      flags: { ...career.flags, [friendlySeriesKey(season, week)]: JSON.stringify(series) },
    }),
    series,
  };
}

const friendlySquadKey = (season: number): string => `friendlySquad:${season}`;

/** 플레이어 등급 → 리그. 챔피언은 브레이브 로스터를 쓴다. */
export function leagueOfRank(rank: string | null | undefined): LeagueId {
  switch (rankOf(rank)) {
    case '주니어':
      return 'junior';
    case '슈퍼':
      return 'super';
    case '하이퍼':
      return 'hyper';
    case '마스터':
      return 'master';
    default:
      return 'brave';
  }
}

export function friendlyDrop(league: LeagueId, week: number): number {
  if (league === 'brave') return 0;
  const index = Math.min(FRIENDLY_DROPS.length, Math.max(1, Math.floor(week))) - 1;
  return FRIENDLY_DROPS[index] ?? 0;
}

export function friendlyRuleText(league: LeagueId, drop: number): string {
  return league === 'brave' ? '경기 Lv.50 조정' : `상대 Lv. −${drop}`;
}

/** 저 6마리 스쿼드 (지금 파티에 있는 ID만, 저장 순서). 6마리가 아니면 화면에서 다시 고른다. */
export function friendlySquad(career: CareerSaveV1, party: OwnedPokemon[]): OwnedPokemon[] {
  const raw = career.flags[friendlySquadKey(career.player.season)];
  if (typeof raw !== 'string') return [];
  const byId = new Map(party.map((mon) => [mon.id, mon]));
  const picked: OwnedPokemon[] = [];
  for (const id of raw.split(',')) {
    const mon = byId.get(id);
    if (mon && !picked.some((other) => other.id === mon.id)) picked.push(mon);
  }
  return picked.slice(0, FRIENDLY_SQUAD_SIZE);
}

export function setFriendlySquad(career: CareerSaveV1, ids: string[]): CareerSaveV1 {
  if (ids.length < FRIENDLY_SQUAD_MIN || ids.length > FRIENDLY_SQUAD_SIZE) {
    throw new Error(`친선전 스쿼드는 ${FRIENDLY_SQUAD_MIN}~${FRIENDLY_SQUAD_SIZE}마리여야 합니다.`);
  }
  if (new Set(ids).size !== ids.length) throw new Error('같은 포켓몬을 두 번 넣을 수 없습니다.');
  return withUpdatedAt({
    ...career,
    flags: { ...career.flags, [friendlySquadKey(career.player.season)]: ids.join(',') },
  });
}

/**
 * 이번 시즌 친선전 주별 계획 (2주). 상대는 현재 리그 트레이너를 저장 ID+시즌 시드로 섞어 주마다 한 명.
 * 로스터가 빈 트레이너는 뺀다. 같은 세이브·시즌이면 항상 같은 상대가 나온다.
 */
export function friendlySchedule(
  career: CareerSaveV1,
  settings: LeagueSettings,
  byKey: Map<string, RosterEntry>,
): FriendlyWeekPlan[] {
  if (!career.saveId) return [];
  const league = leagueOfRank(career.player.rank);
  // 다가올 리그 시즌에 같은 리그가 될 트레이너 (지난 시즌 승강 반영, 2026-10-27)
  const members = new Set(seasonMembership(career, settings)[league]);
  const pool = settings.trainers.filter(
    (trainer) => members.has(trainer.id) && rosterFor(trainer, league).members.length > 0,
  );
  if (pool.length === 0) return [];
  const baseByNo = new Map<string, RosterEntry>();
  for (const entry of byKey.values()) if (entry.key === entry.no) baseByNo.set(entry.no, entry);
  const picked = shuffle(pool, hash(`${career.saveId}:${career.player.season}:${league}`));
  return Array.from({ length: WEEKS_PER_SEASON }, (_, index) => index + 1).map((week) => {
    const trainer = picked[(week - 1) % picked.length];
    const { members } = rosterFor(trainer, league);
    const drop = friendlyDrop(league, week);
    return {
      week,
      league,
      drop,
      trainer,
      members: drop > 0 ? members.map((member) => transformMember(member, drop, byKey, baseByNo)) : members,
    };
  });
}

/** 상대 6마리 중 실제로 내보낼 3마리 (레벨 높은 순). 화면에는 6마리만 보여 준다. */
export function friendlyBattleMembers(plan: FriendlyWeekPlan): LeagueMember[] {
  return [...plan.members].sort((a, b) => b.level - a.level).slice(0, FRIENDLY_TEAM_SIZE);
}

/** 배틀용 상대 3마리. 브레이브는 enemyOwned 가 Lv.50 상한을 적용한다. */
export function friendlyFoes(
  plan: FriendlyWeekPlan,
  byKey: Map<string, RosterEntry>,
  rules: Parameters<typeof enemyOwned>[2] = {},
  /** 이번 판에 낼 3마리 (다전제에서 CPU 가 고친 스쿼드, src/app/cpuSeriesSquad.ts). 없으면 1판 규칙 */
  members: LeagueMember[] = friendlyBattleMembers(plan),
): WildOpponent[] {
  const foes: WildOpponent[] = [];
  for (const member of members) {
    const entry = byKey.get(member.species);
    if (!entry) continue;
    const owned = enemyOwned(member, entry, rules);
    foes.push({ entry, owned, level: owned.level });
  }
  return foes;
}

export function friendlyOutcome(
  career: CareerSaveV1,
  won: boolean,
  season: number,
  week: number,
): { career: CareerSaveV1; gold: number } {
  const gold = won ? FRIENDLY_WIN_GOLD : 0;
  const flags = { ...career.flags, [friendlyDoneKey(season, week)]: true };
  return {
    career: withUpdatedAt({
      ...career,
      player: { ...career.player, money: career.player.money + gold },
      flags,
    }),
    gold,
  };
}

/**
 * 레벨을 drop 만큼 내린 상대 로스터 한 마리.
 * 진화 요구 레벨 미달이면 전 단계로, 그 레벨에 못 배우는 기술은 지운다. 전부 지워지면 발버둥.
 */
export function transformMember(
  member: LeagueMember,
  drop: number,
  byKey: Map<string, RosterEntry>,
  baseByNo: Map<string, RosterEntry>,
): LeagueMember {
  const level = Math.max(1, member.level - drop);
  const entry = byKey.get(member.species);
  if (!entry) return { ...member, level };
  const target = entry.key === entry.no ? devolve(entry, level, baseByNo) : entry;
  const moves = member.moves.filter((id) => moveAvailableAt(target, id, level));
  const item = member.item;
  const megaOk =
    !item ||
    DATA.items[item]?.kind !== 'megaStone' ||
    DATA.items[item]?.mega?.split('-')[0] === target.no;
  return {
    ...member,
    species: target.key,
    level,
    ability: sameSlotAbility(member.ability, entry, target),
    moves: moves.length > 0 ? moves : ['struggle'],
    item: megaOk ? item : null,
  };
}

/** 그 종이 그 레벨에 그 기술을 배울 수 있는가. 레벨업 표에 없으면 TM·유전·가르침으로 보고 남긴다. */
function moveAvailableAt(entry: RosterEntry, moveId: string, level: number): boolean {
  const learnset = entry.dataId ? DATA.learnsets[entry.dataId] : undefined;
  if (learnset && !learnset.includes(moveId)) return false;
  const table = entry.dataId ? DATA.levelup[entry.dataId] : undefined;
  if (!table) return true;
  const levels = table.filter(([, id]) => id === moveId).map(([at]) => at);
  if (levels.length === 0) return true;
  return levels.some((at) => at === 0 || at <= level);
}

/** 트레이너 3명을 고르는 시드 셔플 (같은 입력이면 같은 순서). */
function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let state = seed || 1;
  for (let i = out.length - 1; i > 0; i -= 1) {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    const j = Math.floor(r * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
