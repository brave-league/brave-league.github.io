// 리그 정규 시즌 자동 진행 + 결승 상태 (2026-10-24).
// - 플레이어의 7라운드 경기는 리그 날 직접 치른다 (src/app/leagueMatch.ts). 치르지 못한 경기는 부전패 (2026-10-26).
// - 결승날(14일, 2026-10-27 예전 20일)이 되면 상위 2명으로 결승을 만들고, 플레이어가 결승에 들면 직접 플레이할 수 있게 남긴다.
// - 플레이어가 결승에 없으면 CPU 결승만 자동으로 치르고 시상식은 열지 않는다.
import { forfeitMissedLeagueMatches } from './leagueMatch';
import { LEAGUE_FINAL_DAY } from './leagueFixtures';
import type { CareerSaveV1 } from '../shared/types';
import type { LeagueFinalState } from '../shared/types';
import type { LeagueId, LeagueSettings, LeagueTrainer } from './league';
import { LEAGUE_KO, rosterFor } from './league';
import { buildStandings, playerLeague, STANDINGS_PLAYER_KEY, type StandingsTeam } from './standings';
import { rankOf } from './ranks';
import { withUpdatedAt } from './career';
import { absoluteDay, seasonNameOf } from './gameTime';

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

/**
 * 결승 1·2위 도구 보상 (2026-10-28 사용자 지시, 트로피·상금에 더해서).
 * 주니어·슈퍼·하이퍼 1·2위 은색병뚜껑 1 · 마스터 1·2위 금색병뚜껑 1 · 브레이브 1위 금색병뚜껑 3 (2위 금색병뚜껑 1).
 */
export function leagueCapPrize(league: LeagueId, place: 'win' | 'runnerUp'): { item: string; qty: number } {
  if (league === 'brave') return { item: 'goldbottlecap', qty: place === 'win' ? 3 : 1 };
  if (league === 'master') return { item: 'goldbottlecap', qty: 1 };
  return { item: 'bottlecap', qty: 1 };
}

const FINAL_SERIES_KEY = (season: number): string => `leagueFinalSeries:${season}`;
const FINAL_SQUAD_KEY = (season: number): string => `leagueFinalSquad:${season}`;

/**
 * 마지막 리그 시즌의 결승 (그 시즌 것이 아니면 없음).
 * 2026-10-27: 예전 세이브는 새 리그 시즌이 시작돼도 지난 시즌 결승이 남아 있어, 그것을 이번 결승으로 잘못 읽었다.
 */
export function leagueFinalOf(career: CareerSaveV1): LeagueFinalState | null {
  const final = career.league.final;
  if (!final) return null;
  return final.season === career.league.season ? final : null;
}

/** 지금 진행 중인 시즌의 결승 (다른 시즌 결승이면 없음) */
function currentSeasonFinal(career: CareerSaveV1): LeagueFinalState | null {
  const final = career.league.final;
  return final && final.season === career.player.season ? final : null;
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

/**
 * 리그 시즌 결승날(14일)에 호출 (날짜가 바뀔 때, 그리고 불러올 때 — main.ts healLeague).
 * 플레이어의 남은 정규 경기는 먼저 부전패로 적고, 이번 시즌 결승이 아직 없으면 1·2위로 만든다.
 */
export function ensureLeagueFinal(
  career: CareerSaveV1,
  settings: LeagueSettings,
  rng: () => number = Math.random,
): CareerSaveV1 {
  if (career.player.day < LEAGUE_FINAL_DAY) return career;
  const league = playerLeague(career);
  // 치르지 않은 내 정규 경기는 부전패 (2026-10-26, 예전에는 레벨 비교로 자동 처리했다)
  let next = forfeitMissedLeagueMatches(career);
  if (currentSeasonFinal(next)) return next;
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

/** 복구 코드 'final' 을 이 리그 시즌에 이미 썼는지 (세이브마다 리그 시즌당 한 번) */
const REPAIR_FINAL_FLAG = (season: number): string => `repair:final:${season}`;

/**
 * 복구 코드 'final' (2026-10-26): 예전 코드로 정규 경기가 자동 처리돼 결승을 직접 치르지 못하고 날짜가 지나간 세이브를
 * 그 리그 시즌 결승날(14일) 낮으로 되돌리고 결승을 다시 짠다. 코드를 넣은 그 세이브에만 적용된다.
 * 안전장치 — 아래가 모두 맞을 때만 고치고, 아니면 이유를 돌려준다:
 *  - 마지막 리그 시즌(여름·겨울) 기록이 있다
 *  - 그 시즌 결승날(14일 = 계절 마지막 날)이 이미 지났다 (다음 계절로 넘어갔다)
 *  - 내가 그 결승을 치르지 않았다 (결승이 없거나, 나 없이 CPU 끼리 치렀다)
 *  - 그 시즌 순위표에서 내가 1·2위다
 *  - 이 시즌에 아직 코드를 쓰지 않았다
 * 포켓몬·돈·가방은 그대로 두고 날짜만 되돌린다.
 */
export function repairMissedFinal(
  career: CareerSaveV1,
  settings: LeagueSettings,
): { career: CareerSaveV1 } | { reason: string } {
  const season = career.league.season;
  const name = typeof season === 'number' ? seasonNameOf(season) : null;
  if (typeof season !== 'number' || (name !== '여름' && name !== '겨울')) return { reason: '복구할 리그 기록이 없습니다.' };
  if (career.flags[REPAIR_FINAL_FLAG(season)]) return { reason: '이 세이브는 이미 복구 코드를 사용했습니다.' };
  const { player } = career;
  const passed = player.season > season || (player.season === season && player.day > LEAGUE_FINAL_DAY);
  if (!passed) return { reason: `아직 결승날이 지나지 않았습니다. 결승날(${LEAGUE_FINAL_DAY}일)에 홈 오른쪽 아래 경기 버튼으로 치를 수 있습니다.` };
  // 그 시즌 결승만 본다 (예전 세이브에 남은 더 지난 시즌 결승은 무시)
  const final = leagueFinalOf(career);
  if (final?.playerIn) return { reason: '이미 결승에 올라 있거나 결승을 치렀습니다.' };
  if (!topTwo(career, settings).some((team) => team.id === STANDINGS_PLAYER_KEY)) {
    return { reason: '지난 리그에서 1·2위가 아니어서 복구할 결승이 없습니다.' };
  }
  let next: CareerSaveV1 = {
    ...career,
    player: { ...player, season, day: LEAGUE_FINAL_DAY, period: '낮', dayLabel: undefined },
    league: { ...career.league, final: undefined },
    flags: { ...career.flags, [REPAIR_FINAL_FLAG(season)]: true },
  };
  next = ensureLeagueFinal(next, settings);
  if (!next.league.final?.playerIn || next.league.final.played) return { reason: '결승을 다시 짜지 못했습니다.' };
  return { career: withUpdatedAt(next) };
}

export function finalReady(career: CareerSaveV1): LeagueFinalState | null {
  // 결승은 그 시즌 안에서만 치를 수 있다 (지난 시즌 결승 기록이 다음 시즌에 버튼으로 뜨지 않게)
  const final = currentSeasonFinal(career);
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
  // 치른 리그의 다음 등급까지 (시즌 도중 등급이 이미 올라 있으면 더 올리지도 내리지도 않는다, 2026-10-27)
  const leagueIndex = (['junior', 'super', 'hyper', 'master'] as LeagueId[]).indexOf(league);
  const next = order[Math.min(order.length - 1, Math.max(index, leagueIndex + 1))];
  return next === current
    ? career
    : withUpdatedAt({ ...career, player: { ...career.player, rank: next, promotedAt } });
}