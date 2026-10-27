// 운영 > 일정: 지금 계절 14일 달력에 넣을 일정 (2026-10-21 사용자 지시, 2026-10-27 한 계절 14일).
// - 봄·가을: 1·2주차 토요일 친선전 (상대 이름은 friendly.ts 의 시드 스케줄과 같다)
// - 여름·겨울: 내 리그 7라운드(1·3·5·8·10·12·13일) + 결승(14일)
import type { CareerSaveV1 } from '../shared/types';
import { DAYS_PER_WEEK, WEEKS_PER_SEASON, seasonNameOf } from './gameTime';
import { LEAGUE_KO, type LeagueId } from './league';
import { LEAGUE_FINAL_DAY, LEAGUE_MATCH_DAYS } from './leagueFixtures';
import { rankOf } from './ranks';
import type { FriendlyWeekPlan } from './friendly';

export type ScheduleEventKind = 'friendly' | 'league' | 'final' | 'award';

export interface ScheduleEvent {
  /** 계절 1~14일 */
  day: number;
  label: string;
  kind: ScheduleEventKind;
}

function leagueForRank(rank: string | null | undefined): LeagueId {
  switch (rankOf(rank)) {
    case '주니어':
      return 'junior';
    case '슈퍼':
      return 'super';
    case '하이퍼':
      return 'hyper';
    case '마스터':
      return 'master';
    default:
      return 'brave';
  }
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
  const league = leagueForRank(career.player.rank);
  // LEAGUE_KO 는 '주니어 리그'처럼 띄어 쓴다 — 달력 칸에는 '주니어리그 1차전'으로 붙여 쓴다.
  const name = LEAGUE_KO[league].replace(/\s+/g, '');
  const events: ScheduleEvent[] = LEAGUE_MATCH_DAYS.map((day, index) => ({
    day,
    label: `${name} ${index + 1}차전`,
    kind: 'league',
  }));
  events.push({ day: LEAGUE_FINAL_DAY, label: `${name} 결승`, kind: 'final' });
  return events;
}
