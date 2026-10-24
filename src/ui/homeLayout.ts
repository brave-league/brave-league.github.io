// 목장 배치 설정 (2026-10-24, 개발자 모드 홈 UI 시뮬레이터에서 저장).
// - ranges: 트레이너 등급별 빨간 사각형. 포켓몬 이동 범위 + 카메라 이동 범위로 같이 쓴다.
// - spots: 종별 3마리 목장 동물 자리. 자유 좌표가 아니라 96px 정사각 칸(col/row) 단위다.
// - structures: 기존 '설치'의 울타리·바닥 구조물. 개발 모드에서 지은 것이 플레이어 목장에도 남는다.
import { RANKS, type Rank } from '../app/ranks';
import type { RanchAnimalKind } from '../shared/types';
import { FARM_LAYOUT, type Point } from './homeCamera';
import {
  FENCE_MATERIALS,
  FLOOR_THEMES,
  GRID,
  fitsField,
  type Facility,
} from './homeFacilities';

export interface HomeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface GridSpot {
  /** 96px 칸 번호 (범위 왼쪽 위가 0,0) */
  col: number;
  row: number;
}

export interface HomeLayoutSettings {
  ranges: Record<Rank, HomeRect>;
  spots: Record<RanchAnimalKind, GridSpot[]>;
  structures: Facility[];
  /** 홈에 들어올 때 카메라가 보여 줄 중심 (가로 고정 카메라이므로 x가 핵심) */
  defaultCamera: { x: number; y: number };
}

const STORAGE_KEY = 'pbl-home-layout-v2';
const LEGACY_KEY = 'pbl-home-layout-v1';

export function defaultHomeLayout(): HomeLayoutSettings {
  const field = FARM_LAYOUT.field;
  const base = { ...field };
  return {
    ranges: Object.fromEntries(RANKS.map((rank) => [rank, { ...base }])) as Record<Rank, HomeRect>,
    spots: {
      miltank: [
        { col: 13, row: 5 },
        { col: 15, row: 5 },
        { col: 17, row: 5 },
      ],
      mareep: [
        { col: 13, row: 7 },
        { col: 15, row: 7 },
        { col: 17, row: 7 },
      ],
      porygon: [
        { col: 20, row: 5 },
        { col: 22, row: 5 },
        { col: 24, row: 5 },
      ],
    },
    structures: [],
    defaultCamera: { x: FARM_LAYOUT.world.width / 2, y: FARM_LAYOUT.world.height / 2 },
  };
}

export function loadHomeLayout(): HomeLayoutSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (!raw) return defaultHomeLayout();
    return normalizeHomeLayout(JSON.parse(raw));
  } catch {
    return defaultHomeLayout();
  }
}

export function saveHomeLayout(settings: HomeLayoutSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // 저장 공간을 못 쓰면 이번 세션에서만 적용된다.
  }
  // 개발 서버가 켜져 있으면 게임이 읽는 JSON 파일도 같이 갱신한다 (배포 빌드에 반영).
  void fetch('/__dev/home-layout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  }).catch(() => undefined);
}

/** 배포된 JSON이 있으면 그것을, 없으면 이 브라우저의 개발 설정을 읽는다. */
export async function loadHomeLayoutForGame(): Promise<HomeLayoutSettings> {
  try {
    const url = new URL('assets/data/home_layout.json', document.baseURI);
    const response = await fetch(url, { cache: 'no-store' });
    if (response.ok) return normalizeHomeLayout(await response.json());
  } catch {
    // 파일이 없으면 localStorage/기본값으로 간다.
  }
  return loadHomeLayout();
}

export function normalizeHomeLayout(value: unknown): HomeLayoutSettings {
  const base = defaultHomeLayout();
  if (!value || typeof value !== 'object') return base;
  const source = value as Partial<HomeLayoutSettings> & {
    range?: unknown;
    structure?: unknown;
  };
  const ranges = { ...base.ranges };
  if (source.ranges && typeof source.ranges === 'object') {
    for (const rank of RANKS) ranges[rank] = normalizeRect((source.ranges as Record<string, unknown>)[rank], base.ranges[rank]);
  } else if (source.range) {
    const migrated = normalizeRect(source.range, base.ranges[RANKS[0]]);
    for (const rank of RANKS) ranges[rank] = { ...migrated };
  }
  const spots = { ...base.spots };
  if (source.spots && typeof source.spots === 'object') {
    for (const kind of ['miltank', 'mareep', 'porygon'] as const) {
      const rows = (source.spots as Record<string, unknown>)[kind];
      if (!Array.isArray(rows)) continue;
      spots[kind] = [0, 1, 2].map((index) => {
        const spot = rows[index];
        if (isGridSpot(spot)) return clampSpot(ranges[RANKS[0]], spot);
        if (isPoint(spot)) return snapGridSpot(ranges[RANKS[0]], spot.x, spot.y);
        return base.spots[kind][index];
      });
    }
  }
  const structures = Array.isArray(source.structures)
    ? source.structures.filter(isFacility)
    : [];
  const camera = source.defaultCamera;
  const defaultCamera =
    camera && Number.isFinite(camera.x) && Number.isFinite(camera.y)
      ? { x: clamp(camera.x, 0, FARM_LAYOUT.world.width), y: clamp(camera.y, 0, FARM_LAYOUT.world.height) }
      : { ...base.defaultCamera };
  return { ranges, spots, structures, defaultCamera };
}

/** 동물이 서는 세계 좌표: 칸 가운데 x, 칸 아래쪽 y. */
export function animalSpotPoint(range: HomeRect, spot: GridSpot): Point {
  return {
    x: range.left + spot.col * GRID + GRID / 2,
    y: range.top + spot.row * GRID + GRID,
  };
}

/** 자유 좌표를 가장 가까운 96px 칸으로 붙인다. */
export function snapGridSpot(range: HomeRect, x: number, y: number): GridSpot {
  const cols = gridCols(range);
  const rows = gridRows(range);
  return {
    col: Math.max(0, Math.min(cols - 1, Math.floor((x - range.left) / GRID))),
    row: Math.max(0, Math.min(rows - 1, Math.floor((y - range.top) / GRID))),
  };
}

export function clampSpot(range: HomeRect, spot: GridSpot): GridSpot {
  return {
    col: Math.max(0, Math.min(gridCols(range) - 1, Math.floor(spot.col))),
    row: Math.max(0, Math.min(gridRows(range) - 1, Math.floor(spot.row))),
  };
}

export function gridCols(range: HomeRect): number {
  return Math.max(1, Math.floor((range.right - range.left) / GRID));
}

export function gridRows(range: HomeRect): number {
  return Math.max(1, Math.floor((range.bottom - range.top) / GRID));
}

function normalizeRect(value: unknown, fallback: HomeRect): HomeRect {
  if (!value || typeof value !== 'object') return { ...fallback };
  const row = value as Partial<HomeRect>;
  const left = clamp(Number(row.left), 0, 4320);
  const right = clamp(Number(row.right), 0, 4320);
  // 목장 범위는 위아래가 고정이고 좌우로만 늘어난다 (2026-10-24).
  const top = FARM_LAYOUT.field.top;
  const bottom = FARM_LAYOUT.field.bottom;
  if (right - left < GRID * 3) return { ...fallback };
  return { left, top, right, bottom };
}

function isGridSpot(value: unknown): value is GridSpot {
  return Boolean(value) && typeof value === 'object' &&
    Number.isFinite((value as GridSpot).col) && Number.isFinite((value as GridSpot).row);
}

function isPoint(value: unknown): value is Point {
  return Boolean(value) && typeof value === 'object' &&
    Number.isFinite((value as Point).x) && Number.isFinite((value as Point).y);
}

function isFacility(value: unknown): value is Facility {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<Facility>;
  if (typeof row.id !== 'string' || !row.id) return false;
  if (row.size !== 's' && row.size !== 'm' && row.size !== 'l') return false;
  if (!FENCE_MATERIALS.some((entry) => entry.id === row.fence)) return false;
  if (row.floor !== null && !FLOOR_THEMES.some((entry) => entry.id === row.floor)) return false;
  if (!Number.isInteger(row.col) || !Number.isInteger(row.row)) return false;
  return fitsField({ size: row.size, col: row.col as number, row: row.row as number });
}

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
