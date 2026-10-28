// 스토리 입력 막기 · 강조 테두리 · 안내 배너 (2026-10-25, 자료/계획/튜토리얼2.txt).
// "시스템 메세지가 나올 때 의도한 버튼이 아닌 다른 버튼을 눌러 오류가 나지 않게" — 창(window) 캡처 단계에서
// 허용한 곳이 아닌 누름·클릭·휠·Esc 를 모두 끊는다. 부팅 때 가장 먼저 만들어, 다른 화면의 캡처 리스너보다 앞에서 받는다.
// 대사창·선택지·아이템 팝업(.story-*)과 그 안의 예/아니오 창은 언제나 누를 수 있다.
import { appScale, el } from '../dom';
import './storyGuard.css';

export interface GuardPolicy {
  /** 누를 수 있는 곳 (CSS 선택자). 비우면 모두 허용 */
  allow: string[];
  /** 막을 곳 (allow 보다 먼저 본다) */
  deny: string[];
}

/** 언제나 누를 수 있는 스토리 UI (.story-ui-always = 생성기 미리보기 막대 등) */
// 스토리 생성기(.story-editor)는 미리보기 중에도 막지 않는다 — 목록 스크롤·입력이 막히던 문제 (2026-10-26)
// 엔딩 크레딧(.story-credits)의 [건너뛰기]도 언제나 누를 수 있다 (2026-10-28)
const STORY_UI = '.story-dialog-overlay, .story-choice-overlay, .story-item-overlay, .story-credits, .story-ui-always, .story-editor';

const START_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick', 'contextmenu', 'auxclick'] as const;

/** 선택자 목록 중 하나라도 맞는지 (잘못된 선택자는 무시) */
function matchesAny(target: Element, selectors: readonly string[]): boolean {
  for (const selector of selectors) {
    if (!selector) continue;
    try {
      if (target.closest(selector)) return true;
    } catch {
      // 생성기에서 잘못 적은 선택자
    }
  }
  return false;
}

/** 화면에 보이는 첫 요소 */
export function visibleElement(selector: string): HTMLElement | null {
  let nodes: HTMLElement[] = [];
  try {
    nodes = [...document.querySelectorAll<HTMLElement>(selector)];
  } catch {
    return null;
  }
  for (const node of nodes) {
    if (!node.isConnected) continue;
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    const style = getComputedStyle(node);
    if (style.visibility === 'hidden' || style.display === 'none') continue;
    return node;
  }
  return null;
}

/** 창 좌표 사각형 → 게임 화면(1280×720 body) 좌표 */
export function toLogicalRect(rect: DOMRect): { left: number; top: number; width: number; height: number } {
  const body = document.body.getBoundingClientRect();
  const scale = appScale() || 1;
  return {
    left: (rect.left - body.left) / scale,
    top: (rect.top - body.top) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  };
}

/** 요소가 게임 화면(1280×720) 안에 들어와 있는지 (margin 만큼 안쪽) */
export function inGameView(node: HTMLElement, margin = 40): boolean {
  const rect = toLogicalRect(node.getBoundingClientRect());
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return cx >= margin && cx <= 1280 - margin && cy >= margin && cy <= 720 - margin;
}

export class StoryGuard {
  private policy: GuardPolicy | null = null;
  /** 가이드 대상이 눌렸을 때 */
  private onTargetClick: (() => void) | null = null;
  private targetSelector = '';
  private readonly ring = el('div', 'story-spot');
  private readonly hint = el('div', 'story-guide-hint');
  private readonly hintText = el('p', 'story-guide-text');
  private raf = 0;
  private spotlight = false;

  constructor() {
    for (const type of START_EVENTS) window.addEventListener(type, this.onStart, { capture: true, passive: false });
    window.addEventListener('wheel', this.onWheel, { capture: true, passive: false });
    window.addEventListener('keydown', this.onKey, true);
    this.ring.hidden = true;
    this.hint.hidden = true;
    this.hint.append(el('span', 'story-guide-mark', '!'), this.hintText);
  }

  /** 막기 시작 (null 이면 풀기) */
  setPolicy(policy: GuardPolicy | null): void {
    this.policy = policy;
  }

  get active(): boolean {
    return this.policy !== null;
  }

  /** 지금 이 요소를 누를 수 있는지 */
  allows(target: EventTarget | null): boolean {
    const policy = this.policy;
    if (!policy) return true;
    if (!(target instanceof Element)) return false;
    if (target.closest(STORY_UI)) return true;
    if (policy.deny.length && matchesAny(target, policy.deny)) return false;
    if (this.targetSelector && matchesAny(target, [this.targetSelector])) return true;
    if (policy.allow.length === 0) return true;
    return matchesAny(target, policy.allow);
  }

  private onStart = (event: Event): void => {
    if (!this.policy) return;
    if (this.allows(event.target)) {
      if (event.type === 'click' && this.onTargetClick && event.target instanceof Element && matchesAny(event.target, [this.targetSelector])) {
        const done = this.onTargetClick;
        // 클릭이 원래 화면에 다 전달된 뒤 다음 단계로 넘어간다
        window.setTimeout(done, 0);
      }
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };

  private onWheel = (event: WheelEvent): void => {
    if (!this.policy || this.allows(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };

  private onKey = (event: KeyboardEvent): void => {
    if (!this.policy) return;
    // 모든 곳을 허용한 단계(배틀 자유 진행 등)는 키도 막지 않는다 — 숫자키 교체·대체 투입이 되게 (2026-10-26)
    if (this.policy.allow.length === 0 && this.policy.deny.length === 0) return;
    // 대사창이 떠 있으면 대사창이 Enter·Space 를 처리한다
    if (document.querySelector('.story-dialog-overlay:not([hidden])')) return;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
    if (target instanceof Element && target.closest('.story-editor')) return;
    // 창을 닫거나 화면을 바꾸는 키(Esc·숫자·R)는 스토리가 고른 곳이 아니면 막는다
    if (event.code === 'Escape' || /^Digit[0-9]$/.test(event.code) || event.code === 'KeyR' || event.code === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
  };

  // ---- 가이드 대상 · 강조 · 안내 ----

  /**
   * 가이드 대상 (이 선택자는 policy 와 상관없이 누를 수 있고, 누르면 onClick).
   * dim 이면 대상 밖을 어둡게 한다 — 대상 말고도 눌러야 할 곳(allow)이 있으면 어둡게 하지 않는다.
   */
  setTarget(selector: string, onClick: (() => void) | null, spotlight = true, dim = true): void {
    this.targetSelector = selector;
    this.onTargetClick = onClick;
    this.spotlight = spotlight && Boolean(selector);
    this.ring.classList.toggle('is-no-dim', !dim);
    if (this.spotlight) this.startTracking();
    else this.stopTracking();
  }

  clearTarget(): void {
    this.targetSelector = '';
    this.onTargetClick = null;
    this.spotlight = false;
    this.stopTracking();
  }

  /** 아래(또는 대상과 겹치면 위) 안내 배너 */
  showHint(text: string): void {
    this.hintText.textContent = text;
    this.hint.hidden = !text;
    if (!this.hint.isConnected) document.body.append(this.hint);
    this.placeHint();
  }

  hideHint(): void {
    this.hint.hidden = true;
  }

  private startTracking(): void {
    if (!this.ring.isConnected) document.body.append(this.ring);
    if (this.raf) return;
    const tick = (): void => {
      this.raf = requestAnimationFrame(tick);
      this.placeRing();
      this.placeHint();
    };
    this.raf = requestAnimationFrame(tick);
  }

  private stopTracking(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ring.hidden = true;
  }

  private placeRing(): void {
    const node = this.targetSelector ? visibleElement(this.targetSelector) : null;
    // 대사창·선택지가 떠 있는 동안은 강조를 숨긴다
    const covered = Boolean(document.querySelector('.story-dialog-overlay:not([hidden]), .story-choice-overlay, .story-item-overlay'));
    if (!node || covered || !this.spotlight) {
      this.ring.hidden = true;
      return;
    }
    const rect = toLogicalRect(node.getBoundingClientRect());
    const pad = 6;
    this.ring.hidden = false;
    this.ring.style.left = `${rect.left - pad}px`;
    this.ring.style.top = `${rect.top - pad}px`;
    this.ring.style.width = `${rect.width + pad * 2}px`;
    this.ring.style.height = `${rect.height + pad * 2}px`;
  }

  private placeHint(): void {
    if (this.hint.hidden) return;
    const covered = Boolean(document.querySelector('.story-dialog-overlay:not([hidden]), .story-choice-overlay, .story-item-overlay'));
    this.hint.classList.toggle('is-covered', covered);
    const node = this.targetSelector ? visibleElement(this.targetSelector) : null;
    // 대상이 없는 안내(자유 행동·조건 기다리기)는 아래 메뉴·사파리 도구를 가리지 않게 위에 둔다
    let top = !this.targetSelector;
    if (node) {
      const rect = toLogicalRect(node.getBoundingClientRect());
      // 배너 자리(아래 가운데 y 520~640)와 겹치면 위로 올린다
      top = rect.top + rect.height > 500 && rect.left < 960 && rect.left + rect.width > 320;
    }
    this.hint.classList.toggle('is-top', top);
  }

  /** 스토리가 끝나면 모두 걷는다 */
  reset(): void {
    this.policy = null;
    this.clearTarget();
    this.hideHint();
    this.ring.remove();
    this.hint.remove();
  }
}

/** 게임 전체에서 하나만 쓴다 (main.ts 가 부팅 때 가장 먼저 만든다) */
let shared: StoryGuard | null = null;
export function storyGuard(): StoryGuard {
  shared ??= new StoryGuard();
  return shared;
}
