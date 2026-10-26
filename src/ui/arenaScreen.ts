// 카지노 > 지하 투기장 예측 화면 (2026-10-21, 규칙 src/app/casino.ts). 사용자가 고른 C안을 세로로 키운 배치:
//  위 '어느 팀이 승리할까?' / 왼쪽 레드·오른쪽 블루 카드(얼굴·이름·타입·특성·지닌 도구·능력치 2×3·기술 4·팀 선택)
//  가운데: 예상 승률·배당 큰 숫자, 승률 띠, 판돈 [−] n G [+] (정보 팝업: 등급별 한도), [예측 시작] / 화면 오른쪽 위 [나가기]
//  팀을 안 고르고 [예측 시작] → '먼저 팀을 골라 주세요' 토스트.
// 화면은 1280×720 한 장 기준 px. 배경 자료/ui/brave_ui_assets/.../02_charcoal_gold.png → assets/ui/casino/arena-bg.png
import { itemIconEl } from '../assets/itemIcon';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import { itemDescription } from '../game/items';
import { ownedStats } from '../app/career';
import {
  BET_LIMITS,
  BET_MIN,
  BET_RANKS,
  BET_STEP,
  clampBet,
  maxBet,
  type ArenaMon,
  type ArenaOdds,
  type ArenaTeam,
} from '../app/casino';
import type { StatKey } from '../game/build';
import { DATA } from '../game/data';
import { rankLabel, rankOf } from '../app/ranks';
import type { CareerPlayer } from '../shared/types';
import { el } from './dom';
import { hoverPopup } from './touchInput';
import './arenaScreen.css';

/** 능력치 표시 순서: 2개씩 3줄 */
const STAT_ROWS: [StatKey, string][][] = [
  [
    ['hp', 'HP'],
    ['atk', '공격'],
  ],
  [
    ['def', '방어'],
    ['spa', '특공'],
  ],
  [
    ['spd', '특방'],
    ['spe', '스피드'],
  ],
];

export interface ArenaScreenOptions {
  red: ArenaMon;
  blue: ArenaMon;
  odds: ArenaOdds;
  player: CareerPlayer;
  /** [예측 시작] (팀·판돈 확정). 오류를 던지면 토스트로 보여 준다. */
  onStart: (pick: ArenaTeam, bet: number) => Promise<void>;
  /** [나가기] (횟수를 쓰지 않는다) */
  onExit: () => void;
}

const typeKo = (type: string): string => DATA.types[type]?.ko ?? type;
const typeIcon = (type: string): string => `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;

export class ArenaScreen {
  readonly root = el('div', 'arena-screen');
  private pick: ArenaTeam | null = null;
  private bet: number;
  private busy = false;
  private readonly cards: Record<ArenaTeam, HTMLElement>;
  private readonly amount = el('span', 'arena-amt');
  private readonly minus = el('button', 'arena-step', '−');
  private readonly plus = el('button', 'arena-step', '+');
  /** + 위의 '최대치': 걸 수 있는 최대 금액으로 (2026-10-26) */
  private readonly maxButton = el('button', 'arena-max', '최대치');
  private readonly start = el('button', 'arena-start', '예측 시작');
  private readonly toast = el('div', 'arena-toast');
  private toastTimer = 0;

  constructor(private readonly options: ArenaScreenOptions) {
    this.bet = clampBet(BET_MIN, options.player);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '지하 투기장');
    this.root.style.setProperty('--arena-bg', `url("${ASSET_BASE}ui/casino/arena-bg.png")`);
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.cards = { red: this.card('red', options.red), blue: this.card('blue', options.blue) };
    this.root.append(el('h1', 'arena-title', '어느 팀이 승리할까?'), this.cards.red, this.center(), this.cards.blue, this.toast);
    this.refresh();
  }

  show(): void {
    if (this.root.isConnected) return;
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
  }

  close(): void {
    window.removeEventListener('keydown', this.onKey, true);
    window.clearTimeout(this.toastTimer);
    this.root.remove();
  }

  /** probe·디버그용 */
  state(): { pick: ArenaTeam | null; bet: number; max: number; busy: boolean } {
    return { pick: this.pick, bet: this.bet, max: maxBet(this.options.player), busy: this.busy };
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape' || this.busy) return;
    event.preventDefault();
    event.stopPropagation();
    this.options.onExit();
  };

  // ---- 카드 ----

  private card(team: ArenaTeam, mon: ArenaMon): HTMLElement {
    const { entry, owned } = mon;
    const card = el('section', `arena-card is-${team}`);
    card.dataset.team = team;
    const head = el('header', 'arena-card-head');
    head.append(el('span', 'arena-team', team === 'red' ? '레드팀' : '블루팀'), el('span', 'arena-lv', `Lv.${owned.level}`));

    const top = el('div', 'arena-top');
    const face = document.createElement('img');
    face.className = 'arena-face';
    face.src = portraitUrl(entry, owned.shiny, owned.gender === 'female');
    face.alt = '';
    face.draggable = false;
    const id = el('div', 'arena-id');
    const types = el('div', 'arena-types');
    for (const type of entry.types) {
      const badge = el('span', 'arena-type');
      badge.dataset.type = type;
      const icon = document.createElement('img');
      icon.src = typeIcon(type);
      icon.alt = '';
      badge.append(icon, el('span', '', typeKo(type)));
      types.append(badge);
    }
    id.append(el('h2', 'arena-name', owned.nickname || entry.ko), types);
    top.append(face, id);

    const ability = DATA.abilities[owned.ability];
    const ab = el('p', 'arena-ability');
    ab.append(el('b', '', ability?.ko ?? owned.ability), el('span', '', ability?.koDesc ?? ''));
    // 지닌 도구 (변수: 예상 승률에는 넣지 않는다)
    const held = el('p', 'arena-item');
    const heldHead = el('span', 'arena-item-head');
    if (owned.item) {
      heldHead.append(itemIconEl(owned.item), el('b', '', DATA.items[owned.item]?.ko ?? owned.item));
      held.append(heldHead);
      const itemDesc = itemDescription(owned.item);
      if (itemDesc) held.append(el('span', 'arena-item-desc', itemDesc));
    } else {
      heldHead.append(el('b', '', '지닌 도구 없음'));
      held.append(heldHead);
    }

    const moves = el('ul', 'arena-moves');
    for (const moveId of owned.moves) {
      const move = DATA.moves[moveId];
      const li = el('li', 'arena-move');
      li.dataset.move = moveId;
      const icon = document.createElement('img');
      icon.src = typeIcon(move?.type ?? 'Normal');
      icon.alt = '';
      li.append(icon, el('span', '', move?.ko ?? moveId), el('b', '', move && move.category !== 'Status' && move.power > 0 ? String(move.power) : '—'));
      moves.append(li);
    }

    const pick = el('button', 'arena-pick', `${team === 'red' ? '레드팀' : '블루팀'} 선택`);
    pick.type = 'button';
    pick.dataset.pick = team;
    pick.addEventListener('click', () => {
      if (this.busy) return;
      this.pick = team;
      this.refresh();
    });

    const desc = el('div', 'arena-desc');
    desc.append(ab, held);
    card.append(head, top, desc, this.statGrid(mon), moves, pick);
    return card;
  }

  /** 육각형 대신 2개씩 3줄 (2026-10-24). 카드의 세로 공간을 적게 쓴다. */
  private statGrid(mon: ArenaMon): HTMLElement {
    const stats = ownedStats(mon.entry, mon.owned);
    const grid = el('div', 'arena-stats');
    for (const row of STAT_ROWS) {
      for (const [key, label] of row) {
        const cell = el('div', 'arena-stat');
        cell.dataset.stat = key;
        cell.append(el('span', 'arena-stat-label', label), el('strong', 'arena-stat-value', String(stats[key])));
        grid.append(cell);
      }
    }
    return grid;
  }

  // ---- 가운데 ----

  private center(): HTMLElement {
    const center = el('div', 'arena-center');
    const { odds } = this.options;
    const rate = (team: ArenaTeam): HTMLElement => {
      const box = el('div', `arena-rate is-${team}`);
      box.dataset.rate = team;
      const win = team === 'red' ? odds.redWin : odds.blueWin;
      const mult = team === 'red' ? odds.redOdds : odds.blueOdds;
      box.append(el('small', '', '예상 승률'), el('strong', 'arena-rate-win', `${Math.round(win * 100)}%`), el('em', 'arena-rate-odds', `배당 ×${mult.toFixed(2)}`));
      return box;
    };
    const versus = el('div', 'arena-versus');
    versus.append(rate('red'), el('div', 'arena-vs', 'VS'), rate('blue'));
    const tug = el('div', 'arena-tug');
    const red = el('div', 'arena-tug-red');
    red.style.width = `${Math.round(odds.redWin * 100)}%`;
    tug.append(red, el('div', 'arena-tug-blue'));

    const bet = el('div', 'arena-bet');
    const row = el('div', 'arena-bet-row');
    this.minus.type = 'button';
    this.minus.dataset.action = 'minus';
    this.minus.setAttribute('aria-label', `${BET_STEP} G 줄이기`);
    this.minus.addEventListener('click', () => this.step(-BET_STEP));
    this.plus.type = 'button';
    this.plus.dataset.action = 'plus';
    this.plus.setAttribute('aria-label', `${BET_STEP} G 늘리기`);
    this.plus.addEventListener('click', () => this.step(BET_STEP));
    this.maxButton.type = 'button';
    this.maxButton.dataset.action = 'max';
    this.maxButton.setAttribute('aria-label', '걸 수 있는 최대 금액으로');
    this.maxButton.addEventListener('click', () => {
      if (this.busy) return;
      this.bet = clampBet(maxBet(this.options.player), this.options.player);
      this.refresh();
    });
    // + 버튼 바로 위에 '최대치' (줄 높이는 그대로 두려고 위로 띄운다)
    const plusWrap = el('span', 'arena-step-wrap');
    plusWrap.append(this.maxButton, this.plus);
    row.append(this.minus, this.amount, plusWrap, this.info());
    this.start.type = 'button';
    this.start.dataset.action = 'start';
    this.start.addEventListener('click', () => void this.begin());
    bet.append(el('span', 'arena-bet-label', `배팅 금액 (${BET_STEP} G 단위)`), row);
    if (maxBet(this.options.player) === 0) bet.append(el('p', 'arena-broke', `가진 돈이 ${BET_MIN.toLocaleString('ko-KR')} G 보다 적어 걸 수 없습니다.`));
    bet.append(this.start);

    const exit = el('button', 'arena-exit', '나가기');
    exit.type = 'button';
    exit.dataset.action = 'exit';
    exit.addEventListener('click', () => {
      if (!this.busy) this.options.onExit();
    });
    // 승률 띠 밑 안내 (사용자 지시 2026-10-21)
    const note = el('p', 'arena-tug-note', '지닌 도구는 승률계산에 포함되어 있지 않습니다.');
    center.append(versus, tug, note, bet);
    // [나가기]는 화면 오른쪽 위 (사용자 지시 2026-10-21)
    this.root.append(exit);
    return center;
  }

  /** (정보): 올리면 등급별 판돈 한도 팝업 */
  private info(): HTMLElement {
    const wrap = el('span', 'arena-info');
    wrap.tabIndex = 0;
    wrap.dataset.arenaInfo = '';
    wrap.append(el('span', 'arena-info-label', 'ⓘ 정보'));
    const tip = el('div', 'arena-info-tip');
    tip.append(el('strong', '', '배팅 한도'));
    const list = el('ul', '');
    for (const rank of BET_RANKS) {
      const li = el('li', rank === rankOf(this.options.player.rank) ? 'is-mine' : '', rankLabel(rank));
      li.append(el('b', '', `최대 ${BET_LIMITS[rank].toLocaleString('ko-KR')} G`));
      list.append(li);
    }
    tip.append(list, el('p', '', `최소 ${BET_MIN.toLocaleString('ko-KR')} G · 가진 돈보다 많이 걸 수 없습니다.`));
    wrap.append(tip);
    // 마우스는 올리면, 터치는 탭하면 열린다 (touchInput.ts)
    hoverPopup(wrap);
    wrap.addEventListener('focus', () => wrap.classList.add('is-open'));
    wrap.addEventListener('blur', () => wrap.classList.remove('is-open'));
    return wrap;
  }

  private step(delta: number): void {
    if (this.busy) return;
    this.bet = clampBet(this.bet + delta, this.options.player);
    this.refresh();
  }

  private refresh(): void {
    const max = maxBet(this.options.player);
    this.amount.textContent = `${this.bet.toLocaleString('ko-KR')} G`;
    this.amount.dataset.bet = String(this.bet);
    this.minus.disabled = this.busy || this.bet <= BET_MIN || max === 0;
    this.plus.disabled = this.busy || this.bet >= max;
    this.maxButton.disabled = this.busy || max === 0 || this.bet >= max;
    this.start.disabled = this.busy || max === 0;
    for (const team of ['red', 'blue'] as ArenaTeam[]) {
      const card = this.cards[team];
      const on = this.pick === team;
      card.classList.toggle('is-picked', on);
      const button = card.querySelector<HTMLButtonElement>('.arena-pick')!;
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', String(on));
      button.textContent = `${on ? '✔ ' : ''}${team === 'red' ? '레드팀' : '블루팀'} 선택`;
    }
  }

  private showToast(text: string): void {
    this.toast.textContent = text;
    this.toast.classList.remove('is-on');
    void this.toast.offsetWidth;
    this.toast.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('is-on'), 1600);
  }

  private async begin(): Promise<void> {
    if (this.busy) return;
    if (!this.pick) {
      this.showToast('먼저 팀을 골라 주세요');
      return;
    }
    if (maxBet(this.options.player) === 0) return;
    this.busy = true;
    this.refresh();
    try {
      await this.options.onStart(this.pick, this.bet);
    } catch (error) {
      this.busy = false;
      this.refresh();
      this.showToast(error instanceof Error ? error.message : '시작하지 못했습니다.');
    }
  }
}
