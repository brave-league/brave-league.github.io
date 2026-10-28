// 포켓몬 정면 도트 (2026-10-25, 스토리 선택지 카드). 스프라이트 시트 Idle 의 첫 줄(아래를 보는 방향)을
// CSS steps 애니메이션으로 돌린다. AnimData 를 못 읽으면 초상화로 대신한다.
import { parseAnimData } from '../../assets/animData';
import { artOf, ASSET_BASE, portraitUrl, type RosterEntry } from '../../assets/roster';
import { el } from '../dom';
import './frontSprite.css';

export interface FrontSpriteOptions {
  /** 시트의 방향 줄 (0 = 아래를 봄, 2 = 오른쪽을 봄). 기본 0 */
  row?: number;
  /** 주면 프레임 높이가 이 px 이 되도록 배율을 정한다 (scale 은 최대 배율) */
  fitHeight?: number;
}

interface SheetMeta {
  width: number;
  height: number;
  frames: number;
  ms: number;
}

const metaCache = new Map<string, Promise<SheetMeta | null>>();

/** 시트 한 장(Idle·Walk)의 칸 크기·프레임 수·한 바퀴 시간. 2026-10-28: 엔딩 크레딧 걷기에도 쓰려고 모션을 받는다 */
function animMeta(dir: string, anim: 'Idle' | 'Walk' = 'Idle'): Promise<SheetMeta | null> {
  const key = `${dir}|${anim}`;
  let task = metaCache.get(key);
  if (!task) {
    task = fetch(`${ASSET_BASE}${dir}AnimData.xml`)
      .then((response) => (response.ok ? response.text() : ''))
      .then((text) => {
        if (!text) return null;
        const meta = parseAnimData(text).get(anim);
        if (!meta) return null;
        return {
          width: meta.frameWidth,
          height: meta.frameHeight,
          frames: Math.max(1, meta.durations.length),
          ms: Math.max(200, Math.round((meta.totalTicks / 60) * 1000)),
        };
      })
      .catch(() => null);
    metaCache.set(key, task);
  }
  return task;
}

/** 정면 도트 한 칸. scale 배로 키운다 (도트 그대로). 훈련 여러 마리 줄처럼 옆을 보게 할 때는 options.row (2026-10-26) */
export function frontSpriteEl(
  entry: RosterEntry,
  scale = 3,
  shiny = false,
  female = false,
  options: FrontSpriteOptions = {},
): HTMLElement {
  const wrap = el('span', 'story-front-sprite');
  const { info, root } = artOf(entry, shiny, female);
  const dir = `${root}/${info.sprite}/`;
  void animMeta(dir).then((meta) => {
    if (!meta) {
      const img = document.createElement('img');
      img.src = portraitUrl(entry, shiny, female);
      img.alt = '';
      img.draggable = false;
      img.className = 'story-front-portrait';
      wrap.append(img);
      return;
    }
    const sheet = el('span', 'story-front-sheet');
    sheet.style.width = `${meta.width}px`;
    sheet.style.height = `${meta.height}px`;
    sheet.style.backgroundImage = `url("${ASSET_BASE}${dir}Idle-Anim.png")`;
    sheet.style.setProperty('--frames', String(meta.frames));
    sheet.style.setProperty('--sheet-w', `${meta.width * meta.frames}px`);
    sheet.style.animationDuration = `${meta.ms}ms`;
    sheet.style.animationTimingFunction = `steps(${meta.frames})`;
    const row = options.row ?? 0;
    sheet.style.setProperty('--row-y', `${-row * meta.height}px`);
    const k = options.fitHeight ? Math.min(scale, options.fitHeight / meta.height) : scale;
    sheet.style.transform = `scale(${k})`;
    wrap.style.width = `${meta.width * k}px`;
    wrap.style.height = `${meta.height * k}px`;
    wrap.append(sheet);
  });
  return wrap;
}

/** 시트 그림을 받는다 (실패하면 null) */
function loadSheet(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/**
 * 오른쪽을 보고 걷는 도트 (2026-10-28, 엔딩 크레딧). 시트 그림까지 다 받은 뒤 돌려준다 (빈 칸이 걸어가지 않게).
 * 방향이 한 줄뿐인 시트는 첫 줄을, Walk 가 없으면 초상화를 쓴다. 높이 fitHeight 를 넘지 않게 줄인다.
 */
export async function walkingSpriteEl(
  entry: RosterEntry,
  shiny: boolean,
  female: boolean,
  scale: number,
  fitHeight: number,
): Promise<{ node: HTMLElement; width: number; height: number }> {
  const wrap = el('span', 'story-front-sprite');
  const { info, root } = artOf(entry, shiny, female);
  const dir = `${root}/${info.sprite}/`;
  const meta = await animMeta(dir, 'Walk');
  const url = `${ASSET_BASE}${dir}Walk-Anim.png`;
  const image = meta ? await loadSheet(url) : null;
  if (!meta || !image) {
    const size = Math.min(fitHeight, 96);
    const img = document.createElement('img');
    img.src = portraitUrl(entry, shiny, female);
    img.alt = '';
    img.draggable = false;
    img.className = 'story-front-portrait';
    img.style.width = `${size}px`;
    img.style.height = `${size}px`;
    wrap.append(img);
    return { node: wrap, width: size, height: size };
  }
  // 시트 줄: 0 아래 · 1 오른아래 · 2 오른쪽 … (8줄보다 적으면 첫 줄만 있다)
  const rows = Math.floor(image.height / meta.height);
  const row = rows >= 8 ? 2 : 0;
  const sheet = el('span', 'story-front-sheet');
  sheet.style.width = `${meta.width}px`;
  sheet.style.height = `${meta.height}px`;
  sheet.style.backgroundImage = `url("${url}")`;
  sheet.style.setProperty('--frames', String(meta.frames));
  sheet.style.setProperty('--sheet-w', `${meta.width * meta.frames}px`);
  sheet.style.setProperty('--row-y', `${-row * meta.height}px`);
  sheet.style.animationDuration = `${meta.ms}ms`;
  sheet.style.animationTimingFunction = `steps(${meta.frames})`;
  const k = Math.min(scale, fitHeight / meta.height);
  sheet.style.transform = `scale(${k})`;
  const width = meta.width * k;
  const height = meta.height * k;
  wrap.style.width = `${width}px`;
  wrap.style.height = `${height}px`;
  wrap.append(sheet);
  return { node: wrap, width, height };
}
