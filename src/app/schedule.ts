// 운영 > 일정: 지금 계절 14일 달력에 넣을 일정 (2026-10-21 사용자 지시, 2026-10-27 한 계절 14일).
// - 봄·가을: 1·2주차 토요일 친선전 (상대 이름은 friendly.ts 의 시드 스케줄과 같다)
// - 여름·겨울: 내 리그 6라운드(1·3·5·8·10·12일) + 결승(14일), 13일은 휴식 (예전에 짠 7라운드 시즌은 13일 7차전까지, 경기표 기준)
import type { CareerSaveV1 } from '../shared/types';
import { DAYS_PER_WEEK, WEEKS_PER_SEASON, seasonNameOf } from './gameTime';
import { LEAGUE_KO } from './league';
import { LEAGUE_FINAL_DAY, leagueRoundDays } from './leagueFixtures';
import { playerLeague } from './standings';
import { isPlayerByeRound, playerMatchNumber } from './leagueMatch';
import { joinsLeague } from './leagueEntry';
import type { FriendlyWeekPlan } from './friendly';

/** bye = 내가 쉬는 라운드(부전승). 글자만 적고 일정 칸(파란 테두리)으로 치지 않는다 (2026-10-27) */
export type ScheduleEventKind = 'friendly' | 'league' | 'final' | 'award' | 'bye';

export interface ScheduleEvent {
  /** 계절 1~14일 */
  day: number;
  label: string;
  kind: ScheduleEventKind;
  /** 리그에 나가지 않는 시즌: 흑백으로만 보인다 (2026-10-27) */
  muted?: boolean;
}

/** 계절 구분 (2026-10-27): 친선전이 있는 봄·가을 = 프리시즌, 리그가 열리는 여름·겨울 = 정규시즌 */
export function seasonPhase(season: number): '프리시즌' | '정규시즌' {
  const name = seasonNameOf(season);
  return name === '봄' || name === '가을' ? '프리시즌' : '정규시즌';
}

export function seasonEvents(career: CareerSaveV1, friendlyPlans: FriendlyWeekPlan[] = []): ScheduleEvent[] {
  const season = seasonNameOf(career.player.season);
  if (season === '봄' || season === '가을') {
    return Array.from({ length: WEEKS_PER_SEASON }, (_, index) => index + 1).map((week) => {
      const plan = friendlyPlans.find((item) => item.week === week);
      const name = plan?.trainer.name?.trim();
      return {
        day: 6 + (week - 1) * DAYS_PER_WEEK,
        label: name ? `친선전 · ${name}` : '친선전',
        kind: 'friendly' as const,
      };
    });
  }
  // 이번 시즌 내가 실제로 들어 있는 리그 (시즌 도중 등급이 바뀌어도 그 시즌 일정은 그대로, 2026-10-27)
  const league = playerLeague(career);
  // LEAGUE_KO 는 '주니어 리그'처럼 띄어 쓴다 — 달력 칸에는 '주니어리그 1차전'으로 붙여 쓴다.
  const name = LEAGUE_KO[league].replace(/\s+/g, '');
  // 예전 경기표에서 내가 쉬는 라운드는 '부전승'(일정 아님), 차전 번호는 내 경기 순서 (2026-10-27)
  const events: ScheduleEvent[] = leagueRoundDays(career).map((day, index) => {
    const bye = isPlayerByeRound(career, index + 1);
    return {
      day,
      label: `${name} ${bye ? '부전승' : `${playerMatchNumber(career, index + 1)}차전`}`,
      kind: bye ? ('bye' as const) : ('league' as const),
    };
  });
  events.push({ day: LEAGUE_FINAL_DAY, label: `${name} 결승`, kind: 'final' });
  // 날짜 순 (쉬는 라운드를 13일로 미룬 예전 경기표는 라운드 순과 날짜 순이 다르다)
  events.sort((x, y) => x.day - y.day);
  // 이번 정규시즌 리그에 나가지 않으면 흑백 (2026-10-27)
  if (!joinsLeague(career)) return events.map((event) => ({ ...event, muted: true }));
  return events;
}
