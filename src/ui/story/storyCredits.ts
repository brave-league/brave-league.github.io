// 엔딩 크레딧 (2026-10-28, 브레이브 리그 우승 뒤 — 사용자 지시). 스토리 스텝 'credits' 가 부른다.
// 검은 화면 → 세피아 액자가 한 장씩 아래에서 올라와 가운데 머물다 흐려지며 위로 빠진다 (잠깐 틈을 두고 다음 장).
// 액자 안은 그 장면의 게임 화면 그대로(배경 + 대사창 인물 + 대사창, 1280×720 을 줄여 담는다 — 사용자 지시:
// 인물 스탠딩만 덩그러니 올라오지 않게). 엔딩샷처럼 대사가 없는 장면은 그림만.
// 그동안 화면 아래로 포켓몬이 잡은 순서대로 왼쪽에서 걸어 나와 오른쪽으로 사라진다 (원래 색, 간격을 두고 천천히).
// 그림과 포켓몬이 모두 지나가면 글자 장면(제작·테스터·Special Thanks)을 검은 화면에 한 장면씩. 오른쪽 위 [건너뛰기].
// 포켓몬이 많으면 그림이 그만큼 오래 머문다. 다만 배경음(THE END, 약 4분 12초)을 넘지 않게 걷는 간격을 줄인다.
import type { RosterEntry } from '../../assets/roster';
import { el } from '../dom';
import { walkingSpriteEl } from './frontSprite';
import '../tutorialDialog.css';
import './storyCredits.css';

export interface CreditsWalker {
  entry: RosterEntry;
  shiny: boolean;
  female: boolean;
}

/** 액자 한 장 (주소·글은 재생기가 다 풀어서 넘긴다) */
export interface CreditsScene {
  /** 배경 그림 주소 (null = 검은 화면) */
  bg: string | null;
  /** 대사창 인물 그림 주소 */
  portrait: string | null;
  /** 이름표 ('' = 숨김) */
  name: string;
  color?: string;
  /** 대사 줄 (비면 대사창 없음) */
  lines: string[];
}

export interface CreditsView {
  /** 액자에 담을 장면 (순서대로) */
  scenes: CreditsScene[];
  /** 액자 모양 (gold · wood · polaroid) */
  frame: string;
  holdMs: number;
  /** 걸어 나올 포켓몬 (잡은 순서) */
  walkers: CreditsWalker[];
  sections: { title: string; names: string[] }[];
  /** 글자 장면 한 장이 다 보이는 시간 (앞뒤로 흐려지는 시간은 따로) */
  textMs: number;
  /** 맨 끝 큰 글자 ('' = 없음) */
  endText: string;
  /** 큰 글자가 다 보이는 시간 (앞뒤로 흐려지는 시간은 따로) */
  endMs: number;
}

/** 그림이 아래에서 올라오는 시간 */
export const CREDITS_RISE_MS = 1600;
/** 그림이 흐려지며 빠지는 시간 */
export const CREDITS_EXIT_MS = 1000;
/** 앞 그림이 빠지기 시작한 뒤 다음 그림이 올라오기까지 (두 장이 겹쳐 탁해 보이지 않게) */
export const CREDITS_GAP_MS = 500;
/** 첫 포켓몬이 나오기까지 */
const WALK_DELAY_MS = 1500;
/**
 * 걷는 속도 (화면 px/초). 2026-10-28 사용자 지시 '장면이 늘어난 만큼 포켓몬은 더 느리게':
 * 행렬(간격 190px)이 액자가 나오는 시간 전체에 걸치도록 속도를 맞춘다 — 가장 빨라도 64, 가장 느려도 22.
 * 64 로도 다 못 지나가면 액자가 그만큼 오래 머문다.
 */
const WALK_MAX_SPEED = 64;
const WALK_MIN_SPEED = 22;
/** 포켓몬 사이 간격 (화면 px) */
const WALK_GAP_PX = 190;
const WALK_MIN_GAP_PX = 45;
/** 왼쪽 밖에서 오른쪽 밖까지 걷는 거리 (몸 너비 여유 포함) */
const WALK_DISTANCE_PX = 1280 + 200;
/** 걷는 모션은 느려진 만큼 천천히 (발이 미끄러져 보이지 않게), 최대 이 배까지 */
const WALK_ANIM_SLOW_MAX = 2.5;
/** 그림·걷기 부분 최대 길이 (배경음 약 252초 - 글자 장면·THE END 여유) */
const PICTURE_PART_MAX_MS = 228000;
/** 글자 장면이 흐려지며 나타나고 사라지는 시간 */
const TEXT_FADE_MS = 350;
/** THE END 가 흐려지며 나타나고 사라지는 시간 */
const END_FADE_MS = 1200;
/** 도트 크기 */
const WALK_SCALE = 2.5;
const WALK_FIT_HEIGHT = 110;

export interface CreditsTimeline {
  /** 액자 한 장이 머무는 시간 */
  holdMs: number;
  /** 걷는 속도 (px/초) */
  speed: number;
  /** 포켓몬이 나오는 간격 (ms) */
  intervalMs: number;
  /** 한 마리가 화면을 가로지르는 시간 (ms) */
  crossMs: number;
  /** 액자·걷기 부분 전체 길이 */
  pictureMs: number;
  /** 마지막 포켓몬이 사라질 때까지 */
  walkMs: number;
}

/**
 * 액자 한 장이 머무는 시간 · 걷는 속도·간격 · 그림 부분 전체 길이 (probe 에서도 확인한다).
 * 행렬이 액자가 나오는 동안 내내 걷도록 속도를 맞추고, 가장 빠르게 걸어도 더 길면 액자를 그만큼 오래 보여 준다.
 */
export function creditsTimeline(imageCount: number, holdMs: number, walkerCount: number): CreditsTimeline {
  const hold = Math.max(500, holdMs);
  // 한 장 = 올라옴 + 머묾 (+ 다음 장까지 틈), 마지막 장은 빠지는 시간까지
  const slot = CREDITS_RISE_MS + CREDITS_GAP_MS;
  const imagesMs = imageCount > 0 ? imageCount * (slot + hold) - CREDITS_GAP_MS + CREDITS_EXIT_MS : 0;
  let gap = WALK_GAP_PX;
  let speed = WALK_MAX_SPEED;
  const pathPx = (): number => (walkerCount - 1) * gap + WALK_DISTANCE_PX;
  if (walkerCount > 0) {
    const available = imagesMs - WALK_DELAY_MS;
    const fit = available > 0 ? pathPx() / (available / 1000) : WALK_MAX_SPEED;
    speed = Math.max(WALK_MIN_SPEED, Math.min(WALK_MAX_SPEED, fit));
    // 가장 빨라도 배경음 길이를 넘으면 간격을 좁히고, 그래도 넘으면(수백 마리) 그만큼 빨리 걷는다
    const seconds = (PICTURE_PART_MAX_MS - WALK_DELAY_MS) / 1000;
    const limit = seconds * WALK_MAX_SPEED;
    if (speed === WALK_MAX_SPEED && walkerCount > 1 && pathPx() > limit) {
      gap = Math.max(WALK_MIN_GAP_PX, (limit - WALK_DISTANCE_PX) / (walkerCount - 1));
      if (pathPx() > limit) speed = pathPx() / seconds;
    }
  }
  const walkMs = walkerCount > 0 ? Math.round(WALK_DELAY_MS + (pathPx() / speed) * 1000) : 0;
  const pictureMs = Math.max(imagesMs, walkMs);
  // 포켓몬이 더 오래 걸으면 그 길이를 그림 장수로 나눠 한 장씩 더 오래 머문다
  const stretched =
    imageCount > 0 && walkMs > imagesMs ? Math.floor((walkMs - CREDITS_EXIT_MS + CREDITS_GAP_MS) / imageCount) - slot : hold;
  return {
    holdMs: Math.max(hold, stretched),
    speed,
    intervalMs: Math.round((gap / speed) * 1000),
    crossMs: Math.round((WALK_DISTANCE_PX / speed) * 1000),
    pictureMs,
    walkMs,
  };
}

/**
 * 액자 속 화면 크기: 게임 화면 1280×720 을 이 배율로 줄인다.
 * 2026-10-28 사용자 지시: 폴라로이드 · 좌우 번갈아 · 크기 1/2 (0.6 → 0.3) → 다시 1.3배 (0.39, 약 499×281)
 */
export const CREDITS_SHOT_SCALE = 0.39;

/**
 * 액자 한 장. 안쪽은 스토리 무대와 같은 모양(배경 cover + 대사창 .tutorial-dialog-* 1.3배 + 인물 504px)을
 * 1280×720 으로 그린 뒤 통째로 줄이고, 화면 전체를 세피아로 칠한다. 액자 틀은 세피아를 입히지 않는다.
 * 폴라로이드는 왼쪽 자리(짝수 번째)는 왼쪽으로, 오른쪽 자리는 오른쪽으로 살짝 기운다.
 */
export function sceneFrame(scene: CreditsScene, frameStyle: string, index = 0, scale = CREDITS_SHOT_SCALE): HTMLElement {
  const style = ['gold', 'wood', 'polaroid'].includes(frameStyle) ? frameStyle : 'polaroid';
  const frame = el('div', `story-credits-frame is-${style}`);
  if (style === 'polaroid') frame.style.rotate = `${index % 2 === 0 ? -2.2 : 2}deg`;
  const shot = el('div', 'story-credits-shot');
  shot.style.width = `${1280 * scale}px`;
  shot.style.height = `${720 * scale}px`;
  const screen = el('div', 'story-credits-screen');
  screen.style.transform = `scale(${scale})`;
  if (scene.bg) screen.style.backgroundImage = `url("${scene.bg}")`;
  if (scene.lines.length > 0) {
    const dock = el('div', 'story-credits-dialog');
    const box = el('section', 'tutorial-dialog-window story-dialog-window');
    if (scene.name) {
      const tag = el('p', 'tutorial-dialog-tag story-dialog-tag', scene.name);
      if (scene.color) tag.style.color = scene.color;
      box.append(tag);
    }
    if (scene.portrait) {
      const img = document.createElement('img');
      img.className = 'tutorial-dialog-image story-dialog-image';
      img.alt = '';
      img.draggable = false;
      img.src = scene.portrait;
      box.append(img);
    }
    const lines = el('div', 'tutorial-dialog-lines');
    for (const line of scene.lines) lines.append(el('p', 'tutorial-dialog-line', line));
    box.append(lines);
    dock.append(box);
    screen.append(dock);
  }
  shot.append(screen);
  frame.append(shot);
  return frame;
}

function preload(urls: string[], timeoutMs: number): Promise<void> {
  if (urls.length === 0) return Promise.resolve();
  const loads = urls.map(
    (url) =>
      new Promise<void>((resolve) => {
        const probe = new Image();
        probe.onload = () => resolve();
        probe.onerror = () => resolve();
        probe.src = url;
      }),
  );
  return Promise.race([Promise.all(loads).then(() => undefined), new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))]);
}

/**
 * 크레딧을 재생한다. 끝나거나 [건너뛰기]를 누르면 끝난다. skipped = 건너뛰었는지.
 * signal: 스토리가 멈추면(미리보기 [■ 멈추기]) 건너뛰기처럼 바로 걷는다 — 안 그러면 검은 크레딧 화면이 몇 분 동안 남는다.
 */
export function playCredits(view: CreditsView, signal?: AbortSignal): Promise<{ skipped: boolean }> {
  const overlay = el('div', 'story-credits');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', '엔딩 크레딧');
  const stage = el('div', 'story-credits-stage');
  const walk = el('div', 'story-credits-walk');
  const text = el('div', 'story-credits-text');
  const skip = el('button', 'story-credits-skip', '건너뛰기 ▶▶');
  skip.type = 'button';
  overlay.append(stage, walk, text, skip);
  // 뒤 화면으로 누름이 새지 않게 한다
  overlay.addEventListener('pointerdown', (event) => event.stopPropagation());
  overlay.addEventListener('click', (event) => event.stopPropagation());
  document.body.append(overlay);

  const timers: number[] = [];
  let ended = false;
  let finish: (skipped: boolean) => void = () => undefined;
  const result = new Promise<{ skipped: boolean }>((resolve) => {
    finish = (skipped) => {
      if (ended) return;
      ended = true;
      for (const id of timers) window.clearTimeout(id);
      overlay.remove();
      resolve({ skipped });
    };
  });
  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      timers.push(window.setTimeout(resolve, Math.max(0, ms)));
    });
  skip.addEventListener('click', () => finish(true));
  if (signal?.aborted) finish(true);
  else signal?.addEventListener('abort', () => finish(true), { once: true });

  const timeline = creditsTimeline(view.scenes.length, view.holdMs, view.walkers.length);

  /** 액자 한 장: 아래에서 올라와 머물다 흐려지며 위로. 왼쪽(짝수 번째) · 오른쪽 자리를 번갈아 쓴다 */
  const showScene = async (scene: CreditsScene, index: number): Promise<void> => {
    const frame = el('div', `story-credits-photo ${index % 2 === 0 ? 'is-left' : 'is-right'}`);
    frame.append(sceneFrame(scene, view.frame, index));
    stage.append(frame);
    frame.animate(
      [
        { transform: 'translateY(420px)', opacity: 0 },
        { transform: 'translateY(0)', opacity: 1 },
      ],
      { duration: CREDITS_RISE_MS, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'forwards' },
    );
    await sleep(CREDITS_RISE_MS + timeline.holdMs);
    if (ended) return;
    // 빠지는 동안 다음 장이 올라온다 (기다리지 않는다)
    const exit = frame.animate(
      [
        { transform: 'translateY(0)', opacity: 1 },
        { transform: 'translateY(-60px)', opacity: 0 },
      ],
      { duration: CREDITS_EXIT_MS, easing: 'ease-in', fill: 'forwards' },
    );
    exit.onfinish = () => frame.remove();
  };

  /** 포켓몬 한 마리: 왼쪽 밖에서 오른쪽 밖까지 */
  const spawnWalker = async (task: Promise<{ node: HTMLElement; width: number; height: number } | null>): Promise<void> => {
    const sprite = await task;
    if (ended || !sprite) return;
    const walker = el('div', 'story-credits-walker');
    walker.style.width = `${sprite.width}px`;
    walker.style.height = `${sprite.height}px`;
    walker.append(sprite.node);
    // 느리게 걸을수록 걷는 모션도 천천히
    const sheet = sprite.node.querySelector<HTMLElement>('.story-front-sheet');
    const baseMs = parseFloat(sheet?.style.animationDuration ?? '');
    if (sheet && baseMs > 0) {
      const slow = Math.min(WALK_ANIM_SLOW_MAX, WALK_MAX_SPEED / timeline.speed);
      sheet.style.animationDuration = `${Math.round(baseMs * slow)}ms`;
    }
    walk.append(walker);
    const distance = 1280 + sprite.width * 2;
    const duration = Math.round((distance / timeline.speed) * 1000);
    const move = walker.animate(
      [{ transform: `translateX(${-sprite.width}px)` }, { transform: 'translateX(1280px)' }],
      { duration, easing: 'linear', fill: 'forwards' },
    );
    move.onfinish = () => walker.remove();
  };

  // 걷는 도트는 미리 4마리씩 받아 둔다 (나올 차례에 빈 칸이 걷지 않게)
  const spriteTasks: Promise<{ node: HTMLElement; width: number; height: number } | null>[] = [];
  view.walkers.forEach((mon, index) => {
    const start = index < 4 ? Promise.resolve() : spriteTasks[index - 4].then(() => undefined);
    const task = start.then(() =>
      walkingSpriteEl(mon.entry, mon.shiny, mon.female, WALK_SCALE, WALK_FIT_HEIGHT).catch((error: unknown) => {
        console.warn('엔딩 크레딧: 걷는 도트를 불러오지 못했습니다.', mon.entry.key, error);
        return null;
      }),
    );
    spriteTasks.push(task);
  });

  const urlsOf = (scenes: CreditsScene[]): string[] =>
    scenes.flatMap((scene) => [scene.bg, scene.portrait]).filter((url): url is string => Boolean(url));
  const run = async (): Promise<void> => {
    await preload(urlsOf(view.scenes.slice(0, 2)), 4000);
    if (ended) return;
    void preload(urlsOf(view.scenes.slice(2)), 20000);
    // 포켓몬 행렬
    spriteTasks.forEach((task, index) => {
      timers.push(window.setTimeout(() => void spawnWalker(task), WALK_DELAY_MS + index * timeline.intervalMs));
    });
    // 그림 (한 장이 빠지기 시작하면 다음 장)
    const startedAt = performance.now();
    for (const [index, scene] of view.scenes.entries()) {
      if (ended) return;
      if (index > 0) await sleep(CREDITS_GAP_MS);
      // 이 장의 그림(목장 지도는 장당 6MB)이 아직이면 잠깐 기다린다 — 빈 액자가 올라오지 않게 (늦어진 만큼은 끝에서 줄어든다)
      await preload(urlsOf([scene]), 1500);
      if (ended) return;
      void showScene(scene, index);
      await sleep(CREDITS_RISE_MS + timeline.holdMs);
    }
    // 마지막 그림이 빠지고 포켓몬이 모두 지나갈 때까지
    await sleep(timeline.pictureMs - (performance.now() - startedAt));
    if (ended) return;
    stage.replaceChildren();
    walk.replaceChildren();
    await sleep(700);
    // 글자 장면
    for (const section of view.sections) {
      if (ended) return;
      const page = el('div', 'story-credits-page');
      if (section.title) page.append(el('p', 'story-credits-title', section.title));
      for (const name of section.names) page.append(el('p', 'story-credits-name', name));
      text.replaceChildren(page);
      const total = view.textMs + TEXT_FADE_MS * 2;
      page.animate(
        [
          { opacity: 0, offset: 0 },
          { opacity: 1, offset: TEXT_FADE_MS / total },
          { opacity: 1, offset: 1 - TEXT_FADE_MS / total },
          { opacity: 0, offset: 1 },
        ],
        { duration: total, easing: 'linear', fill: 'forwards' },
      );
      await sleep(total);
    }
    if (ended) return;
    text.replaceChildren();
    // 맨 끝 큰 글자 (THE END)
    if (view.endText) {
      await sleep(600);
      if (ended) return;
      const end = el('p', 'story-credits-end', view.endText);
      text.replaceChildren(end);
      const total = view.endMs + END_FADE_MS * 2;
      // 흐림은 구간마다 (전체에 easing 을 걸면 나타나는 데 너무 오래 걸린다)
      end.animate(
        [
          { opacity: 0, transform: 'scale(0.96)', offset: 0, easing: 'ease-out' },
          { opacity: 1, transform: 'scale(1)', offset: END_FADE_MS / total, easing: 'linear' },
          { opacity: 1, transform: 'scale(1.02)', offset: 1 - END_FADE_MS / total, easing: 'ease-in' },
          { opacity: 0, transform: 'scale(1.02)', offset: 1 },
        ],
        { duration: total, easing: 'linear', fill: 'forwards' },
      );
      await sleep(total);
      if (ended) return;
      text.replaceChildren();
    }
    await sleep(500);
    finish(false);
  };
  void run().catch((error: unknown) => {
    console.error('엔딩 크레딧 재생 오류', error);
    finish(false);
  });
  return result;
}
