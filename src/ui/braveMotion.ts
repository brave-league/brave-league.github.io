// 로그인 화면 배경 모션 (Canvas 2D, 외부 라이브러리 없음).
// 원본: 자료/ui/web_motion_asset/brave-motion.js (README_KO.md). 그 클래스를 TypeScript 로 옮긴 것이고,
// 레이어 분리·이동·회전 수치는 원본 그대로다. 전역 window.BraveMotion 대신 createBraveMotion() 을 내보낸다.
//
// - 배경 PNG(1672×941, 레이어가 합쳐진 한 장)에서 파랑·보라 장식 9개를 불러올 때 한 번 떼어 내고, 그 자리는 주변 색으로 메운다.
// - 파랑 줄·입자는 대각선을 따라 위로, 보라는 아래로 흐른다 (줄 24초 · 입자 12초 주기).
// - 가운데 흰 몬스터볼은 투명 여백을 뺀 실제 문양 기준으로 가운데에, 지름 = 높이 × ballSize, 시계 방향 8초에 한 바퀴.
// - 탭이 숨겨지면 멈추고 돌아오면 이어서 그린다.

export const BRAVE_MOTION_WIDTH = 1672;
export const BRAVE_MOTION_HEIGHT = 941;
const WIDTH = BRAVE_MOTION_WIDTH;
const HEIGHT = BRAVE_MOTION_HEIGHT;

export interface BraveMotionOptions {
  /** 전체 시간 배율 (0~4) */
  speed: number;
  /** 몬스터볼 지름 / 화면 높이 (0.05~0.9) */
  ballSize: number;
  /** 한 바퀴 시간(초) */
  rotationSeconds: number;
  /** 줄 이동 주기(초). 입자는 그 절반 */
  motionSeconds: number;
  ballOpacity: number;
  /** 1 = 시계 방향, −1 = 반시계 */
  direction: 1 | -1;
}

export const BRAVE_MOTION_DEFAULTS: BraveMotionOptions = Object.freeze({
  speed: 1,
  ballSize: 0.4,
  rotationSeconds: 8,
  motionSeconds: 24,
  ballOpacity: 0.92,
  direction: 1,
});

const mod = (n: number, d: number): number => ((n % d) + d) % d;

function surface(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`이미지를 불러오지 못했습니다: ${url.slice(0, 160)}`));
    img.src = url;
  });
}

function validated(options: Partial<BraveMotionOptions>): BraveMotionOptions {
  const o = { ...BRAVE_MOTION_DEFAULTS, ...options };
  const ranges: [keyof BraveMotionOptions, number, number][] = [
    ['speed', 0, 4],
    ['ballSize', 0.05, 0.9],
    ['rotationSeconds', 0.5, 3600],
    ['motionSeconds', 2, 3600],
    ['ballOpacity', 0, 1],
  ];
  for (const [key, lo, hi] of ranges) {
    const value = o[key] as number;
    if (!Number.isFinite(value) || value < lo || value > hi) throw new RangeError(`${key}: ${lo}~${hi} 범위의 숫자를 입력하세요.`);
  }
  if (o.direction !== 1 && o.direction !== -1) throw new RangeError('direction: 1 또는 -1');
  return o;
}

interface Sprite {
  image: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
  color: 'purple' | 'blue';
  kind: 'line' | 'particle';
}

/** 합쳐진 배경 한 장에서 파랑·보라 장식을 떼어 내고(스프라이트), 그 자리를 메운 바탕을 만든다. 불러올 때 한 번만 한다. */
function separateLayers(img: HTMLImageElement): { base: HTMLCanvasElement; sprites: Sprite[] } {
  if (img.naturalWidth !== WIDTH || img.naturalHeight !== HEIGHT) throw new Error('배경 이미지 규격은 1672×941이어야 합니다.');
  const base = surface(WIDTH, HEIGHT);
  const ctx = base.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const original = ctx.getImageData(0, 0, WIDTH, HEIGHT);
  const data = original.data;
  const count = WIDTH * HEIGHT;
  const mask = new Uint8Array(count);
  const visited = new Uint8Array(count);
  // 파랑 성분이 두드러진 픽셀 = 장식
  for (let p = 0; p < count; p++) {
    const k = p * 4;
    mask[p] = data[k + 2] > data[k + 1] + 14 && data[k + 2] > data[k] + 14 ? 1 : 0;
  }
  const sprites: Sprite[] = [];
  const queue = new Int32Array(count);
  for (let p = 0; p < count; p++) {
    if (!mask[p] || visited[p]) continue;
    let head = 0;
    let tail = 1;
    queue[0] = p;
    visited[p] = 1;
    let minX = WIDTH;
    let minY = HEIGHT;
    let maxX = 0;
    let maxY = 0;
    let rTotal = 0;
    let gTotal = 0;
    while (head < tail) {
      const at = queue[head++];
      const x = at % WIDTH;
      const y = Math.floor(at / WIDTH);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      rTotal += data[at * 4];
      gTotal += data[at * 4 + 1];
      const neighbors = [x > 0 ? at - 1 : -1, x < WIDTH - 1 ? at + 1 : -1, y > 0 ? at - WIDTH : -1, y < HEIGHT - 1 ? at + WIDTH : -1];
      for (const next of neighbors) {
        if (next >= 0 && mask[next] && !visited[next]) {
          visited[next] = 1;
          queue[tail++] = next;
        }
      }
    }
    if (tail < 20) continue;
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    const image = surface(w, h);
    const sc = image.getContext('2d')!;
    const pixels = sc.createImageData(w, h);
    for (let i = 0; i < tail; i++) {
      const p0 = queue[i];
      const x = p0 % WIDTH;
      const y = Math.floor(p0 / WIDTH);
      const dest = ((y - minY) * w + x - minX) * 4;
      pixels.data.set(data.subarray(p0 * 4, p0 * 4 + 4), dest);
    }
    sc.putImageData(pixels, 0, 0);
    sprites.push({ image, x: minX, y: minY, width: w, height: h, color: rTotal > gTotal ? 'purple' : 'blue', kind: h > 80 ? 'line' : 'particle' });
  }

  // 원래 자리의 장식(가장자리 흐린 픽셀 포함)을 지운다: 가로줄 보간으로 주변 대각선 판을 살린다.
  const repair = mask.slice();
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (!mask[y * WIDTH + x]) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (x + dx >= 0 && x + dx < WIDTH && y + dy >= 0 && y + dy < HEIGHT) repair[(y + dy) * WIDTH + x + dx] = 1;
        }
      }
    }
  }
  const clean = new ImageData(new Uint8ClampedArray(data), WIDTH, HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    let x = 0;
    while (x < WIDTH) {
      if (!repair[y * WIDTH + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < WIDTH && repair[y * WIDTH + x]) x++;
      const left = Math.max(0, start - 1);
      const right = Math.min(WIDTH - 1, x);
      for (let px = start; px < x; px++) {
        const mix = (px - left) / Math.max(1, right - left);
        const dst = (y * WIDTH + px) * 4;
        for (let channel = 0; channel < 3; channel++) {
          clean.data[dst + channel] = data[(y * WIDTH + left) * 4 + channel] * (1 - mix) + data[(y * WIDTH + right) * 4 + channel] * mix;
        }
      }
    }
  }
  // 메운 픽셀만 부드럽게 (주변 망점이 가로로 늘어나지 않게). 프레임마다가 아니라 한 번만.
  const repaired: number[] = [];
  for (let p = 0; p < count; p++) if (repair[p]) repaired.push(p);
  const smooth = new Float32Array(clean.data);
  for (let pass = 0; pass < 96; pass++) {
    for (let n = 0; n < repaired.length; n++) {
      const p = repaired[pass % 2 ? repaired.length - n - 1 : n];
      const x = p % WIDTH;
      const y = Math.floor(p / WIDTH);
      const k = p * 4;
      const l = (x > 0 ? p - 1 : p) * 4;
      const r = (x < WIDTH - 1 ? p + 1 : p) * 4;
      const u = (y > 0 ? p - WIDTH : p) * 4;
      const d = (y < HEIGHT - 1 ? p + WIDTH : p) * 4;
      for (let c = 0; c < 3; c++) smooth[k + c] = (smooth[l + c] + smooth[r + c] + smooth[u + c] + smooth[d + c]) / 4;
    }
  }
  for (const p of repaired) for (let c = 0; c < 3; c++) clean.data[p * 4 + c] = smooth[p * 4 + c];
  ctx.putImageData(clean, 0, 0);
  return { base, sprites };
}

/** 투명 여백을 뺀 실제 그림 범위 */
function visibleBounds(img: HTMLImageElement): { x: number; y: number; width: number; height: number } {
  const c = surface(img.naturalWidth, img.naturalHeight);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = c.width;
  let y0 = c.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  }
  if (x1 < 0) throw new Error('몬스터볼 이미지가 완전히 투명합니다.');
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

export class BraveMotion {
  options: BraveMotionOptions;
  readonly canvas: HTMLCanvasElement;
  time = 0;
  playing = false;
  destroyed = false;
  private readonly context: CanvasRenderingContext2D;
  private readonly base: HTMLCanvasElement;
  private sprites: Sprite[];
  private readonly ball: HTMLImageElement;
  private readonly ballBounds: { x: number; y: number; width: number; height: number };
  private raf = 0;
  private last: number | null = null;

  constructor(canvas: HTMLCanvasElement, background: HTMLImageElement, ball: HTMLImageElement, options: Partial<BraveMotionOptions>) {
    this.options = validated(options);
    this.canvas = canvas;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.context = canvas.getContext('2d', { alpha: false })!;
    const layers = separateLayers(background);
    this.base = layers.base;
    this.sprites = layers.sprites;
    this.ball = ball;
    this.ballBounds = visibleBounds(ball);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.render(0);
  }

  private onVisibility = (): void => {
    this.last = null;
    if (document.hidden) cancelAnimationFrame(this.raf);
    else if (this.playing) this.raf = requestAnimationFrame(this.tick);
  };

  private tick = (now: number): void => {
    if (!this.playing || this.destroyed) return;
    if (this.last !== null) this.time += ((now - this.last) / 1000) * this.options.speed;
    this.last = now;
    this.render(this.time);
    this.raf = requestAnimationFrame(this.tick);
  };

  /** 그 시각(초)의 한 장면을 그린다 */
  render(seconds: number = this.time): void {
    if (this.destroyed) return;
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('시간은 0 이상의 숫자여야 합니다.');
    const ctx = this.context;
    const o = this.options;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.base, 0, 0);
    for (const s of this.sprites) {
      const padding = 20;
      const distance = HEIGHT + s.height + padding * 2;
      const period = s.kind === 'particle' ? o.motionSeconds / 2 : o.motionSeconds;
      const phase = mod(seconds, period) / period;
      const sign = s.color === 'blue' ? -1 : 1;
      const y = mod(s.y + s.height + padding + sign * phase * distance, distance) - s.height - padding;
      // 원본의 대각선 레일을 따라 오르내린다
      const x = s.x - 0.45 * (y - s.y);
      ctx.drawImage(s.image, x, y);
    }
    // 볼 불투명도 0 이면 볼을 그리지 않는다 (로그인 화면: 줄·입자만)
    if (o.ballOpacity <= 0) return;
    const b = this.ballBounds;
    const diameter = HEIGHT * o.ballSize;
    const scale = diameter / Math.max(b.width, b.height);
    ctx.save();
    ctx.translate(WIDTH / 2, HEIGHT / 2);
    ctx.rotate((mod(seconds, o.rotationSeconds) / o.rotationSeconds) * Math.PI * 2 * o.direction);
    ctx.globalAlpha = o.ballOpacity;
    ctx.drawImage(this.ball, b.x, b.y, b.width, b.height, (-b.width * scale) / 2, (-b.height * scale) / 2, b.width * scale, b.height * scale);
    ctx.restore();
  }

  play(): void {
    if (this.destroyed || this.playing) return;
    this.playing = true;
    this.last = null;
    if (!document.hidden) this.raf = requestAnimationFrame(this.tick);
  }

  pause(): void {
    this.playing = false;
    this.last = null;
    cancelAnimationFrame(this.raf);
  }

  seek(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('시간은 0 이상의 숫자여야 합니다.');
    this.time = seconds;
    this.last = null;
    this.render(seconds);
  }

  setOptions(options: Partial<BraveMotionOptions>): void {
    this.options = validated({ ...this.options, ...options });
    this.render(this.time);
  }

  /** 프레임 루프·리스너를 풀고 보조 캔버스를 비운다 (화면을 닫을 때) */
  destroy(): void {
    this.pause();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.destroyed = true;
    this.base.width = this.base.height = 1;
    for (const s of this.sprites) s.image.width = s.image.height = 1;
    this.sprites = [];
  }
}

/** 그림 둘을 받아 장면을 만들고(기본은 바로 재생) 돌려준다 */
export async function createBraveMotion({
  canvas,
  backgroundUrl,
  ballUrl,
  options = {},
  autoplay = true,
}: {
  canvas: HTMLCanvasElement;
  backgroundUrl: string;
  ballUrl: string;
  options?: Partial<BraveMotionOptions>;
  autoplay?: boolean;
}): Promise<BraveMotion> {
  const [bg, ball] = await Promise.all([loadImage(backgroundUrl), loadImage(ballUrl)]);
  const scene = new BraveMotion(canvas, bg, ball, options);
  if (autoplay) scene.play();
  return scene;
}
