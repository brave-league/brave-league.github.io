// 맵(배틀장): 그림 한 장과 그 위의 규칙(이동 범위·카메라 기본 배율)을 묶은 것.
//
//   자료/맵/<이름>.png             ← 사람이 넣는 그림 한 장이 맵 하나다 (파일 이름이 맵 키. 한글도 된다)
//   scripts/map-settings.json     ← 맵마다의 설정(이름·이동 범위·카메라 배율). 개발자 모드 '맵' 탭이 저장한다
//   public/assets/map/<키>.png    ← 게임이 읽는 그림 (npm run assets 가 옮긴다)
//   public/assets/map/maps.json   ← 게임이 읽는 맵 목록 (그림 크기 + 설정)
//
// 게임 로직은 '지금 배틀하는 맵' 하나만 본다 (currentMap · fieldBox). 배틀을 시작할 때 고른 맵이
// 그대로 쓰이고, 이동 범위(벽)·맵 크기·카메라 배율이 모두 그 맵의 값으로 잡힌다 —
// 스폰 자리(game.reset)·벽(pokemon.clampToField·ai)이 이 박스를 보고, 카메라는 맵 크기로 창을 잡는다.
import { ASSET_BASE } from '../assets/roster';
import { loadImage } from '../assets/spriteSet';
import { CAMERA, DEFAULT_FIELD, WORLD_H, WORLD_W } from '../config';

/** 맵 위에서 걸어 다닐 수 있는 범위(박스). 이 밖은 벽이라 나가지 못한다 */
export interface MapField {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** 맵 하나 */
export interface MapDef {
  /** 맵 키 = 그림 파일 이름 (`assets/map/<키>.png`). 한글·띄어쓰기도 되고, 주소는 인코딩해서 읽는다 */
  key: string;
  /** 화면에 보여 줄 이름. 기본값은 그림 파일 이름이라 `야간 투기장.png` 를 넣으면 그대로 '야간 투기장'이 된다 */
  ko: string;
  /** 그림 크기(px). 맵 좌표가 움직일 수 있는 범위이기도 하다 */
  width: number;
  height: number;
  /** 걸어 다닐 수 있는 범위. 박스 밖은 벽이다 */
  field: MapField;
  /** 붙어 있을 때 보여 줄 비율 (맵 높이의 몇 할). 확대 배율 = `VIEW_H / (height * viewFraction)` */
  viewFraction: number;
  /** 배경으로 그릴 그림. 맵 목록과 함께 받아 둔다 (못 받았으면 null) */
  image: HTMLImageElement | null;
}

/** 맵 목록 파일 (npm run assets 가 굽고, 개발자 모드가 그 값도 같이 고쳐 쓴다) */
export const MAPS_URL = `${ASSET_BASE}map/maps.json`;
/** 그림 자리 (게임이 읽는 자리 기준) */
export const MAP_IMAGE_DIR = 'map/';
/** 고른 맵을 기억해 두는 자리. 새로 고쳐도 보던 맵으로 시작한다 */
const STORE_KEY = 'pbl.map';

/**
 * 맵 목록을 읽기 전에 쓰는 기본 맵. 맵 목록과 그림을 못 읽어도 게임이 멈추지 않도록 자리만 잡아 둔다
 * (그림이 없으면 배경 자리는 빈 색으로 남는다).
 */
const FALLBACK_MAP: MapDef = {
  key: 'default',
  ko: '기본 투기장',
  width: WORLD_W,
  height: WORLD_H,
  field: { ...DEFAULT_FIELD },
  viewFraction: CAMERA.viewFraction,
  image: null,
};

/** 게임에 들어 있는 맵 목록 (loadMaps 가 채운다) */
let list: MapDef[] = [FALLBACK_MAP];
/** 지금 배틀하는 맵 */
let current: MapDef = FALLBACK_MAP;
/** 맵마다 그림을 한 번만 받도록, 진행 중이거나 끝난 불러오기를 기억한다 */
const imageLoads = new Map<string, Promise<HTMLImageElement | null>>();

/** 지금 배틀하는 맵. 배경·카메라 창·이동 범위가 모두 이 맵의 값이다 */
export function currentMap(): MapDef {
  return current;
}

/** 지금 맵의 이동 가능 범위(박스). 밖은 벽이라 나가지 못한다 */
export function fieldBox(): MapField {
  return current.field;
}

/** 게임에 들어 있는 맵 목록 */
export function mapList(): MapDef[] {
  return list;
}

/**
 * 게임이 읽는 자리 기준 그림 경로 (loadImage 와 썸네일이 쓰는 꼴).
 * 맵 키는 그림 파일 이름이라 한글·띄어쓰기가 들어갈 수 있으므로 이름만 인코딩해 둔다 —
 * 이러면 `<img src>` 든 fetch 든 한글 이름 맵도 그대로 열린다.
 */
export function mapImagePath(map: MapDef): string {
  return `${MAP_IMAGE_DIR}${encodeURIComponent(map.key)}.png`;
}

/** 화면에 바로 쓸 수 있는 그림 주소 (선택 화면·개발자 모드의 썸네일이 쓴다) */
export function mapImageUrl(map: MapDef): string {
  return ASSET_BASE + mapImagePath(map);
}

/** localStorage 에 기억해 둔 맵 키 (없거나 못 쓰는 곳이면 null) */
export function savedMapKey(): string | null {
  try {
    return localStorage.getItem(STORE_KEY);
  } catch {
    // 사생활 보호 모드처럼 저장 자리를 못 쓰는 곳에서는 기억하지 않는다.
    return null;
  }
}

/**
 * 맵을 고른다. 배경 그림을 갈아 끼우는 일은 부르는 쪽(main.ts 의 chooseMap)이 한다 —
 * 여기서는 '지금 맵'과 기억해 둔 값만 바꾼다.
 */
export function useMap(map: MapDef): void {
  current = map;
  try {
    localStorage.setItem(STORE_KEY, map.key);
  } catch {
    // 못 기억해도 이번 판은 그대로 돈다.
  }
}

/**
 * 맵 그림 하나를 받아 온다. 이미 받았으면 그대로 돌려주고, 받는 중이면 같은 약속을 돌려준다.
 * 받은 그림은 `map.image` 에 넣어 둔다 — 렌더러가 그 맵 객체를 이미 들고 있어도 다음 프레임부터 보인다.
 * 그림이 없거나 못 받으면 null 을 돌려주고, 게임은 빈 배경으로 계속 돈다.
 */
export async function ensureMapImage(map: MapDef): Promise<HTMLImageElement | null> {
  if (map.image) return map.image;
  const pending = imageLoads.get(map.key);
  if (pending) return pending;
  const load = loadImage(mapImagePath(map))
    .then((image) => {
      map.image = image;
      return image;
    })
    .catch((error) => {
      console.warn(`맵 그림을 읽지 못했습니다: ${map.key}`, error);
      return null;
    });
  imageLoads.set(map.key, load);
  return load;
}

/**
 * 맵 목록을 받아 온다. 예전에는 맵 그림 26장(≈51MB)을 부팅 때 모두 받았지만, 이제는
 * **지금 배틀할 맵 그림 하나만** 받는다. 나머지는 배틀장을 고를 때(ensureMapImage) 받는다.
 * 기억해 둔 맵이 있으면 그 맵으로 시작하고, 없거나 사라진 맵이면 첫 번째 맵으로 시작한다.
 */
export async function loadMaps(): Promise<void> {
  const response = await fetch(MAPS_URL);
  if (!response.ok) throw new Error('maps.json 로드 실패 (npm run assets 를 먼저 실행하세요)');
  const file = (await response.json()) as { maps: Array<Omit<MapDef, 'image'>> };
  if (file.maps.length === 0) {
    console.warn('맵이 하나도 없습니다 (자료/맵 에 그림을 넣고 npm run assets)');
    return;
  }
  list = file.maps.map((map) => ({ ...map, image: null }));
  // 기억해 둔 맵이 없으면 '기본' 맵 (가나다 첫 맵 '가을 낙엽숲'이 기본처럼 쓰이던 문제, 2026-10-26)
  current = list.find((map) => map.key === savedMapKey()) ?? list.find((map) => map.key === '기본') ?? list[0];
  // 첫 화면(선택 화면 배경)에 바로 보여야 하는 그림은 지금 맵 하나뿐이다.
  await ensureMapImage(current);
}
