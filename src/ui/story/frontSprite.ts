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

const metaCache = new Map<string, Promise<{ width: number; height: number; frames: number; ms: number } | null>>();

function idleMeta(dir: string): Promise<{ width: number; height: number; frames: number; ms: number } | null> {
  let task = metaCache.get(dir);
  if (!task) {
    task = fetch(`${ASSET_BASE}${dir}AnimData.xml`)
      .then((response) => (response.ok ? response.text() : ''))
      .then((text) => {
        if (!text) return null;
        const idle = parseAnimData(text).get('Idle');
        if (!idle) return null;
        return {
          width: idle.frameWidth,
          height: idle.frameHeight,
          frames: Math.max(1, idle.durations.length),
          ms: Math.max(200, Math.round((idle.totalTicks / 60) * 1000)),
        };
      })
      .catch(() => null);
    metaCache.set(dir, task);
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
  void idleMeta(dir).then((meta) => {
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
