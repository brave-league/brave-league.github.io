// 운영 > 일정: 지금 계절 21일 달력에 넣을 일정 (2026-10-21 사용자 지시).
// - 봄·가을: 1·2·3주차 토요일 친선전 (상대 이름은 friendly.ts 의 시드 스케줄과 같다)
// - 여름·겨울: 내 리그 7라운드(2·4·6·9·11·13·16일) + 결승(20일). 시상(21일)은 적지 않는다 (2026-10-26)
import type { CareerSaveV1 } from '../shared/types';
import { seasonNameOf } from './gameTime';
import { LEAGUE_KO, type LeagueId } from './league';
import { rankOf } from './ranks';
import type { FriendlyWeekPlan } from './friendly';

export type ScheduleEventKind = 'friendly' | 'league' | 'final' | 'award';

export interface ScheduleEvent {
  /** 계절 1~21일 */
  day: number;
  label: string;
  kind: ScheduleEventKind;
}

/** 리그 정규 7라운드 (화·목·토 ×2주 + 3주 화) */
export const LEAGUE_ROUND_DAYS = [2, 4, 6, 9, 11, 13, 16] as const;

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
    return [1, 2, 3].map((week) => {
      const plan = friendlyPlans.find((item) => item.week === week);
      const name = plan?.trainer.name?.trim();
      return {
        day: 6 + (week - 1) * 7,
        label: name ? `친선전 · ${name}` : '친선전',
        kind: 'friendly' as const,
      };
    });
  }
  const league = leagueForRank(career.player.rank);
  // LEAGUE_KO 는 '주니어 리그'처럼 띄어 쓴다 — 달력 칸에는 '주니어리그 1차전'으로 붙여 쓴다.
  const name = LEAGUE_KO[league].replace(/\s+/g, '');
  const events: ScheduleEvent[] = LEAGUE_ROUND_DAYS.map((day, index) => ({
    day,
    label: `${name} ${index + 1}차전`,
    kind: 'league',
  }));
  events.push({ day: 20, label: `${name} 결승`, kind: 'final' });
  // 21일 '시상'은 일정표에 적지 않는다 (2026-10-26 사용자 지시)
  return events;
}
