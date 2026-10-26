// 목장 시설 아이템 상수 (2026-10-26). 다른 모듈을 import 하지 않는다 — game/data.ts·itemPrices.ts 가 순환 없이 쓰게.
// 규칙·세이브 변경은 src/app/farmFacilities.ts.

/** 상점가 (사용자 지시 2026-10-26). 가방에서 팔면 반값 */
export const FENCE_PRICES: Record<string, number> = { fence_s: 1000, fence_m: 3000, fence_l: 5000 };

/** 가방·상점에 보일 이름·설명 (data.ts 가 DATA.items 에 넣는다) */
export const FENCE_ITEM_INFO: Record<string, { ko: string; koDesc: string }> = {
  fence_s: { ko: '소형 울타리', koDesc: '3×3칸 울타리(안쪽 1칸). 홈 왼쪽 위 망치(건축 모드)로 목장에 설치합니다.' },
  fence_m: { ko: '중형 울타리', koDesc: '6×6칸 울타리(안쪽 4×4칸). 홈 왼쪽 위 망치(건축 모드)로 목장에 설치합니다.' },
  fence_l: { ko: '대형 울타리', koDesc: '8×8칸 울타리(안쪽 6×6칸). 홈 왼쪽 위 망치(건축 모드)로 목장에 설치합니다.' },
};

/** 아이콘으로 쓸 울타리 그림 크기 (fence_<pack>.png) */
export const FENCE_ICON_PACK: Record<string, number> = { fence_s: 96, fence_m: 192, fence_l: 256 };

export function isFacilityItem(id: string): boolean {
  return id in FENCE_PRICES;
}
