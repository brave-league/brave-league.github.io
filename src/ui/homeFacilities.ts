// 홈 화면 목장(울타리 + 바닥): 규격·격자·배치 판정·충돌·그리기·저장.
// 그림은 자료/ui/home ui 의 fence_asset_pack(울타리 12재질)·floor_theme_pack(바닥 28테마)이고, 둘 다 32px 격자로
// 2026-10-20 규격(사용자 지시): 소형 3×3칸(96px, 자료 192px 의 모서리·띠·모서리 칸을 이어 붙임) / 중형 6×6칸(192px, 옛 소형) /
// 대형 8×8칸(256px, 자료 320px 의 양쪽 4칸씩 — 새 지도 땅 세로가 8칸이라 10칸에서 줄임). 옛 16×16칸은 없앴다. 울타리는 바깥 32px 띠만 그려져 있고 안은 투명.
// 게임에서는 정수 배율 ×3 으로 그린다 (도트 굵기가 포켓몬·지도와 비슷해지고, 소형 안쪽에도 포켓몬이 들어간다).
// 격자는 목장 지도에서 포켓몬이 다니는 땅(FARM_LAYOUT.field, 2026-10-20 새 지도 3840×840)의 왼쪽 위에서 시작하는 96 세계 px 칸이고, 목장은 칸에 맞춰서만 놓인다.
// 울타리는 배틀 벽처럼 포켓몬의 위치 점을 붙잡는다: 안에 있는 포켓몬은 안쪽에서만, 밖의 포켓몬은 목장 사각형에 못 들어간다.

import { ASSET_BASE } from '../assets/roster';
import { FARM_LAYOUT, type MapLayout, type Point } from './homeCamera';

/** 목장 지도의 땅 (목장은 홈에만 있다) */
type Field = MapLayout['field'];

/** 팩 그림(1px 도트)을 세계에 그리는 배율 */
export const FACILITY_SCALE = 3;
/** 팩의 격자 1칸 (그림 px) */
const PACK_CELL = 32;
/** 세계 격자 1칸 (96 세계 px) — 울타리 띠 두께이기도 하다 */
export const GRID = PACK_CELL * FACILITY_SCALE;
/** 구조물 설치는 동물 이동 범위보다 아래로 한 줄 더 가능하다 (2026-10-24). */
const FIELD = { ...FARM_LAYOUT.field, bottom: FARM_LAYOUT.field.bottom + GRID };
/** 땅 안에 들어가는 격자 칸 수 (3840×840 동물 이동 + 설치 한 줄 = 40×9칸, 아래 72px 는 남는다) */
export const GRID_COLS = Math.floor((FIELD.right - FIELD.left) / GRID);
export const GRID_ROWS = Math.floor((FIELD.bottom - FIELD.top) / GRID);

/** 격자 칸 (col, row) 의 세계 사각형 (w×h 칸). 가구·바닥 타일이 쓴다 (2026-10-27, src/ui/homeDecor.ts) */
export function gridCellRect(col: number, row: number, w = 1, h = 1): { left: number; top: number; right: number; bottom: number } {
  const left = FIELD.left + col * GRID;
  const top = FIELD.top + row * GRID;
  return { left, top, right: left + w * GRID, bottom: top + h * GRID };
}

/** 세계 점이 든 격자 칸 (w×h 물건이면 커서가 가운데에 오게 왼쪽 위 칸) */
export function gridCellAt(world: { x: number; y: number }, w = 1, h = 1): { col: number; row: number } {
  return {
    col: Math.floor((world.x - FIELD.left) / GRID - (w - 1) / 2),
    row: Math.floor((world.y - FIELD.top) / GRID - (h - 1) / 2),
  };
}

export type FacilitySize = 's' | 'm' | 'l';
export const FACILITY_SIZES: Record<FacilitySize, { label: string; cells: number; inner: number; pack: number }> = {
  s: { label: '소형 목장', cells: 3, inner: 1, pack: 96 },
  m: { label: '중형 목장', cells: 6, inner: 4, pack: 192 },
  l: { label: '대형 목장', cells: 8, inner: 6, pack: 256 },
};

/**
 * 2026-10-20 전에 저장한 배치의 규격을 새 이름으로: 옛 소형(6칸) → 중형, 옛 중형(10칸) → 대형, 옛 대형(16칸) → 대형(8칸).
 * 저장 형식에 `v: 2` 가 없으면 옛 배치로 본다 (loadFacilities).
 */
export const LEGACY_SIZE: Record<FacilitySize, FacilitySize> = { s: 'm', m: 'l', l: 'l' };
export const FACILITY_SIZE_ORDER: FacilitySize[] = ['s', 'm', 'l'];

/** 울타리 12재질 (자료 Guide-KO.txt 의 한글 이름) */
export const FENCE_MATERIALS = [
  { id: 'wood', ko: '갈색 목재' },
  { id: 'white_picket', ko: '흰 목책' },
  { id: 'log', ko: '통나무' },
  { id: 'bamboo', ko: '대나무' },
  { id: 'stone', ko: '돌담' },
  { id: 'brick', ko: '벽돌' },
  { id: 'iron', ko: '철제' },
  { id: 'chain_link', ko: '철망' },
  { id: 'rope', ko: '밧줄' },
  { id: 'white_metal', ko: '흰 금속' },
  { id: 'concrete', ko: '콘크리트' },
  { id: 'lab_metal', ko: '연구소 금속' },
] as const;

/** 바닥 28테마 (자료 manifest.json 의 korean). 타입 18 + 공용 10 */
export const FLOOR_THEMES = [
  { id: 'normal', ko: '노말' },
  { id: 'fire', ko: '불꽃' },
  { id: 'water', ko: '물' },
  { id: 'electric', ko: '전기' },
  { id: 'grass', ko: '풀' },
  { id: 'ice', ko: '얼음' },
  { id: 'fighting', ko: '격투' },
  { id: 'poison', ko: '독' },
  { id: 'ground', ko: '땅' },
  { id: 'flying', ko: '비행' },
  { id: 'psychic', ko: '에스퍼' },
  { id: 'bug', ko: '벌레' },
  { id: 'rock', ko: '바위' },
  { id: 'ghost', ko: '고스트' },
  { id: 'dragon', ko: '드래곤' },
  { id: 'dark', ko: '악' },
  { id: 'steel', ko: '강철' },
  { id: 'fairy', ko: '페어리' },
  { id: 'lawn', ko: '잔디' },
  { id: 'dirt', ko: '흙' },
  { id: 'sand', ko: '모래' },
  { id: 'wood_planks', ko: '목재마루' },
  { id: 'oak_parquet', ko: '참나무마루' },
  { id: 'gray_paving', ko: '회색보도' },
  { id: 'red_brick', ko: '붉은벽돌' },
  { id: 'cream_cobble', ko: '크림돌바닥' },
  { id: 'tatami', ko: '다다미' },
  { id: 'rubber', ko: '고무바닥' },
] as const;

export type FenceId = (typeof FENCE_MATERIALS)[number]['id'];
export type FloorId = (typeof FLOOR_THEMES)[number]['id'];

/** 설치된 목장 하나. col·row 는 왼쪽 위 칸 (땅 기준 격자). */
export interface Facility {
  id: string;
  size: FacilitySize;
  fence: FenceId;
  floor: FloorId | null;
  col: number;
  row: number;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function fenceUrl(fence: FenceId, size: FacilitySize): string {
  return `${ASSET_BASE}ui/home/fence/${fence}/fence_${FACILITY_SIZES[size].pack}.png`;
}

/** 바닥을 울타리 모양으로 자르는 마스크 (scripts/fence-trim.mjs 가 울타리마다 만든다) */
export function fenceMaskUrl(fence: FenceId, size: FacilitySize): string {
  return `${ASSET_BASE}ui/home/fence/${fence}/mask_${FACILITY_SIZES[size].pack}.png`;
}

/**
 * 바닥 img 를 울타리 바깥 윤곽 안쪽만 보이게 자른다. 바닥 PNG 는 정사각형을 꽉 채우지만 울타리 그림은 띠 바깥 몇 px 이
 * 비어 있어, 자르지 않으면 바닥이 울타리 밖으로 삐져나와 보인다. 잘린 끝은 늘 울타리 픽셀 아래에 숨는다.
 */
export function maskFloorToFence(img: HTMLImageElement, fence: FenceId, size: FacilitySize): void {
  const url = `url("${fenceMaskUrl(fence, size)}")`;
  img.style.setProperty('mask-image', url);
  img.style.setProperty('-webkit-mask-image', url);
  img.style.setProperty('mask-size', '100% 100%');
  img.style.setProperty('-webkit-mask-size', '100% 100%');
  img.style.setProperty('mask-repeat', 'no-repeat');
  img.style.setProperty('-webkit-mask-repeat', 'no-repeat');
}

export function floorUrl(floor: FloorId, size: FacilitySize): string {
  return `${ASSET_BASE}ui/home/floor/${floor}/floor_${FACILITY_SIZES[size].pack}.png`;
}

/** 목장 전체 사각형 (세계 px) */
export function facilityRect(f: Pick<Facility, 'size' | 'col' | 'row'>): Rect {
  const side = FACILITY_SIZES[f.size].cells * GRID;
  const left = FIELD.left + f.col * GRID;
  const top = FIELD.top + f.row * GRID;
  return { left, top, right: left + side, bottom: top + side };
}

/** 울타리 띠(1칸)를 뺀 안쪽 — 안에 있는 포켓몬이 다니는 곳 */
export function innerRect(f: Pick<Facility, 'size' | 'col' | 'row'>): Rect {
  const r = facilityRect(f);
  return { left: r.left + GRID, top: r.top + GRID, right: r.right - GRID, bottom: r.bottom - GRID };
}

/** 커서가 목장 가운데에 오도록 고른 왼쪽 위 칸 */
export function cellForCenter(world: Point, size: FacilitySize): { col: number; row: number } {
  const half = FACILITY_SIZES[size].cells / 2;
  return {
    col: Math.round((world.x - FIELD.left) / GRID - half),
    row: Math.round((world.y - FIELD.top) / GRID - half),
  };
}

export function fitsField(f: Pick<Facility, 'size' | 'col' | 'row'>): boolean {
  const cells = FACILITY_SIZES[f.size].cells;
  return f.col >= 0 && f.row >= 0 && f.col + cells <= GRID_COLS && f.row + cells <= GRID_ROWS;
}

/** 두 사각형이 겹치는지 (변이 맞닿는 것은 겹침이 아니다) */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** 놓을 수 있는가: 땅 안이고 다른 목장과 겹치지 않는다. */
export function canPlace(f: Pick<Facility, 'size' | 'col' | 'row'>, others: readonly Facility[]): boolean {
  if (!fitsField(f)) return false;
  const rect = facilityRect(f);
  return others.every((other) => !rectsOverlap(rect, facilityRect(other)));
}

export function contains(r: Rect, p: Point): boolean {
  return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
}

function clampTo(r: Rect, p: Point): Point {
  return { x: Math.min(r.right, Math.max(r.left, p.x)), y: Math.min(r.bottom, Math.max(r.top, p.y)) };
}

/** 땅 안으로 붙잡는다 — 배틀의 Pokemon.clampToField 와 같다. 사파리는 자기 땅을 넘긴다. */
export function clampToField(p: Point, field: Field = FIELD): Point {
  return clampTo(field, p);
}

/** 이 점이 안쪽에 있는 목장 (어느 목장 안도 아니면 null) */
export function homeOf(p: Point, facilities: readonly Facility[]): Facility | null {
  return facilities.find((f) => contains(innerRect(f), p)) ?? null;
}

/** 사각형 밖으로 가장 가까운 변을 넘겨 밀어낸다 (땅 밖으로 나가는 쪽은 고르지 않는다). */
function pushOut(r: Rect, p: Point, field: Field): Point {
  const EPS = 0.5;
  const candidates: Point[] = [
    { x: r.left - EPS, y: p.y },
    { x: r.right + EPS, y: p.y },
    { x: p.x, y: r.top - EPS },
    { x: p.x, y: r.bottom + EPS },
  ].filter((c) => contains(field, c));
  if (candidates.length === 0) return clampToField(p, field);
  candidates.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  return candidates[0];
}

/**
 * 밖에 있는 포켓몬의 자리: 땅 안으로, 그리고 어느 목장 사각형에도 들어가지 않게 (목장이 벽).
 * 밀어낸 자리가 다른 목장에 걸리면 몇 번 더 민다 (목장끼리 맞닿아 있을 때).
 */
export function constrainOutside(p: Point, facilities: readonly Facility[], field: Field = FIELD): Point {
  let q = clampToField(p, field);
  for (let pass = 0; pass < 4; pass++) {
    const hit = facilities.find((f) => {
      const r = facilityRect(f);
      return q.x > r.left && q.x < r.right && q.y > r.top && q.y < r.bottom;
    });
    if (!hit) return q;
    q = clampToField(pushOut(facilityRect(hit), q, field), field);
  }
  return q;
}

/** 어떤 목장 안에 있는 포켓몬의 자리: 그 목장 안쪽으로 붙잡는다. */
export function constrainInside(p: Point, home: Facility): Point {
  return clampTo(innerRect(home), p);
}

/**
 * 손으로 놓았거나 목장이 새로 생긴 뒤의 자리를 정한다.
 * - 어떤 목장 안쪽이면 그대로 (그 목장 소속).
 * - 울타리 띠 위면 안쪽·바깥쪽 중 더 가까운 쪽으로.
 * - 그 밖이면 땅 안·목장 밖으로.
 */
export function settle(p: Point, facilities: readonly Facility[]): Point {
  const field = clampToField(p);
  if (homeOf(field, facilities)) return field;
  const band = facilities.find((f) => contains(facilityRect(f), field));
  if (!band) return constrainOutside(field, facilities);
  const inside = constrainInside(field, band);
  const outside = constrainOutside(field, facilities);
  return Math.hypot(inside.x - field.x, inside.y - field.y) <= Math.hypot(outside.x - field.x, outside.y - field.y)
    ? inside
    : outside;
}

// ── 그리기 ─────────────────────────────────────────────────────────

/**
 * 목장 하나의 DOM 조각들. 포켓몬과 같은 층에 형제로 두고 z-index 로 앞뒤를 정한다:
 * 바닥(맨 아래) → 울타리 위·옆(목장 윗변 높이) → 포켓몬(세로 위치) → 울타리 아래 띠(안쪽 아랫변 높이, 안 포켓몬 앞).
 * 울타리는 완성 PNG 한 장을 두 번 깔고 clip-path 로 '아래 띠' 와 '나머지' 로 나눈다.
 */
export interface FacilityParts {
  floor: HTMLImageElement | null;
  back: HTMLImageElement;
  front: HTMLImageElement;
}

/** 포켓몬 z-index (세로 위치). 바닥(1)보다 늘 위다. */
export function monZIndex(y: number): number {
  return Math.round(y) + 10;
}

function partImage(className: string, src: string, rect: Rect): HTMLImageElement {
  const img = document.createElement('img');
  img.className = className;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.src = src;
  img.style.left = `${rect.left}px`;
  img.style.top = `${rect.top}px`;
  img.style.width = `${rect.right - rect.left}px`;
  img.style.height = `${rect.bottom - rect.top}px`;
  return img;
}

/** 바닥 한 장 (바닥이 '없음'이면 null). 바닥만 바꿀 때도 쓴다. */
export function createFloorPart(f: Facility): HTMLImageElement | null {
  if (!f.floor) return null;
  const img = partImage('home-facility-floor', floorUrl(f.floor, f.size), facilityRect(f));
  img.dataset.facility = f.id;
  maskFloorToFence(img, f.fence, f.size);
  return img;
}

export function createFacilityParts(f: Facility): FacilityParts {
  const rect = facilityRect(f);
  const floor = createFloorPart(f);
  const back = partImage('home-facility-fence home-facility-back', fenceUrl(f.fence, f.size), rect);
  const front = partImage('home-facility-fence home-facility-front', fenceUrl(f.fence, f.size), rect);
  // 위·옆: 윗변 높이. 안에 있는 포켓몬(윗변 + 1칸 아래부터)은 이 앞에, 북쪽 밖 포켓몬은 이 뒤에 그려진다.
  back.style.zIndex = String(monZIndex(rect.top));
  back.style.clipPath = `inset(0 0 ${GRID}px 0)`;
  // 아래 띠: 안쪽 아랫변 바로 아래 높이. 안의 포켓몬은 이 뒤에, 남쪽 밖 포켓몬은 이 앞에 그려진다.
  front.style.zIndex = String(monZIndex(rect.bottom - GRID) + 1);
  front.style.clipPath = `inset(${rect.bottom - rect.top - GRID}px 0 0 0)`;
  for (const part of [floor, back, front]) if (part) part.dataset.facility = f.id;
  return { floor, back, front };
}

// ── 저장 (개발용) ──────────────────────────────────────────────────

const STORAGE_KEY = 'pbl-dev-home-facilities-v1';
/** 규격 이름 판 (2: 2026-10-20 소형 3칸·중형 6칸·대형 10칸). 없으면 옛 배치로 보고 LEGACY_SIZE 로 옮긴다 */
const STORAGE_VERSION_KEY = 'pbl-dev-home-facilities-size';

function isFacility(value: unknown): value is Facility {
  if (typeof value !== 'object' || value === null) return false;
  const f = value as Partial<Facility>;
  return (
    typeof f.id === 'string' &&
    (f.size === 's' || f.size === 'm' || f.size === 'l') &&
    FENCE_MATERIALS.some((m) => m.id === f.fence) &&
    (f.floor === null || FLOOR_THEMES.some((t) => t.id === f.floor)) &&
    Number.isInteger(f.col) &&
    Number.isInteger(f.row)
  );
}

/** 저장된 목장을 읽는다. 땅 밖이거나 앞의 것과 겹치는 것은 버린다. */
export function loadFacilities(): Facility[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    // 규격 이름이 바뀌기 전(2026-10-20) 배치면 옛 칸 수에 맞는 새 규격으로 옮긴다
    const legacy = window.localStorage.getItem(STORAGE_VERSION_KEY) !== '2';
    const kept: Facility[] = [];
    for (const item of parsed) {
      if (!isFacility(item)) continue;
      const facility = legacy ? { ...item, size: LEGACY_SIZE[item.size] } : item;
      if (canPlace(facility, kept)) kept.push(facility);
    }
    return kept;
  } catch {
    return [];
  }
}

export function saveFacilities(facilities: readonly Facility[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(facilities));
    window.localStorage.setItem(STORAGE_VERSION_KEY, '2');
  } catch {
    // 개발용 저장 실패는 화면 동작을 막지 않는다.
  }
}
