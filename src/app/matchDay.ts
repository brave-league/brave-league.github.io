// 경기일(친선전) 상태 — 2026-10-22 사용자 지시.
// - 봄·가을 1·2주차 토요일(6·13일), 낮/황혼에만 친선전을 할 수 있다 (2026-10-27 한 계절 14일).
// - 경기일 낮/황혼에는 훈련·배틀·외출 탭이 회색으로 막힌다.
// - 친선전을 끝내면 그날 저녁(밤)까지 진행한다(낮에서 2턴, 황혼에서 1턴).
import type { CareerSaveV1 } from '../shared/types';
import { WEEKS_PER_SEASON, seasonNameOf, weekOf, weekdayOf } from './gameTime';

export type FriendlyStatusKind = 'not-season' | 'before' | 'today' | 'done' | 'missed';

export interface FriendlyStatus {
  kind: FriendlyStatusKind;
  /** 지금 주차 (1~2) */
  week: number;
  seasonName: string;
  weekday: string;
}

export interface MatchDayInfo {
  label: string;
  sub: string;
  week: number;
  seasonName: string;
}

/** 경기일 낮/황혼에 잠기는 스카이 메뉴 (턴을 쓰는 행동들) */
export const MATCH_BLOCKED_MENUS = ['training', 'battle', 'outing'] as const;
/**
 * 경기일에 잠그는, 잠기지 않은 탭 안의 '턴을 쓰는' 하위 항목 (2026-10-26 사용자 지시).
 * 포켓몬센터 회복은 1턴을 쓴다 (훈련·배틀·외출은 탭째로 잠긴다).
 */
export const MATCH_BLOCKED_ITEMS = ['포켓몬센터', '날짜 넘기기'] as const;
/** 일요일 휴일에는 배틀과 외출을 잠근다 (2026-10-25) */
export const HOLIDAY_BLOCKED_MENUS = ['battle', 'outing'] as const;

export function friendlyDoneKey(season: number, week: number): string {
  return `friendlyDone:${season}:${week}`;
}

export function friendlyStatus(career: CareerSaveV1): FriendlyStatus {
  const seasonName = seasonNameOf(career.player.season);
  const week = Math.min(WEEKS_PER_SEASON, Math.max(1, weekOf(career.player.day)));
  const weekday = weekdayOf(career.player.day);
  if (seasonName !== '봄' && seasonName !== '가을') {
    return { kind: 'not-season', week, seasonName, weekday };
  }
  if (Boolean(career.flags[friendlyDoneKey(career.player.season, week)])) {
    return { kind: 'done', week, seasonName, weekday };
  }
  // 0일은 튜토리얼 일요일 — 1주차 토요일 전으로 본다.
  if (career.player.day === 0) return { kind: 'before', week, seasonName, weekday };
  if (weekday === '일') return { kind: 'missed', week, seasonName, weekday };
  if (weekday !== '토') return { kind: 'before', week, seasonName, weekday };
  // 토요일 밤 = 경기 시간이 지난 것. 낮·황혼에만 today.
  if (career.player.period === '밤') return { kind: 'missed', week, seasonName, weekday };
  return { kind: 'today', week, seasonName, weekday };
}

export function friendlyStatusText(status: FriendlyStatus): string {
  switch (status.kind) {
    case 'today':
      return '오늘 출전할 수 있습니다.';
    case 'before':
      return '토요일 낮·황혼에 열립니다.';
    case 'missed':
      return '이번 주 친선전은 지났습니다.';
    case 'done':
      return '이번 주 친선전 완료.';
    default:
      return '친선전은 봄·가을 준비 기간에만 열립니다.';
  }
}

/** 오늘 농장에 띄울 경기 버튼 정보. 경기일 낮/황혼이 아니면 null. */
export function friendlyMatchInfo(career: CareerSaveV1): MatchDayInfo | null {
  const status = friendlyStatus(career);
  if (status.kind !== 'today') return null;
  return {
    label: '친선전',
    sub: `${status.seasonName} ${status.week}주차 · 승리 1,000G`,
    week: status.week,
    seasonName: status.seasonName,
  };
}

/** 경기일 낮/황혼인가 — 메뉴 차단 여부. */
export function matchDayBlocked(career: CareerSaveV1): boolean {
  return friendlyStatus(career).kind === 'today';
}

/** 일요일 휴일인가 (외출 잠금) */
export function isHoliday(career: CareerSaveV1): boolean {
  // 요일 대신 글자를 붙인 특별한 날(튜토리얼 날 '봄 0일' 등, 2026-10-25 스토리)은 일요일 잠금이 없다.
  if (career.player.dayLabel) return false;
  return weekdayOf(career.player.day) === '일';
}

/**
 * 친선전을 마치고 그날 저녁(밤)까지 진행한다.
 * 낮에서 시작하면 2턴(낮→황혼→밤), 황혼에서 시작하면 1턴(황혼→밤).
 * 이미 밤이면 턴을 더 쓰지 않는다.
 */
export function advanceToEvening(
  career: CareerSaveV1,
  advance: (value: CareerSaveV1) => CareerSaveV1,
): CareerSaveV1 {
  let next = career;
  for (let i = 0; i < 2 && next.player.period !== '밤'; i += 1) next = advance(next);
  return next;
}
