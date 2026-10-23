// CPU 리그 초고속 시뮬레이션 (2026-10-22).
// - 5개 리그의 그날 CPU 경기(내 경기 제외)를 실제 배틀 엔진 Game 으로 돌린다.
// - CPU는 상대 로스터 6마리의 타입을 보고 공격·방어 상성이 가장 좋은 3마리를 고른다 (2026-10-22 사용자 결정).
//   3v3 단판이 기본(2026-10-22 사용자 결정), Lv.50 상한, 양쪽 AI. 선봉은 상성 점수가 가장 높은 순서.
// - 결과를 standingsByLeague 에 반영하고 previousRank/form/points/played 를 갱신한다.
// - 내 경기(player 포함 픽스처)는 건너뛰므로 내 행은 0전 0점으로 남는다.
import type { CareerSaveV1, LeagueFixture, TeamRecord } from '../shared/types';
import type { LeagueId, LeagueMember, LeagueSettings, LeagueTrainer } from './league';
import { LEAGUE_IDS, rosterFor } from './league';
import { STANDINGS_PLAYER_KEY, playerLeague } from './standings';
import { withUpdatedAt } from './career';
import { Game, type TeamSetup } from '../game/game';
import { typeMultiplier } from '../game/data';

/** CPU 팀 3마리를 배틀용 TeamSetup 으로. main.ts 가 스프라이트·메가를 붙여 캐시한다. */
export type BuildCpuTeam = (
  league: LeagueId,
  trainerId: string,
  members: LeagueMember[],
) => Promise<TeamSetup>;

/** 종족 키 -> 타입 목록. main.ts 가 지금 로스터로 넘긴다. */
export type SpeciesTypes = (species: string) => readonly string[];

/** CPU 리그 경기 형식. 기본은 단판(2026-10-22 사용자 결정), 3판 2선도 고를 수 있다. */
export type SeriesFormat = 'best-of-5' | 'best-of-3' | 'single';

/** 한 경기의 승자: home/away/draw */
type MatchWinner = 'home' | 'away' | 'draw';

const MAX_TICKS = 60 * 300;

export async function simulateCpuDay(
  career: CareerSaveV1,
  settings: LeagueSettings,
  day: number,
  buildTeam: BuildCpuTeam,
  typesOf: SpeciesTypes = () => [],
  format: SeriesFormat = 'single',
): Promise<CareerSaveV1> {
  const league = playerLeague(career);
  const fixturesByLeague = career.league.fixturesByLeague;
  const standingsByLeague = career.league.standingsByLeague;
  if (!fixturesByLeague || !standingsByLeague) return career;
  if ((career.league.simulatedDays ?? []).includes(day)) return career;

  const nextFixtures: Partial<Record<LeagueId, LeagueFixture[]>> = { ...fixturesByLeague };
  const nextStandings: Partial<Record<LeagueId, Record<string, TeamRecord>>> = { ...standingsByLeague };
  let lastRound = career.league.week;

  for (const id of LEAGUE_IDS) {
    const fixtures = (fixturesByLeague[id] ?? []).map((fixture) => ({ ...fixture }));
    const dayFixtures = fixtures.filter((fixture) => fixture.day === day);
    if (dayFixtures.length === 0) {
      nextFixtures[id] = fixtures;
      continue;
    }
    const records = Object.fromEntries(
      Object.entries(standingsByLeague[id] ?? {}).map(([key, record]) => [key, { ...record }]),
    );
    // 그날 그 리그의 라인업을 먼저 모두 만들어 스프라이트를 병렬로 받는다.
    // (타입 상성으로 상대마다 라인업이 달라져 캐시 미스가 늘어난 것을 보완)
    await prefetchDayTeams(league, settings, dayFixtures, buildTeam, typesOf);
    // 라운드 시작 전 순위 = previousRank (내 플레이어는 0전이라 변동 없음)
    preparePreviousRanks(records);
    for (const fixture of dayFixtures) {
      if (fixture.played) continue;
      if (fixture.home === STANDINGS_PLAYER_KEY || fixture.away === STANDINGS_PLAYER_KEY) continue;
      const home = trainerOf(settings, fixture.home);
      const away = trainerOf(settings, fixture.away);
      if (!home || !away) continue;
      const winner = await playSeries(league, home, away, buildTeam, typesOf, format);
      applyResult(records, fixture.home, fixture.away, winner);
      fixture.played = true;
      fixture.winner = winner === 'home' ? fixture.home : winner === 'away' ? fixture.away : null;
      lastRound = Math.max(lastRound, fixture.round);
    }
    nextFixtures[id] = fixtures;
    nextStandings[id] = records;
  }

  const next = withUpdatedAt({
    ...career,
    league: {
      ...career.league,
      week: lastRound,
      standings: nextStandings[league] ?? career.league.standings,
      fixturesByLeague: nextFixtures,
      standingsByLeague: nextStandings,
      simulatedDays: [...(career.league.simulatedDays ?? []), day],
    },
  });
  return next;
}

async function prefetchDayTeams(
  league: LeagueId,
  settings: LeagueSettings,
  fixtures: LeagueFixture[],
  buildTeam: BuildCpuTeam,
  typesOf: SpeciesTypes,
): Promise<void> {
  const seen = new Set<string>();
  const jobs: Array<Promise<unknown>> = [];
  for (const fixture of fixtures) {
    if (fixture.played) continue;
    if (fixture.home === STANDINGS_PLAYER_KEY || fixture.away === STANDINGS_PLAYER_KEY) continue;
    const home = trainerOf(settings, fixture.home);
    const away = trainerOf(settings, fixture.away);
    if (!home || !away) continue;
    const homeRoster = rosterFor(home, league).members;
    const awayRoster = rosterFor(away, league).members;
    const lineups: Array<[LeagueTrainer, LeagueMember[]]> = [
      [home, pickCpuLineup(homeRoster, awayRoster, typesOf)],
      [away, pickCpuLineup(awayRoster, homeRoster, typesOf)],
    ];
    for (const [trainer, members] of lineups) {
      if (members.length === 0) continue;
      const key = `${trainer.id}:${members.map((member) => member.species).join(',')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      jobs.push(buildTeam(league, trainer.id, members).catch(() => null));
    }
  }
  await Promise.all(jobs);
}

function trainerOf(settings: LeagueSettings, id: string): LeagueTrainer | undefined {
  return settings.trainers.find((trainer) => trainer.id === id);
}

async function playSeries(
  league: LeagueId,
  home: LeagueTrainer,
  away: LeagueTrainer,
  buildTeam: BuildCpuTeam,
  typesOf: SpeciesTypes,
  format: SeriesFormat,
): Promise<MatchWinner> {
  const homeRoster = rosterFor(home, league).members;
  const awayRoster = rosterFor(away, league).members;
  // 양쪽 모두 상대의 6마리 전체 타입을 보고, 공격·방어 상성이 좋은 3마리를 선봉부터 고른다.
  const homeMembers = pickCpuLineup(homeRoster, awayRoster, typesOf);
  const awayMembers = pickCpuLineup(awayRoster, homeRoster, typesOf);
  if (homeMembers.length === 0 || awayMembers.length === 0) return 'draw';
  let homeTeam: TeamSetup;
  let awayTeam: TeamSetup;
  try {
    [homeTeam, awayTeam] = await Promise.all([
      buildTeam(league, home.id, homeMembers),
      buildTeam(league, away.id, awayMembers),
    ]);
  } catch (error) {
    // 한 경기의 라인업을 못 만들면 그 경기만 무승부로 두고 나머지 경기는 계속한다.
    console.warn(`CPU 리그 경기(${home.id} vs ${away.id})를 건너뜁니다.`, error);
    return 'draw';
  }
  const maxGames = format === 'single' ? 1 : format === 'best-of-5' ? 5 : 3;
  const winsNeeded = format === 'single' ? 1 : format === 'best-of-5' ? 3 : 2;
  let homeWins = 0;
  let awayWins = 0;
  for (let gameNo = 0; gameNo < maxGames; gameNo += 1) {
    const game = new Game([homeTeam, awayTeam], () => {}, false);
    game.fx = null;
    game.debug = false;
    let guard = 0;
    while (!game.over && guard < MAX_TICKS) {
      game.step();
      guard += 1;
    }
    if (game.winnerSide === 0) homeWins += 1;
    else if (game.winnerSide === 1) awayWins += 1;
    if (homeWins >= winsNeeded || awayWins >= winsNeeded) break;
  }
  return homeWins > awayWins ? 'home' : awayWins > homeWins ? 'away' : 'draw';
}

/**
 * 상대 6마리의 타입을 보고 3마리를 고른다 (2026-10-22 사용자 결정).
 * - 공격: 내 타입으로 상대에게 가장 잘 통하는 배율(0~2)
 * - 방어: 상대 타입에게 내가 맞을 때 가장 아픈 배율(0~2)
 * - 한 마리 점수 = 상대 6마리에 대한 (공격 - 방어) 평균. 높을수록 유리.
 * - 동점이면 레벨, 그다음 종족 키 순서. 선봉은 점수가 가장 높은 마리.
 * - 타입 정보가 없으면(빈 콜백) 예전처럼 레벨 높은 3마리.
 */
export function pickCpuLineup(
  members: LeagueMember[],
  foes: LeagueMember[],
  typesOf: SpeciesTypes,
): LeagueMember[] {
  const foeTypes = foes.map((foe) => typesOf(foe.species)).filter((types) => types.length > 0);
  const scored = members.map((member) => ({
    member,
    score: typeScore(typesOf(member.species), foeTypes),
  }));
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.member.level - a.member.level ||
      a.member.species.localeCompare(b.member.species),
  );
  return scored.slice(0, 3).map((entry) => entry.member);
}

function typeScore(types: readonly string[], foeTypes: readonly (readonly string[])[]): number {
  if (types.length === 0 || foeTypes.length === 0) return 0;
  let total = 0;
  for (const foe of foeTypes) {
    const offense = Math.max(...types.map((type) => typeMultiplier(type, foe)));
    const defense = Math.max(...foe.map((type) => typeMultiplier(type, types)));
    total += offense - defense;
  }
  return total / foeTypes.length;
}

function preparePreviousRanks(records: Record<string, TeamRecord>): void {
  const sorted = Object.entries(records).sort(([, a], [, b]) => compareRecord(a, b));
  sorted.forEach(([id, record], index) => {
    if (id === STANDINGS_PLAYER_KEY) {
      delete record.previousRank;
      return;
    }
    record.previousRank = index + 1;
  });
}

function applyResult(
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

function recordOf(records: Record<string, TeamRecord>, id: string): TeamRecord {
  records[id] ??= { played: 0, wins: 0, losses: 0, draws: 0, points: 0 };
  return records[id];
}

function addForm(record: TeamRecord, result: 'W' | 'D' | 'L'): void {
  record.form = [...(record.form ?? []), result].slice(-5);
}

function compareRecord(a: TeamRecord, b: TeamRecord): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.wins !== a.wins) return b.wins - a.wins;
  if (b.draws !== a.draws) return b.draws - a.draws;
  if (a.losses !== b.losses) return a.losses - b.losses;
  return 0;
}
