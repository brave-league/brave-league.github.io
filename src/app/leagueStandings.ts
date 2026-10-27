// 리그 순위표 계산 (2026-10-27). 순위표의 단 하나의 근거는 경기 기록(fixturesByLeague)이다.
// - CPU 경기 시뮬레이션(leagueSim.ts)과 내 경기(leagueMatch.ts)가 같은 규칙(applyResult)으로 승·무·패·승점·최근 전적을 적는다.
// - rebuildLeagueStandings: 경기 기록에서 순위표를 처음부터 다시 계산한다. 예전 세이브에서 내 경기 결과가 최근 전적에
//   빠졌거나 승점이 어긋난 순위표를 불러올 때 바로잡는다 (사용자 보고: 승점이 이상하게 기록됨). 맞는 세이브는 그대로다.
import type { CareerSaveV1, LeagueFixture, TeamRecord } from '../shared/types';
import { LEAGUE_IDS, type LeagueId } from './league';
import { LEAGUE_BYE, playerLeague, STANDINGS_PLAYER_KEY } from './standings';
import { withUpdatedAt } from './career';

/** 한 경기의 승자: home/away/draw */
export type MatchWinner = 'home' | 'away' | 'draw';

export function compareRecord(a: TeamRecord, b: TeamRecord): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.wins !== a.wins) return b.wins - a.wins;
  if (b.draws !== a.draws) return b.draws - a.draws;
  if (a.losses !== b.losses) return a.losses - b.losses;
  return 0;
}

function recordOf(records: Record<string, TeamRecord>, id: string): TeamRecord {
  records[id] ??= { played: 0, wins: 0, losses: 0, draws: 0, points: 0 };
  return records[id];
}

function addForm(record: TeamRecord, result: 'W' | 'D' | 'L'): void {
  record.form = [...(record.form ?? []), result].slice(-5);
}

/** 라운드 시작 전 순위를 previousRank 로 남긴다 (내 행은 비운다) */
export function preparePreviousRanks(records: Record<string, TeamRecord>): void {
  const sorted = Object.entries(records).sort(([, a], [, b]) => compareRecord(a, b));
  sorted.forEach(([id, record], index) => {
    if (id === STANDINGS_PLAYER_KEY) {
      delete record.previousRank;
      return;
    }
    record.previousRank = index + 1;
  });
}

export function applyResult(
  records: Record<string, TeamRecord>,
  homeId: string,
  awayId: string,
  winner: MatchWinner,
): void {
  const home = recordOf(records, homeId);
  const away = recordOf(records, awayId);
  home.played += 1;
  away.played += 1;
  if (winner === 'home') {
    home.wins += 1;
    home.points += 3;
    away.losses += 1;
    addForm(home, 'W');
    addForm(away, 'L');
  } else if (winner === 'away') {
    away.wins += 1;
    away.points += 3;
    home.losses += 1;
    addForm(away, 'W');
    addForm(home, 'L');
  } else {
    home.draws += 1;
    away.draws += 1;
    home.points += 1;
    away.points += 1;
    addForm(home, 'D');
    addForm(away, 'D');
  }
}

/** 경기 기록의 winner(팀 id · null) → home/away/draw */
function winnerSide(fixture: LeagueFixture): MatchWinner {
  if (fixture.winner === fixture.home) return 'home';
  if (fixture.winner === fixture.away) return 'away';
  return 'draw';
}

/** 한 리그의 순위표를 경기 기록에서 다시 계산한다 (라운드 순서대로, 라운드마다 직전 순위를 남긴다) */
export function standingsFromFixtures(
  fixtures: readonly LeagueFixture[],
  teams: readonly string[],
): Record<string, TeamRecord> {
  const records: Record<string, TeamRecord> = {};
  for (const id of teams) if (id !== LEAGUE_BYE) recordOf(records, id);
  for (const fixture of fixtures) {
    if (fixture.home !== LEAGUE_BYE) recordOf(records, fixture.home);
    if (fixture.away !== LEAGUE_BYE) recordOf(records, fixture.away);
  }
  const rounds = [...new Set(fixtures.filter((fixture) => fixture.played).map((fixture) => fixture.round))].sort((a, b) => a - b);
  for (const round of rounds) {
    preparePreviousRanks(records);
    for (const fixture of fixtures) {
      if (fixture.round !== round || !fixture.played) continue;
      // 부전승 (쉬는 라운드): 남은 쪽만 1승·승점 3
      if (fixture.home === LEAGUE_BYE || fixture.away === LEAGUE_BYE) {
        const record = recordOf(records, fixture.home === LEAGUE_BYE ? fixture.away : fixture.home);
        record.played += 1;
        record.wins += 1;
        record.points += 3;
        addForm(record, 'W');
        continue;
      }
      applyResult(records, fixture.home, fixture.away, winnerSide(fixture));
    }
  }
  return records;
}

/**
 * 경기 기록이 있는 모든 리그의 순위표를 다시 계산한다. 결과가 지금 순위표와 같으면 career 를 그대로 돌려준다.
 * (경기 기록이 없는 리그는 건드리지 않는다)
 */
export function rebuildLeagueStandings(career: CareerSaveV1, only?: LeagueId): CareerSaveV1 {
  const fixturesByLeague = career.league.fixturesByLeague;
  if (!fixturesByLeague) return career;
  const before = career.league.standingsByLeague ?? {};
  const next: Partial<Record<LeagueId, Record<string, TeamRecord>>> = { ...before };
  let changed = false;
  for (const id of only ? [only] : LEAGUE_IDS) {
    const fixtures = fixturesByLeague[id];
    if (!fixtures || fixtures.length === 0) continue;
    const rebuilt = standingsFromFixtures(fixtures, Object.keys(before[id] ?? {}));
    if (JSON.stringify(rebuilt) !== JSON.stringify(before[id] ?? {})) {
      next[id] = rebuilt;
      changed = true;
    }
  }
  const mine = playerLeague(career);
  const mirror = next[mine] ?? career.league.standings;
  if (!changed && JSON.stringify(mirror) === JSON.stringify(career.league.standings)) return career;
  return withUpdatedAt({ ...career, league: { ...career.league, standingsByLeague: next, standings: mirror } });
}
