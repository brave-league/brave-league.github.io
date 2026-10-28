// 플레이어 가방 (2026-10-24). 지닌 도구와 별개로, 상점에서 산 아이템을 id별 개수로 보관한다.
import type { CareerSaveV1 } from '../shared/types';
import { withUpdatedAt } from './career';
import { isItemEvolutionItem, withNotice } from './evolution';
import { isFacilityItem } from './facilityItems';

export interface InventoryEntry {
  id: string;
  qty: number;
}

export type BagSort = 'recent' | 'price' | 'name';
export type ShopSort = 'price' | 'name';

export function inventoryOf(career: CareerSaveV1): Record<string, number> {
  const source = career.inventory ?? {};
  const out: Record<string, number> = {};
  for (const [id, qty] of Object.entries(source)) {
    const count = Math.max(0, Math.floor(Number(qty)));
    if (count > 0) out[id] = count;
  }
  return out;
}

/** 게임에서 없앤 도구 (2026-10-28 은색병뚜껑을 뺐다가 같은 날 소모품으로 되살렸다 — 지금은 없음) */
export const REMOVED_ITEMS: readonly string[] = [];

/** 없앤 도구를 가방·지닌 도구에서 뺀다 (그대로면 null) */
export function dropRemovedItems(career: CareerSaveV1): CareerSaveV1 | null {
  const removed = new Set(REMOVED_ITEMS);
  const inBag = Object.keys(career.inventory ?? {}).some((id) => removed.has(id));
  const inOrder = (career.inventoryOrder ?? []).some((id) => removed.has(id));
  const held = career.owned.some((mon) => mon.item && removed.has(mon.item));
  if (!inBag && !inOrder && !held) return null;
  const inventory = Object.fromEntries(Object.entries(career.inventory ?? {}).filter(([id]) => !removed.has(id)));
  return {
    ...career,
    inventory,
    ...(career.inventoryOrder ? { inventoryOrder: career.inventoryOrder.filter((id) => !removed.has(id)) } : {}),
    owned: career.owned.map((mon) => (mon.item && removed.has(mon.item) ? { ...mon, item: null } : mon)),
  };
}

export function inventoryEntries(career: CareerSaveV1): InventoryEntry[] {
  return Object.entries(inventoryOf(career)).map(([id, qty]) => ({ id, qty }));
}

export function inventoryQuantity(career: CareerSaveV1, id: string): number {
  return inventoryOf(career)[id] ?? 0;
}

/** 가방에 아이템을 넣고, 최근 목록 맨 앞으로 올린다. */
export function addInventory(career: CareerSaveV1, id: string, qty = 1): CareerSaveV1 {
  const count = Math.max(1, Math.floor(qty));
  const inventory = inventoryOf(career);
  inventory[id] = (inventory[id] ?? 0) + count;
  const order = [id, ...(career.inventoryOrder ?? []).filter((entry) => entry !== id)];
  return withUpdatedAt({ ...career, inventory, inventoryOrder: order });
}

/** 가방에서 아이템을 뺀다. 0이 되면 목록에서도 지운다. */
export function removeInventory(career: CareerSaveV1, id: string, qty = 1): CareerSaveV1 {
  const inventory = inventoryOf(career);
  if (!inventory[id]) return career;
  inventory[id] = Math.max(0, inventory[id] - Math.max(1, Math.floor(qty)));
  if (inventory[id] <= 0) delete inventory[id];
  return withUpdatedAt({
    ...career,
    inventory,
    inventoryOrder: (career.inventoryOrder ?? []).filter((entry) => entry !== id || Boolean(inventory[entry])),
  });
}

/** 상점 구매: 돈이 모자라면 null. */
export function buyInventoryItem(career: CareerSaveV1, id: string, price: number): CareerSaveV1 | null {
  const cost = Math.max(0, Math.floor(price));
  if (cost <= 0 || career.player.money < cost) return null;
  const next = addInventory(career, id);
  return { ...next, player: { ...next.player, money: next.player.money - cost } };
}

/** 가방 판매: 가격의 반값(내림). */
export function sellInventoryItem(career: CareerSaveV1, id: string, price: number): CareerSaveV1 | null {
  if (!inventoryOf(career)[id]) return null;
  const next = removeInventory(career, id);
  const gain = Math.max(0, Math.floor(Math.max(0, price) / 2));
  return { ...next, player: { ...next.player, money: next.player.money + gain } };
}

/** 가방 아이템 하나를 목장 포켓몬에게 지니게 한다. 그 포켓몬이 원래 지니던 도구는 가방으로 돌아온다. */
export function equipInventoryItem(career: CareerSaveV1, itemId: string, monId: string): CareerSaveV1 | null {
  if (!inventoryOf(career)[itemId]) return null;
  // 지닐 수 없는 것(알·소모품·기술머신·목장 시설)은 건넬 수 없다 (2026-10-26)
  if (isFacilityItem(itemId) || itemId === 'egg') return null;
  const mon = career.owned.find((entry) => entry.id === monId);
  if (!mon) return null;
  if (mon.item === itemId) return career;
  let next = removeInventory(career, itemId);
  // 진화 도구를 건네면 진화 알림(별)을 새로 띄운다 ('나중에'로 미뤄 둔 것도 풀린다, 2026-10-26)
  const owned = next.owned.map((entry) =>
    entry.id === monId
      ? isItemEvolutionItem(itemId)
        ? withNotice({ ...entry, item: itemId }, 'evolve')
        : { ...entry, item: itemId }
      : entry,
  );
  next = { ...next, owned };
  if (mon.item) next = addInventory(next, mon.item);
  return withUpdatedAt(next);
}

/** 지닌 도구를 빼서 가방에 돌려놓는다 (2026-10-26). 지닌 도구가 없으면 null. */
export function unequipItem(career: CareerSaveV1, monId: string): CareerSaveV1 | null {
  const mon = career.owned.find((entry) => entry.id === monId);
  if (!mon?.item) return null;
  const owned = career.owned.map((entry) => (entry.id === monId ? { ...entry, item: null } : entry));
  return withUpdatedAt(addInventory({ ...career, owned }, mon.item));
}

/** 가방 최신순 인덱스 (없는 id는 뒤). */
export function recentIndex(career: CareerSaveV1): Map<string, number> {
  return new Map((career.inventoryOrder ?? []).map((id, index) => [id, index]));
}
