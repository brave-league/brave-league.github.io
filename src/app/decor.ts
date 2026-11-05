// 목장 꾸미기: 바닥 타일 · 가구 · 트로피 (2026-10-27, 자료/계획/가구시스템.txt). 목록은 src/app/furnitureCatalog.ts.
// - 저장: career.decor = { owned: 보관함(가구 id · 'floor:<테마>' → 개수), placed: 놓은 가구, floors: 'col,row' → 바닥 테마 }
// - 2026-10-27 사용자 지시: 가구·바닥 타일은 사서(상점 > 가구 · 시설, 또는 건축 판 [구매]) 보관함에 두고, 가진 것만 놓는다.
//   바닥 타일 한 장 100G. 걷거나 철거하면 보관함으로 (책상이면 위의 물건도 같이). 가구·타일 모두 [이동]할 수 있다.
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
/** 보관함의 바닥 타일 키 */
export const floorItem = (theme: string): string => `floor:${theme}`;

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
function deskUnder(state: DecorState, rect: CellRect, except?: string | ReadonlySet<string>): PlacedDecor | null {
  const skip = (uid: string): boolean => (typeof except === 'string' ? uid === except : Boolean(except?.has(uid)));
  for (const entry of state.placed) {
    if (skip(entry.uid)) continue;
    const def = furnitureDef(entry.item);
    const box = footprint(entry);
    if (def && box && furnitureSurface(def) && inside(rect, box)) return entry;
  }
  return null;
}

/** 이 가구를 (col, row) 에 놓을 수 없는 까닭. 놓을 수 있으면 null */
export function placeBlock(
  state: DecorState,
  def: FurnitureDef,
  col: number,
  row: number,
  grid: DecorGrid,
  except?: string | ReadonlySet<string>,
): string | null {
  const rect = { col, row, w: def.w, h: def.h };
  if (!regionOf(rect, grid)) return '울타리에 걸치거나 땅 밖입니다.';
  const kind = furnitureKind(def);
  const skip = (uid: string): boolean => (typeof except === 'string' ? uid === except : Boolean(except?.has(uid)));
  const others = state.placed.filter((entry) => !skip(entry.uid));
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

/** 가구를 산다 (보관함으로). 트로피처럼 팔지 않는 것은 못 산다 */
export function buyDecor(career: CareerSaveV1, itemId: string, count = 1): { career: CareerSaveV1 } | { error: string } {
  const def = furnitureDef(itemId);
  if (!def || def.price <= 0) return { error: '팔지 않는 물건입니다.' };
  const n = Math.max(1, Math.floor(count));
  const cost = def.price * n;
  if (career.player.money < cost) return { error: `돈이 부족합니다 (${cost.toLocaleString('ko-KR')}G).` };
  const state = decorOf(career);
  state.owned[itemId] = (state.owned[itemId] ?? 0) + n;
  return { career: withDecor({ ...career, player: { ...career.player, money: career.player.money - cost } }, state) };
}

/** 바닥 타일을 산다 (한 장 100G, 보관함으로) */
export function buyFloorTiles(career: CareerSaveV1, theme: string, count = 1): { career: CareerSaveV1 } | { error: string } {
  const n = Math.max(1, Math.floor(count));
  const cost = FLOOR_TILE_PRICE * n;
  if (career.player.money < cost) return { error: `돈이 부족합니다 (${cost.toLocaleString('ko-KR')}G).` };
  const state = decorOf(career);
  const key = floorItem(theme);
  state.owned[key] = (state.owned[key] ?? 0) + n;
  return { career: withDecor({ ...career, player: { ...career.player, money: career.player.money - cost } }, state) };
}

/** 가구를 놓는다: 보관함에 있는 것만 */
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
  if ((state.owned[itemId] ?? 0) <= 0) return { error: '보관함에 없습니다. [구매]로 먼저 사 주세요.' };
  const block = placeBlock(state, def, col, row, grid);
  if (block) return { error: block };
  state.owned[itemId] -= 1;
  if (state.owned[itemId] <= 0) delete state.owned[itemId];
  state.placed.push({ uid: newUid(), item: itemId, col, row });
  return { career: withDecor(career, state) };
}

/** 책상 위에 올린 물건들 */
function itemsOnDesk(state: DecorState, desk: PlacedDecor): PlacedDecor[] {
  const def = furnitureDef(desk.item);
  const box = footprint(desk);
  if (!def || !box || !furnitureSurface(def)) return [];
  return state.placed.filter((entry) => {
    const other = furnitureDef(entry.item);
    const rect = footprint(entry);
    return entry.uid !== desk.uid && other && rect && furnitureKind(other) === 'small' && inside(rect, box);
  });
}

/** 가구 옮기기 (책상이면 위의 물건도 같이) */
export function moveDecor(
  career: CareerSaveV1,
  uid: string,
  col: number,
  row: number,
  grid: DecorGrid,
): { career: CareerSaveV1 } | { error: string } {
  const state = decorOf(career);
  const target = state.placed.find((entry) => entry.uid === uid);
  const def = target && furnitureDef(target.item);
  if (!target || !def) return { error: '옮길 가구가 없습니다.' };
  if (target.col === col && target.row === row) return { career };
  const riders = itemsOnDesk(state, target);
  const block = placeBlock(state, def, col, row, grid, new Set([uid, ...riders.map((entry) => entry.uid)]));
  if (block) return { error: block };
  const dc = col - target.col;
  const dr = row - target.row;
  const moving = new Set(riders.map((entry) => entry.uid));
  state.placed = state.placed.map((entry) =>
    entry.uid === uid ? { ...entry, col, row } : moving.has(entry.uid) ? { ...entry, col: entry.col + dc, row: entry.row + dr } : entry,
  );
  return { career: withDecor(career, state) };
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

/** 땅 안의 한 칸인지 (바닥 타일 자리). 울타리 띠·가구·시설 아래도 땅이면 된다 */
function onGround(col: number, row: number, grid: DecorGrid): boolean {
  return col >= 0 && row >= 0 && col < grid.cols && row < grid.rows;
}

/**
 * 바닥 타일 한 칸 깔기: 보관함의 타일을 쓴다.
 * 2026-11-05 사용자: 가구·시설(울타리 띠 포함)이 놓인 칸에도 깔린다 — 타일은 맨 아래 층이라 그 밑에 깔린다.
 * 이미 바닥 타일이 깔린 칸에는 깔지 않는다 (바꾸려면 [걷기]로 걷은 뒤 깐다).
 */
export function paintFloor(
  career: CareerSaveV1,
  theme: string,
  col: number,
  row: number,
  grid: DecorGrid,
): { career: CareerSaveV1 } | { error: string } {
  if (!onGround(col, row, grid)) return { error: '땅 밖에는 깔 수 없습니다.' };
  const state = decorOf(career);
  const key = floorKey(col, row);
  if (state.floors[key]) return { error: '이미 바닥 타일이 깔린 칸입니다. [걷기]로 걷은 뒤 깔아 주세요.' };
  const item = floorItem(theme);
  if ((state.owned[item] ?? 0) <= 0) return { error: '이 바닥 타일이 보관함에 없습니다. [구매]로 먼저 사 주세요.' };
  state.owned[item] -= 1;
  if (state.owned[item] <= 0) delete state.owned[item];
  state.floors[key] = theme;
  return { career: withDecor(career, state) };
}

/** 바닥 타일 걷기 (보관함으로) */
export function eraseFloor(career: CareerSaveV1, col: number, row: number): CareerSaveV1 | null {
  const state = decorOf(career);
  const key = floorKey(col, row);
  const theme = state.floors[key];
  if (!theme) return null;
  delete state.floors[key];
  state.owned[floorItem(theme)] = (state.owned[floorItem(theme)] ?? 0) + 1;
  return withDecor(career, state);
}

/** 바닥 타일 옮기기 (바닥 타일이 없는 칸으로만. 가구·시설·울타리 띠 아래도 된다) */
export function moveFloor(
  career: CareerSaveV1,
  from: { col: number; row: number },
  col: number,
  row: number,
  grid: DecorGrid,
): { career: CareerSaveV1 } | { error: string } {
  const state = decorOf(career);
  const theme = state.floors[floorKey(from.col, from.row)];
  if (!theme) return { error: '옮길 바닥 타일이 없습니다.' };
  if (from.col === col && from.row === row) return { career };
  if (!onGround(col, row, grid)) return { error: '땅 밖에는 깔 수 없습니다.' };
  if (state.floors[floorKey(col, row)]) return { error: '이미 바닥 타일이 깔린 칸입니다.' };
  delete state.floors[floorKey(from.col, from.row)];
  state.floors[floorKey(col, row)] = theme;
  return { career: withDecor(career, state) };
}

/** 보관함에 그냥 넣는다 (스토리 보상 등): 가구 id 또는 'floor:<테마>' */
export function addDecorOwned(career: CareerSaveV1, key: string, count = 1): CareerSaveV1 {
  const state = decorOf(career);
  state.owned[key] = (state.owned[key] ?? 0) + Math.max(1, Math.floor(count));
  return withDecor(career, state);
}

/** 리그 트로피를 보관함에 (1·2위, 브레이브는 1위만 — 부르는 쪽이 정한다) */
/** 리그마다 트로피를 이미 받았는지 남기는 플래그 (팔거나 치워도 다시 주지 않게) */
const trophyFlag = (league: LeagueId): string => `trophyGot:${league}`;

/**
 * 이 리그 트로피를 이미 받았는지 (2026-10-28 사용자: 트로피는 한 번 받으면 다시 받지 않는다).
 * 플래그가 생기기 전 세이브는 보관함·목장에 있는지로 본다.
 */
export function hasTrophy(career: CareerSaveV1, league: LeagueId): boolean {
  if (career.flags[trophyFlag(league)]) return true;
  const state = decorOf(career);
  const id = TROPHY_ID[league];
  return (state.owned[id] ?? 0) + state.placed.filter((entry) => entry.item === id).length > 0;
}

/** 리그 트로피를 준다 — 리그마다 한 번만. 이미 받았으면 그대로 돌려준다 (main.ts 는 hasTrophy 로 '받았습니다' 안내도 건너뛴다) */
export function awardTrophy(career: CareerSaveV1, league: LeagueId): CareerSaveV1 {
  if (hasTrophy(career, league)) return career;
  const state = decorOf(career);
  const id = TROPHY_ID[league];
  state.owned[id] = 1;
  return withDecor({ ...career, flags: { ...career.flags, [trophyFlag(league)]: true } }, state);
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
  // 등급으로 이미 이긴 리그는 받은 것으로 적는다 (나중에 팔아도 다시 받지 않게, 2026-10-28)
  const got = Object.fromEntries((RANK_LEAGUES[rank] ?? []).map((league) => [trophyFlag(league), true]));
  const flagged = { ...career, flags: { ...career.flags, ...got, [TROPHY_BACKFILL_FLAG]: true } };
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
