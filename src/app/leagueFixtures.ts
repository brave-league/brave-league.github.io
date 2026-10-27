// 리그 5개 픽스처 생성 + 리그 시즌 초기화 (2026-10-22 CPU 리그 시뮬레이션).
// - 8팀 = 7라운드 라운드로빈의 앞 6라운드, 12팀 = 11라운드의 앞 6라운드 (2026-10-27: 6라운드).
// - 내 리그 픽스처에는 'player' 가 들어가고, CPU 시뮬에서는 player 가 낀 경기를 건너뛴다.
// - 리그 경기일은 계절 1·3·5·8·10·12일 (월·수·금 ×2주), 13일(토)은 쉬고 결승은 14일(일) — 2026-10-27 한 계절 14일.
//   그 전에 짠 7라운드 시즌(13일 7차전)은 경기표 날짜대로 끝까지 치른다 (leagueRoundDays).
// - 시즌 구성(seasonMembership): 경계마다 상위 2명 승급 · 하위 2명 강등, 리그 인원 8·8·12·12·12(플레이어 포함)를 맞춘다.
import type { CareerSaveV1, LeagueFixture, TeamRecord } from '../shared/types';
import { LEAGUE_IDS, LEAGUE_ROUNDS, LEAGUE_SIZES, type LeagueId, type LeagueSettings } from './league';
import { LEAGUE_BYE, STANDINGS_PLAYER_KEY, leagueOfRank, playerLeague } from './standings';
import { compareRecord } from './leagueStandings';
import { joinsLeague } from './leagueEntry';
import { withUpdatedAt } from './career';
import { seasonNameOf } from './gameTime';

export const LEAGUE_MATCH_DAYS = [1, 3, 5, 8, 10, 12] as const;
/** 리그 결승날 (계절 마지막 날 = 2주차 일요일) */
export const LEAGUE_FINAL_DAY = 14;
const BYE = LEAGUE_BYE;

/**
 * 이번 리그 시즌 라운드별 경기일 (경기표 기준). 2026-10-27 전에 짠 7라운드 시즌은 13일 7차전까지 그대로.
 * 이번 시즌 경기표가 없으면 기본 일정 (LEAGUE_MATCH_DAYS).
 */
export function leagueRoundDays(career: CareerSaveV1): number[] {
  if (career.league.season !== career.player.season) return [...LEAGUE_MATCH_DAYS];
  const byRound = new Map<number, number>();
  for (const list of Object.values(career.league.fixturesByLeague ?? {})) {
    for (const fixture of list ?? []) if (!byRound.has(fixture.round)) byRound.set(fixture.round, fixture.day);
  }
  if (byRound.size === 0) return [...LEAGUE_MATCH_DAYS];
  return [...byRound.entries()].sort((a, b) => a[0] - b[0]).map(([, day]) => day);
}

/**
 * 새 리그 시즌의 리그 구성 (2026-10-27, league.ts 의 승강 규칙). 키 = 리그, 값 = CPU 트레이너 id (플레이어는 따로).
 * 1) 지난 리그 시즌에 실제로 뛴 구성(순위표 기록)에서 시작한다. 기록에 없는 트레이너는 시작 리그(startLeague).
 * 2) 지난 시즌 결과가 있으면 경계마다 상위 2명 승급 · 하위 2명 강등 (주니어는 강등 없음, 브레이브는 승급 없음).
 *    플레이어는 등급으로만 움직인다(결승 승급) — 플레이어가 상위 2명이면 CPU 는 1명만 올라간다.
 * 3) 리그 인원(LEAGUE_SIZES, 플레이어 포함 8·8·12·12·12)을 맞춘다: 플레이어는 등급 리그에 한 칸을 차지하고,
 *    넘치는 리그의 CPU 를 모자란 쪽으로 한 칸씩 옮긴다(내려갈 때는 꼴찌, 올라갈 때는 1등부터). 그래서 내가 쉬는 라운드가 생기지 않는다.
 */
export function seasonMembership(career: CareerSaveV1, settings: LeagueSettings): Record<LeagueId, string[]> {
  const known = new Set(settings.trainers.map((trainer) => trainer.id));
  const previous = career.league.standingsByLeague ?? {};
  const member = Object.fromEntries(LEAGUE_IDS.map((id) => [id, [] as string[]])) as Record<LeagueId, string[]>;
  const placed = new Set<string>();
  for (const id of LEAGUE_IDS) {
    for (const key of Object.keys(previous[id] ?? {})) {
      if (!known.has(key) || placed.has(key)) continue;
      member[id].push(key);
      placed.add(key);
    }
  }
  for (const trainer of settings.trainers) {
    if (placed.has(trainer.id)) continue;
    member[trainer.startLeague].push(trainer.id);
    placed.add(trainer.id);
  }
  // 지난 시즌 성적 (없으면 0전)
  const recordOf = (key: string): TeamRecord => {
    for (const id of LEAGUE_IDS) {
      const record = previous[id]?.[key];
      if (record) return record;
    }
    return emptyRecord();
  };
  const best = (a: string, b: string): number => compareRecord(recordOf(a), recordOf(b));
  const played = LEAGUE_IDS.some((id) => Object.values(previous[id] ?? {}).some((record) => record.played > 0));
  if (played) {
    const moves: Array<[string, LeagueId]> = [];
    LEAGUE_IDS.forEach((id, index) => {
      const ranked = Object.keys(previous[id] ?? {})
        .filter((key) => key !== LEAGUE_BYE)
        .sort(best);
      if (index < LEAGUE_IDS.length - 1) {
        for (const key of ranked.slice(0, 2)) if (key !== STANDINGS_PLAYER_KEY && member[id].includes(key)) moves.push([key, LEAGUE_IDS[index + 1]]);
      }
      if (index > 0) {
        const cpu = ranked.filter((key) => key !== STANDINGS_PLAYER_KEY && member[id].includes(key));
        for (const key of cpu.slice(-2)) moves.push([key, LEAGUE_IDS[index - 1]]);
      }
    });
    for (const [key, to] of moves) {
      for (const id of LEAGUE_IDS) member[id] = member[id].filter((entry) => entry !== key);
      member[to].push(key);
    }
  }
  // 인원 맞추기 (리그에 나가지 않는 시즌이면 플레이어 자리는 없다 — 그 리그는 한 명 모자라 CPU 가 돌아가며 쉰다)
  const mine = playerSeasonLeague(career);
  const target = (id: LeagueId): number => LEAGUE_SIZES[id] - (id === mine ? 1 : 0);
  for (let guard = 0; guard < 200; guard++) {
    const over = LEAGUE_IDS.find((id) => member[id].length > target(id));
    const under = LEAGUE_IDS.find((id) => member[id].length < target(id));
    if (!over || !under) break;
    const from = LEAGUE_IDS.indexOf(over);
    const step = LEAGUE_IDS.indexOf(under) > from ? 1 : -1;
    const to = LEAGUE_IDS[from + step];
    const sorted = [...member[over]].sort(best);
    const pick = step > 0 ? sorted[0] : sorted[sorted.length - 1];
    member[over] = member[over].filter((entry) => entry !== pick);
    member[to].push(pick);
  }
  return member;
}

/** 새 리그 시즌에 플레이어가 들어갈 리그 (출전하지 않으면 null, 2026-10-27 leagueEntry) */
function playerSeasonLeague(career: CareerSaveV1): LeagueId | null {
  return joinsLeague(career, career.player.season) ? leagueOfRank(career.player.rank) : null;
}

/** 그 리그에 속한 팀 id 목록 (새 시즌 구성). 내 리그에는 player 가 포함된다 (출전하는 시즌만) */
export function leagueTeams(career: CareerSaveV1, settings: LeagueSettings, league: LeagueId): string[] {
  const teams = [...seasonMembership(career, settings)[league]];
  if (league === playerSeasonLeague(career)) teams.push(STANDINGS_PLAYER_KEY);
  return teams;
}

/** 원형 라운드로빈. 앞 LEAGUE_ROUNDS(6)라운드만 쓴다. */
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

/** 그 리그의 6라운드 픽스처. day 는 계절 날짜. */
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
  // 지난 시즌 성적으로 승강한 구성 (2026-10-27)
  const membership = seasonMembership(career, settings);
  const mine = playerSeasonLeague(career);
  for (const id of LEAGUE_IDS) {
    const teams = [...membership[id], ...(id === mine ? [STANDINGS_PLAYER_KEY] : [])];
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
