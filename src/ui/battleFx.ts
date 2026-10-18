// =========================================================
// 배틀 연출(fx): 기술 이름표 · 떠오르는 글자 · 데미지 숫자 · 기절 임팩트.
//
// 자료/patch code/HP bar patch 의 pokemon-hud-kit(fx.js + FX_GUIDE.md)을 TypeScript 로 옮긴 것이라
// 문구·도형·등장 모션·쌓이는 순서는 킷 그대로다. 다른 점은 둘뿐이다.
//
//  1) 좌표: 킷은 무대(1280×720)의 절대 좌표를 받지만, 이 게임은 필드 칸(#field) 안에서 카메라가
//     월드를 비추므로, 카메라를 되짚어 화면(필드 칸)의 CSS px 자리를 구해 얹는다 (_screen 참고).
//     크기(무대 높이 720 기준 px)는 인덱스의 --u 를 곱해 쓰므로 킷과 같다.
//  2) 기절 임팩트(암전 + 집중선 + 스프라이트 실루엣): 이 게임은 배경·스프라이트가 한 캔버스에
//     그려지므로 별도 캔버스를 얹는 대신, 이 클래스가 임팩트 프레임(frame())만 만들어 두고
//     renderer 가 같은 캔버스에 이어서 그린다 (render/fxImpact.ts).
//
// 좌표 규칙: at = { id, x, y }
//   id : 같은 포켓몬이면 같은 값 (팝업 쌓기 기준). 이 게임은 'L'/'R' 두 자리뿐이다.
//   x  : 몸 가로 중앙 (월드 좌표)
//   y  : 머리 꼭대기 (글자는 이 점 위로 쌓인다)
// =========================================================
import type { Camera } from '../render/camera';
import { rollWedges, type FxImpactFrame, type FxWorldFrame } from '../render/fxImpact';

/**
 * 캔버스에 얹을 연출 프레임 (임팩트·흔들림). renderer 도 그대로 받아 쓰므로 render 계층에서
 * 정의하고, 이 클래스의 공개 API 로 그대로 내보낸다.
 */
export type { FxWorldFrame } from '../render/fxImpact';

/** 연출을 붙일 자리. 기술 이름표가 HUD 아래 좌/우에 붙으므로 이 이름을 쓴다 */
export type FxSide = 'left' | 'right';

/** 팝업을 쌓을 기준 (포켓몬 한 마리) */
export interface FxTarget {
  id: string;
  x: number;
  y: number;
}

/** 필드 칸의 CSS px 자리로 옮긴 뒤의 자리 (내부 계산용). 밖에서는 월드 좌표(FxTarget)만 쓴다 */
interface FxAt {
  id: string;
  x: number;
  y: number;
}

/** 등장 모션 (킷 fx.js 의 ENTER) */
export type FxEnter = 'slam' | 'cast' | 'soft' | 'slide' | 'rise' | 'sink';
/** 글자를 얹을 층. top 은 임팩트 암전 위(기절·메가진화 큰 글씨) */
export type FxLayer = 'world' | 'top';

/** 떠오르는 글자 한 줄의 모양 */
export interface FxTextStyle {
  size?: number;
  fill?: string;
  stroke?: string;
  outline?: string;
  enter?: FxEnter;
  life?: number;
  layer?: FxLayer;
  yOffset?: number;
}

/** 효과 문구 (킷 fx.js 의 MSG) */
export type FxMessage = 'crit' | 'super' | 'notvery' | 'immune' | 'miss' | 'ohko';
/** 상태이상 키 (킷 fx.js 의 STATUS). 이 게임의 혼란('confusion')은 'cnf' 로 넘긴다 */
export type FxStatusKey = 'par' | 'brn' | 'psn' | 'tox' | 'slp' | 'frz' | 'cnf' | 'flinch';

/** 한 번 맞았을 때 한꺼번에 처리할 것들 (킷 fx.js 의 hit) */
export interface FxHitInfo {
  damage?: number;
  crit?: boolean;
  /** 0 | 0.25 | 0.5 | 1 | 2 | 4 */
  effectiveness?: number;
  ko?: boolean;
  /** 기절했을 때 띄울 이름 */
  name?: string;
}

export interface FxOptions {
  assetBase?: string;
  /** 한 화면에 담기는 월드 크기 (config 의 VIEW_W·VIEW_H). 좌표를 옮길 때 쓴다 */
  view: { width: number; height: number };
  /** 지금 카메라. 없으면 월드 전체가 한 화면에 들어온 줄 알고 그린다 */
  camera: () => Camera | null;
  /** 히트스톱: 임팩트·급소 때 판정을 잠깐 멈춘다 (킷은 게임 루프를 멈추라고 권한다) */
  onHitstop?: (ms: number) => void;
}

/** 기술 타입별 색 (킷 fx.js 그대로) */
const TYPE_COLORS: Record<string, string> = {
  normal: '#a8a77a',
  fire: '#ee8130',
  water: '#6390f0',
  grass: '#5fbd48',
  electric: '#e3b322',
  ice: '#58bab4',
  fighting: '#c22e28',
  poison: '#a33ea1',
  ground: '#d2a548',
  flying: '#9b84ee',
  psychic: '#f95587',
  bug: '#98ad18',
  rock: '#b29e3a',
  ghost: '#735797',
  dragon: '#6f35fc',
  dark: '#705746',
  steel: '#8f9bb3',
  fairy: '#de7fb4',
};

/** 상태이상 문구 (킷 fx.js 그대로) */
const STATUS: Record<FxStatusKey, { text: string; fill: string }> = {
  par: { text: '마비되었다', fill: '#ffd84a' },
  brn: { text: '화상을 입었다', fill: '#ff8a3d' },
  psn: { text: '독에 걸렸다', fill: '#d77be0' },
  tox: { text: '맹독에 걸렸다', fill: '#b25bd6' },
  slp: { text: '잠들어 버렸다', fill: '#b9c6e4' },
  frz: { text: '얼어붙었다', fill: '#9ef0f0' },
  cnf: { text: '혼란에 빠졌다', fill: '#ff8ab8' },
  flinch: { text: '풀죽었다', fill: '#e6dcc0' },
};

/** 효과 문구 (킷 fx.js 그대로) */
const MSG: Record<FxMessage, { text: string; size: number; fill: string; enter: FxEnter; life: number }> = {
  crit: { text: '급소에 맞았다', size: 34, fill: '#ffb03b', enter: 'slam', life: 1300 },
  super: { text: '효과가 굉장했다', size: 32, fill: '#ffe14d', enter: 'slam', life: 1300 },
  notvery: { text: '효과가 별로인 듯하다', size: 24, fill: '#cdd5e3', enter: 'soft', life: 1100 },
  immune: { text: '효과가 없는 듯하다', size: 26, fill: '#aab3c4', enter: 'soft', life: 1200 },
  miss: { text: '빗나갔다', size: 28, fill: '#ffffff', enter: 'slide', life: 900 },
  ohko: { text: '일격필살', size: 46, fill: '#ff4b3e', enter: 'slam', life: 1500 },
};

const OUTLINE = '#161a26';
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** 무대 높이 기준 px 을 인덱스의 크기 단위(--u)로 바꾼다 */
const len = (px: number) => `calc(${px} * var(--u))`;

/** 마지막 글자에 받침이 있는지 (한국어 조사) */
function hasBatchim(word: string): boolean {
  const ch = String(word).trim().slice(-1);
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return '013678'.includes(ch); // 영 일 삼 육 칠 팔
  if (/[lmnLMN]/.test(ch)) return true;
  return false;
}

/** 받침에 맞는 조사를 붙인다. @param pair '은는' | '이가' | '을를' | '과와' */
export function josa(word: string, pair: '은는' | '이가' | '을를' | '과와'): string {
  return word + (hasBatchim(word) ? pair[0] : pair[1]);
}

/** 등장 모션 (킷 fx.js 그대로). text = 글자 자체의 등장, wrap = 팝업 전체의 수명 */
interface FxEnterPreset {
  ms: number;
  ease: string;
  text: Keyframe[];
  wrap: (life: number) => Keyframe[];
}

/** 살짝 떠오르며 사라진다 (기본 퇴장). 수명은 부르는 쪽이 정한다 (킷과 같다) */
const hold = (rise: number, fadeAt = 0.78): Keyframe[] => [
  { transform: 'translateY(0)', opacity: 1 },
  { transform: `translateY(${-rise * 0.4}px)`, opacity: 1, offset: fadeAt },
  { transform: `translateY(${-rise}px)`, opacity: 0 },
];

const ENTER: Record<FxEnter, FxEnterPreset> = {
  // 쾅 박히는 등장: 크게 → 작게 튕김 (급소, 효과 굉장, 기절, 특성)
  slam: {
    ms: 260,
    ease: 'cubic-bezier(.2,.9,.3,1)',
    text: [
      { scale: '2.2 2.2', opacity: 0 },
      { scale: '0.88 0.88', opacity: 1, offset: 0.55 },
      { scale: '1.06 1.06', opacity: 1, offset: 0.8 },
      { scale: '1 1', opacity: 1 },
    ],
    wrap: () => hold(18),
  },
  // 기술 발동: 가로로 늘어났다 튕기며 등장
  cast: {
    ms: 220,
    ease: 'cubic-bezier(.2,.9,.3,1.3)',
    text: [
      { scale: '1.8 0.3', opacity: 0 },
      { scale: '0.92 1.15', opacity: 1, offset: 0.6 },
      { scale: '1 1', opacity: 1 },
    ],
    wrap: () => [
      { transform: 'translateY(10px)', opacity: 1 },
      { transform: 'translateY(0)', opacity: 1, offset: 0.2 },
      { transform: 'translateY(-6px)', opacity: 1, offset: 0.8 },
      { transform: 'translateY(-26px)', opacity: 0 },
    ],
  },
  // 부드럽게: 상태이상, 효과 별로/없음
  soft: {
    ms: 200,
    ease: 'cubic-bezier(.3,.8,.4,1)',
    text: [
      { scale: '0.6 0.6', opacity: 0 },
      { scale: '1 1', opacity: 1 },
    ],
    wrap: () => hold(14),
  },
  // 빗나감: 옆으로 미끄러지며 사라짐
  slide: {
    ms: 160,
    ease: 'ease-out',
    text: [
      { scale: '1.3 1.3', opacity: 0 },
      { scale: '1 1', opacity: 1 },
    ],
    wrap: () => [
      { transform: 'translateX(-24px)', opacity: 0 },
      { transform: 'translateX(0)', opacity: 1, offset: 0.15 },
      { transform: 'translateX(6px)', opacity: 1, offset: 0.75 },
      { transform: 'translateX(40px)', opacity: 0 },
    ],
  },
  // 능력치 상승/하락
  rise: {
    ms: 200,
    ease: 'ease-out',
    text: [
      { scale: '0.7 0.7', opacity: 0 },
      { scale: '1 1', opacity: 1 },
    ],
    wrap: () => hold(30),
  },
  sink: {
    ms: 200,
    ease: 'ease-out',
    text: [
      { scale: '0.7 0.7', opacity: 0 },
      { scale: '1 1', opacity: 1 },
    ],
    wrap: () => [
      { transform: 'translateY(-10px)', opacity: 1 },
      { transform: 'translateY(0)', opacity: 1, offset: 0.78 },
      { transform: 'translateY(14px)', opacity: 0 },
    ],
  },
};

/** 대상별로 쌓이는 팝업 (킷 fx.js 의 stacks) */
interface FxStack {
  /** 지금까지 쌓인 높이 */
  h: number;
  /** 살아 있는 팝업 수 */
  n: number;
  /** clear() 로 비운 뒤의 세대. 늦게 도착한 팝업이 쌓임을 되돌리지 않게 한다 */
  gen: number;
  els: Set<HTMLElement>;
}

export class BattleFX {
  private readonly field: HTMLElement;
  private readonly assetBase: string;
  private readonly view: { width: number; height: number };
  private readonly camera: () => Camera | null;
  private readonly onHitstop: ((ms: number) => void) | null;
  private readonly layers: Record<FxLayer | 'labels', HTMLElement>;
  private readonly labels: Record<FxSide, HTMLElement | null> = { left: null, right: null };
  private readonly stacks = new Map<string, FxStack>();
  /** 지금 그리고 있는 임팩트 프레임 (renderer 가 frame() 으로 가져간다) */
  private impactFrame: FxImpactFrame | null = null;
  /** 화면 흔들림: 시작 시각·길이와 미리 뽑아 둔 오프셋 (킷은 WAAPI 의 steps 로 같은 것을 한다) */
  private shakeStart = 0;
  private shakeMs = 0;
  private shakeSteps: { x: number; y: number }[] = [];

  /**
   * @param field 필드 칸(#field). 이 안에 연출 레이어를 만들고 자리도 이 칸의 CSS px 로 잰다
   */
  constructor(field: HTMLElement, opt: FxOptions) {
    this.field = field;
    this.assetBase = opt.assetBase ?? 'assets/hud/1x/';
    this.view = opt.view;
    this.camera = opt.camera;
    this.onHitstop = opt.onHitstop ?? null;
    const make = (name: string) => {
      const el = document.createElement('div');
      el.className = `fx-${name}`;
      field.appendChild(el);
      return el;
    };
    this.layers = { world: make('world'), top: make('top'), labels: make('labels') };
  }

  /** renderer 가 이번 프레임에 그릴 연출 (임팩트 프레임과 화면 흔들림) */
  frame(): FxWorldFrame {
    return { impact: this.impactFrame, shake: this._shakeNow() };
  }

  /**
   * 배틀이 새로 시작할 때 부른다: 기술 이름표를 내리고 남아 있는 글자·임팩트·흔들림을 지운다
   * (지난 배틀의 글자가 새 배틀 위에 남지 않게).
   */
  reset(): void {
    this.moveEnd('left');
    this.moveEnd('right');
    for (const id of [...this.stacks.keys()]) this.clear(id);
    this.impactFrame = null;
    this.shakeMs = 0;
  }

  // =====================================================
  // 1) HUD 아래 기술 이름표 (킷 그대로 둔 것 — 이 게임은 쓰지 않는다)
  //
  // 이 게임의 기술명은 아래 2) 의 moveCast 로, 기술이 발동하는 순간 포켓몬 머리 위에 글자 + 팝업으로
  // 뜬다 (시전 준비 중에는 뜨지 않는다). 이름표는 킷과 대조할 때 쓰도록 남겨 둔다.
  // =====================================================

  /**
   * 기술 이름표를 띄운다. 같은 쪽에 이미 떠 있으면 먼저 내린다.
   * @param move 기술 데이터 (이름·타입). 타입에 맞는 이름표 그림을 쓴다
   * @param duration 0 보다 크면 그 시간 뒤에 스스로 내린다 (판정이 끝날 때 moveEnd 를 부르는 화면에서 쓴다)
   */
  moveStart(side: FxSide, move: { name: string; type: string }, { duration = 0 } = {}): void {
    const prev = this.labels[side];
    if (prev) this._labelOut(prev, 90);

    const el = document.createElement('div');
    el.className = `fx-move-label ${side}`;
    // 타입별 이름표 그림. 킷은 1280×720 좌표 그대로 썼으므로 자리도 글자 크기도 CSS 가 맞춘다.
    el.style.setProperty('--label-img', `url("${this.assetBase}move_label_${move.type || 'normal'}.png")`);
    const span = document.createElement('span');
    span.textContent = move.name;
    el.appendChild(span);
    this.layers.labels.appendChild(el);
    this.labels[side] = el;

    el.animate(
      [
        { scale: '0.2 0.6', opacity: 0 },
        { scale: '1.12 1.12', opacity: 1, offset: 0.6 },
        { scale: '1 1', opacity: 1 },
      ],
      {
        duration: prev ? 160 : 200,
        easing: 'cubic-bezier(.2,.9,.3,1.2)',
        delay: prev ? 60 : 0,
        fill: 'backwards',
      },
    );

    if (duration > 0) {
      const timer = window.setTimeout(() => this.moveEnd(side), duration);
      el.dataset.timer = String(timer);
    }
  }

  /** 기술 이름표를 내린다 (기술이 끝났을 때) */
  moveEnd(side: FxSide): void {
    const el = this.labels[side];
    if (!el) return;
    this.labels[side] = null;
    this._labelOut(el, 180);
  }

  /** 이름표를 접으며 사라지게 한다 */
  private _labelOut(el: HTMLElement, ms: number): void {
    if (el.dataset.timer) window.clearTimeout(Number(el.dataset.timer));
    el.animate(
      [
        { scale: '1 1', opacity: 1 },
        { scale: '0.45 0.45', opacity: 0 },
      ],
      { duration: ms, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' },
    ).finished.then(
      () => el.remove(),
      () => el.remove(),
    );
  }

  // =====================================================
  // 2) 기술 발동: 머리 위에 기술명 (킷의 moveCast)
  // =====================================================

  moveCast(target: FxTarget, move: { name: string; type: string }): Promise<void> {
    return this._moveCast(this._screen(target), move);
  }

  private _moveCast(at: FxAt, move: { name: string; type: string }): Promise<void> {
    const c = TYPE_COLORS[move.type] ?? '#ffffff';
    this._ring(at, c, 0.9);
    return this._pop(at, move.name, {
      size: 40,
      fill: '#ffffff',
      stroke: c,
      outline: OUTLINE,
      enter: 'cast',
      life: 950,
      layer: 'world',
    });
  }

  // =====================================================
  // 3) 한 대 맞았을 때 한꺼번에 (킷의 hit)
  //    차례: 히트스톱 → 숫자 → 급소 → 효과 → (기절)
  // =====================================================

  hit(target: FxTarget, info: FxHitInfo = {}): Promise<void> {
    return this._hit(this._screen(target), info);
  }

  private async _hit(
    at: FxAt,
    { damage = 0, crit = false, effectiveness = 1, ko = false, name = '' }: FxHitInfo,
  ): Promise<void> {
    if (effectiveness === 0) {
      this._message(at, 'immune');
      return;
    }
    const sup = effectiveness > 1;
    const weak = effectiveness < 1;
    // 급소는 임팩트(히트스톱 포함)를 먼저 준다. 기절은 아래에서 따로 크게 한 번 더 터뜨린다.
    if (crit && !ko) await this._impact(at, { duration: 260 });
    const stop = crit && ko ? 90 : sup ? 60 : 0;
    if (stop) this._hitstop(stop);
    this.shake(crit ? 8 : sup ? 6 : 3, crit || sup ? 260 : 140);

    this._damage(at, damage, { crit, effectiveness });
    if (crit) {
      await wait(140);
      this._message(at, 'crit');
    }
    if (sup || weak) {
      await wait(140);
      this._message(at, sup ? 'super' : 'notvery');
    }
    if (ko) {
      await wait(260);
      await this._faint(at, name);
    }
  }

  // ---------- 데미지 숫자 / 회복 숫자 ----------

  damage(target: FxTarget, amount: number, { crit = false, effectiveness = 1 } = {}): void {
    this._damage(this._screen(target), amount, { crit, effectiveness });
  }

  /** 데미지 숫자. 급소는 크게, 효과가 별로면 작게 (킷과 같다) */
  private _damage(at: FxAt, amount: number, { crit = false, effectiveness = 1 } = {}): void {
    const el = document.createElement('div');
    el.className = 'fx-num' + (crit ? ' big' : effectiveness < 1 ? ' small' : '');
    el.style.setProperty('--fill', crit ? '#ffb03b' : effectiveness > 1 ? '#ffe14d' : effectiveness < 1 ? '#d5dbe6' : '#fff1c4');
    el.textContent = String(Math.round(amount));
    this._place(at, el, { h: (crit ? 48 : effectiveness < 1 ? 24 : 36) + 34, life: 1300 });
  }

  heal(target: FxTarget, amount: number): void {
    const at = this._screen(target);
    const el = document.createElement('div');
    el.className = 'fx-num';
    el.style.setProperty('--fill', '#7dff8a');
    el.textContent = '+' + Math.round(amount);
    this._place(at, el, { h: 36 + 34, life: 1300 });
  }

  // ---------- 효과 / 급소 / 빗나감 문구 ----------

  message(target: FxTarget, kind: FxMessage): void {
    this._message(this._screen(target), kind);
  }

  private _message(at: FxAt, kind: FxMessage): void {
    const m = MSG[kind];
    if (kind === 'ohko') this.shake(12, 300);
    this._pop(at, m.text, { ...m });
  }

  // ---------- 특성 발동 (킷의 ability) ----------

  ability(target: FxTarget, abilityName: string): void {
    const at = this._screen(target);
    this._ring(at, '#ffd23f', 0.7);
    this._pop(at, abilityName, { size: 30, fill: '#ffd23f', enter: 'slam', life: 1300 });
  }

  // ---------- 상태이상 (킷의 status) ----------

  status(target: FxTarget, key: FxStatusKey): void {
    const s = STATUS[key];
    this._pop(this._screen(target), s.text, { size: 28, fill: s.fill, enter: 'soft', life: 1300 });
  }

  // ---------- 능력치 변화: stages = +1 ~ +3 / -1 ~ -3 ----------

  /**
   * @param stages 오른/내린 단계
   * @param name 능력치 이름 (게임의 STAGE_LABELS). 킷은 자기 표를 썼지만 이 게임은 게임 쪽 이름을 쓴다
   * @param maxed 이미 한계라 더 오르지 않는 경우
   */
  stat(target: FxTarget, stages: number, { name, maxed = false }: { name: string; maxed?: boolean }): void {
    const at = this._screen(target);
    const up = stages > 0;
    const n = Math.abs(stages);
    const text = maxed
      ? `${josa(name, '은는')} ${up ? '더이상 올라가지' : '더이상 내려가지'} 않는다`
      : josa(name, '이가') + ' ' + (n >= 3 ? '매우 크게 ' : n === 2 ? '크게 ' : '') + (up ? '올랐다' : '떨어졌다');
    if (!maxed) this._arrows(at, up, n);
    this._pop(at, text, { size: 26, fill: up ? '#ff8a5c' : '#6fb0ff', enter: up ? 'rise' : 'sink', life: 1300 });
  }

  // ---------- 자유 문구 (킷의 say) ----------

  say(target: FxTarget, text: string, style: FxTextStyle = {}): Promise<void> {
    return this._pop(this._screen(target), text, { size: 28, fill: '#ffffff', enter: 'soft', life: 1200, ...style });
  }

  // =====================================================
  // 4) 기절: 임팩트(암전 + 집중선) → 머리 위 글자 (킷의 faint)
  // =====================================================

  faint(target: FxTarget, name: string, { impact = true } = {}): Promise<void> {
    return this._faint(this._screen(target), name, { impact });
  }

  private async _faint(at: FxAt, name: string, { impact = true } = {}): Promise<void> {
    if (impact) await this._impact(at, { duration: 420 });
    this.clear(at.id); // 임팩트 뒤에는 기절 문구만 깨끗하게 남긴다
    this.shake(10, 320);
    const text = josa(name || '포켓몬', '은는') + ' 쓰러졌다';
    await this._pop(at, text, { size: 48, fill: '#ffd23f', enter: 'slam', life: 1800, layer: 'top' });
  }

  // =====================================================
  // 5) 임팩트·흔들림·정리
  // =====================================================

  /** 대상 위에 떠 있는 글자를 빠르게 지우고 쌓임을 초기화한다 (기절·교체 시) */
  clear(id: string): void {
    const s = this.stacks.get(id);
    if (!s) return;
    for (const el of s.els) {
      el.getAnimations().forEach((a) => a.pause());
      el.animate(
        [{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }],
        { duration: 120, fill: 'forwards' },
      ).finished.then(() => el.remove());
    }
    s.els = new Set();
    s.h = 0;
    s.n = 0;
    s.gen++;
  }

  /**
   * 화면을 흔든다. 킷은 무대 요소를 WAAPI 의 steps 로 흔들었지만, 이 게임은 월드를 캔버스에 그리므로
   * 오프셋만 뽑아 두고 renderer 가 월드 변환에 얹는다 (HUD·글자는 흔들지 않는다).
   * @param px 흔드는 폭 (무대 높이 720 기준 px)
   */
  shake(px = 6, ms = 220): void {
    if (px <= 0) return;
    const steps = Math.max(3, Math.round(ms / 35));
    const offsets: { x: number; y: number }[] = [];
    for (let i = 0; i < steps; i++) {
      const k = 1 - i / steps;
      offsets.push({
        x: Math.round((Math.random() * 2 - 1) * px * k),
        y: Math.round((Math.random() * 2 - 1) * px * k * 0.6),
      });
    }
    offsets.push({ x: 0, y: 0 });
    this.shakeSteps = offsets;
    this.shakeMs = ms;
    this.shakeStart = performance.now();
  }

  /**
   * 기절·급소 임팩트 (킷 fx.js 의 impact).
   * 킷은 무대 위에 별도 캔버스를 얹어 어둡게 덮고 집중선을 그렸지만, 여기서는 프레임만 만들어
   * renderer 가 월드를 그린 뒤 같은 캔버스에 이어서 그린다. 히트스톱도 이 안에서 건다.
   */
  impact(target: FxTarget, opt: { duration?: number; dark?: boolean } = {}): Promise<void> {
    return this._impact(this._screen(target), opt);
  }

  private async _impact(at: FxAt, { duration = 420, dark = true } = {}): Promise<void> {
    // 임팩트 그림은 캔버스에 그려지므로 좌표도 캔버스 px 로 바꿔 둔다 (킷은 무대 px 그대로 썼다).
    const x = at.x / this._fieldPerCanvas();
    const y = at.y / this._fieldPerCanvas();
    this._hitstop(duration);
    const set = (mode: FxImpactFrame['mode'], lines: FxImpactFrame['lines'], alpha: number) => {
      this.impactFrame = { mode, dark, x, y, alpha, lines };
    };
    set('flash', [], 1);

    const t0 = performance.now();
    let lastDraw = -999;
    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        const t = now - t0;
        if (t >= duration) return resolve();
        if (t < 50) set('flash', [], 1);
        else if (t - lastDraw >= 50) {
          // 20fps 로 집중선을 갈아 끼워 지글거리는 만화 느낌을 낸다
          lastDraw = t;
          set('lines', rollWedges(), 1);
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

    // 짧게 페이드아웃 (킷은 캔버스 자체의 opacity 를 내렸다)
    const fade = 120;
    const fadeStart = performance.now();
    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        const p = Math.min(1, (now - fadeStart) / fade);
        if (this.impactFrame) set('fade', this.impactFrame.lines, 1 - p);
        if (p >= 1) return resolve();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    this.impactFrame = null;
  }

  // =====================================================
  // 내부
  // =====================================================

  private _hitstop(ms: number): void {
    this.onHitstop?.(ms);
  }

  /**
   * 월드 좌표를 필드 칸의 CSS px 자리로 옮긴다 (킷의 '무대 좌표'에 해당하는 값).
   * 카메라가 없으면(지도 미리보기처럼 월드 전체가 한 화면인 경우) 칸에 꽉 찬 것으로 본다.
   */
  private _screen(target: FxTarget): FxAt {
    const k = this._fieldPerCanvas();
    const camera = this.camera();
    if (!camera) return { id: target.id, x: target.x * k, y: target.y * k };
    return {
      id: target.id,
      x: ((target.x - camera.x) * camera.zoom + this.view.width / 2) * k,
      y: ((target.y - camera.y) * camera.zoom + this.view.height / 2) * k,
    };
  }

  /** 캔버스 1px 이 필드 칸에서 몇 CSS px 인지 (캔버스를 칸에 맞춰 늘리는 배율) */
  private _fieldPerCanvas(): number {
    const w = this.field.clientWidth;
    return w > 0 ? w / this.view.width : 1;
  }

  /** 이번 프레임의 흔들림 오프셋 (캔버스 px). 킷이 WAAPI 의 steps 로 내던 값과 같다 */
  private _shakeNow(): { x: number; y: number } | null {
    if (this.shakeMs <= 0) return null;
    const elapsed = performance.now() - this.shakeStart;
    if (elapsed >= this.shakeMs) {
      this.shakeMs = 0;
      return null;
    }
    const last = this.shakeSteps.length - 1;
    const off = this.shakeSteps[Math.min(last, Math.floor((elapsed / this.shakeMs) * last))];
    const k = this._fieldPerCanvas();
    return { x: off.x / k, y: off.y / k };
  }

  /** 대상별 팝업 쌓기: 새 팝업은 기존 것 위로 쌓인다 (숫자 → 효과 → 기절 차례) */
  private _slot(id: string, h: number, el: HTMLElement): { y: number; release: () => void } {
    const existing = this.stacks.get(id);
    const s: FxStack = existing ?? { h: 0, n: 0, gen: 0, els: new Set<HTMLElement>() };
    if (!existing) this.stacks.set(id, s);
    const y = s.h;
    const gen = s.gen;
    s.h += h;
    s.n++;
    s.els.add(el);
    let done = false;
    const release = () => {
      if (done) return;
      done = true;
      el.remove();
      s.els.delete(el);
      if (s.gen !== gen) return;
      s.n--;
      if (s.n <= 0) {
        s.h = 0;
        s.n = 0;
      }
    };
    return { y, release };
  }

  /** 픽셀 숫자 배치 (쌓임 맨 아래부터) */
  private _place(at: FxAt, el: HTMLElement, { h, life }: { h: number; life: number }): Promise<void> {
    const { y: yOff, release } = this._slot(at.id, h, el);
    el.style.left = `${at.x}px`;
    el.style.top = `${at.y - yOff}px`;
    this.layers.world.appendChild(el);
    const drift = (Math.random() * 2 - 1) * 10;
    const anim = el.animate(
      [
        { transform: 'translate(0, 6px) scale(0.5)', opacity: 0 },
        { transform: `translate(${drift * 0.3}px, -14px) scale(1.3)`, opacity: 1, offset: 0.08 },
        { transform: `translate(${drift * 0.5}px, -10px) scale(1)`, opacity: 1, offset: 0.16 },
        { transform: `translate(${drift}px, -22px) scale(1)`, opacity: 1, offset: 0.8 },
        { transform: `translate(${drift}px, -30px) scale(1)`, opacity: 0 },
      ],
      { duration: life, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' },
    );
    return anim.finished.then(release, release);
  }

  /** 두꺼운 글자 한 줄 (킷의 _pop) */
  private _pop(at: FxAt, text: string, o: FxTextStyle): Promise<void> {
    const size = o.size ?? 32;
    const layer = this.layers[o.layer ?? 'world'];
    const wrap = document.createElement('div');
    wrap.className = 'fx-pop';
    const t = document.createElement('div');
    t.className = 'fx-text';
    t.textContent = text;
    t.dataset.text = text;
    t.style.setProperty('--size', len(size));
    t.style.setProperty('--fill', o.fill ?? '#fff');
    t.style.setProperty('--stroke', o.stroke ?? OUTLINE);
    t.style.setProperty('--outline', o.outline ?? OUTLINE);
    // 안쪽 외곽선은 기술명만 타입색, 나머지는 어두운색 (킷과 같다)
    const sw = Math.round(size * (o.stroke && o.stroke !== OUTLINE ? 0.22 : 0.18));
    t.style.setProperty('--sw', len(sw));
    t.style.setProperty('--ow', len(sw + Math.round(size * 0.14)));
    t.style.setProperty('--drop', len(Math.max(3, Math.round(size * 0.1))));
    wrap.appendChild(t);

    const { y: yOff, release } = this._slot(at.id, Math.round(size * 1.1) + 10, wrap);
    wrap.style.left = `${at.x}px`;
    wrap.style.top = `${at.y - yOff + (o.yOffset ?? 0)}px`;
    layer.appendChild(wrap);

    const life = o.life ?? 1200;
    const enter = ENTER[o.enter ?? 'soft'];
    t.animate(enter.text, { duration: enter.ms, easing: enter.ease, fill: 'backwards' });
    return wrap
      .animate(enter.wrap(life), { duration: life, easing: 'linear', fill: 'forwards' })
      .finished.then(release, release);
  }

  /** 기술 발동·특성 발동 뒤에 퍼지는 링 */
  private _ring(at: FxAt, color: string, scale = 1, delay = 0): void {
    const r = document.createElement('div');
    r.className = 'fx-ring';
    r.style.setProperty('--c', color);
    r.style.left = `${at.x}px`;
    r.style.top = `${at.y + 30}px`;
    this.layers.world.appendChild(r);
    r.animate(
      [
        { transform: 'scale(0.3)', opacity: 0.9 },
        { transform: `scale(${6 * scale})`, opacity: 0 },
      ],
      { duration: 420, delay, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' },
    )
      .finished.then(() => r.remove(), () => r.remove());
  }

  /** 능력치가 오르내릴 때 몸 주위로 튀는 화살표 */
  private _arrows(at: FxAt, up: boolean, n: number): void {
    const c = up ? '#ff5a3d' : '#3d8bff';
    const count = 8 + n * 4;
    for (let i = 0; i < count; i++) {
      const a = document.createElement('div');
      a.className = 'fx-arrow' + (up ? '' : ' down');
      a.style.setProperty('--c', c);
      a.style.left = `${at.x + (Math.random() * 2 - 1) * 34}px`;
      a.style.top = `${at.y + 20 + Math.random() * 50}px`;
      this.layers.world.appendChild(a);
      const dy = up ? -70 : 70;
      a.animate(
        [
          { transform: 'translateY(0)', opacity: 0 },
          { transform: `translateY(${dy * 0.2}px)`, opacity: 1, offset: 0.2 },
          { transform: `translateY(${dy}px)`, opacity: 0 },
        ],
        { duration: 650, delay: i * 45, easing: 'cubic-bezier(.3,.6,.5,1)', fill: 'both' },
      ).finished.then(() => a.remove(), () => a.remove());
    }
  }
}
