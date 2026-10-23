// 주간 경제 소식 + 아르바이트 시급 배율 (2026-10-22, 자료/계획/뉴스변동사항 계획.txt).
// - 매주 월요일 모든 아르바이트 시급이 1.0에서 새로 뽑힌다.
// - 1개는 1.5배, 1개는 ÷1.5(약 0.667배), 나머지 5개는 0.7~1.3배 (2026-10-23 사용자 지시).
// - 결과 금액에 배율을 곱하고, 아르바이트 카드에 ×n 을 함께 보여준다.
import type { CareerSaveV1, EconomyState, NewsEconomyMove } from '../shared/types';
import { PART_TIME_JOBS } from './partTime';
import { weekOf } from './gameTime';
import { withUpdatedAt } from './career';

interface EconomyCause {
  up: string;
  down: string;
}

/** 시설마다 어울리는 상승·하락 원인 (뉴스 본문용). */
export const ECONOMY_CAUSES: Record<string, EconomyCause> = {
  power: {
    up: '대규모 정전 복구 지원 요청이 몰리면서',
    down: '발전 설비 자동화로 현장 인력 수요가 줄어',
  },
  construction: {
    up: '신규 목장과 경기장 공사 붐이 일면서',
    down: '자재 공급이 늦어져 공사 일정이 밀리면서',
  },
  delivery: {
    up: '축제 주간 물류 대란으로 배송 주문이 폭주하면서',
    down: '배송 노선이 통합되어 인력이 남으면서',
  },
  center: {
    up: '포켓몬 건강검진 주간을 맞아 예약이 몰리면서',
    down: '예약제 전환으로 대기 인력이 줄면서',
  },
  pharmacy: {
    up: '약초 수확이 흉작이라 구하기 어려워지면서',
    down: '대량 유통으로 약값이 안정되면서',
  },
  haunt: {
    up: '유령의 집이 관광 명물로 떠오르면서',
    down: '공포 체험 유행이 식으면서',
  },
  polar: {
    up: '한파로 난방과 방한 수요가 폭증하면서',
    down: '이상 고온으로 방한 수요가 줄면서',
  },
};

const JOB_IDS = PART_TIME_JOBS.map((job) => job.id);

/** 검증기록/probe 가 경계를 확인할 수 있게 rng 를 받는다. */
export function economyMultiplierFor(state: EconomyState | undefined, jobId: string): number {
  return state?.multipliers[jobId] ?? 1;
}

/** 이번 주(계절·주차)에 맞는 배율만 적용한다. 지난 주 것이면 1.0. */
export function partTimeMultiplier(career: CareerSaveV1, jobId: string): number {
  const economy = career.economy;
  if (!economy) return 1;
  if (economy.season !== career.player.season || economy.week !== weekOf(career.player.day)) return 1;
  return economyMultiplierFor(economy, jobId);
}

export function isEconomyDown(career: CareerSaveV1, jobId: string): boolean {
  const economy = career.economy;
  if (!economy) return false;
  if (economy.season !== career.player.season || economy.week !== weekOf(career.player.day)) return false;
  return economy.down.some((move) => move.jobId === jobId);
}

export function partTimeReward(career: CareerSaveV1, jobId: string, money: number): number {
  return Math.max(0, Math.round(money * partTimeMultiplier(career, jobId)));
}

function shuffle<T>(list: T[], rng: () => number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function causeFor(jobId: string, direction: 'up' | 'down'): string {
  return ECONOMY_CAUSES[jobId]?.[direction] ?? '시장 사정이 바뀌면서';
}

/** 이번 주 경제. 없거나 지난 주 것이면 새로 뽑는다 (모든 직업 1.0에서 시작). */
export function ensureWeeklyEconomy(career: CareerSaveV1, rng: () => number = Math.random): CareerSaveV1 {
  const season = Math.max(1, Math.floor(career.player.season) || 1);
  const week = weekOf(career.player.day);
  if (career.economy?.season === season && career.economy.week === week) return career;

  const picked = shuffle(JOB_IDS, rng);
  const upJobs = picked.slice(0, 1);
  const downJobs = picked.slice(1, 2);
  const multipliers: Record<string, number> = {};
  for (const id of JOB_IDS) multipliers[id] = 0.7 + Math.floor(rng() * 7) / 10;
  for (const id of upJobs) multipliers[id] = 1.5;
  for (const id of downJobs) multipliers[id] = 1 / 1.5;

  const up: NewsEconomyMove[] = upJobs.map((jobId) => ({ jobId, cause: causeFor(jobId, 'up') }));
  const down: NewsEconomyMove[] = downJobs.map((jobId) => ({ jobId, cause: causeFor(jobId, 'down') }));
  const economy: EconomyState = { season, week, multipliers, up, down };
  return withUpdatedAt({ ...career, economy });
}

/** 화면에 쓰는 배율 글자: 1.5 → ×1.5, 0.667 → ×0.7 */
export function multiplierLabel(value: number): string {
  return `×${value.toFixed(1)}`;
}
