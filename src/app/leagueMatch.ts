// 정규 리그 내 경기 (2026-10-26). 여름·겨울 리그 날(2·4·6·9·11·13·16일) 낮·황혼에 홈 오른쪽 아래 경기 버튼으로 연다.
// - 3판 2선, 판마다 스쿼드 6마리 중 3마리 (스쿼드는 결승과 같은 이번 리그 시즌 스쿼드, leagueFinal.ts finalSquad).
// - 시리즈를 이기면 1,000G (친선전과 같다). 순위표는 승 3 · 무 1 · 패 0.
// - 그날 낮·황혼에 치르지 않고 밤이 지나거나 날이 넘어가면 부전패 (사용자 결정 2026-10-26).
// - 예전에는 내 정규 경기가 20일에 레벨 비교로 자동 처리됐다. 그 세이브의 패배·무승부는 한 번만 승리로 고친다
//   (사용자 지시: '이미 일정상 리그가 진행되어서 패배 처리됐던 사람의 세이브는 전승으로'). migrateAutoLeagueLosses.
import type { CareerSaveV1, LeagueFixture, TeamRecord } from '../shared/types';
import { withUpdatedAt } from './career';
import type { FriendlyGameResult, FriendlySeries } from './friendly';
import { seasonNameOf, weekdayOf } from './gameTime';
import { LEAGUE_MATCH_DAYS } from './leagueFixtures';
import { playerLeague, STANDINGS_PLAYER_KEY } from './standings';

export const LEAGUE_WIN_GOLD = 1000;

export interface LeagueMatchToday {
  league: string;
  round: number;
  day: number;
  foeId: string;
  weekday: string;
}

function isLeagueSeason(career: CareerSaveV1): boolean {
  const season = seasonNameOf(career.player.season);
  return (season === '여름' || season === '겨울') && career.league.season === career.player.season;
}

function playerFixtures(career: CareerSaveV1): LeagueFixture[] {
  return career.league.fixturesByLeague?.[playerLeague(career)] ?? [];
}

const hasPlayer = (fixture: LeagueFixture): boolean =>
  fixture.home === STANDINGS_PLAYER_KEY || fixture.away === STANDINGS_PLAYER_KEY;
const foeOf = (fixture: LeagueFixture): string => (fixture.home === STANDINGS_PLAYER_KEY ? fixture.away : fixture.home);

/** 오늘 낮·황혼에 치를 내 리그 경기 (없으면 null) */
export function leagueMatchToday(career: CareerSaveV1): LeagueMatchToday | null {
  if (!isLeagueSeason(career) || career.player.period === '밤') return null;
  const day = career.player.day;
  if (!(LEAGUE_MATCH_DAYS as readonly number[]).includes(day)) return null;
  const fixture = playerFixtures(career).find((entry) => entry.day === day && hasPlayer(entry) && !entry.played);
  if (!fixture) return null;
  return { league: playerLeague(career), round: fixture.round, day, foeId: foeOf(fixture), weekday: weekdayOf(day) };
}

// ---- 3판 2선 기록 (친선전과 같은 모양, flags 에 JSON) ----

const seriesKey = (season: number, round: number): string => `leagueSeries:${season}:${round}`;

export function leagueSeries(career: CareerSaveV1, round: number): FriendlySeries {
  const raw = career.flags[seriesKey(career.player.season, round)];
  if (typeof raw !== 'string' || !raw) return { results: [], teams: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<FriendlySeries>;
    return {
      results: Array.isArray(parsed.results)
        ? parsed.results.filter((v): v is FriendlyGameResult => v === 'W' || v === 'L' || v === 'D').slice(0, 3)
        : [],
      teams: Array.isArray(parsed.teams)
        ? parsed.teams.map((t) => (Array.isArray(t) ? t.filter((id): id is string => typeof id === 'string') : [])).slice(0, 3)
        : [],
    };
  } catch {
    return { results: [], teams: [] };
  }
}

export function recordLeagueGame(
  career: CareerSaveV1,
  round: number,
  result: FriendlyGameResult,
  teamIds: string[],
): { career: CareerSaveV1; series: FriendlySeries } {
  const before = leagueSeries(career, round);
  const series: FriendlySeries = {
    results: [...before.results, result].slice(0, 3),
    teams: [...before.teams, teamIds].slice(0, 3),
  };
  return {
    career: withUpdatedAt({ ...career, flags: { ...career.flags, [seriesKey(career.player.season, round)]: JSON.stringify(series) } }),
    series,
  };
}

// ---- 순위표 ----

type Outcome = 'win' | 'loss' | 'draw';

function applyRecord(record: TeamRecord | undefined, outcome: Outcome, sign: 1 | -1): TeamRecord {
  const next = { ...(record ?? { played: 0, wins: 0, losses: 0, draws: 0, points: 0 }) };
  next.played += sign;
  if (outcome === 'win') {
    next.wins += sign;
    next.points += 3 * sign;
  } else if (outcome === 'draw') {
    next.draws += sign;
    next.points += sign;
  } else {
    next.losses += sign;
  }
  return next;
}

function outcomeFor(team: string, winner: string | null | undefined): Outcome {
  if (winner === null) return 'draw';
  return winner === team ? 'win' : 'loss';
}

/**
 * 내 경기 하나의 결과를 적는다 (winner: 'player' · 상대 id · null 무승부).
 * 이미 적힌 경기면 예전 결과를 빼고 새 결과를 넣는다 (세이브 고치기용).
 */
function settleFixture(career: CareerSaveV1, round: number, winner: string | null): CareerSaveV1 {
  const league = playerLeague(career);
  const fixtures = (career.league.fixturesByLeague?.[league] ?? []).map((fixture) => ({ ...fixture }));
  const fixture = fixtures.find((entry) => entry.round === round && hasPlayer(entry));
  if (!fixture) return career;
  const records = { ...(career.league.standingsByLeague?.[league] ?? career.league.standings ?? {}) };
  for (const team of [fixture.home, fixture.away]) {
    if (fixture.played) records[team] = applyRecord(records[team], outcomeFor(team, fixture.winner), -1);
    records[team] = applyRecord(records[team], outcomeFor(team, winner), 1);
  }
  fixture.played = true;
  fixture.winner = winner;
  return withUpdatedAt({
    ...career,
    league: {
      ...career.league,
      week: Math.max(career.league.week, round),
      standings: records,
      standingsByLeague: { ...career.league.standingsByLeague, [league]: records },
      fixturesByLeague: { ...career.league.fixturesByLeague, [league]: fixtures },
    },
  });
}

/** 시리즈 결과로 오늘 경기를 적는다. 이기면 1,000G */
export function finishLeagueMatch(
  career: CareerSaveV1,
  round: number,
  foeId: string,
  winner: 'player' | 'foe' | null,
): { career: CareerSaveV1; gold: number } {
  const settled = settleFixture(career, round, winner === 'player' ? STANDINGS_PLAYER_KEY : winner === 'foe' ? foeId : null);
  const gold = winner === 'player' ? LEAGUE_WIN_GOLD : 0;
  return {
    career: gold ? { ...settled, player: { ...settled.player, money: settled.player.money + gold } } : settled,
    gold,
  };
}

/**
 * 치르지 못한 내 경기를 부전패로 적는다: 지난 날의 경기, 오늘 경기인데 이미 밤이면.
 * 리그 시즌이 아니면 그대로.
 */
export function forfeitMissedLeagueMatches(career: CareerSaveV1): CareerSaveV1 {
  if (!isLeagueSeason(career)) return career;
  const { day, period } = career.player;
  let next = career;
  for (const fixture of playerFixtures(career)) {
    if (fixture.played || !hasPlayer(fixture)) continue;
    if (fixture.day < day || (fixture.day === day && period === '밤')) {
      next = settleFixture(next, fixture.round, foeOf(fixture));
    }
  }
  return next;
}

const AUTO_FIX_KEY = 'leagueAutoLossFix:v1';

/**
 * 예전 자동 처리(20일 레벨 비교)로 진 내 정규 경기를 승리로 고친다 — 세이브마다 한 번만.
 * 고친 경기가 있으면 changed. 결승을 다시 짤지는 부르는 쪽이 정한다 (leagueFinal.ts 를 부르면 순환 import 가 되므로).
 */
export function migrateAutoLeagueLosses(career: CareerSaveV1): { career: CareerSaveV1; changed: boolean } {
  if (career.flags[AUTO_FIX_KEY]) return { career, changed: false };
  let next: CareerSaveV1 = { ...career, flags: { ...career.flags, [AUTO_FIX_KEY]: true } };
  let changed = false;
  if (isLeagueSeason(career)) {
    const { day, period } = career.player;
    for (const fixture of playerFixtures(career)) {
      if (!hasPlayer(fixture) || fixture.winner === STANDINGS_PLAYER_KEY) continue;
      // 자동 처리로 진(비긴) 경기, 그리고 경기 버튼이 없어 치를 수 없었던 지난 경기도 승리로
      const missed = !fixture.played && (fixture.day < day || (fixture.day === day && period === '밤'));
      if (!fixture.played && !missed) continue;
      next = settleFixture(next, fixture.round, STANDINGS_PLAYER_KEY);
      changed = true;
    }
  }
  return { career: withUpdatedAt(next), changed };
}
