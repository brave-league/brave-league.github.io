// 배틀 화면의 메가진화 아이콘: 기술 패널 가운데 위에 놓이고, 직접 조작하는 쪽(왼쪽)의 상태를 보여 준다.
//
// 상태 (Game.megaState):
// - none: 이 팀에 메가진화할 수 있는 포켓몬이 없다 → 아이콘을 숨긴다
// - ready: 지금 누르면 메가진화한다 (맥동하고 눌린다. 기술 쿨타임과는 상관없다)
// - waiting: 할 수 있지만 지금은 아니다 (메가진화할 포켓몬이 나와 있지 않거나, 교체를 기다리는 중)
// - used: 이 배틀에서 이미 메가진화했다 → 흑백으로 남는다
// waiting 과 auto(AI 가 정하는 쪽)는 색을 살린 채 옅게만 한다. 흑백은 '이미 진화했다'에만 쓴다
// (기술 쿨타임이 돌 때 아이콘이 흑백이 되면 못 쓰는 것처럼 보인다. index.html 의 .mega-evo 참고).
// 메가진화를 AI 가 정하는 쪽(교체를 AI 에게 맡긴 쪽)이면 아이콘은 상태만 알려 주고 눌리지 않는다.
import { ASSET_BASE } from '../assets/roster';
import type { Game, MegaMode, MegaState } from '../game/game';
import { el } from './dom';

/** 메가진화 아이콘 그림 (scripts/copy-assets.mjs 가 자료/ui 에서 복사한다) */
const ICON_URL = `${ASSET_BASE}ui/mega-evolution.webp`;
/** 아이콘이 가리키는 쪽. 사람이 조작하는 왼쪽만 보여 준다 */
const SIDE = 0 as const;

export class MegaButton {
  private readonly root: HTMLButtonElement;
  private readonly icon: HTMLImageElement;
  private readonly label: HTMLElement;
  /** 마지막으로 화면에 반영한 상태 (같으면 다시 그리지 않는다) */
  private shown = '';
  private game: Game | null = null;

  /** @param field 아이콘을 얹을 필드 칸 (#field) */
  constructor(field: HTMLElement) {
    this.root = el('button', 'mega-evo');
    this.root.type = 'button';
    this.root.hidden = true;
    this.icon = el('img', '');
    this.icon.src = ICON_URL;
    this.icon.alt = '메가진화';
    this.label = el('span', '', '메가진화');
    this.root.append(this.icon, this.label);
    this.root.addEventListener('click', () => this.game?.requestMega(SIDE));
    field.append(this.root);
  }

  /** 매 프레임 불린다. 배틀이 없으면 아이콘을 숨긴다. */
  update(game: Game | null): void {
    this.game = game;
    if (!game || game.demo) {
      this.apply('none', game ? game.megaMode(SIDE) : 'select');
      return;
    }
    this.apply(game.megaState(SIDE), game.megaMode(SIDE));
  }

  /**
   * @param state Game.megaState
   * @param mode 이 쪽의 메가진화를 누가 정하는지. auto 면 아이콘은 알려 주기만 한다
   */
  private apply(state: MegaState, mode: MegaMode): void {
    const auto = mode === 'auto';
    const key = `${state}|${auto}`;
    if (key === this.shown) return;
    this.shown = key;
    const text =
      state === 'used' ? '메가진화 완료' : auto ? '메가진화 (AI)' : state === 'waiting' ? '메가진화 대기' : '메가진화';
    this.root.hidden = state === 'none';
    this.root.disabled = auto || state !== 'ready';
    // 흑백은 '이미 진화했다'에만 쓴다. waiting 은 색을 살린 채 옅게만 둔다 (기술 쿨타임과 상관없다).
    this.root.classList.toggle('ready', !auto && state === 'ready');
    this.root.classList.toggle('waiting', !auto && state === 'waiting');
    this.root.classList.toggle('used', !auto && state === 'used');
    this.root.classList.toggle('side-ai', auto);
    this.label.textContent = text;
    this.root.title = auto
      ? '이 쪽의 메가진화는 AI 가 정합니다: 포켓몬이 나오면 곧바로 하고, 상성상 손해인 대면에서만 아낍니다'
      : state === 'ready'
        ? '지금 메가진화합니다 (한 배틀에 팀의 한 마리만 할 수 있습니다)'
        : state === 'used'
          ? '이 배틀에서는 이미 메가진화했습니다'
          : '메가진화할 수 있는 포켓몬이 지금 나와 있지 않거나, 교체를 기다리는 중입니다';
  }
}
