// 배틀 중 포켓몬 발밑에 도는 진영 표시 링.
// 그림은 자료/ui/pokemon_selection_rings_fixed 의 두 시트를 scripts/copy-assets.mjs 가
// public/assets/ui 로 옮겨 둔 것이다 (그 폴더의 README.txt·animation.json 참고).
import { TICK_MS } from '../config';
import { ASSET_BASE } from './roster';

/**
 * 링 시트 하나의 모양. 프레임 96×56 을 가로로 24칸 이어 붙인 그림(2304×56)이고,
 * 프레임 중심(48,28)이 포켓몬 발밑에 오게 놓는다. 왼쪽 칸부터 차례로 보여 주면 한 바퀴 돈다.
 */
export const RING = {
  frameWidth: 96,
  frameHeight: 56,
  frames: 24,
  /** 프레임 하나를 보여 주는 시간(60ms)을 이 게임의 틱으로 옮긴 값 */
  ticksPerFrame: 60 / TICK_MS,
  /** 프레임 안에서 발밑이 놓이는 자리 (프레임 한가운데) */
  pivotX: 48,
  pivotY: 28,
  /**
   * 그리는 배율. 1 이면 링의 타원이 80×40px 이다 (README.txt 가 스크린샷에서 잰 크기).
   * 그림자(48×21px)를 감싸는 크기라 이대로 쓴다. 더 크게 보이길 바라면 이 값만 올리면 된다.
   */
  scale: 1,
} as const;

/** 진영별 그림. 0 = 왼쪽(사람이 조작하는 쪽) = 파랑, 1 = 오른쪽 = 빨강 */
const FILES = ['ui/ring-blue.png', 'ui/ring-red.png'] as const;

/** 진영별 시트. 아직 안 불러왔으면 null */
const sheets: Array<HTMLImageElement | null> = [null, null];

/**
 * 그릴 수 있는 링 시트를 돌려준다. 아직 불러오는 중이면 null (그 프레임은 건너뛴다).
 * @param side 0 = 왼쪽, 1 = 오른쪽
 */
export function ringImage(side: 0 | 1): HTMLImageElement | null {
  let image = sheets[side];
  if (!image) {
    image = new Image();
    image.src = `${ASSET_BASE}${FILES[side]}`;
    sheets[side] = image;
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

/**
 * 지금 보여 줄 프레임 번호 (배틀 틱 기준).
 * 게임이 멈춰 있으면 링도 멈추고, 다시 흐르면 이어서 돈다.
 */
export function ringFrame(tick: number): number {
  return Math.floor(tick / RING.ticksPerFrame) % RING.frames;
}

/** 배틀이 시작되기 전에 두 색을 미리 받아 둔다 (첫 프레임부터 링이 보이도록). */
export function preloadRings(): void {
  ringImage(0);
  ringImage(1);
}
