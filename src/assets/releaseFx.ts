/**
 * 교체 연출(볼에서 나오기·볼로 들어가기)에 쓰는 그림.
 *
 * 자료/ui/pokemon_release_recall_fx 의 시트를 scripts/copy-assets.mjs 가 public/assets/ui 로 옮겨 둔
 * 것이다 (그 폴더의 AI_IMPLEMENTATION_GUIDE.md·animation.json 참고). 시트는 모두 96×96 칸 8열×3행이고,
 * 왼쪽 위부터 오른쪽으로 읽은 다음 다음 줄로 내려간다. 시간표에 따른 계산은 game/swapFx.ts 가 한다.
 */
import { ASSET_BASE } from './roster';

export type SwapImage = 'back' | 'front' | 'aura' | 'beam' | 'ball';

const FILES: Record<SwapImage, string> = {
  /** 방출: 포켓몬 발밑에 깔리는 바닥 링·섬광 (몸 뒤) */
  back: 'ui/release-back.png',
  /** 방출: 볼이 열리고 퍼지는 섬광·반짝임 (몸 앞) */
  front: 'ui/release-front.png',
  /** 회수: 포켓몬을 감싸는 붉은 오라 (몸 앞) */
  aura: 'ui/recall-aura.png',
  /** 회수: 흰 코어를 가진 붉은 레이저. 64×12 짜리라 길이·각도는 그릴 때 늘린다 */
  beam: 'ui/recall-beam.png',
  /** 방출 시작에 날아가는 볼 (24×24) */
  ball: 'ui/ball-closed.png',
};

/** 시트 한 칸의 크기와 칸 세기 (8열×3행 = 24칸) */
export const SWAP_SHEET = { cell: 96, columns: 8, frames: 24 } as const;

/** 방출 시트의 기준점: 포켓몬 발밑 (칸 안 48, 72) */
export const RELEASE_ANCHOR = { x: 48, y: 72 } as const;
/** 회수 시트의 기준점: 포켓몬 몸통 한가운데 (칸 한가운데) */
export const RECALL_ANCHOR = { x: 48, y: 48 } as const;

const images = new Map<SwapImage, HTMLImageElement>();

/**
 * 그릴 수 있는 시트를 돌려준다. 아직 불러오는 중이면 null (그 프레임은 건너뛴다).
 */
export function swapImage(name: SwapImage): HTMLImageElement | null {
  let image = images.get(name);
  if (!image) {
    image = new Image();
    image.src = `${ASSET_BASE}${FILES[name]}`;
    images.set(name, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

/** 첫 교체부터 연출이 보이도록 미리 받아 둔다 (배틀 시작 전에 부른다). */
export function preloadSwapFx(): void {
  (Object.keys(FILES) as SwapImage[]).forEach(swapImage);
}
