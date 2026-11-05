// 목장 꾸미기 그리기·고르기 (2026-10-27, 규칙 src/app/decor.ts · 목록 src/app/furnitureCatalog.ts).
// 층 (세계 층 하나에서 z-index 로 앞뒤를 정한다 — 이 층은 쌓임 맥락을 만들지 않는다):
//   지도 < 바닥 타일(z 0) < 울타리 바닥(z 1) < 매트(z 2) < 가구·포켓몬(세로 위치, monZIndex) · 책상 위 물건(책상 + 1) < 울타리 아래 띠
// 바닥 타일은 테마의 32px 4×4 시트(tiles_32.png)에서 (열 % 4, 행 % 4) 조각을 ×3 으로 깔아 이웃 칸과 무늬가 이어진다.
import { ASSET_BASE } from '../assets/roster';
import { floorKey, footprint, placeBlock, type CellRect, type DecorGrid } from '../app/decor';
import { FURNITURE_SCALE, furnitureDef, furnitureKind, furnitureSurface, furnitureWalkable, type FurnitureDef } from '../app/furnitureCatalog';
import type { DecorState, PlacedDecor } from '../shared/types';
import { GRID, gridCellAt, gridCellRect, monZIndex, type Rect } from './homeFacilities';

/** 그림을 칸 크기에 맞춰 그리는 가구 (고해상도 트로피) — 나머지는 원본 px × 6 */
// 고해상도 그림(트로피·시즌 보상 동상, trophies/)은 칸 크기에 맞춰 그린다. 나머지는 도트 원본 ×6
const fitsCells = (def: FurnitureDef): boolean => def.category === '트로피' || def.file.startsWith('trophies/');

function sizeImage(img: HTMLImageElement, def: FurnitureDef): void {
  // 미리보기 그림(img 하나)을 여러 가구에 돌려 쓴다. 앞 가구가 걸어 둔 크기 맞춤(onload)이 남아 있으면
  // 트로피 그림이 불러진 뒤 원본 px × 6 으로 커져 화면을 덮었다 (2026-10-29 제보) — 매번 지운다.
  img.onload = null;
  if (fitsCells(def)) {
    img.style.width = `${def.w * GRID}px`;
    img.style.height = `${def.h * GRID}px`;
    img.style.imageRendering = 'auto';
    return;
  }
  img.style.imageRendering = '';
  const apply = (): void => {
    img.style.width = `${img.naturalWidth * FURNITURE_SCALE}px`;
    img.style.height = `${img.naturalHeight * FURNITURE_SCALE}px`;
  };
  if (img.complete && img.naturalWidth) apply();
  else img.onload = apply;
}

export type DecorTool =
  | { kind: 'place'; item: string }
  | { kind: 'remove' }
  | { kind: 'move' }
  | { kind: 'paint'; theme: string }
  | { kind: 'erase' }
  | { kind: 'move-floor' };

/** 클릭 한 번이 하려는 일 (main.ts 가 세이브에 반영한다) */
export type DecorPick =
  | { kind: 'place'; item: string; col: number; row: number }
  | { kind: 'remove'; uid: string }
  | { kind: 'move'; uid: string; col: number; row: number }
  | { kind: 'paint'; theme: string; col: number; row: number }
  | { kind: 'erase'; col: number; row: number }
  | { kind: 'move-floor'; from: { col: number; row: number }; col: number; row: number }
  /** 건축 판 [구매]: 가구 id 또는 'floor:<테마>' (지도 클릭이 아니다) */
  | { kind: 'buy'; key: string; count: number };

export function furnitureUrl(def: FurnitureDef): string {
  return `${ASSET_BASE}ui/furniture/${def.file}`;
}

export function floorTilesUrl(theme: string): string {
  return `${ASSET_BASE}ui/home/floor/${theme}/tiles_32.png`;
}

/** 바닥 타일 한 칸의 배경 (시트 128px ×3 = 384) */
function tileStyle(el: HTMLElement, theme: string, col: number, row: number): void {
  el.style.backgroundImage = `url("${floorTilesUrl(theme)}")`;
  el.style.backgroundSize = `${128 * 3}px ${128 * 3}px`;
  el.style.backgroundPosition = `${-(((col % 4) + 4) % 4) * GRID}px ${-(((row % 4) + 4) % 4) * GRID}px`;
}

const inside = (a: CellRect, b: CellRect): boolean =>
  a.col >= b.col && a.row >= b.row && a.col + a.w <= b.col + b.w && a.row + a.h <= b.row + b.h;

export class HomeDecor {
  readonly layer: HTMLElement;
  private state: DecorState = { owned: {}, placed: [], floors: {} };
  private tool: DecorTool | null = null;
  /** [이동] 중 집어 든 것 */
  private holding: { uid: string } | { cell: { col: number; row: number } } | null = null;
  private readonly ghost: HTMLElement;
  private readonly ghostImg: HTMLImageElement;
  private readonly mark: HTMLElement;

  constructor(world: HTMLElement) {
    this.layer = document.createElement('div');
    this.layer.className = 'home-decor';
    this.layer.dataset.homeDecor = '';
    world.prepend(this.layer);
    this.ghost = document.createElement('div');
    this.ghost.className = 'home-decor-ghost';
    this.ghost.hidden = true;
    this.ghostImg = document.createElement('img');
    this.ghostImg.alt = '';
    this.ghostImg.draggable = false;
    this.ghost.append(this.ghostImg);
    this.mark = document.createElement('div');
    this.mark.className = 'home-decor-mark';
    this.mark.hidden = true;
    world.append(this.ghost, this.mark);
  }

  get decor(): DecorState {
    return this.state;
  }

  setState(state: DecorState): void {
    this.state = state;
    this.render();
  }

  setTool(tool: DecorTool | null): void {
    this.tool = tool;
    this.holding = null;
    this.ghost.hidden = true;
    this.mark.hidden = true;
  }

  get activeTool(): DecorTool | null {
    return this.tool;
  }

  /** [이동] 중 무언가를 집어 들었는지 */
  get isHolding(): boolean {
    return this.holding !== null;
  }

  /** 집어 든 것을 내려놓기만 취소한다 (도구는 그대로) */
  dropHolding(): void {
    this.holding = null;
  }

  /** 책상 위에 올린 물건들 (책상을 옮길 때 같이 간다) */
  private ridersOf(entry: PlacedDecor): string[] {
    const box = footprint(entry);
    const def = furnitureDef(entry.item);
    if (!box || !def || !furnitureSurface(def)) return [];
    return this.state.placed
      .filter((other) => other.uid !== entry.uid && furnitureKind(furnitureDef(other.item)!) === 'small' && footprint(other) && inside(footprint(other)!, box))
      .map((other) => other.uid);
  }

  /** 포켓몬이 지나갈 수 없는 곳 (세계 px) */
  obstacles(): Rect[] {
    const out: Rect[] = [];
    for (const entry of this.state.placed) {
      const def = furnitureDef(entry.item);
      const box = footprint(entry);
      if (!def || !box || furnitureWalkable(def)) continue;
      if (furnitureKind(def) === 'small' && this.deskOf(entry)) continue;
      out.push(gridCellRect(box.col, box.row, box.w, box.h));
    }
    return out;
  }

  /**
   * 울타리를 이 칸 사각형에 놓으면 가구(매트 포함)를 덮는지 — 안쪽에 쏙 들어가는 것은 괜찮다.
   * 바닥 타일은 막지 않는다 (2026-10-31 사용자: 타일 깔린 곳에도 울타리 설치). 띠 밑 타일은 그대로 남고 [걷기]로 걷을 수 있다.
   */
  blocksFence(rect: CellRect): boolean {
    const inner = { col: rect.col + 1, row: rect.row + 1, w: rect.w - 2, h: rect.h - 2 };
    const hit = (box: CellRect): boolean =>
      box.col < rect.col + rect.w && rect.col < box.col + box.w && box.row < rect.row + rect.h && rect.row < box.row + box.h;
    return this.state.placed.some((entry) => {
      const box = footprint(entry);
      return Boolean(box && hit(box) && !inside(box, inner));
    });
  }

  private deskOf(entry: PlacedDecor): PlacedDecor | null {
    const box = footprint(entry);
    if (!box) return null;
    for (const other of this.state.placed) {
      if (other.uid === entry.uid) continue;
      const def = furnitureDef(other.item);
      const rect = footprint(other);
      if (def && rect && furnitureSurface(def) && inside(box, rect)) return other;
    }
    return null;
  }

  private render(): void {
    const parts: HTMLElement[] = [];
    for (const [key, theme] of Object.entries(this.state.floors)) {
      const [col, row] = key.split(',').map(Number);
      const tile = document.createElement('div');
      tile.className = 'home-decor-floor';
      const rect = gridCellRect(col, row);
      tile.style.left = `${rect.left}px`;
      tile.style.top = `${rect.top}px`;
      tile.style.width = `${GRID}px`;
      tile.style.height = `${GRID}px`;
      tileStyle(tile, theme, col, row);
      tile.dataset.floor = theme;
      tile.dataset.cell = key;
      parts.push(tile);
    }
    for (const entry of this.state.placed) {
      const def = furnitureDef(entry.item);
      if (!def) continue;
      const img = this.furnitureImage(def, entry.col, entry.row);
      img.dataset.uid = entry.uid;
      img.dataset.item = def.id;
      const kind = furnitureKind(def);
      const box = gridCellRect(entry.col, entry.row, def.w, def.h);
      const desk = kind === 'small' ? this.deskOf(entry) : null;
      if (kind === 'mat') img.style.zIndex = '2';
      else if (desk) {
        const deskBox = gridCellRect(desk.col, desk.row, furnitureDef(desk.item)!.w, furnitureDef(desk.item)!.h);
        img.style.zIndex = String(monZIndex(deskBox.bottom) + 1);
      } else img.style.zIndex = String(monZIndex(box.bottom));
      parts.push(img);
    }
    this.layer.replaceChildren(...parts);
  }

  private furnitureImage(def: FurnitureDef, col: number, row: number): HTMLImageElement {
    const img = document.createElement('img');
    img.className = 'home-decor-item';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    const rect = gridCellRect(col, row);
    img.style.left = `${rect.left + def.ox * FURNITURE_SCALE}px`;
    img.style.top = `${rect.top + def.oy * FURNITURE_SCALE}px`;
    img.src = furnitureUrl(def);
    sizeImage(img, def);
    return img;
  }

  /** 커서를 따라 미리보기·강조 */
  hover(world: { x: number; y: number } | null, grid: DecorGrid): void {
    const tool = this.tool;
    this.ghost.hidden = true;
    this.mark.hidden = true;
    if (!tool || !world) return;
    const held = tool.kind === 'move' && this.holding && 'uid' in this.holding
      ? this.state.placed.find((entry) => entry.uid === (this.holding as { uid: string }).uid) ?? null
      : null;
    if (tool.kind === 'place' || held) {
      const def = furnitureDef(held ? held.item : (tool as { item: string }).item);
      if (!def) return;
      const { col, row } = gridCellAt(world, def.w, def.h);
      const box = gridCellRect(col, row, def.w, def.h);
      const except = held ? new Set([held.uid, ...this.ridersOf(held)]) : undefined;
      const ok = placeBlock(this.state, def, col, row, grid, except) === null;
      this.ghost.hidden = false;
      this.ghost.className = `home-decor-ghost ${ok ? 'is-ok' : 'is-bad'}`;
      Object.assign(this.ghost.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` });
      this.ghostImg.style.left = `${def.ox * FURNITURE_SCALE}px`;
      this.ghostImg.style.top = `${def.oy * FURNITURE_SCALE}px`;
      this.ghostImg.style.backgroundImage = '';
      const url = furnitureUrl(def);
      if (this.ghostImg.dataset.src !== url) {
        this.ghostImg.dataset.src = url;
        this.ghostImg.src = url;
        sizeImage(this.ghostImg, def);
      }
      this.ghost.dataset.col = String(col);
      this.ghost.dataset.row = String(row);
      return;
    }
    const heldCell = tool.kind === 'move-floor' && this.holding && 'cell' in this.holding ? this.holding.cell : null;
    if (tool.kind === 'paint' || heldCell) {
      const theme = heldCell ? this.state.floors[floorKey(heldCell.col, heldCell.row)] : (tool as { theme: string }).theme;
      const { col, row } = gridCellAt(world);
      const box = gridCellRect(col, row);
      // 이미 바닥 타일이 깔린 칸에는 못 깐다 (가구·시설·울타리 띠 아래는 된다, app/decor.ts paintFloor)
      const taken = Boolean(this.state.floors[floorKey(col, row)]) && !(heldCell && heldCell.col === col && heldCell.row === row);
      this.ghost.hidden = false;
      this.ghost.className = `home-decor-ghost ${taken ? 'is-bad' : 'is-ok'} is-floor`;
      Object.assign(this.ghost.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${GRID}px`, height: `${GRID}px` });
      this.ghostImg.removeAttribute('src');
      this.ghostImg.dataset.src = '';
      this.ghostImg.style.width = `${GRID}px`;
      this.ghostImg.style.height = `${GRID}px`;
      this.ghostImg.style.left = '0px';
      this.ghostImg.style.top = '0px';
      tileStyle(this.ghostImg, theme, col, row);
      return;
    }
    const target = tool.kind === 'remove' || tool.kind === 'move' ? this.itemAt(world) : null;
    const box = target
      ? gridCellRect(target.col, target.row, furnitureDef(target.item)!.w, furnitureDef(target.item)!.h)
      : (tool.kind === 'erase' || tool.kind === 'move-floor') && this.state.floors[floorKey(gridCellAt(world).col, gridCellAt(world).row)]
        ? gridCellRect(gridCellAt(world).col, gridCellAt(world).row)
        : null;
    if (!box) return;
    this.mark.hidden = false;
    Object.assign(this.mark.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` });
  }

  /** 이 점의 가장 위 가구 (책상 위 물건 → 가구 → 매트) */
  itemAt(world: { x: number; y: number }): PlacedDecor | null {
    const { col, row } = gridCellAt(world);
    const cell = { col, row, w: 1, h: 1 };
    const hits = this.state.placed.filter((entry) => {
      const box = footprint(entry);
      return box && inside(cell, box);
    });
    const rank = (entry: PlacedDecor): number => {
      const def = furnitureDef(entry.item)!;
      const kind = furnitureKind(def);
      if (kind === 'small') return this.deskOf(entry) ? 3 : 2;
      return kind === 'mat' ? 0 : 1;
    };
    hits.sort((a, b) => rank(b) - rank(a));
    return hits[0] ?? null;
  }

  /** 클릭 한 번이 하려는 일 */
  pick(world: { x: number; y: number }): DecorPick | null {
    const tool = this.tool;
    if (!tool) return null;
    if (tool.kind === 'place') {
      const def = furnitureDef(tool.item);
      if (!def) return null;
      return { kind: 'place', item: tool.item, ...gridCellAt(world, def.w, def.h) };
    }
    if (tool.kind === 'paint') return { kind: 'paint', theme: tool.theme, ...gridCellAt(world) };
    if (tool.kind === 'erase') return { kind: 'erase', ...gridCellAt(world) };
    if (tool.kind === 'move-floor') {
      const cell = gridCellAt(world);
      if (this.holding && 'cell' in this.holding) return { kind: 'move-floor', from: this.holding.cell, ...cell };
      if (this.state.floors[floorKey(cell.col, cell.row)]) this.holding = { cell };
      return null;
    }
    if (tool.kind === 'move') {
      if (this.holding && 'uid' in this.holding) {
        const entry = this.state.placed.find((other) => other.uid === (this.holding as { uid: string }).uid);
        const def = entry && furnitureDef(entry.item);
        if (!entry || !def) return null;
        return { kind: 'move', uid: entry.uid, ...gridCellAt(world, def.w, def.h) };
      }
      const target = this.itemAt(world);
      if (target) this.holding = { uid: target.uid };
      return null;
    }
    const target = this.itemAt(world);
    return target ? { kind: 'remove', uid: target.uid } : null;
  }
}

/** 장애물 밖으로 밀어낸다 (가장 가까운 변 너머로). 땅 밖으로 나가는 쪽은 고르지 않는다 */
export function pushOutOfRects(p: { x: number; y: number }, rects: readonly Rect[], field: Rect): { x: number; y: number } {
  let q = { ...p };
  for (let pass = 0; pass < 6; pass++) {
    const hit = rects.find((r) => q.x > r.left && q.x < r.right && q.y > r.top && q.y < r.bottom);
    if (!hit) return q;
    const EPS = 0.5;
    const candidates = [
      { x: hit.left - EPS, y: q.y },
      { x: hit.right + EPS, y: q.y },
      { x: q.x, y: hit.top - EPS },
      { x: q.x, y: hit.bottom + EPS },
    ].filter((c) => c.x >= field.left && c.x <= field.right && c.y >= field.top && c.y <= field.bottom);
    if (candidates.length === 0) return q;
    candidates.sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y));
    q = candidates[0];
  }
  return q;
}

/** 이 점이 장애물 안인가 */
export function inObstacle(p: { x: number; y: number }, rects: readonly Rect[]): boolean {
  return rects.some((r) => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom);
}
