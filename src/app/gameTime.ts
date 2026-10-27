// 게임 안 시간: 행동(지금은 배틀 한 판) 한 번마다 낮 → 황혼 → 밤, 밤에서 한 번 더 행동하면 다음 날 낮.
// 한 계절은 14일 = 2주 (2026-10-27, 예전 21일 = 3주). 14일 밤에서 넘어가면 다음 계절 1일 (봄 → 여름 → 가을 → 겨울 → 다음 해 봄).
// 1일 = 1주차 월요일, 7일 = 일요일, 8일 = 2주차 월요일 … 14일 = 2주차 일요일. 일요일은 화면에서 빨간 글자.
// 첫 시작은 봄 0일(튜토리얼 날)이고, 그날 밤을 넘기면 봄 1일이다.
// 계절은 세이브에 '차례'(player.season: 1 = 첫 봄, 5 = 2년차 봄)로 남으므로 년차도 거기서 나온다.
import type { CareerPlayer, CareerSaveV1 } from '../shared/types';
import { withUpdatedAt } from './career';
import { tickHospital } from './center';

/** 한 계절의 날 수 */
export const DAYS_PER_SEASON = 14;
/** 한 주의 날 수와 요일 (1일 = 월) */
export const DAYS_PER_WEEK = 7;
export const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
/** 하루의 때 (행동 한 번마다 다음 칸) */
export const DAY_PERIODS = ['낮', '황혼', '밤'] as const;
export type DayPeriod = (typeof DAY_PERIODS)[number];
export const SEASON_NAMES = ['봄', '여름', '가을', '겨울'] as const;
export type SeasonName = (typeof SEASON_NAMES)[number];

/** 옛 세이브·이상한 값을 맞춘 지금 때 */
export function periodOf(player: CareerPlayer): DayPeriod {
  return DAY_PERIODS.includes(player.period as DayPeriod) ? (player.period as DayPeriod) : '낮';
}

/** 계절 차례 → 이름 (1 = 봄) */
export function seasonNameOf(season: number): SeasonName {
  const index = (((Math.floor(season) - 1) % 4) + 4) % 4;
  return SEASON_NAMES[index];
}

/** 한 계절의 주 수 (2) */
export const WEEKS_PER_SEASON = Math.ceil(DAYS_PER_SEASON / DAYS_PER_WEEK);

/** 계절 안의 날 → 주차 (1~2). 0일(튜토리얼 날)은 1주차로 친다 */
export function weekOf(day: number): number {
  const d = Math.max(1, Math.floor(day) || 1);
  return Math.min(WEEKS_PER_SEASON, Math.floor((d - 1) / DAYS_PER_WEEK) + 1);
}

/** 계절 안의 날 → 요일 (1일 = 월). 0일(튜토리얼 날)은 일요일로 친다 */
export function weekdayOf(day: number): Weekday {
  const d = Math.floor(day) || 0;
  return WEEKDAYS[(((d - 1) % DAYS_PER_WEEK) + DAYS_PER_WEEK) % DAYS_PER_WEEK];
}

/** 일요일인지 (화면에서 빨간 글자 — 토요일은 빨강 아님) */
export function isWeekend(day: number): boolean {
  return weekdayOf(day) === '일';
}

/** 계절 차례 → 년차 (1~4 = 1년차, 5~8 = 2년차 …) */
export function yearOf(season: number): number {
  return Math.max(1, Math.floor((Math.max(1, Math.floor(season)) - 1) / 4) + 1);
}

/** 절대 일: 첫 봄 0일 = 0, 첫 봄 1일 = 1 … 여름 1일 = 15 (스토리 '승급 뒤 N일' 등, 2026-10-25) */
export function absoluteDay(career: { player: Pick<CareerPlayer, 'season' | 'day'> }): number {
  const season = Math.max(1, Math.floor(career.player.season) || 1);
  const day = Math.max(0, Math.floor(career.player.day) || 0);
  return (season - 1) * DAYS_PER_SEASON + day;
}

/** 행동 한 번만큼 시간을 보낸 플레이어 (때·날·계절) */
export function advancePlayerTime(player: CareerPlayer): CareerPlayer {
  const period = periodOf(player);
  const index = DAY_PERIODS.indexOf(period);
  if (index < DAY_PERIODS.length - 1) return { ...player, period: DAY_PERIODS[index + 1] };
  // 밤 → 다음 날 낮. 마지막 날(14일)을 넘기면 다음 계절 1일.
  const day = Math.max(0, Math.floor(player.day) || 0);
  const season = Math.max(1, Math.floor(player.season) || 1);
  // 날이 바뀌면 특별한 날 글자(튜토리얼 등)는 지운다 (2026-10-25)
  const { dayLabel: _label, ...rest } = player;
  if (day >= DAYS_PER_SEASON) return { ...rest, period: '낮', day: 1, season: season + 1 };
  return { ...rest, period: '낮', day: day + 1, season };
}

/** 세이브에 행동 한 번을 적는다 (배틀이 끝날 때마다). */
export function advanceTime(career: CareerSaveV1): CareerSaveV1 {
  const advanced = { ...career, player: advancePlayerTime(career.player) };
  return withUpdatedAt(tickHospital(advanced));
}
