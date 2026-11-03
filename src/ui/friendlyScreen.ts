// 봄·가을 친선전 출전 선택 (2026-10-21 E안: 왼쪽 내 6카드 · 가운데 선택 3슬롯 · 오른쪽 상대 6카드).
// - 왼쪽: 친선전 스쿼드 3~6마리 큰 카드. 3마리를 고르면 초록 카드 + 출전 순서 1·2·3, 마지막 선택에 노란 화살표.
// - 오른쪽: 상대 6마리. 이름·레벨·타입만 보이고, 어느 3마리를 낼지는 ? 로 가린다.
// - 가운데: 안내문 + 선택한 3마리 슬롯 + VS + 3vs3 단판/보상.
// - 배경: 자료/ui/web_motion_asset (src/ui/braveMotion.ts) 움직이는 배경.
// - [출전]은 토요일(today)에만. [스쿼드 바꾸기]는 현재 파티에서 3~6마리를 다시 고른다.
import { itemIconEl } from '../assets/itemIcon';
import { canParticipate, participationBlockReason } from '../app/fatigue';
import { ASSET_BASE, portraitUrl, type RosterEntry } from '../assets/roster';
import {
  FRIENDLY_SQUAD_MIN,
  FRIENDLY_SQUAD_SIZE,
  FRIENDLY_TEAM_MIN,
  FRIENDLY_TEAM_SIZE,
  friendlyStatusText,
  type FriendlyGameResult,
  type FriendlyStatus,
  type FriendlyWeekPlan,
} from '../app/friendly';
import { LEAGUE_KO, type LeagueMember } from '../app/league';
import { DATA } from '../game/data';
import type { Tactics } from '../game/tactics';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { createBraveMotion, type BraveMotion } from './braveMotion';
import { el } from './dom';
import { fatigueGauge } from './fatigueGauge';
import { confirmSky } from './skyDialog';
import { movesButtonFor } from './movesDialog';
import { tacticsButtonFor } from './tacticsDialog';
import './friendlyScreen.css';

export interface FriendlyTrainerInfo {
  name: string;
  /** 플레이어는 프로필 아바타 URL, 상대는 assets 기준 경로. 없으면 글자 placeholder */
  image: string | null;
}

export interface FriendlyScreenOptions {
  career: CareerSaveV1;
  /** 왼쪽 위 트레이너 (플레이어 이름·아바타) */
  playerTrainer: FriendlyTrainerInfo;
  /** 목장 전체 (스쿼드 다시 고르기용) */
  party: OwnedPokemon[];
  /** 저장된 3~6마리 스쿼드 (3마리 미만이면 빈 배열 → 스쿼드 선택부터) */
  squad: OwnedPokemon[];
  plan: FriendlyWeekPlan;
  status: FriendlyStatus;
  /** 이번 주 친선전 3판 2선 경기 결과 (없으면 0-0부터) */
  series: FriendlyGameResult[];
  /** 기록칸 수: 친선전 3판 2선, 리그 결승 5판 3선 */
  seriesFormat?: 'best-of-3' | 'best-of-5';
  /** 화면 제목 (기본 친선전, 리그 결승은 리그 결승) */
  title?: string;
  /** 상단 형식 문구 */
  subtitle?: string;
  /** 상단 날짜/안내 문구 (기본 주차·요일) */
  dateLabel?: string;
  /** 경기 사이에 보여 줄 안내 (예: 1차전 승리 · 1승 0패) */
  notice?: string;
  byKey: Map<string, RosterEntry>;
  /** 6마리 스쿼드 저장. 실패하면 던진다. */
  onSquadChange: (ids: string[]) => Promise<void>;
  /** 카드의 [작전] 저장. 실패하면 던진다. */
  onChangeTactics: (monId: string, tactics: Tactics) => Promise<void>;
  /** 3마리 출전. 실패하면 던진다. */
  onStart: (ids: string[]) => Promise<void>;
  /** [나가기]·Esc (턴을 쓰지 않는다) */
  onExit: () => void;
  /** 튜토리얼 모드 (2026-10-25): 시리즈 칸·스쿼드 바꾸기·Esc 나가기를 숨기고 단판 전용으로 쓴다 */
  tutorial?: boolean;
  /** 출전 마리 수 범위 (2026-10-26 스토리 배틀). 비우면 1~3 (튜토리얼은 3) */
  pickMin?: number;
  pickMax?: number;
  /** 나가기를 막는다 (스토리 배틀: 반드시 싸운다). 스쿼드 바꾸기는 된다 */
  noExit?: boolean;
  /** 시리즈(3판 2선) 칸을 숨긴다 (단판) */
  singleMatch?: boolean;
  /** 시리즈 판 수 (스토리 배틀: 3·5·7). 있으면 seriesFormat 대신 쓴다 */
  seriesGames?: number;
  /** 가운데 아래 굵은 글 (기본: 친선전 '승리 1,000 G' / 결승 '리그 결승') */
  metaText?: string;
  /** 배틀팩토리 정보 제한 (2026-10-31): 공개 마리 수·선봉·첫 기술만 보여 준다 */
  foeIntel?: { reveal: number; lead: boolean; firstMove: boolean; note?: string };
  /** 배틀팩토리처럼 상태 문구를 숨긴다 */
  hideStatus?: boolean;
  /**
   * 기권 (2026-10-26): 있으면 오른쪽 위에 [기권하기]. 한 번 더 묻고 '예'면 부른다.
   * 부르는 쪽이 패배(시리즈면 남은 판 모두 패배)로 처리하고 이 화면을 닫는다. 실패하면 던진다.
   */
  onForfeit?: () => Promise<void>;
}

type Mode = 'battle' | 'squad';

export class FriendlyScreen {
  readonly root = el('div', 'friendly-screen');
  private readonly canvas = document.createElement('canvas');
  private readonly content = el('div', 'friendly-content');
  private motion: BraveMotion | null = null;
  private closed = false;
  private mode: Mode;
  private squad: OwnedPokemon[];
  private selected: string[] = [];
  private focus: string | null = null;
  private draft: string[];
  private busy = false;
  private error = '';

  constructor(private readonly options: FriendlyScreenOptions) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', this.options.title ?? '친선전');
    this.root.style.setProperty('--friendly-bg', `url("${ASSET_BASE}ui/brave/motion/background.png")`);
    this.canvas.className = 'friendly-motion';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.root.append(this.canvas, this.content);
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('wheel', (event) => event.stopPropagation());
    this.squad = options.squad.length >= FRIENDLY_SQUAD_MIN ? [...options.squad] : [];
    this.mode = this.squad.length >= FRIENDLY_SQUAD_MIN ? 'battle' : 'squad';
    this.draft = this.squad.map((mon) => mon.id);
    this.render();
  }

  show(): void {
    if (this.root.isConnected) return;
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    void this.startMotion();
  }

  close(): void {
    this.closed = true;
    window.removeEventListener('keydown', this.onKey, true);
    this.motion?.destroy();
    this.motion = null;
    this.root.remove();
  }

  /** probe·디버그용 */
  state(): { mode: Mode; selected: string[]; squad: string[]; week: number; league: string; status: string } {
    return {
      mode: this.mode,
      selected: [...this.selected],
      squad: this.squad.map((mon) => mon.id),
      week: this.options.plan.week,
      league: this.options.plan.league,
      status: this.options.status.kind,
    };
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape' || this.busy) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.options.tutorial) return;
    if (this.mode === 'squad' && this.squad.length >= FRIENDLY_SQUAD_MIN) {
      this.mode = 'battle';
      this.error = '';
      this.render();
      return;
    }
    if (this.options.noExit) return;
    this.options.onExit();
  };

  private async startMotion(): Promise<void> {
    try {
      const scene = await createBraveMotion({
        canvas: this.canvas,
        backgroundUrl: `${ASSET_BASE}ui/brave/motion/background.png`,
        ballUrl: `${ASSET_BASE}ui/brave/motion/pokeball.png`,
        options: { ballOpacity: 0.08 },
        autoplay: !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
      });
      if (this.closed) {
        scene.destroy();
        return;
      }
      this.motion = scene;
      this.canvas.classList.add('is-ready');
    } catch (error) {
      console.warn('친선전 배경 모션을 시작하지 못했습니다', error);
    }
  }

  private render(): void {
    this.content.replaceChildren();
    if (this.mode === 'squad') {
      this.content.append(this.buildSquad());
      return;
    }
    this.content.append(this.buildTop(), this.buildBoard(), this.buildFoot());
    if (this.error) this.content.append(el('p', 'friendly-error', this.error));
  }

  // ---- 상단 ----

  private buildTop(): HTMLElement {
    const plan = this.options.plan;
    const status = this.options.status;
    const top = el('header', 'friendly-top');
    const left = this.buildTrainerHeader(this.options.playerTrainer, 'player');
    const right = this.buildTrainerHeader(
      { name: plan.trainer.name || '상대 트레이너', image: plan.trainer.image },
      'opponent',
      plan.trainer.color,
    );

    const center = el('div', 'friendly-top-center');
    const tabs = el('div', 'friendly-tabs');
    tabs.append(
      el('span', 'friendly-tab is-active', this.options.title ?? '친선전'),
      el('span', 'friendly-tab', this.options.subtitle ?? (this.options.seriesFormat === 'best-of-5' ? '3 vs 3 · 5판 3선' : '3 vs 3 · 3판 2선')),
    );
    const vs = this.buildVs();
    vs.classList.add('is-top');
    const date = el(
      'p',
      'friendly-top-date',
      this.options.dateLabel ?? `${status.seasonName} ${plan.week}주차 토요일 · ${LEAGUE_KO[plan.league]}`,
    );
    center.append(tabs, vs, date);

    top.append(left, center, right);
    if (this.options.onForfeit && !this.options.tutorial) {
      const forfeit = el('button', 'friendly-forfeit', '기권하기');
      forfeit.type = 'button';
      forfeit.dataset.action = 'forfeit';
      forfeit.disabled = this.busy;
      forfeit.addEventListener('click', () => void this.forfeit());
      top.append(forfeit);
    }
    return top;
  }

  private async forfeit(): Promise<void> {
    if (this.busy || !this.options.onForfeit) return;
    const series = this.options.singleMatch ? '' : ' (남은 판도 모두 패배로 처리됩니다)';
    const yes = await confirmSky(`기권하면 이 경기는 패배로 처리됩니다.${series}\n정말 기권하시겠습니까?`, document.body, { yes: '예', no: '아니오' });
    if (!yes || this.busy) return;
    this.busy = true;
    this.error = '';
    this.render();
    try {
      await this.options.onForfeit();
    } catch (error) {
      this.error = error instanceof Error ? error.message : '기권하지 못했습니다.';
      this.busy = false;
      if (this.root.isConnected) this.render();
    }
  }

  /** 양쪽 위 트레이너: 초상화 + 밑에 이름 (2026-10-22 사용자 지시) */
  private buildTrainerHeader(
    trainer: FriendlyTrainerInfo,
    side: 'player' | 'opponent',
    color?: string,
  ): HTMLElement {
    const wrap = el('div', `friendly-trainer is-${side}`);
    if (color) wrap.style.setProperty('--foe-color', color);
    const face = el('span', 'friendly-trainer-face');
    const name = trainer.name || (side === 'player' ? '나' : '상대 트레이너');
    const fallback = () => {
      face.replaceChildren(document.createTextNode(name.slice(0, 1) || '?'));
      face.classList.add('is-empty');
    };
    if (trainer.image) {
      const img = document.createElement('img');
      // 안정적인 그림 주소는 캐시를 그대로 쓴다 (매번 ?v=Date.now() 를 붙이면 모바일에서 다시 받아 늦게 뜬다).
      img.src = side === 'opponent' ? `${ASSET_BASE}${trainer.image}` : trainer.image;
      img.alt = name;
      img.draggable = false;
      img.addEventListener('error', fallback);
      face.append(img);
    } else {
      fallback();
    }
    wrap.append(face, el('span', 'friendly-trainer-name', name));
    return wrap;
  }

  // ---- 본문 ----

  private buildBoard(): HTMLElement {
    const board = el('div', 'friendly-board');
    const left = el('div', 'friendly-left');
    this.squad.forEach((mon, index) => left.append(this.playerCard(mon, index)));

    const center = el('div', 'friendly-center');
    const instruction = el('div', 'friendly-instruction');
    instruction.append(
      document.createTextNode('싸울 포켓몬을 '),
      el('br', ''),
      el('b', '', this.minPick >= this.maxPick ? `${this.maxPick}마리` : `${this.minPick}~${this.maxPick}마리`),
      document.createTextNode(' 선택해 주십시오.'),
    );
    // 2026-10-25 사용자 지시: 출전 가능하다는 성공 문구는 뺀다. 못 하는 이유는 그대로 보여 준다.
    const status = el('p', `friendly-status is-${this.options.status.kind}`, friendlyStatusText(this.options.status));
    // 안내문은 예전 상대 초상화가 있던 가운데 아래로, VS 는 위 트레이너 초상화 사이로 (2026-10-22).
    if (!this.options.tutorial && !this.options.singleMatch) center.append(this.buildSeries());
    center.append(this.buildSlots(), this.buildMeta(), instruction);
    if (!this.options.hideStatus && this.options.status.kind !== 'today') center.prepend(status);
    if (this.options.notice) center.append(el('p', 'friendly-series-notice', this.options.notice));
    if (this.options.foeIntel?.note) center.append(el('p', 'friendly-series-notice', this.options.foeIntel.note));

    const right = el('div', 'friendly-right');
    this.options.plan.members.forEach((member, index) => right.append(this.foeCard(member, index)));

    board.append(left, center, right);
    return board;
  }

  /** 브레이브는 리그 규칙처럼 양쪽 Lv.50 상한 — 화면에도 경기 레벨을 보여 준다. */
  private levelOf(level: number): number {
    return this.options.plan.league === 'brave' ? Math.min(50, level) : level;
  }

  /**
   * 초상화. 이로치/암컷/폼 그림이 없어 깨지면 기본 모습 초상화로 한 번 더 시도하고,
   * 그것도 없으면 깨진 아이콘 대신 숨긴다 (2026-10-22 리그 설정 폼 깨짐).
   */
  private portrait(entry: RosterEntry, shiny: boolean, female: boolean): HTMLImageElement {
    const img = document.createElement('img');
    img.src = portraitUrl(entry, shiny, female);
    img.alt = entry.ko;
    img.draggable = false;
    img.addEventListener('error', () => {
      const fallback = `${ASSET_BASE}portrait/${entry.portrait ? entry.key : entry.no}.png`;
      if (!img.dataset.fallback && img.src !== fallback) {
        img.dataset.fallback = '1';
        img.src = fallback;
        return;
      }
      img.style.visibility = 'hidden';
    });
    return img;
  }

  private playerCard(mon: OwnedPokemon, slot: number): HTMLElement {
    const entry = this.options.byKey.get(mon.speciesKey);
    const order = this.selected.indexOf(mon.id);
    const blocked = canParticipate(mon) ? null : (participationBlockReason(mon) ?? '행동불가');
    const picked = order >= 0 && !blocked;
    // 카드 안에 [작전] 버튼을 넣어야 해서 <button> 대신 role=button 으로 만든다 (2026-10-25).
    const card = el('div', `friendly-card${picked ? ' is-picked' : ''}${this.focus === mon.id ? ' is-focus' : ''}`);
    card.dataset.id = mon.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    if (blocked) {
      card.classList.add('is-blocked');
      card.setAttribute('aria-disabled', 'true');
    }
    card.setAttribute('aria-pressed', String(picked));
    card.append(el('span', 'friendly-no', String(slot + 1)));

    const main = el('span', 'friendly-main');
    const name = el('span', 'friendly-name');
    name.append(document.createTextNode(entry?.ko ?? mon.speciesKey), el('i', 'friendly-lv', `Lv.${this.levelOf(mon.level)}`));
    main.append(name);

    const sub = el('span', 'friendly-sub');
    if (mon.item) {
      const icon = itemIconEl(mon.item);
      icon.classList.add('friendly-item');
      sub.append(icon, el('span', 'friendly-item-name', DATA.items[mon.item]?.ko ?? mon.item));
    }
    sub.append(this.typeIcons(entry?.types ?? []));
    const gender = mon.gender === 'male' ? '♂' : mon.gender === 'female' ? '♀' : '';
    if (gender) sub.append(el('i', `friendly-gender${mon.gender === 'male' ? ' is-male' : ''}`, gender));
    main.append(sub);
    // 경기는 피로도를 쓴다 — 피로도 게이지 (2026-10-29)
    main.append(fatigueGauge(mon));

    const face = el('span', 'friendly-face');
    if (entry) face.append(this.portrait(entry, mon.shiny, mon.gender === 'female'));
    // [작전]은 초상화 바로 왼쪽(카드 오른쪽 아래)에 겹치지 않게 얹는다.
    const tactics = tacticsButtonFor(mon, entry?.ko ?? mon.speciesKey, this.options.onChangeTactics);
    tactics.classList.add('friendly-tactics');
    // [기술]은 [작전] 왼쪽 (2026-11-03): 배운 기술과 설명을 본다
    const moves = movesButtonFor(mon, mon.nickname || entry?.ko || mon.speciesKey);
    moves.classList.add('friendly-tactics', 'friendly-moves');
    card.append(main, face, moves, tactics);

    if (picked) card.append(el('span', 'friendly-order', String(order + 1)));
    card.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('.friendly-tactics')) return;
      if (!this.busy && !blocked) this.toggle(mon.id);
    });
    card.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if ((event.target as HTMLElement).closest('.friendly-tactics')) return;
      event.preventDefault();
      if (!this.busy && !blocked) this.toggle(mon.id);
    });
    return card;
  }

  private foeCard(member: LeagueMember, index = 0): HTMLElement {
    const intel = this.options.foeIntel;
    const known = !intel || index < intel.reveal;
    const card = el('div', `friendly-foe${known ? '' : ' is-hidden'}`);
    if (!known) {
      card.append(el('span', 'friendly-foe-hidden', '?'));
      return card;
    }
    const entry = this.options.byKey.get(member.species);
    const face = el('span', 'friendly-face');
    if (entry) face.append(this.portrait(entry, member.shiny, member.gender === 'female'));
    const main = el('span', 'friendly-main');
    const name = el('span', 'friendly-name');
    name.append(document.createTextNode(entry?.ko ?? member.species), el('i', 'friendly-lv', `Lv.${this.levelOf(member.level)}`));
    if (intel?.lead && index === 0) name.append(el('span', 'friendly-foe-lead', '선봉'));
    main.append(name, this.typeIcons(entry?.types ?? []));
    if (intel?.firstMove && index === 0) {
      const first = DATA.moves[member.moves[0]]?.ko;
      if (first) main.append(el('span', 'friendly-first', `첫 기술 · ${first}`));
    }
    card.append(face, main);
    if (!intel) card.append(el('span', 'friendly-foe-lock', '?'));
    return card;
  }

  private typeIcons(types: string[]): HTMLElement {
    const wrap = el('span', 'friendly-types');
    for (const type of types) {
      const img = document.createElement('img');
      img.className = 'friendly-type';
      img.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
      img.alt = type;
      img.draggable = false;
      wrap.append(img);
    }
    return wrap;
  }

  private buildSlots(): HTMLElement {
    const slots = el('div', 'friendly-slots');
    for (let index = 0; index < this.maxPick; index += 1) {
      const id = this.selected[index];
      const mon = id ? this.squad.find((other) => other.id === id) : undefined;
      const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
      const slot = el('div', `friendly-slot${mon ? ' is-filled' : ''}`);
      if (mon && entry) {
        slot.append(this.portrait(entry, mon.shiny, mon.gender === 'female'), el('span', 'friendly-order', String(index + 1)));
      } else {
        slot.append(el('span', 'friendly-empty', '?'));
      }
      slots.append(slot);
    }
    return slots;
  }

  private buildVs(): HTMLElement {
    const vs = el('div', 'friendly-vs');
    vs.append(el('span', '', 'VS'));
    return vs;
  }

  /** VS 옆/팀 선택 위에 시리즈 현재 승·패와 경기별 결과칸 (2026-10-23). */
  /** 시리즈 판 수 (3판 2선 = 3) */
  private get seriesTotal(): number {
    return this.options.seriesGames ?? (this.options.seriesFormat === 'best-of-5' ? 5 : 3);
  }

  private buildSeries(): HTMLElement {
    const total = this.seriesTotal;
    const wins = this.options.series.filter((result) => result === 'W').length;
    const losses = this.options.series.filter((result) => result === 'L').length;
    const wrap = el('div', 'friendly-series');
    const head = el('div', 'friendly-series-head');
    head.append(
      el('span', 'friendly-series-format', `${total}판 ${Math.floor(total / 2) + 1}선`),
      el('span', 'friendly-series-score', `${wins}승 ${losses}패`),
    );
    const cells = el('div', 'friendly-series-cells');
    for (let index = 0; index < total; index += 1) {
      const result = this.options.series[index];
      const cell = el(
        'span',
        `friendly-series-cell${result === 'W' ? ' is-win' : result === 'L' ? ' is-loss' : result === 'D' ? ' is-draw' : ''}`,
        result === 'W' ? '승' : result === 'L' ? '패' : result === 'D' ? '무' : '–',
      );
      cell.dataset.game = String(index + 1);
      cells.append(cell);
    }
    wrap.append(head, cells);
    return wrap;
  }

  private buildMeta(): HTMLElement {
    const meta = el('div', 'friendly-meta');
    meta.append(
      document.createTextNode(this.options.subtitle ?? (this.options.seriesFormat === 'best-of-5' ? '3 vs 3 · 5판 3선' : '3 vs 3 · 3판 2선')),
      el('br', ''),
      el('b', '', this.options.metaText ?? (this.options.seriesFormat === 'best-of-5' ? '리그 결승' : '승리 1,000 G')),
    );
    return meta;
  }

  // ---- 하단 ----

  private buildFoot(): HTMLElement {
    const foot = el('footer', 'friendly-foot');
    const left = el('div', 'friendly-foot-left');
    const progress = el('div', 'friendly-progress');
    progress.append(
      el('span', '', `${this.selected.length} / ${this.maxPick} 선택 완료`),
      this.progressBar(),
    );
    const squadBtn = el('button', 'friendly-ghost', '스쿼드 바꾸기');
    squadBtn.type = 'button';
    squadBtn.addEventListener('click', () => {
      if (this.busy) return;
      this.draft = this.squad.map((mon) => mon.id);
      this.mode = 'squad';
      this.error = '';
      this.render();
    });
    // 2026-10-25 사용자 지시: 오른쪽 끝 [나가기]는 빼고, 왼쪽 카드 목록 폭(400px)에
    // 게이지+스쿼드 바꾸기를 맞춘다 (Esc 로는 나갈 수 있다). 튜토리얼은 스쿼드 바꾸기도 숨긴다.
    left.append(progress);
    if (!this.options.tutorial) left.append(squadBtn);

    const center = el('div', 'friendly-foot-center');
    const start = el('button', 'friendly-start', this.busy ? '준비 중…' : `출전 (${this.selected.length} / ${this.maxPick})`);
    start.type = 'button';
    start.disabled =
      this.busy || this.options.status.kind !== 'today' || this.selected.length < this.minPick || this.selected.length > this.maxPick;
    start.addEventListener('click', () => void this.startBattle());
    center.append(start);

    // 오른쪽 승리 보상 표시는 뺐다 (2026-10-25 사용자 지시: 튜토리얼·친선전·리그·결승 전부).
    // 가운데 출전 버튼의 자리를 지키려고 빈 칸만 남긴다.
    foot.append(left, center, el('div', 'friendly-foot-right'));
    return foot;
  }

  private progressBar(): HTMLElement {
    const bar = el('div', 'friendly-bar is-progress');
    const fill = el('i', 'is-purple');
    fill.style.width = `${(this.selected.length / this.maxPick) * 100}%`;
    bar.append(fill);
    return bar;
  }

  /** 출전 최소 마리: 보통 1마리, 튜토리얼 시험은 3마리 (2026-10-26) */
  private get minPick(): number {
    if (this.options.pickMin) return Math.min(this.maxPick, Math.max(1, this.options.pickMin));
    return this.options.tutorial ? this.maxPick : FRIENDLY_TEAM_MIN;
  }

  /** 출전 최대 마리 (기본 3, 스토리 배틀은 1~6) */
  private get maxPick(): number {
    return Math.max(1, Math.min(6, this.options.pickMax ?? FRIENDLY_TEAM_SIZE));
  }

  /** 지금 고른 포켓몬 중 실제로 나갈 수 있는 것만 (입원·탐험·피로 100 은 빠진다) */
  private readyPicks(): string[] {
    return this.selected.filter((id) => {
      const mon = this.squad.find((other) => other.id === id);
      return Boolean(mon && canParticipate(mon));
    });
  }

  private async startBattle(): Promise<void> {
    if (this.busy) return;
    if (this.options.status.kind !== 'today') {
      this.error = friendlyStatusText(this.options.status);
      this.render();
      return;
    }
    const picks = this.readyPicks();
    if (picks.length !== this.selected.length || picks.length < this.minPick || picks.length > this.maxPick) {
      this.selected = picks;
      this.error = this.minPick > 1 ? `출전할 ${this.minPick}마리를 골라 주십시오.` : '출전할 포켓몬을 1마리 이상 골라 주십시오.';
      this.render();
      return;
    }
    this.busy = true;
    this.error = '';
    this.render();
    try {
      await this.options.onStart(picks);
    } catch (error) {
      this.error = error instanceof Error ? error.message : '친선전을 시작하지 못했습니다.';
      this.busy = false;
      this.render();
    }
  }

  private toggle(id: string): void {
    const mon = this.squad.find((other) => other.id === id);
    if (!mon || !canParticipate(mon)) return;
    const index = this.selected.indexOf(id);
    if (index >= 0) {
      this.selected.splice(index, 1);
      this.focus = this.selected[this.selected.length - 1] ?? null;
    } else if (this.selected.length < this.maxPick) {
      this.selected.push(id);
      this.focus = id;
    } else {
      return;
    }
    this.error = '';
    this.render();
  }

  // ---- 스쿼드 3~6마리 고르기 ----

  private buildSquad(): HTMLElement {
    const wrap = el('div', 'friendly-squad');
    const panel = el('section', 'friendly-squad-panel');
    const head = el('header', 'friendly-squad-head');
    const title = el('h2', '', `${this.options.title ?? '친선전'} 스쿼드`);
    const note = el('p', '', `현재 파티에서 ${FRIENDLY_SQUAD_MIN}~${FRIENDLY_SQUAD_SIZE}마리를 골라 주십시오. (${FRIENDLY_SQUAD_MIN}마리부터 확정 가능)`);
    head.append(title, note);

    const grid = el('div', 'friendly-squad-grid');
    if (this.options.party.length === 0) {
      grid.append(el('p', 'friendly-squad-empty', '파티가 비어 있습니다.'));
    } else {
      for (const mon of this.options.party) grid.append(this.squadCard(mon));
    }

    const foot = el('footer', 'friendly-squad-foot');
    const count = el('span', 'friendly-squad-count', `${this.draft.length} / ${FRIENDLY_SQUAD_SIZE}`);
    const confirm = el('button', 'friendly-start', this.busy ? '저장 중…' : `스쿼드 확정 (${this.draft.length} / ${FRIENDLY_SQUAD_SIZE})`);
    confirm.type = 'button';
    confirm.disabled =
      this.busy ||
      this.draft.length < FRIENDLY_SQUAD_MIN ||
      this.draft.length > FRIENDLY_SQUAD_SIZE ||
      this.options.party.length < FRIENDLY_SQUAD_MIN;
    confirm.addEventListener('click', () => void this.saveSquad());
    const cancel = el('button', 'friendly-ghost', this.squad.length >= FRIENDLY_SQUAD_MIN ? '취소' : '나가기');
    cancel.type = 'button';
    // 나가기를 막은 화면(스토리 배틀)에서 스쿼드가 아직 없으면 [나가기]를 숨긴다
    cancel.hidden = Boolean(this.options.noExit) && this.squad.length < FRIENDLY_SQUAD_MIN;
    cancel.addEventListener('click', () => {
      if (this.busy) return;
      if (this.squad.length >= FRIENDLY_SQUAD_MIN) {
        this.mode = 'battle';
        this.error = '';
        this.render();
      } else {
        this.options.onExit();
      }
    });
    foot.append(count, cancel, confirm);

    panel.append(head, grid, foot);
    if (this.error) panel.append(el('p', 'friendly-error', this.error));
    wrap.append(panel);
    return wrap;
  }

  private squadCard(mon: OwnedPokemon): HTMLButtonElement {
    const entry = this.options.byKey.get(mon.speciesKey);
    const order = this.draft.indexOf(mon.id);
    const picked = order >= 0;
    const card = el('button', `friendly-squad-card${picked ? ' is-picked' : ''}`);
    card.type = 'button';
    card.dataset.id = mon.id;
    card.setAttribute('aria-pressed', String(picked));
    const face = el('span', 'friendly-squad-face');
    if (entry) face.append(this.portrait(entry, mon.shiny, mon.gender === 'female'));
    const main = el('span', 'friendly-main');
    const name = el('span', 'friendly-name');
    name.append(document.createTextNode(entry?.ko ?? mon.speciesKey), el('i', 'friendly-lv', `Lv.${this.levelOf(mon.level)}`));
    main.append(name);
    const sub = el('span', 'friendly-sub');
    if (mon.item) {
      const icon = itemIconEl(mon.item);
      icon.classList.add('friendly-item');
      sub.append(icon, el('span', 'friendly-item-name', DATA.items[mon.item]?.ko ?? mon.item));
    }
    sub.append(this.typeIcons(entry?.types ?? []));
    main.append(sub);
    main.append(fatigueGauge(mon));
    // 입원·탐험중이면 스쿼드에 새로 넣을 수 없다 (이미 들어 있으면 빼는 것만, 2026-10-26)
    const blocked = canParticipate(mon) ? null : (participationBlockReason(mon) ?? '행동불가');
    if (blocked) {
      main.append(el('span', 'friendly-block', blocked));
      if (!picked) {
        card.classList.add('is-blocked');
        card.setAttribute('aria-disabled', 'true');
      }
    }
    card.append(face, main);
    if (picked) card.append(el('span', 'friendly-order', String(order + 1)));
    card.addEventListener('click', () => {
      if (this.busy) return;
      const at = this.draft.indexOf(mon.id);
      if (at < 0 && blocked) {
        this.error = `${entry?.ko ?? '이 포켓몬'}은(는) ${blocked}이라 스쿼드에 넣을 수 없습니다.`;
        this.render();
        return;
      }
      if (at >= 0) this.draft.splice(at, 1);
      else if (this.draft.length < FRIENDLY_SQUAD_SIZE) this.draft.push(mon.id);
      else return;
      this.error = '';
      this.render();
    });
    return card;
  }

  private async saveSquad(): Promise<void> {
    if (this.busy) return;
    if (this.draft.length < FRIENDLY_SQUAD_MIN || this.draft.length > FRIENDLY_SQUAD_SIZE) {
      this.error = `스쿼드는 ${FRIENDLY_SQUAD_MIN}~${FRIENDLY_SQUAD_SIZE}마리여야 합니다.`;
      this.render();
      return;
    }
    this.busy = true;
    this.error = '';
    this.render();
    try {
      const ids = [...this.draft];
      await this.options.onSquadChange(ids);
      const byId = new Map(this.options.party.map((mon) => [mon.id, mon]));
      this.squad = ids.map((id) => byId.get(id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
      this.mode = 'battle';
      this.selected = [];
      this.focus = null;
    } catch (error) {
      this.error = error instanceof Error ? error.message : '스쿼드를 저장하지 못했습니다.';
    } finally {
      this.busy = false;
      this.render();
    }
  }
}
