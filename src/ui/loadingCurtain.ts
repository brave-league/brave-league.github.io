// 화면 전환 로딩 막 (2026-10-20 사용자 결정).
// 화면이 통째로 바뀌는 다섯 곳(로그인/파트너 → 목장, 목장 ↔ 배틀, 목장 ↔ 사파리)에서
//   막을 페이드인(0.25초) → 다 덮이면 화면을 바꾼다(work) → 덮인 뒤 최소 0.45초 → 페이드아웃(0.35초).
// 로딩이 빨라도 늘 같은 리듬(약 1초)으로 보이고, 더 걸리면 그만큼 더 머문다.
// 그림은 로그인 화면의 움직이는 배경(src/ui/braveMotion.ts)과 같고, 가운데 몬스터볼(높이의 70%)이 2초에 한 바퀴 빠르게 돈다.
// 모션은 한 번만 만들어(preloadLoadingCurtain) 숨길 때 멈추고 보일 때 이어 돌린다.
import { ASSET_BASE } from '../assets/roster';
import { createBraveMotion, type BraveMotion } from './braveMotion';
import './loadingCurtain.css';

export interface TransitionTiming {
  fadeInMs: number;
  minHoldMs: number;
  fadeOutMs: number;
}

export const TRANSITION_TIMING: TransitionTiming = { fadeInMs: 250, minHoldMs: 450, fadeOutMs: 350 };

let root: HTMLElement | null = null;
let scene: BraveMotion | null = null;
let sceneTask: Promise<BraveMotion | null> | null = null;
/** 전환을 줄 세운다 (겹치지 않게) */
let queue: Promise<void> = Promise.resolve();
/** 지금 전환 중인 수 (probe 용) */
let active = 0;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const reducedMotion = (): boolean => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

function ensureRoot(): HTMLElement {
  if (root) return root;
  root = document.createElement('div');
  root.className = 'loading-curtain';
  // 모션이 준비되기 전·실패 시 보이는 정지 그림 (로그인 화면과 같은 그림)
  root.style.backgroundImage = `url("${ASSET_BASE}ui/brave/login.png")`;
  root.hidden = true;
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.innerHTML = `
    <canvas class="loading-curtain-motion" aria-hidden="true"></canvas>
    <p class="loading-curtain-text">Loading…</p>
  `;
  // 막이 덮여 있는 동안 아래 화면으로 입력이 새지 않게
  for (const type of ['pointerdown', 'click', 'wheel']) root.addEventListener(type, (event) => event.stopPropagation());
  document.body.append(root);
  return root;
}

/** 모션을 미리 만들어 둔다 (배경에서 장식을 떼어 내는 계산이 처음 한 번 있어서). 부팅 뒤 한가할 때 부른다. */
export function preloadLoadingCurtain(): Promise<BraveMotion | null> {
  if (sceneTask) return sceneTask;
  const el = ensureRoot();
  const canvas = el.querySelector<HTMLCanvasElement>('.loading-curtain-motion')!;
  sceneTask = createBraveMotion({
    canvas,
    backgroundUrl: `${ASSET_BASE}ui/brave/motion/background.png`,
    ballUrl: `${ASSET_BASE}ui/brave/motion/pokeball.png`,
    // 로딩 중에는 볼이 빨리 돈다 (2초에 한 바퀴), 지름은 높이의 70%
    options: { ballSize: 0.7, rotationSeconds: 2 },
    autoplay: false,
  })
    .then((made) => {
      scene = made;
      canvas.classList.add('is-ready');
      return made;
    })
    .catch((error) => {
      // 모션이 없으면 막은 정지 그림(CSS 배경)만으로 보인다
      console.warn('로딩 화면 모션을 만들지 못했습니다', error);
      return null;
    });
  return sceneTask;
}

/** 지금 막이 화면에 있는지 (probe 용) */
export function loadingCurtainState(): { visible: boolean; active: number; playing: boolean } {
  return { visible: Boolean(root && !root.hidden), active, playing: Boolean(scene?.playing) };
}

/**
 * 막으로 덮고 work(화면 바꾸기·불러오기)를 한 뒤 걷는다. 이미 전환 중이면 그 뒤에 이어서 한다.
 * work 가 실패해도 막은 걷고, 그 오류를 그대로 던진다.
 */
export function runTransition<T>(work: () => T | Promise<T>, timing: Partial<TransitionTiming> = {}): Promise<T> {
  const t = { ...TRANSITION_TIMING, ...timing };
  const run = async (): Promise<T> => {
    active++;
    const el = ensureRoot();
    const calm = reducedMotion();
    void preloadLoadingCurtain();
    el.style.setProperty('--curtain-in', `${calm ? 0 : t.fadeInMs}ms`);
    el.style.setProperty('--curtain-out', `${calm ? 0 : t.fadeOutMs}ms`);
    // 1) 페이드인
    el.hidden = false;
    el.classList.remove('is-shown', 'is-leaving');
    void el.offsetWidth;
    el.classList.add('is-shown');
    if (!calm) scene?.play();
    await wait(calm ? 0 : t.fadeInMs);
    el.classList.add('is-covered');
    const coveredAt = performance.now();
    // 2) 화면 바꾸기
    let failed: unknown = null;
    let value: T | undefined;
    try {
      value = await work();
    } catch (error) {
      failed = error;
    }
    // 3) 덮인 뒤 최소 시간
    const held = performance.now() - coveredAt;
    if (held < t.minHoldMs) await wait(t.minHoldMs - held);
    // 4) 페이드아웃
    el.classList.remove('is-covered');
    el.classList.add('is-leaving');
    el.classList.remove('is-shown');
    await wait(calm ? 0 : t.fadeOutMs);
    el.classList.remove('is-leaving');
    el.hidden = true;
    scene?.pause();
    active--;
    if (failed) throw failed;
    return value as T;
  };
  const next = queue.then(run, run);
  // 줄은 실패해도 이어진다
  queue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}
