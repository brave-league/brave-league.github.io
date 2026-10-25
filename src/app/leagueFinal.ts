// 리그 정규 시즌 자동 진행 + 결승 상태 (2026-10-24).
// - 플레이어의 7라운드 경기는 파티 전력/상대 로스터로 자동 시뮬한다.
// - 20일이 되면 상위 2명으로 결승을 만들고, 플레이어가 결승에 들면 직접 플레이할 수 있게 남긴다.
// - 플레이어가 결승에 없으면 CPU 결승만 자동으로 치르고 시상식은 열지 않는다.
import type { CareerSaveV1, TeamRecord } from '../shared/types';
import type { LeagueFinalState } from '../shared/types';
import type { LeagueId, LeagueSettings, LeagueTrainer } from './league';
import { LEAGUE_KO, rosterFor } from './league';
import { buildStandings, playerLeague, STANDINGS_PLAYER_KEY, type StandingsTeam } from './standings';
import { rankOf } from './ranks';
import { withUpdatedAt } from './career';
import { absoluteDay } from './gameTime';

export type FinalGameResult = 'W' | 'L' | 'D';
export interface FinalSeries {
  results: FinalGameResult[];
  teams: string[][];
}

export const LEAGUE_FINAL_FORMAT = 5;

export interface LeaguePrize {
  win: number;
  runnerUp: number;
}

export const LEAGUE_PRIZES: Record<LeagueId, LeaguePrize> = {
  junior: { win: 10000, runnerUp: 5000 },
  super: { win: 20000, runnerUp: 10000 },
  hyper: { win: 30000, runnerUp: 15000 },
  master: { win: 40000, runnerUp: 20000 },
  brave: { win: 50000, runnerUp: 25000 },
};

const FINAL_SERIES_KEY = (season: number): string => `leagueFinalSeries:${season}`;
const FINAL_SQUAD_KEY = (season: number): string => `leagueFinalSquad:${season}`;

export function leagueFinalOf(career: CareerSaveV1): LeagueFinalState | null {
  return career.league.final ?? null;
}

export function finalSeries(career: CareerSaveV1): FinalSeries {
  const raw = career.flags[FINAL_SERIES_KEY(career.player.season)];
  if (typeof raw !== 'string' || !raw) return { results: [], teams: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<FinalSeries>;
    return {
      results: Array.isArray(parsed.results)
        ? parsed.results.filter((v): v is FinalGameResult => v === 'W' || v === 'L' || v === 'D').slice(0, LEAGUE_FINAL_FORMAT)
        : [],
      teams: Array.isArray(parsed.teams)
        ? parsed.teams.map((t) => (Array.isArray(t) ? t.filter((id): id is string => typeof id === 'string') : [])).slice(0, LEAGUE_FINAL_FORMAT)
        : [],
    };
  } catch {
    return { results: [], teams: [] };
  }
}

export function recordFinalGame(
  career: CareerSaveV1,
  result: FinalGameResult,
  teamIds: string[],
): { career: CareerSaveV1; series: FinalSeries } {
  const before = finalSeries(career);
  const series: FinalSeries = {
    results: [...before.results, result].slice(0, LEAGUE_FINAL_FORMAT),
    teams: [...before.teams, teamIds].slice(0, LEAGUE_FINAL_FORMAT),
  };
  return {
    career: withUpdatedAt({
      ...career,
      flags: { ...career.flags, [FINAL_SERIES_KEY(career.player.season)]: JSON.stringify(series) },
    }),
    series,
  };
}

export function finalSeriesScore(results: FinalGameResult[]): {
  wins: number;
  losses: number;
  draws: number;
  done: boolean;
  winner: 'player' | 'foe' | null;
} {
  const wins = results.filter((result) => result === 'W').length;
  const losses = results.filter((result) => result === 'L').length;
  const draws = results.filter((result) => result === 'D').length;
  return {
    wins,
    losses,
    draws,
    done: wins >= 3 || losses >= 3 || results.length >= LEAGUE_FINAL_FORMAT,
    winner: wins >= 3 ? 'player' : losses >= 3 ? 'foe' : null,
  };
}

export function finalSquad(career: CareerSaveV1, party: CareerSaveV1['owned']): string[] {
  const raw = career.flags[FINAL_SQUAD_KEY(career.player.season)];
  if (typeof raw !== 'string' || !raw) return party.slice(0, 6).map((mon) => mon.id);
  const ids = raw.split(',').filter((id) => party.some((mon) => mon.id === id));
  return ids.slice(0, 6);
}

export function setFinalSquad(career: CareerSaveV1, ids: string[]): CareerSaveV1 {
  return withUpdatedAt({
    ...career,
    flags: { ...career.flags, [FINAL_SQUAD_KEY(career.player.season)]: ids.slice(0, 6).join(',') },
  });
}

/** 7라운드가 끝난 뒤 20일에 호출. 플레이어의 남은 정규 경기를 먼저 자동 시뮬한다. */
export function ensureLeagueFinal(
  career: CareerSaveV1,
  settings: LeagueSettings,
  rng: () => number = Math.random,
): CareerSaveV1 {
  if (career.player.day < 20) return career;
  const league = playerLeague(career);
  let next = simulatePlayerSeason(career, settings, rng);
  if (next.league.final) return next;
  const teams = topTwo(next, settings);
  if (teams.length < 2) return next;
  const home = teams[0].id;
  const away = teams[1].id;
  const playerIn = home === STANDINGS_PLAYER_KEY || away === STANDINGS_PLAYER_KEY;
  const final: LeagueFinalState = {
    league,
    season: next.player.season,
    home,
    away,
    playerIn,
    played: false,
  };
  if (!playerIn) {
    const winner = simulateCpuFinal(settings, league, teams[0], teams[1], rng);
    next = withUpdatedAt({
      ...next,
      league: {
        ...next.league,
        final: {
          ...final,
          played: true,
          winner,
          runnerUp: winner === home ? away : home,
        },
      },
    });
    return next;
  }
  return withUpdatedAt({ ...next, league: { ...next.league, final } });
}

export function finalReady(career: CareerSaveV1): LeagueFinalState | null {
  const final = leagueFinalOf(career);
  if (!final || final.played || !final.playerIn) return null;
  return final;
}

export function finalTeamName(
  career: CareerSaveV1,
  settings: LeagueSettings,
  id: string,
): string {
  if (id === STANDINGS_PLAYER_KEY) return career.player.name || '나';
  return settings.trainers.find((trainer) => trainer.id === id)?.name || id;
}

export function finalTrainer(
  settings: LeagueSettings,
  id: string,
): LeagueTrainer | undefined {
  return settings.trainers.find((trainer) => trainer.id === id);
}

export function finalTopTwo(career: CareerSaveV1, settings: LeagueSettings): StandingsTeam[] {
  return topTwo(career, settings);
}

function topTwo(career: CareerSaveV1, settings: LeagueSettings): StandingsTeam[] {
  const league = playerLeague(career);
  const teams = buildStandings(career, settings, league, {
    name: career.player.name || '나',
    image: career.player.portrait ? `ui/character/${career.player.portrait}-portrait.png` : null,
  });
  return teams.slice(0, 2);
}

function simulatePlayerSeason(
  career: CareerSaveV1,
  settings: LeagueSettings,
  rng: () => number,
): CareerSaveV1 {
  const league = playerLeague(career);
  const fixturesByLeague = career.league.fixturesByLeague;
  const standingsByLeague = career.league.standingsByLeague;
  if (!fixturesByLeague || !standingsByLeague) return career;
  const fixtures = (fixturesByLeague[league] ?? []).map((fixture) => ({ ...fixture }));
  const records = Object.fromEntries(
    Object.entries(standingsByLeague[league] ?? {}).map(([key, record]) => [key, { ...record }]),
  );
  const party = [...career.owned].sort((a, b) => b.level - a.level).slice(0, 3);
  const playerLevel = party.length
    ? party.reduce((sum, mon) => sum + mon.level, 0) / party.length
    : 1;
  let changed = false;
  for (const fixture of fixtures) {
    if (fixture.played || fixture.day > 16) continue;
    if (fixture.home !== STANDINGS_PLAYER_KEY && fixture.away !== STANDINGS_PLAYER_KEY) continue;
    const foeId = fixture.home === STANDINGS_PLAYER_KEY ? fixture.away : fixture.home;
    const trainer = settings.trainers.find((entry) => entry.id === foeId);
    const members = trainer ? [...rosterFor(trainer, league).members].sort((a, b) => b.level - a.level).slice(0, 3) : [];
    const foeLevel = members.length
      ? members.reduce((sum, member) => sum + member.level, 0) / members.length
      : playerLevel;
    const chance = Math.max(0.12, Math.min(0.88, 0.5 + (playerLevel - foeLevel) * 0.045));
    const roll = rng();
    const playerWon = roll < chance;
    const draw = !playerWon && roll > 0.94;
    const winner = draw ? null : playerWon ? STANDINGS_PLAYER_KEY : foeId;
    const opponent = foeId;
    addRecord(records, STANDINGS_PLAYER_KEY, playerWon, draw);
    addRecord(records, opponent, !playerWon && !draw, draw);
    fixture.played = true;
    fixture.winner = winner;
    changed = true;
  }
  if (!changed) return career;
  const nextFixtures = { ...fixturesByLeague, [league]: fixtures };
  const nextStandings = { ...standingsByLeague, [league]: records };
  return withUpdatedAt({
    ...career,
    league: {
      ...career.league,
      week: Math.max(career.league.week, 7),
      standings: records,
      standingsByLeague: nextStandings,
      fixturesByLeague: nextFixtures,
    },
  });
}

function addRecord(records: Record<string, TeamRecord>, id: string, won: boolean, draw: boolean): void {
  const record = records[id] ?? { played: 0, wins: 0, losses: 0, draws: 0, points: 0 };
  record.played += 1;
  if (draw) {
    record.draws += 1;
    record.points += 1;
  } else if (won) {
    record.wins += 1;
    record.points += 3;
  } else {
    record.losses += 1;
  }
  records[id] = record;
}

function simulateCpuFinal(
  settings: LeagueSettings,
  league: LeagueId,
  first: StandingsTeam,
  second: StandingsTeam,
  rng: () => number,
): string {
  const firstTrainer = settings.trainers.find((trainer) => trainer.id === first.id);
  const secondTrainer = settings.trainers.find((trainer) => trainer.id === second.id);
  const firstLevel = firstTrainer
    ? Math.max(1, ...rosterFor(firstTrainer, league).members.map((member) => member.level))
    : 1;
  const secondLevel = secondTrainer
    ? Math.max(1, ...rosterFor(secondTrainer, league).members.map((member) => member.level))
    : 1;
  const chance = 1 / (1 + Math.exp((secondLevel - firstLevel) / 5));
  return rng() < chance ? first.id : second.id;
}

export function leagueName(league: LeagueId): string {
  return LEAGUE_KO[league];
}

/** 플레이어만 실제 등급 상승. 일반 리그는 상위 2명 → 다음 등급, 브레이브 우승은 챔피언. */
export function promotePlayerRank(
  career: CareerSaveV1,
  league: LeagueId,
  champion: boolean,
): CareerSaveV1 {
  const current = rankOf(career.player.rank);
  // 승급한 날을 남긴다 (스토리 '승급 뒤 N일' 조건, 2026-10-25)
  const promotedAt = absoluteDay(career);
  if (league === 'brave') {
    return champion && current !== '챔피언'
      ? withUpdatedAt({ ...career, player: { ...career.player, rank: '챔피언', promotedAt } })
      : career;
  }
  const order = ['주니어', '슈퍼', '하이퍼', '마스터', '브레이브', '챔피언'];
  const index = Math.max(0, order.indexOf(current));
  const next = order[Math.min(order.length - 1, index + 1)];
  return next === current
    ? career
    : withUpdatedAt({ ...career, player: { ...career.player, rank: next, promotedAt } });
}