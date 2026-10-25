// 포켓몬 정면 도트 (2026-10-25, 스토리 선택지 카드). 스프라이트 시트 Idle 의 첫 줄(아래를 보는 방향)을
// CSS steps 애니메이션으로 돌린다. AnimData 를 못 읽으면 초상화로 대신한다.
import { parseAnimData } from '../../assets/animData';
import { artOf, ASSET_BASE, portraitUrl, type RosterEntry } from '../../assets/roster';
import { el } from '../dom';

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

/** 정면 도트 한 칸. scale 배로 키운다 (도트 그대로). */
export function frontSpriteEl(entry: RosterEntry, scale = 3, shiny = false, female = false): HTMLElement {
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
    sheet.style.transform = `scale(${scale})`;
    wrap.style.width = `${meta.width * scale}px`;
    wrap.style.height = `${meta.height * scale}px`;
    wrap.append(sheet);
  });
  return wrap;
}
