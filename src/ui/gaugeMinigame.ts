// 게이지 타이밍 미니게임 (사파리존 몬스터볼 던지기).
// 원본: 자료/ui/safari zone/미니게임 가이드/src/gaugeMinigame.js (PokeCardDungeon 포켓몬센터 '훈련하기' 미니게임의 독립 모듈 v1.0.0).
// 이 파일은 그 모듈을 TypeScript 로 옮긴 것이다. 판정 수치·연출 타이밍·DOM 구조·클래스(.gm-)는 원본과 같고,
// 전역 window.GaugeMiniGame 대신 createGaugeMinigame() 을 내보낸다. 스타일은 gaugeMinigame.css (원본 그대로).
//
// 흐름: start() → 마커가 0↔1 왕복(삼각파, halfTripMs 편도) → 아무 곳 클릭/아무 키 → 판정·연출 → holdMs 뒤 onResult 1회
// 판정: d = |p − 0.5|, d ≤ coreHalf → core(빨강) / d ≤ midHalf → mid(주황) / 그 밖 outer(노랑). 경계값은 포함.
// 효과음·보상 없음 — 결과만 onResult 로 넘긴다 (사파리 포획은 src/ui/safariCatchUi.ts 가 쓴다).
import './gaugeMinigame.css';

export type GaugeGrade = 'core' | 'mid' | 'outer';

export interface GaugeResult {
  grade: GaugeGrade;
  /** 1 | 2 | 3 (CSS 클래스 lv1~lv3) */
  level: 1 | 2 | 3;
  score: number;
  /** 멈춘 자리 0~1 */
  progress: number;
  /** |progress − 0.5| (0~0.5) */
  distance: number;
  durationMs: number;
}

type Label = string | ((result: Omit<GaugeResult, 'durationMs'>) => string);

export interface GaugeOptions {
  /** 미니게임 전용 컨테이너 (내용은 모듈이 비우고 채운다) */
  root: HTMLElement;
  /** 게이지 위를 움직이는 마커 그림 (사파리: 고른 볼) */
  ballSrc?: string;
  characterSrc?: string | null;
  characterAlt?: string;
  characterFlip?: boolean;
  /** 왼쪽 끝 → 오른쪽 끝 편도 시간(ms). 작을수록 어렵다 (원본 250) */
  halfTripMs?: number;
  /** 가운데 빨강 판정 반폭 (진행률) */
  coreHalf?: number;
  /** 가운데 주황 판정 반폭 */
  midHalf?: number;
  scores?: Partial<Record<GaugeGrade, number>>;
  labels?: Partial<Record<GaugeGrade, Label>>;
  holdMs?: number;
  armDelayMs?: number;
  ignoreSelector?: string | null;
  ignoreKeys?: string[];
  effects?: Partial<{ burst: boolean; lines: boolean; shake: boolean }>;
  shakeTarget?: HTMLElement | null;
  linesTarget?: HTMLElement | null;
  hideOnResult?: boolean;
  onStart?: (() => void) | null;
  onResult?: ((result: GaugeResult) => void) | null;
}

export interface GaugeMinigame {
  readonly root: HTMLElement;
  start(): void;
  /** 지금 자리에서 멈추고 판정 (입력과 같은 길). 이미 멈췄으면 null */
  stop(): GaugeResult | null;
  cancel(): void;
  reset(): void;
  destroy(): void;
  judge(progress: number): Omit<GaugeResult, 'durationMs'>;
  layout(): void;
  readonly running: boolean;
  readonly progress: number;
}

/** 원본 기본값 그대로 */
export const GAUGE_DEFAULTS = {
  ballSrc: 'assets/marker_orb.png',
  characterSrc: null as string | null,
  characterAlt: '',
  characterFlip: false,
  halfTripMs: 250,
  coreHalf: 0.025,
  midHalf: 0.11,
  scores: { core: 3, mid: 2, outer: 1 } as Record<GaugeGrade, number>,
  labels: { core: '완벽! +3', mid: '좋아요 +2', outer: '아쉬워요 +1' } as Record<GaugeGrade, Label>,
  holdMs: 950,
  armDelayMs: 120,
  ignoreSelector: '[data-gm-ignore]' as string | null,
  ignoreKeys: ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Escape'],
  effects: { burst: true, lines: true, shake: true },
};

/** 인스턴스마다 SVG gradient id 가 겹치지 않게 */
let burstSeq = 0;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  return el;
}

/** 사방으로 뻗는 빛줄기 SVG. 대성공이면 30가닥·길게, 아니면 22가닥 */
function spikesSVG(critical: boolean): string {
  const id = `gm-spikes-${++burstSeq}`;
  const n = critical ? 30 : 22;
  let paths = '';
  for (let i = 0; i < n; i++) {
    const angle = (360 / n) * i + (Math.random() * 7 - 3.5);
    const len = (critical ? 64 : 56) + Math.random() * 34;
    const w = 2.6 + Math.random() * 2.2;
    const r0 = 13;
    paths += `<path d="M ${r0} ${-w / 2} L ${len} 0 L ${r0} ${w / 2} Z" transform="rotate(${angle.toFixed(1)})"/>`;
  }
  return (
    `<svg class="gm-spikes" viewBox="-100 -100 200 200">` +
    `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="100">` +
    `<stop offset="0%" stop-color="#fff" stop-opacity="1"/>` +
    `<stop offset="30%" stop-color="#fff" stop-opacity=".92"/>` +
    `<stop offset="62%" stop-color="#fff" stop-opacity=".4"/>` +
    `<stop offset="100%" stop-color="#fff" stop-opacity="0"/>` +
    `</radialGradient></defs>` +
    `<g fill="url(#${id})">${paths}</g></svg>`
  );
}

/** (x, y) 에 흰 빛 burst + 링 (0.52초 뒤 제거) */
function hitBurstAt(container: HTMLElement, x: number, y: number, critical: boolean): void {
  const fx = make('div', `gm-burst${critical ? ' is-crit' : ''}`);
  fx.style.left = `${x}px`;
  fx.style.top = `${y}px`;
  fx.innerHTML = `${spikesSVG(critical)}<span class="gm-ring"></span>`;
  container.appendChild(fx);
  window.setTimeout(() => fx.remove(), 520);
}

/** 요소를 부들부들 흔든다 */
function shakeElement(target: HTMLElement | null): void {
  if (!target) return;
  target.classList.remove('gm-shake');
  void target.offsetWidth; // 애니메이션을 처음부터 다시
  target.classList.add('gm-shake');
  window.setTimeout(() => target.classList.remove('gm-shake'), 520);
}

/** 방사형 집중선 (0.6초 뒤 제거) */
function critLinesIn(container: HTMLElement): void {
  const el = make('div', 'gm-lines');
  container.appendChild(el);
  window.setTimeout(() => el.remove(), 600);
}

/** 미니게임 하나를 만든다. root 의 내용은 모듈이 비우고 채운다 (전용 컨테이너여야 한다). */
export function createGaugeMinigame(options: GaugeOptions): GaugeMinigame {
  const root = options.root;
  if (!root || root.nodeType !== 1) throw new Error('[GaugeMinigame] options.root 에 미니게임을 그릴 요소를 넘겨주세요.');
  const o = {
    ...GAUGE_DEFAULTS,
    shakeTarget: null as HTMLElement | null,
    linesTarget: null as HTMLElement | null,
    hideOnResult: true,
    onStart: null as (() => void) | null,
    onResult: null as ((result: GaugeResult) => void) | null,
    ...options,
    scores: { ...GAUGE_DEFAULTS.scores, ...options.scores } as Record<GaugeGrade, number>,
    labels: { ...GAUGE_DEFAULTS.labels, ...options.labels } as Record<GaugeGrade, Label>,
    effects: { ...GAUGE_DEFAULTS.effects, ...options.effects },
    ignoreKeys: options.ignoreKeys ?? GAUGE_DEFAULTS.ignoreKeys,
  };

  // ---------- DOM ----------
  root.classList.add('gm-root');
  root.textContent = '';
  root.hidden = true;
  let stage: HTMLElement | null = null;
  if (o.characterSrc) {
    stage = make('div', 'gm-stage');
    const character = make('img', 'gm-character gm-bounce');
    character.src = o.characterSrc;
    character.alt = o.characterAlt || '';
    character.draggable = false;
    stage.appendChild(character);
  }
  const gauge = make('div', 'gm-gauge');
  const track = make('div', 'gm-track');
  const zoneMid = make('div', 'gm-zone gm-zone-mid');
  const zoneCore = make('div', 'gm-zone gm-zone-core');
  const hairline = make('div', 'gm-hairline');
  const ball = make('img', 'gm-ball');
  ball.src = o.ballSrc;
  ball.alt = '';
  ball.draggable = false;
  track.append(zoneMid, zoneCore, hairline, ball);
  gauge.appendChild(track);
  if (stage) root.appendChild(stage);
  root.appendChild(gauge);
  root.style.setProperty('--gm-char-flip', o.characterFlip ? '-1' : '1');

  // ---------- 상태 ----------
  let state: { start: number; startedAt: number; progress: number; stopped: boolean; armedUntil: number } | null = null;
  let rafId = 0;
  let holdTimer = 0;
  let running = false;
  let destroyed = false;

  /**
   * 구간 띠 위치: 마커 '중심'은 ballW/2 ~ trackW − ballW/2 를 움직이므로, 판정 반폭을 이동 거리 기준 %로 다시 계산한다
   * (그려진 띠 = 실제 판정 폭).
   */
  function layoutZones(): void {
    const trackW = track.clientWidth;
    const ballW = ball.clientWidth || 40;
    if (!trackW || !ballW) return;
    const travel = Math.max(1, trackW - ballW);
    const band = (half: number) => ({
      left: (((0.5 - half) * travel + ballW / 2) / trackW) * 100,
      width: ((2 * half * travel) / trackW) * 100,
    });
    const core = band(o.coreHalf);
    const mid = band(o.midHalf);
    root.style.setProperty('--gm-core-left', `${core.left.toFixed(3)}%`);
    root.style.setProperty('--gm-core-width', `${core.width.toFixed(3)}%`);
    root.style.setProperty('--gm-mid-left', `${mid.left.toFixed(3)}%`);
    root.style.setProperty('--gm-mid-width', `${mid.width.toFixed(3)}%`);
  }

  /** 진행률로 등급 (부작용 없음) */
  function judge(progress: number): Omit<GaugeResult, 'durationMs'> {
    const p = Math.min(1, Math.max(0, progress));
    const distance = Math.abs(p - 0.5);
    const grade: GaugeGrade = distance <= o.coreHalf ? 'core' : distance <= o.midHalf ? 'mid' : 'outer';
    return { grade, level: grade === 'core' ? 3 : grade === 'mid' ? 2 : 1, score: o.scores[grade], progress: p, distance };
  }

  function showLabel(result: Omit<GaugeResult, 'durationMs'>): void {
    const src = o.labels[result.grade];
    const text = typeof src === 'function' ? src(result) : src;
    if (text == null || text === '') return;
    const el = make('div', `gm-label lv${result.level}`);
    el.textContent = String(text);
    track.appendChild(el);
    window.setTimeout(() => el.remove(), 1000);
  }

  function tick(now: number): void {
    if (!state || state.stopped) return;
    const period = o.halfTripMs * 2;
    const elapsed = (now - state.start) % period;
    // 삼각파 0 → 1 → 0 (등속 왕복)
    const progress = elapsed < o.halfTripMs ? elapsed / o.halfTripMs : 1 - (elapsed - o.halfTripMs) / o.halfTripMs;
    state.progress = progress;
    const trackW = track.clientWidth;
    const ballW = ball.clientWidth || 40;
    ball.style.left = `${progress * Math.max(0, trackW - ballW)}px`;
    rafId = window.requestAnimationFrame(tick);
  }

  function onInput(event: Event): void {
    if (!state || state.stopped) return;
    // 시작 직후(armDelayMs)의 입력은 무시 (던진 그 클릭이 판정으로 먹히지 않게)
    if (performance.now() < state.armedUntil) return;
    if (event instanceof KeyboardEvent && (event.repeat || o.ignoreKeys.includes(event.key))) return;
    const target = event.target as Element | null;
    if (o.ignoreSelector && target?.closest?.(o.ignoreSelector)) return;
    event.preventDefault();
    stop();
  }

  function addInput(): void {
    window.addEventListener('pointerdown', onInput, true);
    window.addEventListener('keydown', onInput, true);
  }

  function removeInput(): void {
    window.removeEventListener('pointerdown', onInput, true);
    window.removeEventListener('keydown', onInput, true);
  }

  function reset(): void {
    if (holdTimer) {
      window.clearTimeout(holdTimer);
      holdTimer = 0;
    }
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    removeInput();
    if (state) state.stopped = true;
    state = null;
    running = false;
    root.querySelectorAll('.gm-label, .gm-burst, .gm-lines').forEach((el) => el.remove());
    root.classList.remove('gm-shake');
    ball.style.left = '0px';
  }

  function start(): void {
    if (destroyed) throw new Error('[GaugeMinigame] destroy() 된 인스턴스는 다시 쓸 수 없습니다.');
    if (running) return;
    reset();
    root.hidden = false;
    running = true;
    layoutZones();
    const now = performance.now();
    state = { start: now, startedAt: now, progress: 0, stopped: false, armedUntil: now + o.armDelayMs };
    addInput();
    rafId = window.requestAnimationFrame(tick);
    o.onStart?.();
  }

  function stop(): GaugeResult | null {
    if (!state || state.stopped) return null;
    const result = judge(state.progress);
    state.stopped = true;
    // 멈춘 순간의 마커 자리를 이펙트 자리로
    const trackRect = track.getBoundingClientRect();
    const ballRect = ball.getBoundingClientRect();
    // 앱 전체가 --app-scale 로 확대·축소되므로 화면 px 을 트랙 안 CSS px 로 되돌린다
    const scale = trackRect.width / (track.offsetWidth || trackRect.width || 1);
    const fxX = (ballRect.left + ballRect.width / 2 - trackRect.left) / scale;
    const fxY = (ballRect.top + ballRect.height / 2 - trackRect.top) / scale;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    removeInput();
    showLabel(result);
    if (o.effects.burst && result.level >= 2) hitBurstAt(track, fxX, fxY, result.level === 3);
    if (result.level === 3) {
      if (o.effects.lines) critLinesIn(o.linesTarget || root);
      if (o.effects.shake) shakeElement(o.shakeTarget || root);
    }
    const payload: GaugeResult = { ...result, durationMs: Math.round(performance.now() - state.startedAt) };
    holdTimer = window.setTimeout(() => {
      holdTimer = 0;
      running = false;
      if (o.hideOnResult) root.hidden = true;
      o.onResult?.(payload);
    }, o.holdMs);
    return payload;
  }

  function cancel(): void {
    reset();
    root.hidden = true;
  }

  function destroy(): void {
    reset();
    window.removeEventListener('resize', layoutZones);
    ball.removeEventListener('load', layoutZones);
    destroyed = true;
    root.classList.remove('gm-root');
    root.textContent = '';
    root.hidden = false;
  }

  window.addEventListener('resize', layoutZones);
  ball.addEventListener('load', layoutZones);

  return {
    root,
    start,
    stop,
    cancel,
    reset,
    destroy,
    judge,
    layout: layoutZones,
    get running() {
      return running;
    },
    get progress() {
      return state ? state.progress : 0;
    },
  };
}
