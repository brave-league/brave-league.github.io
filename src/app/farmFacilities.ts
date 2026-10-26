// 플레이어 목장 시설 (2026-10-26): 상점 '시설' 탭에서 울타리를 사서 가방에 두고, 홈 왼쪽 위 망치(건축 모드)로 설치·이동·철거한다.
// - 산 울타리는 가방 아이템(fence_s · fence_m · fence_l, 분류 'facility')이다. 가방 '시설' 탭에서 반값에 판다.
// - 설치하면 가방에서 하나 빠지고 career.facilities.placed 에 들어간다. 철거하면 다시 가방으로.
// - 재질(나무·돌담 …)은 설치할 때 고른다 (값 차이 없음). 바닥은 아직 없다.
// - 놓을 수 있는지(땅 안·겹침)는 화면(src/ui/homeFacilities.ts canPlace)이 판정한다. 여기서는 세이브만 바꾼다.
// - 등급별로 개발자가 미리 깔아 둔 울타리(home_layout.json structures)는 플레이어가 옮기거나 철거할 수 없다.
import type { CareerSaveV1, PlacedFacility, PlacedFacilitySize } from '../shared/types';
import { withUpdatedAt } from './career';
import { addInventory, inventoryOf, removeInventory } from './inventory';

export { FENCE_ITEM_INFO, FENCE_PRICES, isFacilityItem } from './facilityItems';

/** 크기 → 가방 아이템 id */
export const FENCE_ITEM: Record<PlacedFacilitySize, string> = { s: 'fence_s', m: 'fence_m', l: 'fence_l' };

/** 가방 아이템 id → 울타리 크기 (울타리가 아니면 null) */
export function fenceSizeOf(itemId: string): PlacedFacilitySize | null {
  const entry = (Object.entries(FENCE_ITEM) as [PlacedFacilitySize, string][]).find(([, id]) => id === itemId);
  return entry ? entry[0] : null;
}

/** 설치해 둔 플레이어 시설 */
export function placedFacilities(career: CareerSaveV1): PlacedFacility[] {
  return Array.isArray(career.facilities?.placed) ? career.facilities.placed : [];
}

/** 가방에 있는(설치하지 않은) 울타리 수 */
export function ownedFences(career: CareerSaveV1): Record<PlacedFacilitySize, number> {
  const bag = inventoryOf(career);
  return { s: bag.fence_s ?? 0, m: bag.fence_m ?? 0, l: bag.fence_l ?? 0 };
}

function withPlaced(career: CareerSaveV1, placed: PlacedFacility[]): CareerSaveV1 {
  return withUpdatedAt({ ...career, facilities: { ...career.facilities, placed } });
}

/** 설치: 가방에서 하나 빼고 놓는다. 가방에 없거나 같은 id 가 있으면 null */
export function placeFence(career: CareerSaveV1, facility: PlacedFacility): CareerSaveV1 | null {
  const item = FENCE_ITEM[facility.size];
  if ((inventoryOf(career)[item] ?? 0) <= 0) return null;
  const placed = placedFacilities(career);
  if (placed.some((entry) => entry.id === facility.id)) return null;
  return withPlaced(removeInventory(career, item), [...placed, { ...facility }]);
}

/** 철거: 놓은 것을 걷어 가방으로 돌려놓는다 */
export function removeFence(career: CareerSaveV1, id: string): CareerSaveV1 | null {
  const placed = placedFacilities(career);
  const target = placed.find((entry) => entry.id === id);
  if (!target) return null;
  return withPlaced(addInventory(career, FENCE_ITEM[target.size]), placed.filter((entry) => entry.id !== id));
}

/** 이동: 자리만 바꾼다 */
export function moveFence(career: CareerSaveV1, id: string, col: number, row: number): CareerSaveV1 | null {
  const placed = placedFacilities(career);
  if (!placed.some((entry) => entry.id === id)) return null;
  return withPlaced(career, placed.map((entry) => (entry.id === id ? { ...entry, col, row } : entry)));
}
