// 한 계절 21일 → 14일 개편 (2026-10-27) 전 세이브를 새 달력으로 한 번만 옮긴다. 불러올 때 main.ts openFarm 이 맨 먼저 부른다.
// - 프리시즌(봄·가을): 15~21일은 14일(마지막 날) 낮으로.
// - 정규시즌(여름·겨울): 경기표 날짜를 라운드 기준 새 날(1·3·5·8·10·12·13일)로 옮기고, 아직 안 치른 내 다음 경기 날을 넘지 않게 당긴다.
//   그날로 당겨지면 낮으로 (경기를 놓치지 않게). 7라운드를 다 치렀으면 결승날(14일).
//   새로 경기날이 된 날의 CPU 경기·결승·챔피언은 main.ts healLeague 가 불러올 때 채운다.
// - 절대 일(승급한 날·스토리 완료 날)은 ×21 → ×14 로 다시 센다. 알 부화·탐험 귀환은 남은 일수를 그대로 둔다.
import type { CareerSaveV1, LeagueFixture } from '../shared/types';
import { withUpdatedAt } from './career';
import { DAYS_PER_SEASON, WEEKS_PER_SEASON, seasonNameOf } from './gameTime';
import { LEAGUE_IDS } from './league';
import { LEAGUE_FINAL_DAY } from './leagueFixtures';
import { STANDINGS_PLAYER_KEY, playerLeague } from './standings';

/** 새 세이브는 처음부터 이 표시를 단다 (src/app/career.ts) */
export const SEASON14_FLAG = 'season14:v1';

const OLD_DAYS_PER_SEASON = 21;
/** 예전 리그 경기일 (화·목·토 ×2주 + 3주 화) */
const OLD_MATCH_DAYS = [2, 4, 6, 9, 11, 13, 16] as const;
/** 21일 달력에서 옮겨 올 때의 새 경기일 (그때는 7라운드: 13일 7차전. 6라운드는 그 뒤 새 시즌부터, 2026-10-27) */
const LEAGUE_MATCH_DAYS = [1, 3, 5, 8, 10, 12, 13] as const;
/** 예전 결승날 (3주 토) */
const OLD_FINAL_DAY = 20;

/** 예전 절대 일 (×21) → 새 절대 일 (×14). 계절 안의 날은 14일로 자른다 */
export function oldAbsoluteToNew(value: number): number {
  const abs = Math.max(0, Math.floor(value) || 0);
  if (abs === 0) return 0;
  const seasonIndex = Math.floor((abs - 1) / OLD_DAYS_PER_SEASON);
  const day = abs - seasonIndex * OLD_DAYS_PER_SEASON;
  return seasonIndex * DAYS_PER_SEASON + Math.min(day, DAYS_PER_SEASON);
}

/** 새 절대 일 → 계절 차례·날 (부화일 저장 꼴, src/app/hatchery.ts) */
function seasonDayOf(abs: number): { season: number; day: number } {
  const n = Math.max(1, Math.floor(abs));
  return { season: Math.floor((n - 1) / DAYS_PER_SEASON) + 1, day: ((n - 1) % DAYS_PER_SEASON) + 1 };
}

const hasPlayer = (fixture: LeagueFixture): boolean =>
  fixture.home === STANDINGS_PLAYER_KEY || fixture.away === STANDINGS_PLAYER_KEY;

/** 정규시즌 새 날과 때. 리그 기록이 없으면 null */
function leagueDayOf(career: CareerSaveV1): { day: number; morning: boolean } | null {
  const { day, period } = career.player;
  const own = (career.league.fixturesByLeague?.[playerLeague(career)] ?? []).filter(hasPlayer);
  if (career.league.season !== career.player.season || own.length === 0) return null;
  // 아직 치를 수 있는 내 다음 경기 (지난 날·오늘 밤이 된 경기는 놓친 경기 — 부전패·예전 자동 처리 보정이 따로 맡는다)
  const next = own
    .filter((fixture) => {
      const oldDay = OLD_MATCH_DAYS[fixture.round - 1];
      return !fixture.played && oldDay !== undefined && (oldDay > day || (oldDay === day && period !== '밤'));
    })
    .sort((a, b) => a.round - b.round)[0];
  if (!next) {
    // 7라운드가 다 끝났다 → 결승날. 예전 결승날·시상날이면 때도 그대로
    return { day: LEAGUE_FINAL_DAY, morning: day < OLD_FINAL_DAY };
  }
  const matchDay = LEAGUE_MATCH_DAYS[next.round - 1];
  if (OLD_MATCH_DAYS[next.round - 1] === day) return { day: matchDay, morning: false };
  const target = Math.min(day, matchDay);
  // 예전에는 경기날이 아니었는데 새 달력에서 경기날이 되었으면 낮부터 (밤이면 경기를 놓친다)
  return { day: target, morning: target === matchDay };
}

/** 예전 달력 세이브를 새 달력으로 (한 번만). 바꿀 것이 없으면 표시만 단다 */
export function migrateSeasonLength(career: CareerSaveV1): CareerSaveV1 {
  if (career.flags[SEASON14_FLAG]) return career;
  const { player } = career;
  const season = Math.max(1, Math.floor(player.season) || 1);
  const oldDay = Math.max(0, Math.floor(player.day) || 0);
  const seasonName = seasonNameOf(season);
  const regular = seasonName === '여름' || seasonName === '겨울';
  const league = regular ? leagueDayOf(career) : null;
  const newDay = league ? league.day : Math.min(oldDay, DAYS_PER_SEASON);
  const morning = league ? league.morning : newDay !== oldDay;
  const shift = oldDay - newDay;

  let next: CareerSaveV1 = {
    ...career,
    player: {
      ...player,
      day: newDay,
      period: morning ? '낮' : player.period,
      ...(player.promotedAt !== undefined ? { promotedAt: oldAbsoluteToNew(player.promotedAt) } : {}),
    },
    flags: { ...career.flags, [SEASON14_FLAG]: true },
  };

  // 리그 경기표: 라운드 기준 새 날, CPU 를 이미 돌린 날도 같은 라운드의 새 날로
  if (career.league.fixturesByLeague) {
    const fixturesByLeague: typeof career.league.fixturesByLeague = {};
    for (const id of LEAGUE_IDS) {
      const list = career.league.fixturesByLeague[id];
      if (!list) continue;
      fixturesByLeague[id] = list.map((fixture) => ({ ...fixture, day: LEAGUE_MATCH_DAYS[fixture.round - 1] ?? fixture.day }));
    }
    const simulatedDays = (career.league.simulatedDays ?? [])
      .map((day) => LEAGUE_MATCH_DAYS[(OLD_MATCH_DAYS as readonly number[]).indexOf(day)])
      .filter((day): day is (typeof LEAGUE_MATCH_DAYS)[number] => day !== undefined);
    next = { ...next, league: { ...next.league, fixturesByLeague, simulatedDays: [...new Set(simulatedDays)] } };
  }

  // 스토리 완료 날 (절대 일)
  if (career.story?.done) {
    const done = Object.fromEntries(
      Object.entries(career.story.done).map(([id, record]) => [id, { ...record, at: oldAbsoluteToNew(record.at) }]),
    );
    next = { ...next, story: { ...career.story, done } };
  }

  // 알: 옛 달력으로 센 남은 일수·지난 일수를 새 달력의 오늘에 그대로 붙인다
  if (career.hatchery?.eggs.length) {
    const oldToday = (season - 1) * OLD_DAYS_PER_SEASON + oldDay;
    const newToday = (season - 1) * DAYS_PER_SEASON + newDay;
    const eggs = career.hatchery.eggs.map((egg) => {
      const oldHatch = (Math.max(1, egg.hatchSeason) - 1) * OLD_DAYS_PER_SEASON + egg.hatchDay;
      const oldStart = (Math.max(1, egg.startSeason) - 1) * OLD_DAYS_PER_SEASON + egg.startDay;
      const hatch = seasonDayOf(newToday + Math.max(0, oldHatch - oldToday));
      const start = seasonDayOf(newToday - Math.max(0, oldToday - oldStart));
      return { ...egg, hatchSeason: hatch.season, hatchDay: hatch.day, startSeason: start.season, startDay: start.day };
    });
    next = { ...next, hatchery: { ...career.hatchery, eggs } };
  }

  // 이번 계절 탐험: 날짜가 당겨진 만큼 귀환일도 당긴다 (남은 일수 유지)
  if (shift > 0) {
    const move = <T extends { season: number; departDay: number; returnDay: number }>(state: T): T =>
      state.season === season
        ? { ...state, departDay: Math.max(0, state.departDay - shift), returnDay: Math.max(newDay + 1, state.returnDay - shift) }
        : state;
    if (career.explorations) next = { ...next, explorations: career.explorations.map(move) };
    if (career.exploration) next = { ...next, exploration: move(career.exploration) };
  }

  // 이번 주 날씨·경제: 3주차가 없어졌다
  const clampWeek = <T extends { season: number; week: number }>(state: T | undefined): T | undefined =>
    state && state.season === season && state.week > WEEKS_PER_SEASON ? { ...state, week: WEEKS_PER_SEASON } : state;
  if (career.weather) next = { ...next, weather: clampWeek(career.weather) };
  if (career.economy) next = { ...next, economy: clampWeek(career.economy) };

  return withUpdatedAt(next);
}
