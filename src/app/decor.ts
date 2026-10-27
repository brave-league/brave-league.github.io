// 목장 꾸미기: 바닥 타일 · 가구 · 트로피 (2026-10-27, 자료/계획/가구시스템.txt). 목록은 src/app/furnitureCatalog.ts.
// - 저장: career.decor = { owned: 보관함(가구 id → 개수), placed: 놓은 가구, floors: 'col,row' → 바닥 테마 }
// - 바닥 타일: 한 칸에 100G. 같은 칸에 다른 테마를 깔면 바꿔 깔고(100G), 지우면 돌려받지 않는다.
// - 가구: 보관함에 있으면 그것을 쓰고, 없으면 그 자리에서 산다(값을 낸다). 철거하면 보관함으로 (책상이면 위의 물건도 같이).
// - 칸 = 목장 격자(울타리와 같은 96 세계 px). 울타리 띠 위에는 놓을 수 없고, 울타리 안쪽과 바깥에 걸쳐 놓을 수도 없다.
// - 층 규칙은 furnitureCatalog.ts (매트 · 작은 물건 · 그 밖). 화면이 격자와 울타리 칸을 넘겨 준다 (src/ui/homeDecor.ts).
import type { CareerSaveV1, DecorState, PlacedDecor } from '../shared/types';
import { withUpdatedAt } from './career';
import { FLOOR_TILE_PRICE, furnitureDef, furnitureKind, furnitureSurface, furnitureWalkable, TROPHY_ID, type FurnitureDef } from './furnitureCatalog';
import type { LeagueId } from './league';

/** 칸 단위 사각형 */
export interface CellRect {
  col: number;
  row: number;
  w: number;
  h: number;
}

/** 놓을 곳의 격자: 크기와 울타리(칸 단위 바깥 사각형, 띠 1칸) */
export interface DecorGrid {
  cols: number;
  rows: number;
  fences: CellRect[];
}

export function decorOf(career: CareerSaveV1): DecorState {
  const decor = career.decor;
  return {
    owned: { ...(decor?.owned ?? {}) },
    placed: Array.isArray(decor?.placed) ? [...decor.placed] : [],
    floors: { ...(decor?.floors ?? {}) },
  };
}

export const floorKey = (col: number, row: number): string => `${col},${row}`;

export function footprint(entry: Pick<PlacedDecor, 'item' | 'col' | 'row'>): CellRect | null {
  const def = furnitureDef(entry.item);
  return def ? { col: entry.col, row: entry.row, w: def.w, h: def.h } : null;
}

const overlaps = (a: CellRect, b: CellRect): boolean =>
  a.col < b.col + b.w && b.col < a.col + a.w && a.row < b.row + b.h && b.row < a.row + a.h;

const inside = (a: CellRect, b: CellRect): boolean =>
  a.col >= b.col && a.row >= b.row && a.col + a.w <= b.col + b.w && a.row + a.h <= b.row + b.h;

/** 울타리 기준으로 이 사각형이 놓인 곳: 'out' · 울타리 번호(안쪽) · null(띠에 걸치거나 안팎에 걸침) */
function regionOf(rect: CellRect, grid: DecorGrid): string | null {
  if (rect.col < 0 || rect.row < 0 || rect.col + rect.w > grid.cols || rect.row + rect.h > grid.rows) return null;
  for (let i = 0; i < grid.fences.length; i++) {
    const fence = grid.fences[i];
    if (!overlaps(rect, fence)) continue;
    const inner = { col: fence.col + 1, row: fence.row + 1, w: fence.w - 2, h: fence.h - 2 };
    return inside(rect, inner) ? `fence${i}` : null;
  }
  return 'out';
}

/** 책상 위에 놓인 작은 물건인지 (그 책상을 돌려준다) */
function deskUnder(state: DecorState, rect: CellRect, except?: string): PlacedDecor | null {
  for (const entry of state.placed) {
    if (entry.uid === except) continue;
    const def = furnitureDef(entry.item);
    const box = footprint(entry);
    if (def && box && furnitureSurface(def) && inside(rect, box)) return entry;
  }
  return null;
}

/** 이 가구를 (col, row) 에 놓을 수 없는 까닭. 놓을 수 있으면 null */
export function placeBlock(state: DecorState, def: FurnitureDef, col: number, row: number, grid: DecorGrid, except?: string): string | null {
  const rect = { col, row, w: def.w, h: def.h };
  if (!regionOf(rect, grid)) return '울타리에 걸치거나 땅 밖입니다.';
  const kind = furnitureKind(def);
  const others = state.placed.filter((entry) => entry.uid !== except);
  const hits = others
    .map((entry) => ({ entry, def: furnitureDef(entry.item), box: footprint(entry) }))
    .filter((hit): hit is { entry: PlacedDecor; def: FurnitureDef; box: CellRect } => Boolean(hit.def && hit.box) && overlaps(rect, hit.box!));
  if (kind === 'mat') {
    return hits.some((hit) => furnitureKind(hit.def) === 'mat') ? '다른 매트와 겹칩니다.' : null;
  }
  if (kind === 'small') {
    const desk = deskUnder(state, rect, except);
    if (desk) {
      // 책상 위: 같은 책상의 다른 작은 물건과 겹치지 않으면 된다
      const clash = hits.some((hit) => hit.entry.uid !== desk.uid && furnitureKind(hit.def) !== 'mat');
      return clash ? '책상 위 다른 물건과 겹칩니다.' : null;
    }
  }
  // 땅: 매트 말고는 겹치면 안 된다 (책상에 반쯤 걸친 것도 안 된다)
  return hits.some((hit) => furnitureKind(hit.def) !== 'mat') ? '다른 가구와 겹칩니다.' : null;
}

let uidSeq = 0;
const newUid = (): string => `d${Date.now().toString(36)}${(uidSeq++).toString(36)}`;

function withDecor(career: CareerSaveV1, state: DecorState): CareerSaveV1 {
  return withUpdatedAt({ ...career, decor: state });
}

/** 가구를 놓는다: 보관함에 있으면 그것을, 없으면 산다 */
export function placeDecor(
  career: CareerSaveV1,
  itemId: string,
  col: number,
  row: number,
  grid: DecorGrid,
): { career: CareerSaveV1 } | { error: string } {
  const def = furnitureDef(itemId);
  if (!def) return { error: '없는 가구입니다.' };
  const state = decorOf(career);
  const block = placeBlock(state, def, col, row, grid);
  if (block) return { error: block };
  const owned = state.owned[itemId] ?? 0;
  let money = career.player.money;
  if (owned > 0) state.owned[itemId] = owned - 1;
  else if (def.price <= 0) return { error: '가진 것이 없습니다.' };
  else if (money < def.price) return { error: `돈이 부족합니다 (${def.price.toLocaleString('ko-KR')}G).` };
  else money -= def.price;
  if (state.owned[itemId] === 0) delete state.owned[itemId];
  state.placed.push({ uid: newUid(), item: itemId, col, row });
  return { career: withDecor({ ...career, player: { ...career.player, money } }, state) };
}

/** 철거: 보관함으로. 책상이면 위에 올린 물건도 같이 */
export function removeDecor(career: CareerSaveV1, uid: string): CareerSaveV1 | null {
  const state = decorOf(career);
  const target = state.placed.find((entry) => entry.uid === uid);
  const def = target && furnitureDef(target.item);
  if (!target || !def) return null;
  const box = footprint(target)!;
  const removing = new Set([uid]);
  if (furnitureSurface(def)) {
    for (const entry of state.placed) {
      const other = furnitureDef(entry.item);
      const rect = footprint(entry);
      if (other && rect && entry.uid !== uid && furnitureKind(other) === 'small' && inside(rect, box)) removing.add(entry.uid);
    }
  }
  for (const entry of state.placed) {
    if (removing.has(entry.uid)) state.owned[entry.item] = (state.owned[entry.item] ?? 0) + 1;
  }
  state.placed = state.placed.filter((entry) => !removing.has(entry.uid));
  return withDecor(career, state);
}

/** 바닥 타일 한 칸 깔기 (같은 테마면 그대로) */
export function paintFloor(
  career: CareerSaveV1,
  theme: string,
  col: number,
  row: number,
  grid: DecorGrid,
): { career: CareerSaveV1 } | { error: string } {
  if (!regionOf({ col, row, w: 1, h: 1 }, grid)) return { error: '울타리 위나 땅 밖에는 깔 수 없습니다.' };
  const state = decorOf(career);
  const key = floorKey(col, row);
  if (state.floors[key] === theme) return { career };
  if (career.player.money < FLOOR_TILE_PRICE) return { error: `돈이 부족합니다 (${FLOOR_TILE_PRICE}G).` };
  state.floors[key] = theme;
  return { career: withDecor({ ...career, player: { ...career.player, money: career.player.money - FLOOR_TILE_PRICE } }, state) };
}

/** 바닥 타일 걷기 (돌려받지 않는다) */
export function eraseFloor(career: CareerSaveV1, col: number, row: number): CareerSaveV1 | null {
  const state = decorOf(career);
  const key = floorKey(col, row);
  if (!state.floors[key]) return null;
  delete state.floors[key];
  return withDecor(career, state);
}

/** 리그 트로피를 보관함에 (1·2위, 브레이브는 1위만 — 부르는 쪽이 정한다) */
export function awardTrophy(career: CareerSaveV1, league: LeagueId): CareerSaveV1 {
  const state = decorOf(career);
  const id = TROPHY_ID[league];
  state.owned[id] = (state.owned[id] ?? 0) + 1;
  return withDecor(career, state);
}

const TROPHY_BACKFILL_FLAG = 'trophyBackfill:v1';
const RANK_LEAGUES: Record<string, LeagueId[]> = {
  슈퍼: ['junior'],
  하이퍼: ['junior', 'super'],
  마스터: ['junior', 'super', 'hyper'],
  브레이브: ['junior', 'super', 'hyper', 'master'],
  챔피언: ['junior', 'super', 'hyper', 'master', 'brave'],
};

/**
 * 트로피 기능 전에 리그를 이기고 올라온 세이브 (2026-10-27, 세이브마다 한 번):
 * 등급보다 아래 리그는 1·2위로 올라온 것이므로 그 트로피를, 챔피언이면 브레이브 트로피까지 보관함에 넣는다.
 * 이미 가지고 있거나(보관함·목장) 놓은 트로피는 더 주지 않는다.
 */
export function backfillTrophies(career: CareerSaveV1, rank: string): { career: CareerSaveV1; added: LeagueId[] } {
  if (career.flags[TROPHY_BACKFILL_FLAG]) return { career, added: [] };
  const state = decorOf(career);
  const added: LeagueId[] = [];
  for (const league of RANK_LEAGUES[rank] ?? []) {
    const id = TROPHY_ID[league];
    const have = (state.owned[id] ?? 0) + state.placed.filter((entry) => entry.item === id).length;
    if (have > 0) continue;
    state.owned[id] = 1;
    added.push(league);
  }
  const flagged = { ...career, flags: { ...career.flags, [TROPHY_BACKFILL_FLAG]: true } };
  return { career: added.length > 0 ? withDecor(flagged, state) : withUpdatedAt(flagged), added };
}

/** 포켓몬이 지나갈 수 없는 칸 사각형 (매트·쿠션·책상 위 물건은 빼고) */
export function decorObstacles(state: DecorState): CellRect[] {
  const out: CellRect[] = [];
  for (const entry of state.placed) {
    const def = furnitureDef(entry.item);
    const box = footprint(entry);
    if (!def || !box || furnitureWalkable(def)) continue;
    if (furnitureKind(def) === 'small' && deskUnder(state, box, entry.uid)) continue;
    out.push(box);
  }
  return out;
}

/** 이 사각형(칸)에 매트 말고 놓인 가구가 걸치는지 — 울타리를 그 위에 놓을 수 없게 할 때 */
export function decorInRect(state: DecorState, rect: CellRect, innerOk = true): boolean {
  const inner = { col: rect.col + 1, row: rect.row + 1, w: rect.w - 2, h: rect.h - 2 };
  return state.placed.some((entry) => {
    const box = footprint(entry);
    if (!box || !overlaps(box, rect)) return false;
    return !(innerOk && inside(box, inner));
  });
}
