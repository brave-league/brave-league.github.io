// 배틀 화면 위쪽 HUD (자료/ui/hud07_parallel_particles): 좌/우 판에 지금 나와 있는 포켓몬의 얼굴·이름·레벨·HP,
// 판 아래에 타입 배지와 남은 몬스터볼, 가운데에 남은 시간 판, 판 뒤에서 타이머 앞까지 은은하게 반짝이는 입자.
// 자리와 치수는 index.html 의 .hud7 규칙(1920×1080 기준 layout.json 값 × 판 --h7 = 2/3배의 1.3배, 타이머·입자 --h7t = 2/3배)이 맡고,
// 여기서는 값이 달라졌을 때만 DOM 을 고친다 (렌더 루프에서 매 프레임 불리는 자리다).
// HP 는 줄어들 때 채움이 160ms 동안 끊어 줄고, 옅은 잔상이 450ms 뒤에 따라오고, 숫자가 400ms 동안 센다.
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import { DATA } from '../game/data';
import type { Game } from '../game/game';
import { GENDER_SYMBOLS } from '../game/gender';
import type { Pokemon, Side } from '../game/pokemon';
import { el } from './dom';

/** hud07 부품 자리 (scripts/brave-ui.mjs 가 자료에서 복사한다) */
const HUD07 = `${ASSET_BASE}ui/hud07/`;
/** 몬스터볼 그림 (예전 킷 HUD 그림을 그대로 쓴다, scripts/copy-assets.mjs) */
const KIT = `${ASSET_BASE}hud/1x/`;
/** 몬스터볼 줄에 세울 수 있는 볼의 수 (팀은 최대 6마리) */
const BALL_MAX = 6;
/** HP 색 단계: 50% 초과 초록 / 20% 초과 노랑 / 그 이하 빨강 */
const HP_YELLOW = 0.5;
const HP_RED = 0.2;
/** HP 숫자가 이전 값에서 새 값까지 세는 시간 */
const COUNT_MS = 400;
/** 남은 시간이 이 초 이하이면 타이머 숫자를 붉게 */
const TIMER_WARN = 10;
/** 양쪽 */
const SIDES: readonly Side[] = [0, 1];

/** 볼 그림과 그 뜻 */
const BALL_LABELS: Record<string, string> = {
  active: '출전 중',
  alive: '대기',
  fainted: '기절',
  empty: '빈 자리',
};

/** 이름 칸: `★ 피카츄 ♂` (이로치는 별표, 무성은 성별 없음). 레벨은 따로 적는다 */
function nameOf(p: Pokemon): string {
  const gender = p.shownGender === 'none' ? '' : ` ${GENDER_SYMBOLS[p.shownGender]}`;
  return `${p.shiny ? '★ ' : ''}${p.shownName}${gender}`;
}

/**
 * 볼 줄 상태: 지금 나와 있는 것이 active, 쓰러진 것이 fainted, 나머지가 alive.
 * 출전 순서대로 팀에 있는 만큼만 보여 준다.
 */
function partyOf(p: Pokemon, team: readonly Pokemon[]): readonly string[] {
  return team
    .slice(0, BALL_MAX)
    .map((member) => (member === p ? 'active' : member.alive ? 'alive' : 'fainted'));
}

/** 화면에 반영해 둔 값. 달라진 것만 다시 그리려고 들고 있는다 */
interface Shown {
  /** 지금 보이는 모습의 포켓몬 (일루전 중에는 흉내 내는 쪽) */
  who: Pokemon | null;
  name: string;
  level: string;
  /** 타입 (영문 키를 붙여 둔 것) */
  types: string;
  /** 몬스터볼 상태 (active/alive/fainted) */
  party: string;
  hp: number;
  maxHp: number;
}

/** 타입 배지: 타입 색 둥근 판 + 흰 한글 (색은 index.html 의 .hud7-type[data-type] 규칙) */
function typeBadge(type: string): HTMLElement {
  const badge = el('span', 'hud7-type', DATA.types[type]?.ko ?? type);
  badge.dataset.type = type.toLowerCase();
  return badge;
}

/** 몬스터볼 그림 */
function ballImage(state: string): HTMLImageElement {
  const img = el('img', 'hud7-ball');
  img.src = `${KIT}ball_${state}.png`;
  img.alt = BALL_LABELS[state] ?? state;
  img.draggable = false;
  return img;
}

/** hud07 부품 그림 하나 */
function part(name: string, className: string): HTMLImageElement {
  const img = el('img', className);
  img.src = `${HUD07}${name}.png`;
  img.alt = '';
  img.draggable = false;
  return img;
}

/** 한쪽 HUD (판·아이콘·이름·레벨·HP·볼·타입·입자) */
class Hud {
  private readonly root: HTMLElement;
  private readonly particles: HTMLElement;
  private readonly art: HTMLImageElement;
  private readonly name: HTMLElement;
  private readonly level: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly fill: HTMLImageElement;
  private readonly damage: HTMLElement;
  private readonly num: HTMLElement;
  private readonly party: HTMLElement;
  private readonly types: HTMLElement;
  private readonly side: Side;
  private readonly shown: Shown = { who: null, name: '', level: '', types: '', party: '', hp: -1, maxHp: 1 };
  /** 숫자 칸에 지금 보이는 값 (피해를 입으면 세는 중일 수 있다) */
  private counting = 0;
  private countRaf = 0;

  /**
   * @param layer HUD 층 (.hud7-layer, 필드 칸 위)
   * @param side 0 = 왼쪽, 1 = 오른쪽
   */
  constructor(layer: HTMLElement, side: Side) {
    this.side = side;
    const dir = side === 0 ? 'left' : 'right';
    this.root = el('div', `hud7 hud7--${dir}`);
    this.root.dataset.side = dir;

    // 아이콘: 판의 투명 자리(76×76)에 초상화만 놓는다 (README: 아이콘 뒤판·테두리 없음)
    this.art = el('img', 'hud7-icon');
    this.art.alt = '';
    this.art.draggable = false;

    this.name = el('div', 'hud7-name');
    this.level = el('div', 'hud7-level');

    // HP: 트랙 → 잔상 → 채움(비율만큼 clip) → 숫자
    this.bar = el('div', 'hud7-hp');
    this.bar.dataset.level = 'green';
    this.damage = el('div', 'hud7-damage');
    this.fill = part(`hp_fill_${dir}_green`, 'hud7-fill');
    this.bar.append(part(`hp_track_${dir}`, 'hud7-track'), this.damage, this.fill);
    this.num = el('div', 'hud7-hp-num', '0');

    // 판 아래: 타입 배지(안쪽)와 몬스터볼 줄(바깥 끝). 볼 줄 자리는 타입 수와 상관없이 고정이다 (CSS)
    this.types = el('div', 'hud7-types');
    this.party = el('div', 'hud7-party');

    this.root.append(part(`panel_${dir}`, 'hud7-panel'), this.art, this.name, this.level, this.bar, this.num, this.types, this.party);
    // 입자는 판 뒤에 깔린다 (판보다 먼저 붙인다). 그림은 CSS 배경 (.hud7-particles--left/right)
    this.particles = el('div', `hud7-particles hud7-particles--${dir}`);
    layer.append(this.particles, this.root);
  }

  /** 배틀이 없으면(선택 화면·기술시연) 숨긴다 */
  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    this.particles.hidden = !visible;
  }

  /**
   * 매 프레임 불린다.
   * @param p 이 쪽에 나와 있는 포켓몬
   * @param team 이 쪽 팀 전부 (볼 줄)
   * @param instant 교체·재시작처럼 HP 를 애니메이션 없이 맞출 때
   */
  update(p: Pokemon, team: readonly Pokemon[], instant: boolean): void {
    // 일루전 중에는 흉내 내는 포켓몬의 얼굴·이름·타입을 쓴다 (캔버스 그림도 그 모습으로 바뀌어 있다).
    const shown = p.disguise ?? p;
    const swapped = shown !== this.shown.who;
    if (swapped) {
      this.shown.who = shown;
      // 초상화가 없는 포켓몬은 있는 것 중 가장 가까운 그림으로 돌아온다 (roster.portraitUrl).
      this.art.src = portraitUrl(shown.entry, shown.shiny, shown.gender === 'female');
    }
    const name = nameOf(shown);
    if (name !== this.shown.name) {
      this.shown.name = name;
      this.name.textContent = name;
    }
    const level = `Lv.${shown.shownLevel}`;
    if (level !== this.shown.level) {
      this.shown.level = level;
      this.level.textContent = level;
    }
    // 타입은 일루전이 풀리거나 메가진화할 때 바뀐다.
    const types = shown.shownTypes.join(' ');
    if (types !== this.shown.types) {
      this.shown.types = types;
      this.types.replaceChildren(...shown.shownTypes.map((type) => typeBadge(type)));
    }
    // 교체해 들어오면 HP 는 애니메이션 없이 새로 맞춘다.
    this.setHp(p.hp, p.maxHp, swapped || instant);

    const party = partyOf(p, team);
    const key = party.join(' ');
    if (key !== this.shown.party) {
      this.shown.party = key;
      this.party.replaceChildren(...party.map((state) => ballImage(state)));
    }
  }

  /**
   * HP 를 맞춘다. 값이 그대로면 아무것도 하지 않는다 (매 프레임 불리므로).
   * 채움 그림은 찌그러뜨리지 않고 비율만큼 잘라 보인다 (왼쪽 판은 왼쪽, 오른쪽 판은 오른쪽 기준, README).
   */
  private setHp(hp: number, maxHp: number, instant: boolean): void {
    if (!instant && hp === this.shown.hp && maxHp === this.shown.maxHp) return;
    const prev = this.shown.hp;
    this.shown.hp = hp;
    this.shown.maxHp = maxHp;
    const ratio = maxHp > 0 ? Math.min(1, Math.max(0, hp / maxHp)) : 0;
    const color = ratio > HP_YELLOW ? 'green' : ratio > HP_RED ? 'yellow' : 'red';
    if (this.bar.dataset.level !== color) {
      this.bar.dataset.level = color;
      this.fill.src = `${HUD07}hp_fill_${this.side === 0 ? 'left' : 'right'}_${color}.png`;
    }
    this.bar.classList.toggle('is-empty', ratio <= 0);
    const clip = this.clipFor(ratio);

    if (instant) {
      cancelAnimationFrame(this.countRaf);
      this.setNum(hp);
      this.jump(this.fill, clip);
      this.jump(this.damage, clip);
      return;
    }

    this.fill.style.clipPath = clip;
    if (hp < prev) {
      // 잔상은 CSS 의 transition-delay 가 450ms 기다렸다가 따라온다.
      this.damage.style.clipPath = clip;
      this.flinch();
    } else {
      // 회복이면 잔상은 곧바로 새 값으로 맞추고 채움만 늘어난다.
      this.jump(this.damage, clip);
    }
    this.countTo(hp);
  }

  /** HP 비율만큼만 보이게 자르는 clip-path (왼쪽 판은 오른쪽을, 오른쪽 판은 왼쪽을 잘라 낸다) */
  private clipFor(ratio: number): string {
    const cut = `${((1 - ratio) * 100).toFixed(3)}%`;
    return this.side === 0 ? `inset(0 ${cut} 0 0)` : `inset(0 0 0 ${cut})`;
  }

  /**
   * 애니메이션 없이 곧바로 맞춘다.
   * 전환을 끈 채로 한 번 그려야, 전환을 되돌린 뒤에 이전 값으로 튀지 않는다.
   */
  private jump(target: HTMLElement, clip: string): void {
    target.style.transition = 'none';
    target.style.clipPath = clip;
    void target.offsetWidth; // 강제로 한 번 그린다
    target.style.transition = '';
  }

  /** 맞은 순간 얼굴을 짧게 흔든다. 같은 애니메이션을 다시 걸려면 클래스를 한 번 떼어 내야 한다. */
  private flinch(): void {
    this.root.classList.remove('hit');
    void this.root.offsetWidth;
    this.root.classList.add('hit');
  }

  /** 숫자를 목표값까지 센다 */
  private countTo(to: number): void {
    cancelAnimationFrame(this.countRaf);
    const from = this.counting;
    if (from === to) {
      this.setNum(to);
      return;
    }
    const start = performance.now();
    const step = (now: number): void => {
      const k = Math.min(1, (now - start) / COUNT_MS);
      this.setNum(Math.round(from + (to - from) * k));
      if (k < 1) this.countRaf = requestAnimationFrame(step);
    };
    this.countRaf = requestAnimationFrame(step);
  }

  private setNum(value: number): void {
    this.counting = value;
    const text = String(value);
    if (this.num.textContent !== text) this.num.textContent = text;
  }
}

/** 가운데 남은 시간 판 (timer.png + 숫자) */
class Timer {
  private readonly root = el('div', 'hud7-timer');
  private readonly num = el('span', 'hud7-timer-num', '');

  constructor(layer: HTMLElement) {
    this.root.append(part('timer', 'hud7-timer-bg'), this.num);
    layer.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  /** 남은 초를 올림해 적는다. 0 에서 멈춘다 (README) */
  update(game: Game): void {
    const seconds = Math.max(0, Math.ceil((game.timeLimit - game.tick) / 60));
    const text = String(seconds);
    if (this.num.textContent !== text) this.num.textContent = text;
    this.root.classList.toggle('is-low', seconds <= TIMER_WARN);
  }
}

/**
 * 필드 칸에 얹는 배틀 HUD (좌우 판 + 가운데 타이머 + 입자). 렌더 루프에서 update(game) 만 불러 주면 된다.
 * HP 애니메이션은 값이 바뀐 순간에만 걸리므로 매 프레임 불러도 화면이 떨리지 않는다.
 */
export class BattleHud {
  private readonly layer = el('div', 'hud7-layer');
  private readonly sides: [Hud, Hud];
  private readonly timer: Timer;
  /** 지금 그리고 있는 배틀. 바뀌면 HP 를 애니메이션 없이 새로 맞춘다 */
  private game: Game | null = null;
  private lastTick = 0;

  /** @param field HUD 를 얹을 필드 칸 (#field) */
  constructor(field: HTMLElement) {
    this.sides = [new Hud(this.layer, 0), new Hud(this.layer, 1)];
    this.timer = new Timer(this.layer);
    field.append(this.layer);
  }

  /** 매 프레임 불린다. 배틀이 없으면(선택 화면·기술시연) 숨긴다. */
  update(game: Game | null): void {
    const live = game !== null && !game.demo;
    for (const hud of this.sides) hud.setVisible(live);
    this.timer.setVisible(live);
    if (!game || !live) {
      this.game = null;
      return;
    }
    // R 로 다시 시작하거나 새 배틀이면 HP 를 애니메이션 없이 맞춘다.
    const restart = this.game !== game || game.tick < this.lastTick;
    this.game = game;
    this.lastTick = game.tick;
    for (const side of SIDES) {
      this.sides[side].update(game.fighters[side], game.teams[side], restart);
    }
    this.timer.update(game);
  }
}
