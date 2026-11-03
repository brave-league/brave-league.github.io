// 사파리존 포획 화면 (사파리 화면 = DevHomeScreen mode 'safari' 위에 얹는다).
// - 아래 가운데 메뉴: [몬스터볼 ▾] [먹이] [돌]. 몬스터볼을 누르면 위로 몬스터볼·슈퍼볼·하이퍼볼이 펼쳐진다. 재고 무한(개발 단계).
// - 아이템을 한 번 누르면 손에 들린다(그림이 커서를 따라온다). 들고 있을 때 포켓몬을 누르면 그 포켓몬과 상호작용하고,
//   빈 땅(지도)을 누르면 내려놓는다(사용자 지시 2026-10-21, 예전 끌어 놓기 대신). Esc·우클릭도 내려놓는다.
//   다른 아이템을 누르면 바꿔 든다, 같은 아이템을 다시 누르면 내려놓는다. 들고 있는 동안 지도 끌기·정보는 막는다.
// - 볼: 게이지 미니게임(gaugeMinigame.ts) → 판정 팝업(대성공! 포획률 +50%! / 성공! 포획률 +30%! / 손이 떨렸다!)
//   → 볼이 날아가 포켓몬이 볼로 바뀜 → 흔들림 n번 → 성공(3번 + 별 + '포획 성공!', 맵에서 사라지고 세이브에 추가)
//   / 실패(볼이 열리고 다시 나옴 → 도망 판정)
// - 먹이·돌: 그림이 날아가고 팝업('먹이에 정신이 팔렸다!' / '화가 났다!') → 도망 판정
// - 도망: VFX 0172(0172/000, 14프레임)를 1초 재생 + '도망쳤다!' → 맵에서 사라짐. 안 도망치면 다시 걷는다.
// - 팝업은 배틀 기술명과 같은 BattleFX.announce. 규칙(포획률·경계도·도망)은 src/app/safariCatch.ts.
import type { RosterEntry } from '../assets/roster';
import { sound } from '../app/sound';
import { ASSET_BASE } from '../assets/roster';
import {
  SAFARI_BALLS,
  TIMING_TEXT,
  fleeCheck,
  itemImage,
  newCatchState,
  throwBait,
  throwBall,
  throwRock,
  type CatchState,
  type SafariBall,
  type SafariItem,
} from '../app/safariCatch';
import { DATA } from '../game/data';
import type { OwnedPokemon } from '../shared/types';
import { BattleFX } from './battleFx';
import { appScale, el } from './dom';
import { createGaugeMinigame, type GaugeGrade } from './gaugeMinigame';
import { useSkyArt } from './skyDialog';
import './safariCatchUi.css';

type Point = { x: number; y: number };

/** 사파리 화면이 넘겨 주는 손잡이 (devHomeScreen.ts 가 만든다) */
export interface SafariCatchHost {
  /** 사파리 화면 루트 (1280×720) */
  root: HTMLElement;
  /** 지도 세계 층 (카메라 변환이 걸린 층) — 날아가는 볼·흔들림·별·도망 이펙트를 여기에 얹는다 */
  world: HTMLElement;
  camera: () => { x: number; y: number; zoom: number };
  /** 창 좌표 → 세계 좌표 */
  clientToWorld: (clientX: number, clientY: number) => Point;
  /** 이 창 좌표 아래의 포켓몬 id */
  monAt: (clientX: number, clientY: number) => string | null;
  /** 포켓몬 정보 (세계 좌표: 몸 가운데·머리 위) */
  mon: (id: string) => { owned: OwnedPokemon; entry: RosterEntry; x: number; y: number; top: number; el: HTMLElement } | null;
  /** 그 포켓몬을 세워 두거나(true) 다시 걷게(false) */
  hold: (id: string, on: boolean) => void;
  /** 상호작용 중 지도 입력(끌기·키·정보)을 막는다 */
  setBusy: (on: boolean) => void;
  removeMon: (id: string) => void;
  /** 잡았다: 세이브에 넣고 어디로 갔는지 돌려준다 */
  onCaught: (owned: OwnedPokemon) => Promise<'ranch' | 'box'>;
}

export interface SafariCatchConfig {
  ballType?: SafariBall;
  ballCount?: number;
  fleeReduction?: number;
}
const TIMING_COLOR: Record<GaugeGrade, string> = { core: '#ff4a3d', mid: '#ff9a1f', outer: '#8fa7c9' };
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class SafariCatchUi {
  /** 0~1 난수 (probe 가 바꿔 끼워 결과를 정한다) */
  rng: () => number = Math.random;
  /** 진행 중 단계 (probe·디버그용): idle → gauge → throw → shake → result */
  phase: 'idle' | 'gauge' | 'throw' | 'shake' | 'result' = 'idle';
  /** 마지막 상호작용 결과 (probe 용) */
  last: { id: string; item: SafariItem; timing?: GaugeGrade; caught?: boolean; shakes?: number; fled?: boolean; place?: string } | null =
    null;
  readonly menu: HTMLElement;
  readonly gaugeHost: HTMLElement;
  readonly fx: BattleFX;
  private readonly fxField: HTMLElement;
  private readonly ballMenu: HTMLElement;
  private readonly states = new Map<string, CatchState>();
  private busy = false;
  /** 손에 든 아이템 (한 번 눌러 들고, 포켓몬을 누르면 쓰고, 빈 땅을 누르면 내려놓는다) */
  private held: { item: SafariItem; ghost: HTMLImageElement } | null = null;
  private ballType: SafariBall;
  private ballsLeft: number;
  /** 맵에 들어갈 때마다 채울 볼 개수 */
  private ballLimit: number;
  private fleeReduction: number;
  private ballToggle: HTMLButtonElement | null = null;

  constructor(private readonly host: SafariCatchHost, config: SafariCatchConfig = {}) {
    this.ballType = config.ballType ?? 'pokeball';
    this.ballLimit = Math.max(1, Math.floor(config.ballCount ?? 3));
    this.ballsLeft = this.ballLimit;
    this.fleeReduction = Math.max(0, config.fleeReduction ?? 0);
    // 팝업 층: BattleFX 가 이 안에 .fx-world 등을 만든다. 1280×720 그대로라 --u = 1px.
    this.fxField = el('div', 'safari-fx');
    host.root.append(this.fxField);
    this.fx = new BattleFX(this.fxField, {
      assetBase: `${ASSET_BASE}hud/1x/`,
      view: { width: 1280, height: 720 },
      camera: () => host.camera(),
    });

    // 아래 메뉴
    this.menu = el('nav', 'safari-catch-menu');
    useSkyArt(this.menu);
    this.menu.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.ballMenu = el('div', 'safari-ball-menu');
    this.ballMenu.hidden = true;
    this.ballMenu.append(this.itemButton(this.ballType, SAFARI_BALLS[this.ballType].ko, true));
    const ballToggle = this.itemButton(this.ballType, SAFARI_BALLS[this.ballType].ko, false);
    ballToggle.classList.add('is-toggle');
    ballToggle.dataset.toggle = 'ball';
    ballToggle.setAttribute('aria-expanded', 'false');
    this.ballToggle = ballToggle;
    // 몬스터볼 버튼을 누르면 목록을 펼치지 않고 바로 볼을 손에 든다 (2026-10-26 사용자 지시). 다시 누르면 내려놓는다.
    ballToggle.addEventListener('click', (event) => {
      if (this.busy || this.ballsLeft <= 0) return;
      this.ballMenu.hidden = true;
      this.pick(event, this.ballType);
    });
    const ballWrap = el('div', 'safari-ball-wrap');
    ballWrap.append(this.ballMenu, ballToggle);
    this.menu.append(ballWrap, this.itemButton('bait', '먹이', true), this.itemButton('rock', '돌', true));
    this.updateBallCount();
    host.root.append(this.menu);

    // 미니게임 자리 (화면 아래 가운데, 메뉴 위)
    this.gaugeHost = el('div', 'safari-gauge');
    host.root.append(this.gaugeHost);

    window.addEventListener('pointermove', (event) => this.moveHeld(event));
    // 들고 있을 때의 지도 클릭은 지도(끌기·정보)보다 먼저 받는다 (캡처 단계)
    window.addEventListener('pointerdown', (event) => this.onPointerDown(event), true);
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && this.held) {
        event.preventDefault();
        event.stopPropagation();
        this.drop();
      }
    }, true);
    window.addEventListener('contextmenu', (event) => {
      if (this.held) event.preventDefault();
    });
  }

  /** 지금 손에 든 아이템 (probe·디버그용) */
  get holding(): SafariItem | null {
    return this.held?.item ?? null;
  }

  /** 다음 볼 하나는 반드시 잡힌다 (스토리 예외 규칙 '첫 포획 확정', 2026-10-25). 한 번 쓰면 꺼진다 */
  forceNextCatch = false;

  /** 남은 볼 수 */
  get ballsRemaining(): number {
    return this.ballsLeft;
  }

  /** 던지기·흔들림 등 상호작용 중인지 */
  get isBusy(): boolean {
    return this.busy;
  }

  /**
   * 업그레이드 수치를 바꾼다 (볼 종류·개수·도주 확률). 화면을 맵마다 다시 쓰므로 들어갈 때마다 부른다 —
   * 안 부르면 처음 들어갈 때의 수치로 굳어 업그레이드가 새로고침해야 반영됐다 (2026-11-04 버그).
   * 볼 개수는 다음 reset() 에 채워진다.
   */
  configure(config: SafariCatchConfig): void {
    this.ballLimit = Math.max(1, Math.floor(config.ballCount ?? 3));
    this.fleeReduction = Math.max(0, config.fleeReduction ?? 0);
    const ballType = config.ballType ?? 'pokeball';
    if (ballType === this.ballType) return;
    this.ballType = ballType;
    this.ballMenu.replaceChildren(this.itemButton(ballType, SAFARI_BALLS[ballType].ko, true));
    const toggle = this.ballToggle;
    if (toggle) {
      toggle.dataset.item = ballType;
      const img = toggle.querySelector('img');
      if (img) img.src = itemImage(ballType);
      const name = toggle.querySelector('.safari-item-name');
      if (name) name.textContent = SAFARI_BALLS[ballType].ko;
    }
    this.updateBallCount();
  }

  /** 맵에 새로 들어갈 때: 마리마다의 경계도·보정과 진행 상태를 비운다 */
  reset(): void {
    this.ballsLeft = this.ballLimit;
    this.updateBallCount();
    this.states.clear();
    this.drop();
    this.busy = false;
    this.phase = 'idle';
    this.ballMenu.hidden = true;
    this.menu.classList.remove('is-busy');
    this.fx.reset();
    this.host.world.querySelectorAll('.safari-throw, .safari-ball-obj, .safari-stars, .safari-flee').forEach((node) => node.remove());
  }

  /** 지금 그 포켓몬의 경계도·보정 (probe 용) */
  stateOf(id: string): CatchState {
    let state = this.states.get(id);
    if (!state) {
      state = newCatchState(this.fleeReduction);
      this.states.set(id, state);
    }
    return state;
  }

  /** 메뉴 칸 하나 (usable 이면 눌러 손에 들 수 있다) */
  private updateBallCount(): void {
    if (this.ballToggle) {
      const count = this.ballToggle.querySelector('.safari-item-count');
      if (count) count.textContent = `${this.ballsLeft}개`;
      this.ballToggle.disabled = this.ballsLeft <= 0;
    }
    const menuItem = this.ballMenu.querySelector('.safari-item-count');
    if (menuItem) menuItem.textContent = `${this.ballsLeft}개`;
  }

  private itemButton(item: SafariItem, label: string, usable: boolean): HTMLButtonElement {
    const button = el('button', 'sky-button safari-item');
    button.type = 'button';
    button.dataset.item = item;
    const img = document.createElement('img');
    img.src = itemImage(item);
    img.alt = '';
    img.draggable = false;
    button.append(img, el('span', 'safari-item-name', label), el('span', 'safari-item-count', '∞'));
    if (usable) {
      button.addEventListener('click', (event) => this.pick(event, item));
    }
    return button;
  }

  // ── 손에 들고 던지기 ──────────────────────────────────────────

  /** 메뉴의 아이템을 누름: 들기 (같은 것을 다시 누르면 내려놓기, 다른 것이면 바꿔 들기) */
  private pick(event: MouseEvent, item: SafariItem): void {
    if (this.busy) return;
    if (this.held?.item === item) {
      this.drop();
      return;
    }
    this.drop();
    const ghost = document.createElement('img');
    ghost.className = 'safari-drag-ghost';
    ghost.src = itemImage(item);
    ghost.alt = '';
    ghost.draggable = false;
    this.host.root.append(ghost);
    this.held = { item, ghost };
    this.host.root.classList.add('is-holding');
    // 든 아이템 버튼을 표시한다 (몬스터볼은 펼친 목록 대신 아래 버튼 자체, 2026-10-26)
    this.menu.querySelectorAll(`.safari-item[data-item="${item}"]`).forEach((node) => node.classList.add('is-held'));
    this.placeGhost(event);
  }

  private placeGhost(event: { clientX: number; clientY: number }): void {
    if (!this.held) return;
    const rect = this.host.root.getBoundingClientRect();
    const scale = appScale();
    this.held.ghost.style.left = `${(event.clientX - rect.left) / scale}px`;
    this.held.ghost.style.top = `${(event.clientY - rect.top) / scale}px`;
  }

  private moveHeld(event: PointerEvent): void {
    if (!this.held) return;
    this.placeGhost(event);
    const over = this.host.monAt(event.clientX, event.clientY);
    this.held.ghost.classList.toggle('is-over', Boolean(over));
  }

  /** 내려놓기 (아무 일도 없다) */
  private drop(): void {
    this.held?.ghost.remove();
    this.held = null;
    this.host.root.classList.remove('is-holding');
    this.menu.querySelectorAll('.safari-item.is-held').forEach((node) => node.classList.remove('is-held'));
  }

  /** 들고 있을 때 화면을 누름: 포켓몬이면 쓰고, 빈 땅이면 내려놓는다. 메뉴 안은 메뉴가 처리한다. */
  private onPointerDown(event: PointerEvent): void {
    const held = this.held;
    if (!held || this.busy) return;
    if (this.menu.contains(event.target as Node)) return;
    if (!this.host.root.contains(event.target as Node)) return;
    // 지도 끌기·포켓몬 정보로 이어지지 않게 여기서 끊는다
    event.preventDefault();
    event.stopPropagation();
    const id = event.button === 0 ? this.host.monAt(event.clientX, event.clientY) : null;
    this.drop();
    this.ballMenu.hidden = true;
    if (id) void this.use(held.item, id);
  }

  /** 포켓몬 하나에 아이템을 쓴다 (들고 누르기·probe 공통) */
  async use(item: SafariItem, id: string): Promise<void> {
    if (this.busy || !this.host.mon(id)) return;
    this.busy = true;
    this.menu.classList.add('is-busy');
    this.host.setBusy(true);
    this.host.hold(id, true);
    this.last = { id, item };
    try {
      if (item === 'bait' || item === 'rock') await this.throwItem(item, id);
      else await this.throwBallAt(item, id);
    } finally {
      this.phase = 'idle';
      this.busy = false;
      this.menu.classList.remove('is-busy');
      this.host.setBusy(false);
    }
  }

  // ── 볼 ───────────────────────────────────────────────────────

  private async throwBallAt(ball: SafariBall, id: string): Promise<void> {
    if (this.ballsLeft <= 0) return;
    this.ballsLeft -= 1;
    void sound.playSfx('ball-throw');
    this.updateBallCount();
    const target = this.host.mon(id)!;
    // 1) 미니게임
    this.phase = 'gauge';
    const timing = await this.playGauge(ball);
    this.last!.timing = timing;
    // 2) 판정 팝업 (배틀 기술명과 같은 글자)
    void this.fx.announce({ id, x: target.x, y: target.top }, TIMING_TEXT[timing], TIMING_COLOR[timing]);
    await wait(500);
    // 3) 볼이 날아가 포켓몬이 볼로 바뀐다
    this.phase = 'throw';
    const state = this.stateOf(id);
    const rolled = throwBall(target.entry, state, ball, timing, this.rng);
    // 튜토리얼 첫 포획 확정: 판정만 성공으로 바꾸고 흔들림은 3번 보여 준다
    const outcome = this.forceNextCatch ? { ...rolled, caught: true, shakes: 3 } : rolled;
    this.forceNextCatch = false;
    this.states.set(id, outcome.state);
    this.last!.caught = outcome.caught;
    this.last!.shakes = outcome.shakes;
    await this.flyItem(ball, target);
    target.el.classList.add('is-in-ball');
    const ballObj = this.worldImage('safari-ball-obj', itemImage(ball), target.x, target.y + 10);
    ballObj.dataset.shakes = '0';
    await wait(350);
    // 4) 흔들림
    this.phase = 'shake';
    for (let i = 0; i < outcome.shakes; i++) {
      ballObj.classList.remove('is-shaking');
      void ballObj.offsetWidth;
      ballObj.classList.add('is-shaking');
      ballObj.dataset.shakes = String(i + 1);
      void sound.playSfx('ball-shake');
      await wait(620);
    }
    ballObj.classList.remove('is-shaking');
    void sound.playSfx('ball-stop');
    this.phase = 'result';
    if (outcome.caught) {
      // 5) 성공: 별 + '포획 성공!' → 맵에서 사라지고 세이브에 추가
      this.stars(target.x, target.y);
      void this.fx.announce({ id, x: target.x, y: target.top }, '포획 성공!', '#ffd94a', { size: 40, life: 1300 });
      await wait(700);
      ballObj.classList.add('is-gone');
      this.host.removeMon(id);
      this.states.delete(id);
      const place = await this.host.onCaught(target.owned);
      this.last!.place = place;
      if (place === 'box') {
        await wait(500);
        void this.fx.announce({ id: `${id}-box`, x: target.x, y: target.top }, '박스로 보냈다!', '#8fd0ff', { size: 28 });
      }
      await wait(700);
      ballObj.remove();
      return;
    }
    // 6) 실패: 볼이 열리고 다시 나온다 → 도망 판정
    ballObj.classList.add('is-open');
    target.el.classList.remove('is-in-ball');
    target.el.classList.add('is-out');
    await wait(420);
    ballObj.remove();
    target.el.classList.remove('is-out');
    await this.afterAction(id);
  }

  /** 게이지 미니게임 한 판 → 판정 */
  private playGauge(ball: SafariBall): Promise<GaugeGrade> {
    return new Promise((resolve) => {
      const game = createGaugeMinigame({
        root: this.gaugeHost,
        ballSrc: itemImage(ball),
        halfTripMs: SAFARI_BALLS[ball].halfTripMs,
        // 판정 글은 포켓몬 머리 위 팝업으로 띄우므로 게이지 위 글은 쓰지 않는다
        labels: { core: '', mid: '', outer: '' },
        holdMs: 650,
        // 성공 범위 넓히기 (2026-10-26 사용자 지시): 대성공(+50%) ×1.2, 성공(+30%) ×1.3 (기본 0.025 / 0.11)
        coreHalf: 0.025 * 1.2,
        midHalf: 0.11 * 1.3,
        shakeTarget: this.gaugeHost,
        onResult: (result) => {
          game.destroy();
          this.gaugeHost.className = 'safari-gauge';
          resolve(result.grade);
        },
      });
      this.gaugeHost.classList.add('safari-gauge');
      game.start();
      this.gaugeHost.dataset.ball = ball;
      // probe 가 멈출 자리를 정할 수 있게 지금 게임을 붙여 둔다
      (this.gaugeHost as HTMLElement & { game?: unknown }).game = game;
    });
  }

  // ── 먹이·돌 ─────────────────────────────────────────────────

  private async throwItem(item: 'bait' | 'rock', id: string): Promise<void> {
    const target = this.host.mon(id)!;
    this.phase = 'throw';
    await this.flyItem(item, target);
    const thrown = this.worldImage('safari-throw is-landed', itemImage(item), target.x, target.y + 18);
    this.states.set(id, item === 'bait' ? throwBait(this.stateOf(id)) : throwRock(this.stateOf(id)));
    target.el.classList.add(item === 'bait' ? 'is-eating' : 'is-angry');
    void this.fx.announce(
      { id, x: target.x, y: target.top },
      item === 'bait' ? '먹이에 정신이 팔렸다!' : '화가 났다!',
      item === 'bait' ? '#4fbf6a' : '#e0503a',
    );
    await wait(900);
    thrown.remove();
    target.el.classList.remove('is-eating', 'is-angry');
    this.phase = 'result';
    await this.afterAction(id);
  }

  /** 행동이 끝날 때 도망 판정: 도망치면 VFX 0172 1초 + '도망쳤다!' → 사라짐, 아니면 다시 걷는다 */
  private async afterAction(id: string): Promise<void> {
    const target = this.host.mon(id);
    if (!target) return;
    const fled = fleeCheck(this.stateOf(id), this.rng);
    this.last!.fled = fled;
    if (!fled) {
      this.host.hold(id, false);
      return;
    }
    this.fleeVfx(target.x, target.y);
    void this.fx.announce({ id, x: target.x, y: target.top }, '도망쳤다!', '#8fa7c9');
    target.el.classList.add('is-fleeing');
    await wait(1000);
    this.host.removeMon(id);
    this.states.delete(id);
  }

  // ── 연출 조각 ────────────────────────────────────────────────

  /** 세계 층에 그림 하나 (가운데 = (x, y)) */
  private worldImage(className: string, src: string, x: number, y: number): HTMLImageElement {
    const img = document.createElement('img');
    img.className = className;
    img.src = src;
    img.alt = '';
    img.draggable = false;
    img.style.left = `${x}px`;
    img.style.top = `${y}px`;
    this.host.world.append(img);
    return img;
  }

  /** 화면 아래 가운데에서 포켓몬에게 포물선으로 날아간다 (0.45초) */
  private async flyItem(item: SafariItem, target: { x: number; y: number }): Promise<void> {
    const rect = this.host.root.getBoundingClientRect();
    const from = this.host.clientToWorld(rect.left + rect.width / 2, rect.top + rect.height * 0.86);
    const img = this.worldImage('safari-throw', itemImage(item), from.x, from.y);
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const lift = Math.max(120, Math.abs(dx) * 0.25 + 80) / Math.max(0.3, this.host.camera().zoom);
    await img.animate(
      [
        { translate: '0 0', rotate: '0deg' },
        { translate: `${dx * 0.5}px ${dy * 0.5 - lift}px`, rotate: '360deg', offset: 0.5 },
        { translate: `${dx}px ${dy}px`, rotate: '720deg' },
      ],
      { duration: 450, easing: 'linear', fill: 'forwards' },
    ).finished.catch(() => undefined);
    img.remove();
  }

  /** 포획 성공: 별이 사방으로 튄다 */
  private stars(x: number, y: number): void {
    const wrap = el('div', 'safari-stars');
    wrap.style.left = `${x}px`;
    wrap.style.top = `${y}px`;
    for (let i = 0; i < 8; i++) {
      const star = el('span', 'safari-star', '★');
      const angle = (Math.PI * 2 * i) / 8 - Math.PI / 2;
      star.style.setProperty('--dx', `${Math.cos(angle) * 70}px`);
      star.style.setProperty('--dy', `${Math.sin(angle) * 55 - 20}px`);
      star.style.animationDelay = `${(i % 3) * 40}ms`;
      wrap.append(star);
    }
    this.host.world.append(wrap);
    window.setTimeout(() => wrap.remove(), 1400);
  }

  /** 도망: VFX 0172(0172/000 시트, 14프레임)를 1초 동안 재생 */
  private fleeVfx(x: number, y: number): void {
    const sheet = DATA.vfx.sheets['0172/000'];
    const node = el('div', 'safari-flee');
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    if (sheet) {
      node.style.width = `${sheet.w}px`;
      node.style.height = `${sheet.h}px`;
      node.style.backgroundImage = `url("${ASSET_BASE}vfx/${sheet.file}")`;
      node.style.setProperty('--frames', String(sheet.frames));
      node.style.setProperty('--sheet-w', `${sheet.w * sheet.cols}px`);
    }
    this.host.world.append(node);
    window.setTimeout(() => node.remove(), 1000);
  }
}
