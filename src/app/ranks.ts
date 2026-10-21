// 트레이너 등급 표 (2026-10-21, 사용자 지시). 등급마다 쓰이는 수치를 한곳에 모은다.
//  주니어 → 슈퍼 → 하이퍼 → 마스터 → 브레이브 → 챔피언. 리그는 주니어~브레이브 5개이고 챔피언 리그는 없다:
//  브레이브 리그에서 1등을 하면 챔피언 등급이 된다 (src/app/league.ts).
//  - levelCap: 포켓몬 성장 레벨 제한. 닿으면 경험치가 더 쌓이지 않고 버려진다(등급이 오르면 다시 쌓인다, src/app/freeBattle.ts)
//  - betLimit: 카지노 지하 투기장 배팅 상한 (src/app/casino.ts)
//  - safariMax: 사파리 야생 최대 레벨 (최소는 5, src/app/safari.ts)
//  - ranchCapacity: 목장에 둘 수 있는 포켓몬 수 (넘치면 박스, src/app/safariCatch.ts)
// 화면 이름: 챔피언은 '챔피언'만, 나머지는 '주니어 트레이너'처럼 뒤에 '트레이너' (rankLabel).

export const RANKS = ['주니어', '슈퍼', '하이퍼', '마스터', '브레이브', '챔피언'] as const;
export type Rank = (typeof RANKS)[number];

export interface RankInfo {
  levelCap: number;
  betLimit: number;
  safariMax: number;
  ranchCapacity: number;
}

export const RANK_TABLE: Record<Rank, RankInfo> = {
  주니어: { levelCap: 20, betLimit: 1000, safariMax: 10, ranchCapacity: 6 },
  슈퍼: { levelCap: 30, betLimit: 2000, safariMax: 20, ranchCapacity: 10 },
  하이퍼: { levelCap: 40, betLimit: 3000, safariMax: 30, ranchCapacity: 15 },
  마스터: { levelCap: 50, betLimit: 4000, safariMax: 40, ranchCapacity: 20 },
  브레이브: { levelCap: 65, betLimit: 5000, safariMax: 50, ranchCapacity: 25 },
  챔피언: { levelCap: 100, betLimit: 10000, safariMax: 65, ranchCapacity: 30 },
};

/** 옛 세이브·이상한 값은 주니어 */
export function rankOf(raw: string | null | undefined): Rank {
  return RANKS.includes(raw as Rank) ? (raw as Rank) : '주니어';
}

/** 화면에 쓰는 등급 이름: 챔피언은 '챔피언', 나머지는 'n 트레이너' */
export function rankLabel(raw: string | null | undefined): string {
  const rank = rankOf(raw);
  return rank === '챔피언' ? '챔피언' : `${rank} 트레이너`;
}

export function levelCapOf(raw: string | null | undefined): number {
  return RANK_TABLE[rankOf(raw)].levelCap;
}

/** 등급 → 한 수치 표 (예: 배팅 상한 { 주니어: 1000, … }) */
export function rankColumn(key: keyof RankInfo): Record<Rank, number> {
  return Object.fromEntries(RANKS.map((rank) => [rank, RANK_TABLE[rank][key]])) as Record<Rank, number>;
}
