// 대타출동 인형 그림 (5방향).
// 원본: 자료/move_VFX/0300/Substitute.png (107×30). scripts/copy-assets.mjs 가
// public/assets/sprite/substitute.png 로 옮긴다. 프레임 폭이 일정하지 않아 알파 경계를 기준으로 잘라 둔다.
import { ASSET_BASE } from './roster';

/** 한 프레임의 원본 픽셀 사각형. 왼쪽부터 앞, 앞측, 옆, 뒤측, 뒤 모습이다. */
const FRAMES = [
  { x: 3, y: 3, w: 16, h: 20 },
  { x: 20, y: 2, w: 21, h: 22 },
  { x: 42, y: 1, w: 21, h: 22 },
  { x: 64, y: 2, w: 19, h: 21 },
  { x: 84, y: 3, w: 20, h: 23 },
] as const;

/**
 * 시트의 다섯 모습은 왼쪽(앞·앞측·옆·뒤측·뒤)을 보는 그림이다.
 * 게임의 8방향(아래, 오른쪽 아래, 오른쪽, 오른쪽 위, 위, 왼쪽 위, 왼쪽, 왼쪽 아래)으로 옮긴다.
 * 오른쪽 계열은 좌우를 뒤집어 쓴다.
 */
const DIR_FRAMES: ReadonlyArray<{ frame: number; flip: boolean }> = [
  { frame: 0, flip: false },
  { frame: 1, flip: true },
  { frame: 2, flip: true },
  { frame: 3, flip: true },
  { frame: 4, flip: false },
  { frame: 3, flip: false },
  { frame: 2, flip: false },
  { frame: 1, flip: false },
];

/** 가장 큰 프레임 높이 (원본 픽셀). 머리 위 표시를 인형 키에 맞출 때 쓴다. */
export const SUBSTITUTE_MAX_HEIGHT = Math.max(...FRAMES.map((frame) => frame.h));

let image: HTMLImageElement | null = null;

/** 그릴 수 있는 대타 시트. 아직 불러오는 중이면 null (그 프레임은 건너뛴다). */
export function substituteImage(): HTMLImageElement | null {
  if (!image) {
    image = new Image();
    image.src = `${ASSET_BASE}sprite/substitute.png`;
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

/** 방향(0~7)에 맞는 대타 프레임과 좌우 뒤집기 여부. */
export function substituteFrame(dir: number): { x: number; y: number; w: number; h: number; flip: boolean } {
  const pick = DIR_FRAMES[((dir % 8) + 8) % 8];
  const frame = FRAMES[pick.frame];
  return { ...frame, flip: pick.flip };
}
