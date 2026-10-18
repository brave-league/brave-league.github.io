// 지속시간을 기술·특성·도구 설명 문장에 넣을 때 쓰는 말.
//
// 개발자 모드의 '지속시간' 탭에서 '영구'를 켜면 그 값은 durations.ts 의 PERMANENT_TICKS(1년)가 된다.
// 그대로 초로 적으면 "31536000초"가 되어 읽을 수 없으므로 설명에서는 숫자 대신 말로 적는다.
// - 한 번 이어지는 시간("~동안") → "배틀이 끝날 때까지"
// - "~마다"·"~뒤"·"~안에"처럼 숫자 뒤에 말이 붙는 자리 → "1년" (문장이 자연스럽게 이어지도록)
//
// 지속시간 값은 숫자 하나이거나 [최소, 최대](잠듦·얼음·혼란)이므로 두 꼴을 모두 받는다.
import { isPermanentTicks } from './durations';

/** '영구'를 설명 문장에 쓸 때의 말 */
export const PERMANENT_TEXT = '배틀이 끝날 때까지';

/** 이 값이 '영구'인지 (범위형은 두 끝이 모두 영구일 때) */
export function isPermanentSpan(value: number | readonly number[]): boolean {
  return typeof value === 'number' ? isPermanentTicks(value) : value.every((ticks) => isPermanentTicks(ticks));
}

/** 150 → "2.5초" */
function seconds(ticks: number): string {
  return `${Math.round((ticks / 60) * 10) / 10}초`;
}

/** "2.5초" · "2초~4.3초" · "배틀이 끝날 때까지" (뒤에 "동안"을 붙이지 않는 자리) */
export function spanText(value: number | readonly number[]): string {
  if (isPermanentSpan(value)) return PERMANENT_TEXT;
  return typeof value === 'number' ? seconds(value) : `${seconds(value[0])}~${seconds(value[1])}`;
}

/** "2.5초 동안" · "2초~4.3초 동안" · "배틀이 끝날 때까지" */
export function duringText(value: number | readonly number[]): string {
  return isPermanentSpan(value) ? PERMANENT_TEXT : `${spanText(value)} 동안`;
}

/**
 * "~마다"·"~뒤"·"~안에" 뒤에 붙는 값. 영구면 "1년".
 * ("배틀이 끝날 때까지마다" 처럼 말이 겹치지 않도록 여기서만 1년으로 적는다.)
 */
export function intervalText(ticks: number): string {
  return isPermanentTicks(ticks) ? '1년' : seconds(ticks);
}
