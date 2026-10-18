// 기술 이펙트 시트 이미지. 색을 입힌 것은 처음 쓰일 때 만들어 둔다.
import { DATA } from '../game/data';
import { ASSET_BASE } from './roster';

const images = new Map<string, HTMLImageElement>();
const tinted = new Map<string, HTMLCanvasElement>();

function sheetImage(key: string): HTMLImageElement | null {
  let image = images.get(key);
  if (!image) {
    const sheet = DATA.vfx.sheets[key];
    if (!sheet) return null;
    image = new Image();
    image.src = `${ASSET_BASE}vfx/${sheet.file}`;
    images.set(key, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

/**
 * 그릴 수 있는 이펙트 시트를 돌려준다. 아직 불러오는 중이면 null (그 프레임은 건너뛴다).
 * @param tint 지정하면 그 색을 입힌 시트를 돌려준다. 무채색 이펙트를 타입 색으로 쓸 때 쓴다.
 */
export function vfxImage(key: string, tint: string | null): CanvasImageSource | null {
  const image = sheetImage(key);
  if (!image || !tint) return image;

  const cacheKey = `${key}|${tint}`;
  let canvas = tinted.get(cacheKey);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    // 밝기는 남기고 색만 바꾼 뒤, 원래 그림의 모양대로 잘라낸다.
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(image, 0, 0);
    tinted.set(cacheKey, canvas);
  }
  return canvas;
}

/**
 * 기술 설정에서 쓰는 이펙트 시트를 미리 불러 둔다. 짧은 이펙트는 몇 프레임이면 끝나서,
 * 처음 쓰일 때 불러오기 시작하면 첫 번째에는 보이지 않고 지나가 버린다.
 * (시트는 move_VFX 전체가 있지만, 쓰지 않는 것까지 미리 받을 필요는 없다.)
 */
export function preloadVfx(): void {
  (function walk(value: unknown): void {
    if (typeof value === 'string') sheetImage(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  })(DATA.vfx.map);
}

/** 시트 하나를 미리 불러 둔다 (개발자 모드에서 새로 지정했을 때). */
export function preloadSheet(key: string): void {
  sheetImage(key);
}
