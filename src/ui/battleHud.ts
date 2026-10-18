// 배틀 화면 위쪽 좌/우 HUD: 지금 나와 있는 포켓몬의 얼굴·이름·타입·HP 와 남은 몬스터볼을 보여 준다.
// 자료/patch code/HP bar patch 의 pokemon-hud-kit (hud.js · GUIDE.md)을 이 게임에 옮긴 것으로,
// 자리와 치수는 index.html 의 .hud 규칙이 맡고, 여기서는 값이 달라졌을 때만 DOM 을 고친다.
// (렌더 루프에서 매 프레임 불리는 자리다. 값이 그대로면 아무것도 하지 않는다.)
// HP 는 줄어들 때만 킷의 애니메이션(본 바 160ms → 잔상 450ms 지연 → 숫자 400ms 카운트)을 탄다.
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import type { Game } from '../game/game';
import { GENDER_SYMBOLS } from '../game/gender';
import type { Pokemon, Side } from '../game/pokemon';
import { el } from './dom';

/** 킷 그림 자리 (scripts/copy-assets.mjs 가 자료에서 복사한다) */
const ART = `${ASSET_BASE}hud/1x/`;
/** 몬스터볼 줄에 세울 수 있는 볼의 수 (킷 GUIDE 9장: 팀은 최대 6마리) */
const BALL_MAX = 6;
/** 팀 태그 글자. 게임의 다른 곳(팀 줄·승패 안내)과 같은 말을 쓴다 */
const SIDE_LABELS = ['왼쪽', '오른쪽'];
/** HP 색 단계 (킷 GUIDE 8장): 50% 초과 초록 / 20% 초과 노랑 / 그 이하 빨강 */
const HP_YELLOW = 0.5;
const HP_RED = 0.2;
/** HP 숫자가 이전 값에서 새 값까지 세는 시간 (킷 지정 400ms) */
const COUNT_MS = 400;
/** 양쪽. index.html 의 .hud--left / .hud--right 와 같은 순서 */
const SIDES: readonly Side[] = [0, 1];

/** 볼 그림과 그 뜻 (킷 GUIDE 9장) */
const BALL_LABELS: Record<string, string> = {
  active: '출전 중',
  alive: '대기',
  fainted: '기절',
  empty: '빈 자리',
};

/** 이름 줄: `Lv.50 피카츄 ♂ ★` (이로치는 별표, 무성은 성별 없음) */
function labelOf(p: Pokemon): string {
  const gender = p.shownGender === 'none' ? '' : ` ${GENDER_SYMBOLS[p.shownGender]}`;
  return `${p.shiny ? '★ ' : ''}Lv.${p.shownLevel} ${p.shownName}${gender}`;
}

/**
 * 볼 줄 상태: 지금 나와 있는 것이 active, 쓰러진 것이 fainted, 나머지가 alive.
 * 출전 순서대로 팀에 있는 만큼만 보여 준다 (킷 GUIDE 9장의 기본 권장).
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
  /** 이름 줄 */
  label: string;
  /** 타입 뱃지 (type_<id>.png 의 id 를 붙여 둔 것) */
  types: string;
  /** 몬스터볼 상태 (active/alive/fainted) */
  party: string;
  hp: number;
  maxHp: number;
}

/** 타입 뱃지: 한글이 박힌 type_<id>.png 를 그대로 쓴다 (킷 GUIDE 3장 5번) */
function typeBadge(type: string): HTMLImageElement {
  const img = el('img', '');
  img.src = `${ART}type_${type.toLowerCase()}.png`;
  img.alt = type;
  return img;
}

/** 몬스터볼 그림 */
function ballImage(state: string): HTMLImageElement {
  const img = el('img', '');
  img.src = `${ART}ball_${state}.png`;
  img.alt = BALL_LABELS[state] ?? state;
  return img;
}

/** 한쪽 HUD. 자리와 치수는 index.html 의 .hud 규칙이 맡는다 (킷의 BattleHud) */
class Hud {
  private readonly root: HTMLElement;
  private readonly art: HTMLImageElement;
  private readonly trainer: HTMLElement;
  private readonly trainerArt: HTMLImageElement;
  private readonly name: HTMLElement;
  private readonly types: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly damage: HTMLElement;
  private readonly num: HTMLElement;
  private readonly party: HTMLElement;
  private readonly team: HTMLElement;
  private readonly shown: Shown = { who: null, label: '', types: '', party: '', hp: -1, maxHp: 1 };
  /** 숫자 칸에 지금 보이는 값 (피해를 입으면 세는 중일 수 있다) */
  private counting = 0;
  private countRaf = 0;

  /**
   * @param field HUD 를 얹을 필드 칸 (#field)
   * @param side 0 = 왼쪽, 1 = 오른쪽
   */
  constructor(field: HTMLElement, side: Side) {
    this.root = el('div', `hud hud--${side === 0 ? 'left' : 'right'}`);

    // 얼굴: 뒤판 → 그림 → 테두리 (킷 GUIDE 5장). 뒤판·테두리 그림은 index.html 이 넣는다.
    const face = el('div', 'hud-portrait');
    this.art = el('img', 'art');
    this.art.alt = '';
    this.art.draggable = false;
    face.append(el('div', 'bg'), this.art, el('div', 'frame'));

    // 트레이너 자리. 킷에 트레이너 그림이 없어 비워 두고, setTrainer 로 그림을 받으면 그때 보인다.
    this.trainer = el('div', 'hud-trainer');
    this.trainer.hidden = true;
    this.trainerArt = el('img', 'art');
    this.trainerArt.alt = '';
    this.trainer.append(el('div', 'bg'), this.trainerArt, el('div', 'frame'));

    this.name = el('div', 'hud-name');
    this.types = el('div', 'hud-types');

    // HP 바: 빈 칸(hp_bg) → 잔상 → 지금 HP → 테두리 → 숫자 (킷 GUIDE 5장)
    this.bar = el('div', 'hp');
    this.bar.dataset.level = 'green';
    const track = el('div', 'track');
    this.damage = el('div', 'damage');
    this.fill = el('div', 'fill');
    track.append(this.damage, this.fill);
    this.num = el('span', 'hp-num', '0');
    this.bar.append(track, el('div', 'frame'), this.num);

    // 볼 줄. 오른쪽 HUD 는 줄이 뒤집혀 팀 태그가 화면 가운데 쪽에 온다 (index.html 참고).
    this.party = el('div', 'hud-party');
    this.team = el('span', 'hud-team', SIDE_LABELS[side]);
    this.party.append(this.team);

    this.root.append(face, this.trainer, this.name, this.types, this.bar, this.party);
    field.append(this.root);
  }

  /** 배틀이 없으면(선택 화면·기술시연) 숨긴다 */
  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  /** 트레이너 그림 (1x 28×19 창). 킷에 그림이 없어 넣기 전까지는 자리가 비어 있다. */
  setTrainer(url: string): void {
    this.trainerArt.src = url;
    this.trainer.hidden = false;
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
    const label = labelOf(shown);
    if (label !== this.shown.label) {
      this.shown.label = label;
      this.name.textContent = label;
    }
    // 타입은 일루전이 풀리거나 메가진화할 때 바뀐다.
    const types = shown.shownTypes.join(' ');
    if (types !== this.shown.types) {
      this.shown.types = types;
      this.types.replaceChildren(...shown.shownTypes.map((type) => typeBadge(type)));
    }
    // 교체해 들어오면 HP 는 애니메이션 없이 새로 맞춘다 (킷의 instant).
    this.setHp(p.hp, p.maxHp, swapped || instant);

    const party = partyOf(p, team);
    const key = party.join(' ');
    if (key !== this.shown.party) {
      this.shown.party = key;
      // 팀 태그는 그대로 두고 볼 그림만 갈아 끼운다.
      this.party.replaceChildren(...party.map((state) => ballImage(state)), this.team);
    }
  }

  /**
   * HP 를 맞춘다. 값이 그대로면 아무것도 하지 않는다 (매 프레임 불리므로).
   * 피해를 입으면 본 바가 160ms 동안 8칸으로 끊어 줄고, 잔상이 450ms 뒤에 따라오고,
   * 숫자가 400ms 동안 이전 값에서 새 값으로 센다 (킷 GUIDE 8장).
   */
  private setHp(hp: number, maxHp: number, instant: boolean): void {
    if (!instant && hp === this.shown.hp && maxHp === this.shown.maxHp) return;
    const prev = this.shown.hp;
    this.shown.hp = hp;
    this.shown.maxHp = maxHp;
    const ratio = maxHp > 0 ? Math.min(1, Math.max(0, hp / maxHp)) : 0;
    this.bar.dataset.level = ratio > HP_YELLOW ? 'green' : ratio > HP_RED ? 'yellow' : 'red';
    const width = `${ratio * 100}%`;

    if (instant) {
      cancelAnimationFrame(this.countRaf);
      this.setNum(hp);
      this.jump(this.fill, width);
      this.jump(this.damage, width);
      return;
    }

    this.fill.style.width = width;
    if (hp < prev) {
      // 잔상은 CSS 의 transition-delay 가 450ms 기다렸다가 따라온다.
      this.damage.style.width = width;
      this.flinch();
    } else {
      // 회복이면 잔상은 곧바로 새 값으로 맞추고 본 바만 늘어난다.
      this.jump(this.damage, width);
    }
    this.countTo(hp);
  }

  /**
   * 애니메이션 없이 곧바로 맞춘다 (킷의 instant 처리).
   * 전환을 끈 채로 한 번 그려야, 전환을 되돌린 뒤에 이전 값으로 튀지 않는다.
   */
  private jump(target: HTMLElement, width: string): void {
    target.style.transition = 'none';
    target.style.width = width;
    void target.offsetWidth; // 강제로 한 번 그린다
    target.style.transition = '';
  }

  /** 맞은 순간 얼굴을 짧게 흔든다. 같은 애니메이션을 다시 걸려면 클래스를 한 번 떼어 내야 한다. */
  private flinch(): void {
    this.root.classList.remove('hit');
    void this.root.offsetWidth;
    this.root.classList.add('hit');
  }

  /** 숫자를 목표값까지 센다 (킷의 _tweenNum 과 같다) */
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

/**
 * 필드 칸에 얹는 배틀 HUD 두 쪽. 렌더 루프에서 update(game) 만 불러 주면 된다.
 * HP 애니메이션은 값이 바뀐 순간에만 걸리므로 매 프레임 불러도 화면이 떨리지 않는다.
 */
export class BattleHud {
  private readonly sides: [Hud, Hud];
  /** 지금 그리고 있는 배틀. 바뀌면 HP 를 애니메이션 없이 새로 맞춘다 */
  private game: Game | null = null;
  private lastTick = 0;

  /** @param field HUD 를 얹을 필드 칸 (#field) */
  constructor(field: HTMLElement) {
    this.sides = [new Hud(field, 0), new Hud(field, 1)];
  }

  /** 트레이너 그림 (왼쪽, 오른쪽). 킷에 그림이 없어 지금은 부르는 곳이 없다. */
  setTrainer(left: string, right: string): void {
    this.sides[0].setTrainer(left);
    this.sides[1].setTrainer(right);
  }

  /** 매 프레임 불린다. 배틀이 없으면(선택 화면·기술시연) 숨긴다. */
  update(game: Game | null): void {
    const live = game !== null && !game.demo;
    for (const hud of this.sides) hud.setVisible(live);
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
  }
}
