// 리그 5개 픽스처 생성 + 리그 시즌 초기화 (2026-10-22 CPU 리그 시뮬레이션).
// - 8팀 = 7라운드 풀 라운드로빈, 12팀 = 11라운드의 앞 7라운드.
// - 내 리그 픽스처에는 'player' 가 들어가고, CPU 시뮬에서는 player 가 낀 경기를 건너뛴다.
// - 리그 경기일은 계절 1·3·5·8·10·12·13일 (월·수·금 ×2주 + 2주차 토), 결승은 14일(2주차 일) — 2026-10-27 한 계절 14일.
import type { CareerSaveV1, LeagueFixture, TeamRecord } from '../shared/types';
import { LEAGUE_IDS, LEAGUE_ROUNDS, type LeagueId, type LeagueSettings } from './league';
import { STANDINGS_PLAYER_KEY, playerLeague } from './standings';
import { withUpdatedAt } from './career';
import { seasonNameOf } from './gameTime';

export const LEAGUE_MATCH_DAYS = [1, 3, 5, 8, 10, 12, 13] as const;
/** 리그 결승날 (계절 마지막 날 = 2주차 일요일) */
export const LEAGUE_FINAL_DAY = 14;
const BYE = '__bye';

/** 그 리그에 속한 팀 id 목록. 내 리그에는 player 가 포함된다. */
export function leagueTeams(career: CareerSaveV1, settings: LeagueSettings, league: LeagueId): string[] {
  const teams = settings.trainers.filter((trainer) => trainer.startLeague === league).map((trainer) => trainer.id);
  if (league === playerLeague(career)) teams.push(STANDINGS_PLAYER_KEY);
  return teams;
}

/** 원형 라운드로빈. 12팀이면 11라운드가 나오고 앞 7라운드만 쓴다. */
export function roundRobin(ids: string[], rounds = LEAGUE_ROUNDS): Array<Array<[string, string]>> {
  const list = [...ids];
  if (list.length % 2 === 1) list.push(BYE);
  const n = list.length;
  const out: Array<Array<[string, string]>> = [];
  for (let round = 0; round < n - 1 && out.length < rounds; round += 1) {
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < n / 2; i += 1) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a === BYE || b === BYE) continue;
      pairs.push(round % 2 === 0 ? [a, b] : [b, a]);
    }
    out.push(pairs);
    list.splice(1, 0, list.pop()!);
  }
  return out;
}

/** 그 리그의 7라운드 픽스처. day 는 계절 날짜. */
export function leagueFixtures(teams: string[]): LeagueFixture[] {
  return roundRobin(teams).flatMap((pairs, index) =>
    pairs.map(([home, away]) => ({
      round: index + 1,
      day: LEAGUE_MATCH_DAYS[index],
      home,
      away,
      played: false,
    })),
  );
}

const emptyRecord = (): TeamRecord => ({ played: 0, wins: 0, losses: 0, draws: 0, points: 0 });

/** 여름/겨울 첫날: 5개 리그 픽스처·빈 순위표를 만든다. 이미 이번 리그 시즌이면 그대로. */
export function ensureLeagueSeason(career: CareerSaveV1, settings: LeagueSettings): CareerSaveV1 {
  const season = seasonNameOf(career.player.season);
  if (season !== '여름' && season !== '겨울') return career;
  const league = playerLeague(career);
  if (
    career.league.season === career.player.season &&
    career.league.fixturesByLeague?.[league]?.length
  ) {
    return career;
  }
  const standingsByLeague: Partial<Record<LeagueId, Record<string, TeamRecord>>> = {};
  const fixturesByLeague: Partial<Record<LeagueId, LeagueFixture[]>> = {};
  for (const id of LEAGUE_IDS) {
    const teams = leagueTeams(career, settings, id);
    standingsByLeague[id] = Object.fromEntries(teams.map((team) => [team, emptyRecord()]));
    fixturesByLeague[id] = leagueFixtures(teams);
  }
  const next = {
    ...career,
    league: {
      ...career.league,
      season: career.player.season,
      week: 1,
      standings: standingsByLeague[league] ?? {},
      standingsByLeague,
      fixturesByLeague,
      simulatedDays: [],
      // 지난 시즌 결승 기록은 비운다 (2026-10-27: 남아 있으면 새 시즌 결승날에 결승이 만들어지지 않았다)
      final: undefined,
    },
  };
  return withUpdatedAt(next);
}
