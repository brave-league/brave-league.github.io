import { parseAnimData, type AnimMeta } from './animData';
import { ASSET_BASE, artOf, type RosterEntry } from './roster';

/** 모든 출전 포켓몬이 가진 애니메이션 */
const CORE_ANIMS = ['Walk', 'Idle', 'Attack', 'Hurt', 'Faint'] as const;
/** 있으면 쓰는 애니메이션: Shoot = 원거리 기술, Charge = 자신에게 쓰는 변화기 */
const EXTRA_ANIMS = ['Shoot', 'Charge'] as const;
export type AnimName = (typeof CORE_ANIMS)[number] | (typeof EXTRA_ANIMS)[number];

/**
 * 다른 모션의 그림을 빌려 쓰는 모션. 그대로 재생하면 원래 모션처럼 보여서, 그리는 쪽에서
 * 제자리 흔들기(숨쉬기·내지르기·떨기)를 얹어 준다. 걷기 그림 한 장만 있는 메가진화 모습이 이렇다.
 */
export type ProceduralKind = 'idle' | 'attack' | 'hurt';

/** 한 칸에서 실제로 그려지는 부분의 사각형 (프레임 중심에서 잰 값, 원본 픽셀 단위) */
export interface VisibleBox {
  width: number;
  height: number;
  /** 프레임 중심 대비 사각형 중심의 오프셋 (오른쪽 +, 아래 +) */
  cx: number;
  cy: number;
}

/** 이 값보다 진한 픽셀만 '그려지는 부분'으로 친다 (자료/ui/mega_evolution 의 alpha > 16) */
const VISIBLE_ALPHA = 16;

/** 그림을 빌려 쓸 때 흔들기를 붙일 모션. 그 밖의 모션(Faint 등)은 그림 그대로 재생한다. */
const PROCEDURAL_KINDS: Partial<Record<AnimName, ProceduralKind>> = {
  Idle: 'idle',
  Attack: 'attack',
  Hurt: 'hurt',
};

export const DIR_COUNT = 8;

export interface Anim {
  meta: AnimMeta;
  image: HTMLImageElement;
  /** 시트에 들어 있는 방향(행) 수. 8보다 적은 시트는 첫 행만 쓴다. */
  rows: number;
  /**
   * 방향(행)·프레임별 그림자 중심의 프레임 중심 대비 오프셋 (원본 픽셀 단위).
   * 인덱스: (row * frameCount + frame) * 2
   */
  shadow: Float32Array;
  /** 다른 모션의 그림을 빌려 쓰고 있으면 그 흔들기 종류. 시트를 그대로 쓰면 null */
  procedural: ProceduralKind | null;
  /** 첫 칸에서 실제로 그려지는 부분. 처음 물어볼 때 한 번만 재서 담아 둔다 */
  visible?: VisibleBox;
}

/** Faint 가 없는 포켓몬은 다른 모션으로 대신한다. */
export type FaintStyle = 'once' | 'loop' | 'lastFrame';

export interface SpriteSet {
  key: string;
  anims: Record<AnimName, Anim>;
  faintStyle: FaintStyle;
}

/**
 * 그림 하나를 받는다. 잠깐 끊긴 네트워크로 배틀이 '이미지 로드 실패'로 멈추지 않게
 * 실패하면 잠깐 쉬고 캐시를 피해 두 번 더 받아 본다 (2026-10-26, 카지노 투기장에서 보고됨).
 * 부르는 곳은 늘 있는 파일(AnimData 의 시트·맵 그림)만 부르므로 재시도가 헛걸음이 되지 않는다.
 */
export async function loadImage(path: string): Promise<HTMLImageElement> {
  const once = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`이미지 로드 실패: ${path}`));
      image.src = src;
    });
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const bust = attempt === 0 ? '' : `${path.includes('?') ? '&' : '?'}r=${Date.now()}`;
      return await once(ASSET_BASE + path + bust);
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
    }
  }
  throw lastError;
}

/** Shadow 시트에서 프레임마다 그림자 마커의 중심을 구한다. */
function measureShadow(meta: AnimMeta, image: HTMLImageElement): Float32Array {
  const frames = meta.durations.length;
  const { frameWidth: fw, frameHeight: fh } = meta;
  const out = new Float32Array(DIR_COUNT * frames * 2);

  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  const { data, width } = ctx.getImageData(0, 0, image.width, image.height);
  const rows = Math.min(DIR_COUNT, Math.floor(image.height / fh));
  const columns = Math.min(frames, Math.floor(image.width / fw));

  for (let row = 0; row < rows; row++) {
    for (let frame = 0; frame < columns; frame++) {
      let sumX = 0;
      let sumY = 0;
      let count = 0;
      for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
          const alpha = data[((row * fh + y) * width + frame * fw + x) * 4 + 3];
          if (alpha > 0) {
            sumX += x;
            sumY += y;
            count++;
          }
        }
      }
      if (count === 0) continue;
      const i = (row * frames + frame) * 2;
      out[i] = (sumX + count / 2) / count - fw / 2;
      out[i + 1] = (sumY + count / 2) / count - fh / 2;
    }
  }
  return out;
}

/**
 * 첫 칸(0행 0프레임)에서 실제로 그려지는 부분(alpha > VISIBLE_ALPHA)의 사각형을 잰다.
 * 프레임에는 투명 여백이 들어 있어서, 프레임 크기를 그대로 쓰면 연출·판정이 실제 몸보다 커진다
 * (자료/ui/mega_evolution AI_GUIDE.md 의 "포켓몬별 크기": 투명 여백 포함 PNG 크기를 쓰지 말 것).
 */
function measureVisibleBox(anim: Anim): VisibleBox {
  const { frameWidth: fw, frameHeight: fh } = anim.meta;
  const canvas = document.createElement('canvas');
  canvas.width = fw;
  canvas.height = fh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(anim.image, 0, 0, fw, fh, 0, 0, fw, fh);
  const { data } = ctx.getImageData(0, 0, fw, fh);

  let left = fw;
  let top = fh;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      if (data[(y * fw + x) * 4 + 3] <= VISIBLE_ALPHA) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  // 한 픽셀도 없으면(그릴 수 없는 그림) 프레임 전체를 그려지는 부분으로 친다.
  if (right < 0) return { width: fw, height: fh, cx: 0, cy: 0 };
  const width = right - left + 1;
  const height = bottom - top + 1;
  return {
    width,
    height,
    cx: left + width / 2 - fw / 2,
    cy: top + height / 2 - fh / 2,
  };
}

/** 모션의 첫 칸에서 실제로 그려지는 부분 (한 번만 재고 다음부터는 담아 둔 값을 쓴다) */
export function visibleBoxOf(anim: Anim): VisibleBox {
  if (!anim.visible) anim.visible = measureVisibleBox(anim);
  return anim.visible;
}

const FAINT_STYLES: Record<string, FaintStyle> = { Faint: 'once', Sleep: 'loop', Hurt: 'lastFrame' };
const cache = new Map<string, Promise<SpriteSet>>();

/** 게임이 읽을 그림 한 벌의 자리와 모션 구성 (색·성별마다 따로 있다) */
interface ArtSource {
  /** assets 기준 폴더 (끝에 '/' 가 붙는다) */
  dir: string;
  /** 이 그림에서 쓸 기절 모션 */
  faintAnim: string | null;
  /** 이 그림이 가진 선택 애니메이션 ('Shoot', 'Charge') */
  extraAnims: string[];
}

async function load(entry: RosterEntry, art: ArtSource): Promise<SpriteSet> {
  if (!entry.available || !entry.spritePath || art.faintAnim === null) {
    throw new Error(`${entry.ko}: 출전할 수 없는 포켓몬입니다`);
  }
  // 이로치는 전용 폴더(sprite-shiny)에서, 암컷은 암컷 그림 폴더에서 읽는다. 모션 구성이 다를 수 있어
  // (기절 모션 등) 그 폴더의 값을 쓰고, 폴더도 일반판과 달리 폼·색·성별 칸이 더 들어가 있어 그대로 쓴다.
  const { dir, faintAnim, extraAnims } = art;
  const response = await fetch(`${ASSET_BASE}${dir}AnimData.xml`);
  if (!response.ok) throw new Error(`AnimData 로드 실패: ${entry.key}`);
  const metas = parseAnimData(await response.text());
  // 개발 서버·정적 호스팅은 없는 파일에도 화면(index.html)을 200 으로 돌려줄 수 있다. 그때는
  // 모션이 하나도 안 나오므로, 어느 폴더를 읽었는지 알려주며 바로 멈춘다.
  if (metas.size === 0) throw new Error(`AnimData 를 읽지 못했습니다: ${dir}AnimData.xml`);

  const names: AnimName[] = [...CORE_ANIMS, ...EXTRA_ANIMS.filter((name) => extraAnims.includes(name))];
  const entries = await Promise.all(
    names.map(async (name) => {
      const meta = metas.get(name === 'Faint' ? faintAnim : name);
      if (!meta) throw new Error(`${entry.key}: ${name} 애니메이션이 없습니다`);
      const [image, shadowImage] = await Promise.all([
        loadImage(`${dir}${meta.sheet}-Anim.png`),
        loadImage(`${dir}${meta.sheet}-Shadow.png`),
      ]);
      const anim: Anim = {
        meta,
        image,
        rows: Math.max(1, Math.floor(image.height / meta.frameHeight)),
        shadow: measureShadow(meta, shadowImage),
        // CopyOf 로 다른 모션의 그림을 쓰고 있으면 그리는 쪽에서 흔들기를 얹는다.
        procedural: meta.sheet === meta.name ? null : (PROCEDURAL_KINDS[name] ?? null),
      };
      return [name, anim] as const;
    }),
  );

  // 없는 선택 애니메이션은 비슷한 것으로 대신한다.
  const loaded = Object.fromEntries(entries) as Partial<Record<AnimName, Anim>> &
    Record<(typeof CORE_ANIMS)[number], Anim>;
  const anims: Record<AnimName, Anim> = {
    ...loaded,
    Shoot: loaded.Shoot ?? loaded.Charge ?? loaded.Attack,
    Charge: loaded.Charge ?? loaded.Shoot ?? loaded.Idle,
  };

  return {
    key: entry.key,
    anims,
    faintStyle: FAINT_STYLES[faintAnim] ?? 'lastFrame',
  };
}

// ---- 헤드리스(CPU 끼리 시뮬)용 ----
// 배틀 로직은 AnimData 의 지속시간·판정 프레임·scale 만 읽는다. 그림·그림자 픽셀 측정은
// 렌더러/연출 전용이라, CPU 끼리 시뮬에서는 PNG 를 받지 않고 메타만으로 SpriteSet 을 만든다.
// (measureShadow 는 스프라이트 한 벌마다 수백만 픽셀을 읽어 로딩 계산 부하의 큰 부분이었다.)
const blankImage = new Image();
const headlessCache = new Map<string, Promise<SpriteSet>>();

async function loadHeadless(entry: RosterEntry, art: ArtSource): Promise<SpriteSet> {
  if (!entry.available || !entry.spritePath || art.faintAnim === null) {
    throw new Error(`${entry.ko}: 출전할 수 없는 포켓몬입니다`);
  }
  const { dir, faintAnim, extraAnims } = art;
  const response = await fetch(`${ASSET_BASE}${dir}AnimData.xml`);
  if (!response.ok) throw new Error(`AnimData 로드 실패: ${entry.key}`);
  const metas = parseAnimData(await response.text());
  if (metas.size === 0) throw new Error(`AnimData 를 읽지 못했습니다: ${dir}AnimData.xml`);

  const names: AnimName[] = [...CORE_ANIMS, ...EXTRA_ANIMS.filter((name) => extraAnims.includes(name))];
  const loaded = {} as Partial<Record<AnimName, Anim>> &
    Record<(typeof CORE_ANIMS)[number], Anim>;
  for (const name of names) {
    const meta = metas.get(name === 'Faint' ? faintAnim : name);
    if (!meta) throw new Error(`${entry.key}: ${name} 애니메이션이 없습니다`);
    loaded[name] = {
      meta,
      image: blankImage,
      // 방향 행은 그림자·그리기 전용이다. 로직은 행을 읽지 않으므로 첫 행만 쓴다.
      rows: 1,
      shadow: new Float32Array(DIR_COUNT * meta.durations.length * 2),
      procedural: meta.sheet === meta.name ? null : (PROCEDURAL_KINDS[name] ?? null),
      // megaBoxOf 가 캔버스로 알파를 재지 않도록 프레임 크기로 채워 둔다 (연출 위치 전용).
      visible: { width: meta.frameWidth, height: meta.frameHeight, cx: 0, cy: 0 },
    };
  }

  const anims: Record<AnimName, Anim> = {
    ...loaded,
    Shoot: loaded.Shoot ?? loaded.Charge ?? loaded.Attack,
    Charge: loaded.Charge ?? loaded.Shoot ?? loaded.Idle,
  };
  return {
    key: entry.key,
    anims,
    faintStyle: FAINT_STYLES[faintAnim] ?? 'lastFrame',
  };
}

/**
 * CPU 끼리 시뮬용 스프라이트. PNG·그림자 픽셀 없이 AnimData 메타만 읽는다.
 * 렌더러에 넘기면 빈 그림이 나오므로, 화면에 보이는 배틀에는 절대 쓰지 않는다.
 */
export function loadHeadlessSpriteSet(entry: RosterEntry, shiny = false, female = false): Promise<SpriteSet> {
  const { info, root } = artOf(entry, shiny, female);
  const art: ArtSource = {
    dir: `${root}/${info.sprite}/`,
    faintAnim: info.faintAnim ?? entry.faintAnim,
    extraAnims: info.extraAnims,
  };
  let pending = headlessCache.get(art.dir);
  if (!pending) {
    pending = loadHeadless(entry, art);
    pending.catch(() => headlessCache.delete(art.dir));
    headlessCache.set(art.dir, pending);
  }
  return pending;
}

/**
 * 포켓몬의 스프라이트 묶음을 불러온다. 한 번 불러온 것은 재사용한다 (읽은 폴더로 가른다).
 * @param shiny 이로치로 그릴지. 이로치 스프라이트가 없으면 일반 색으로 나온다.
 * @param female 암컷으로 그릴지. 성별 그림이 없으면 수컷과 같은 기본 그림으로 나온다.
 */
export function loadSpriteSet(entry: RosterEntry, shiny = false, female = false): Promise<SpriteSet> {
  const { info, root } = artOf(entry, shiny, female);
  const art: ArtSource = {
    dir: `${root}/${info.sprite}/`,
    faintAnim: info.faintAnim ?? entry.faintAnim,
    extraAnims: info.extraAnims,
  };
  let pending = cache.get(art.dir);
  if (!pending) {
    pending = load(entry, art);
    pending.catch(() => cache.delete(art.dir));
    cache.set(art.dir, pending);
  }
  return pending;
}
