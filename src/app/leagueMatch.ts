// 정규 리그 내 경기 (2026-10-26). 여름·겨울 리그 날(2·4·6·9·11·13·16일) 낮·황혼에 홈 오른쪽 아래 경기 버튼으로 연다.
// - 3판 2선, 판마다 스쿼드 6마리 중 3마리 (스쿼드는 결승과 같은 이번 리그 시즌 스쿼드, leagueFinal.ts finalSquad).
// - 시리즈를 이기면 1,000G (친선전과 같다). 순위표는 승 3 · 무 1 · 패 0.
// - 그날 낮·황혼에 치르지 않고 밤이 지나거나 날이 넘어가면 부전패 (사용자 결정 2026-10-26).
// - 예전에는 내 정규 경기가 20일에 레벨 비교로 자동 처리됐다. 그 세이브의 패배·무승부는 한 번만 승리로 고친다
//   (사용자 지시: '이미 일정상 리그가 진행되어서 패배 처리됐던 사람의 세이브는 전승으로'). migrateAutoLeagueLosses.
import type { CareerSaveV1, LeagueFixture } from '../shared/types';
import type { LeagueId } from './league';
import { withUpdatedAt } from './career';
import type { FriendlyGameResult, FriendlySeries } from './friendly';
import { seasonNameOf, weekdayOf } from './gameTime';
import { leagueRoundDays } from './leagueFixtures';
import { rebuildLeagueStandings } from './leagueStandings';
import { LEAGUE_BYE, playerLeague, STANDINGS_PLAYER_KEY } from './standings';

export const LEAGUE_WIN_GOLD = 1000;

export interface LeagueMatchToday {
  league: string;
  round: number;
  /** 내 몇 번째 경기인지 (부전승 라운드는 세지 않는다, 2026-10-27). 버튼·화면 'n차전' 표시용 */
  matchNo: number;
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
  // 경기일은 경기표 날짜로 본다 (2026-10-27: 6라운드로 바뀌어도 예전 7라운드 시즌의 13일 7차전은 치른다)
  const fixture = playerFixtures(career).find((entry) => entry.day === day && hasPlayer(entry) && !entry.played);
  if (!fixture) return null;
  return { league: playerLeague(career), round: fixture.round, matchNo: playerMatchNumber(career, fixture.round), day, foeId: foeOf(fixture), weekday: weekdayOf(day) };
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

/**
 * 내 경기 하나의 결과를 경기 기록에 적고, 순위표를 경기 기록에서 다시 계산한다 (winner: 'player' · 상대 id · null 무승부).
 * 이미 적힌 경기도 고칠 수 있다 (세이브 고치기용). 2026-10-27: 예전에는 승점만 더하고 빼서 최근 전적이 어긋났다.
 */
function settleFixture(career: CareerSaveV1, round: number, winner: string | null): CareerSaveV1 {
  const league = playerLeague(career);
  const fixtures = (career.league.fixturesByLeague?.[league] ?? []).map((fixture) => ({ ...fixture }));
  const fixture = fixtures.find((entry) => entry.round === round && hasPlayer(entry));
  if (!fixture) return career;
  fixture.played = true;
  fixture.winner = winner;
  const next: CareerSaveV1 = {
    ...career,
    league: {
      ...career.league,
      week: Math.max(career.league.week, round),
      fixturesByLeague: { ...career.league.fixturesByLeague, [league]: fixtures },
    },
  };
  return withUpdatedAt(rebuildLeagueStandings(next, league));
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
 * 내가 쉬는 라운드(예전 경기표에서 리그 인원이 홀수라 내 경기가 없는 라운드)는 그날이 되면 부전승으로 적는다 (2026-10-27).
 * 상대 칸에 LEAGUE_BYE 를 둔 경기 기록을 더하고 순위표를 다시 계산한다. 상금은 없다.
 */
export function settlePlayerByes(career: CareerSaveV1): CareerSaveV1 {
  if (!isLeagueSeason(career)) return career;
  const league = playerLeague(career);
  const fixtures = career.league.fixturesByLeague?.[league] ?? [];
  if (!fixtures.some(hasPlayer)) return career;
  const added: LeagueFixture[] = [];
  leagueRoundDays(career).forEach((day, index) => {
    const round = index + 1;
    if (day > career.player.day || fixtures.some((fixture) => fixture.round === round && hasPlayer(fixture))) return;
    added.push({ round, day, home: STANDINGS_PLAYER_KEY, away: LEAGUE_BYE, played: true, winner: STANDINGS_PLAYER_KEY });
  });
  if (added.length === 0) return career;
  const next: CareerSaveV1 = {
    ...career,
    league: { ...career.league, fixturesByLeague: { ...career.league.fixturesByLeague, [league]: [...fixtures, ...added] } },
  };
  return withUpdatedAt(rebuildLeagueStandings(next, league));
}

/**
 * 예전 7라운드 경기표에서 내가 쉬는 라운드를 마지막 경기일(13일 토)로 미룬다 (2026-10-27 사용자 지시:
 * '금 6차전 · 토 부전승 · 일 결승'). 쉬는 라운드와 마지막 라운드의 날짜를 모든 리그에서 맞바꾼다.
 * - 쉬는 라운드 날이 이미 지났으면(오늘 밤 포함) 그대로 둔다 — 마지막 라운드를 지난 날로 당기면 부전패가 된다.
 * - 마지막 라운드를 이미 하나라도 치렀으면 그대로 둔다.
 * - 미리 적어 둔 부전승 기록은 지우고 새 날에 다시 적는다(settlePlayerByes). 마지막 라운드가 옮겨 간 날은
 *   CPU 시뮬 기록에서 빼서, 그날 CPU 경기를 다시 돌릴 수 있게 한다.
 */
export function alignPlayerBye(career: CareerSaveV1): CareerSaveV1 {
  if (!isLeagueSeason(career)) return career;
  const days = leagueRoundDays(career);
  const last = days.length;
  if (last < 2) return career;
  let bye = 0;
  for (let round = 1; round < last; round++) {
    if (isPlayerByeRound(career, round)) {
      bye = round;
      break;
    }
  }
  if (!bye || isPlayerByeRound(career, last)) return career;
  const { day, period } = career.player;
  const byeDay = days[bye - 1];
  const lastDay = days[last - 1];
  if (byeDay > lastDay || byeDay < day || (byeDay === day && period === '밤')) return career;
  const all = career.league.fixturesByLeague ?? {};
  if (Object.values(all).some((list) => (list ?? []).some((fixture) => fixture.round === last && fixture.played))) return career;
  const fixturesByLeague: typeof all = {};
  for (const [id, list] of Object.entries(all) as [LeagueId, LeagueFixture[] | undefined][]) {
    if (!list) continue;
    fixturesByLeague[id] = list
      .filter((fixture) => !(fixture.round === bye && (fixture.home === LEAGUE_BYE || fixture.away === LEAGUE_BYE)))
      .map((fixture) =>
        fixture.round === bye ? { ...fixture, day: lastDay } : fixture.round === last ? { ...fixture, day: byeDay } : fixture,
      );
  }
  const next: CareerSaveV1 = {
    ...career,
    league: {
      ...career.league,
      fixturesByLeague,
      simulatedDays: (career.league.simulatedDays ?? []).filter((entry) => entry !== byeDay),
    },
  };
  return withUpdatedAt(rebuildLeagueStandings(next));
}

/**
 * 그 라운드가 내 몇 번째 경기인지 (2026-10-27): 앞 라운드 중 부전승은 세지 않는다.
 * 예전 7라운드 경기표에서 6라운드가 부전승이면 13일 7라운드는 '6차전'.
 */
export function playerMatchNumber(career: CareerSaveV1, round: number): number {
  let count = 0;
  for (let r = 1; r <= round; r++) if (!isPlayerByeRound(career, r)) count += 1;
  return Math.max(1, count);
}

/** 이 라운드가 내가 쉬는 라운드(부전승)인지. 경기표가 없으면 false */
export function isPlayerByeRound(career: CareerSaveV1, round: number): boolean {
  if (!isLeagueSeason(career)) return false;
  const fixtures = playerFixtures(career);
  if (!fixtures.some(hasPlayer)) return false;
  const mine = fixtures.find((fixture) => fixture.round === round && hasPlayer(fixture));
  return !mine || mine.home === LEAGUE_BYE || mine.away === LEAGUE_BYE;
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
