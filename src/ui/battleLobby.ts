// 배틀 > 프리배틀 로비: 난이도 → 출전 포켓몬 선택.
// (2026-10-21: 프리배틀/타이틀 매치 고르기는 홈 메뉴 '배틀' 하위 칸으로 옮겼다. 턴 표시 모래시계는 제목 옆)
// 홈 화면의 스카이 메뉴와 같은 그림(자료/ui/sky_menu_and_battle_inverse/home_sky)을 쓴다.
// 화면 전체는 1280×720 한 장 기준 px 이다 (vw/vh 금지, 인수인계 README 의 크기 규칙).
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import { ownedStats } from '../app/career';
import { canParticipate, participationBlockReason } from '../app/fatigue';
import { FREE_BATTLE_GROUPS, FREE_BATTLE_TIERS, type FreeBattleTier, type FreeBattleTierGroup } from '../app/freeBattle';
import type { Tactics } from '../game/tactics';
import type { OwnedPokemon } from '../shared/types';
import { el } from './dom';
import { fatigueGauge } from './fatigueGauge';
import { hoverPopup } from './touchInput';
import { skyButton, useSkyArt } from './skyDialog';
import { tacticsButtonFor } from './tacticsDialog';
import './battleLobby.css';

type Screen = 'tiers' | 'team';

/**
 * 턴을 쓰는 행동 표시: 제목 옆 모래시계(자료/ui/pixel_game_icons_v2_webp/timer icon.png → ui/icons/timer-icon.png).
 * 마우스를 올리면 위에 '이 행동은 턴을 소모합니다' 팝업 (브라우저 title 말풍선은 게임 전체에서 막혀 있어 직접 그린다).
 */
export function turnCostIcon(): HTMLElement {
  const wrap = el('span', 'turn-cost');
  wrap.dataset.turnCost = '';
  wrap.setAttribute('aria-label', '이 행동은 턴을 소모합니다');
  const img = document.createElement('img');
  img.className = 'turn-cost-icon';
  img.src = `${ASSET_BASE}ui/icons/timer-icon.png`;
  img.alt = '';
  img.draggable = false;
  wrap.append(img, el('span', 'turn-cost-tip', '이 행동은 턴을 소모합니다'));
  // :hover 대신 pointerenter/leave 로 연다 (probe 도 이 이벤트로 확인한다). 터치는 탭으로 열고 닫는다 (touchInput.ts).
  hoverPopup(wrap);
  return wrap;
}

export interface BattleLobbyOptions {
  /** 세이브 파티 (파티 순서) */
  party: OwnedPokemon[];
  /** 종족 키 → 로스터 항목 */
  byKey: Map<string, RosterEntry>;
  /** 해금된 난이도 묶음. 없으면 전부 해금 (업그레이드 없이 여는 probe 호환) */
  unlockedGroups?: FreeBattleTierGroup[];
  /** 카드의 [작전] 저장. 실패하면 던진다. */
  onChangeTactics: (monId: string, tactics: Tactics) => Promise<void>;
  /** 출전을 누르면 실제 배틀을 시작한다. 끝나면 로비가 닫힌다. 오류를 던지면 로비에 보여 준다. */
  onStart: (tier: FreeBattleTier, ids: string[]) => Promise<void>;
  /** 뒤로가기로 로비를 닫았을 때 (목장 입력 재개) */
  onClose: () => void;
}

export class BattleLobby {
  readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly options: BattleLobbyOptions;
  private screen: Screen = 'tiers';
  private tier: FreeBattleTier | null = null;
  private selected: string[] = [];
  private busy = false;
  private error = '';
  private headingId = `battle-lobby-${Math.random().toString(36).slice(2, 8)}`;

  constructor(options: BattleLobbyOptions) {
    this.options = options;
    this.root = el('div', 'sky-scene-backdrop');
    useSkyArt(this.root);
    this.root.hidden = true;
    this.panel = el('section', 'sky-scene');
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-labelledby', this.headingId);
    this.root.append(this.panel);
    this.root.addEventListener('pointerdown', (event) => {
      // 판 바깥을 눌러도 닫지 않는다 (뒤로가기 버튼·Esc 만).
      event.stopPropagation();
    });
    this.root.addEventListener('click', (event) => event.stopPropagation());
  }

  show(): void {
    if (this.root.isConnected) return;
    document.body.append(this.root);
    this.root.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
    this.render();
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape' || this.busy) return;
    event.preventDefault();
    event.stopPropagation();
    this.back();
  };

  private back(): void {
    this.error = '';
    if (this.screen === 'team') {
      this.screen = 'tiers';
      this.selected = [];
    } else {
      this.close();
      return;
    }
    this.render();
  }

  private render(): void {
    this.panel.replaceChildren(this.renderHead(), this.renderBody(), this.renderFoot());
    this.panel.scrollTop = 0;
    // 첫 버튼에 초점을 둬 키보드로 바로 고를 수 있게 한다.
    const first = this.panel.querySelector<HTMLButtonElement>('.sky-choice:not(:disabled), .sky-mon-card, .sky-scene-foot .sky-button');
    first?.focus({ preventScroll: true });
  }

  private renderHead(): HTMLElement {
    const head = el('header', 'sky-scene-head');
    const kicker = el('p', 'sky-scene-kicker', this.screen === 'tiers' ? '배틀' : '배틀 · 프리배틀');
    const title = el('h2', 'sky-scene-title battle-title');
    // 배틀 한 판 = 턴 하나 (src/app/gameTime.ts): 제목 옆 모래시계
    title.append(turnCostIcon(), el('span', '', this.screen === 'team' ? (this.tier?.ko ?? '출전 포켓몬') : '프리배틀'));
    title.id = this.headingId;
    const lead = el(
      'p',
      'sky-scene-lead',
      this.screen === 'tiers' ? '난이도를 고르세요.' : '최대 3마리까지 고를 수 있습니다. 고른 순서대로 나갑니다.',
    );
    head.append(kicker, title, lead);
    if (this.screen === 'team') {
      head.append(el('p', 'sky-scene-sub', '야생 포켓몬도 같은 수만큼 나옵니다.'));
    }
    return head;
  }

  private renderBody(): HTMLElement {
    const body = el('div', 'sky-scene-body');
    if (this.screen === 'tiers') {
      body.append(this.renderTiers());
    } else {
      body.append(this.renderParty());
    }
    if (this.error) body.append(el('p', 'sky-scene-error', this.error));
    return body;
  }

  /**
   * 큰 난이도를 묶고, 각 묶음 안에 단계를 나란히 (2026-10-22). 2026-10-28: 마스터·브레이브·챔피언(6단계) 추가 —
   * 잠긴 묶음엔 여는 등급을 적는다.
   */
  private renderTiers(): HTMLElement {
    const wrap = el('div', 'sky-tier-groups');
    for (const group of FREE_BATTLE_GROUPS) {
      const locked = this.options.unlockedGroups ? !this.options.unlockedGroups.includes(group.id) : false;
      const section = el('section', `sky-tier-group${locked ? ' is-locked' : ''}`);
      section.append(
        el(
          'h3',
          'sky-tier-group-title',
          // 예전(돈으로 해금하던 때)의 '(10,000G 해금)' 안내는 지웠다 (2026-10-26) — 지금은 승급하면 열린다
          locked ? `${group.ko} · 잠김 (${group.rank} 트레이너부터)` : group.ko,
        ),
      );
      const row = el('div', 'sky-tier-stages');
      for (const tier of FREE_BATTLE_TIERS.filter((entry) => entry.group === group.id)) {
        const button = this.choiceButton(`${tier.stage}단계`, tier.desc, () => {
          this.tier = tier;
          this.selected = [];
          this.error = '';
          this.screen = 'team';
          this.render();
        });
        button.classList.add('sky-tier-stage');
        button.dataset.tier = tier.id;
        button.setAttribute('aria-label', `${group.ko} ${tier.stage}단계 (${tier.desc})`);
        if (locked) {
          button.disabled = true;
          button.classList.add('is-locked');
          button.setAttribute('aria-disabled', 'true');
        }
        row.append(button);
      }
      section.append(row);
      wrap.append(section);
    }
    return wrap;
  }

  private renderParty(): HTMLElement {
    const wrap = el('div', 'sky-party');
    if (this.options.party.length === 0) {
      wrap.append(el('p', 'sky-scene-note', '출전할 포켓몬이 없습니다.'));
      return wrap;
    }
    const grid = el('div', 'sky-party-grid');
    for (const mon of this.options.party) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      const order = this.selected.indexOf(mon.id);
      const blocked = canParticipate(mon) ? null : (participationBlockReason(mon) ?? '행동불가');
      const maxHp = ownedStats(entry, mon).hp;
      // [작전] 버튼을 카드 안에 넣어야 해서 <button> 대신 role=button 으로 만든다 (2026-10-25).
      const card = el('div', 'sky-mon-card');
      card.dataset.id = mon.id;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.classList.toggle('is-selected', order >= 0 && !blocked);
      card.setAttribute('aria-pressed', String(order >= 0 && !blocked));
      if (blocked) {
        card.classList.add('is-blocked');
        card.setAttribute('aria-disabled', 'true');
      }
      card.setAttribute('aria-label', `${entry.ko} Lv.${mon.level} ${order >= 0 ? `${order + 1}번째 출전` : '출전 선택'}`);

      const face = document.createElement('span');
      face.className = 'sky-mon-face';
      const img = document.createElement('img');
      img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      face.append(img);
      if (order >= 0) face.append(el('span', 'sky-mon-order', String(order + 1)));

      const info = el('span', 'sky-mon-info');
      info.append(el('strong', 'sky-mon-name', mon.nickname || entry.ko));
      info.append(el('span', 'sky-mon-level', `Lv.${mon.level}`));
      info.append(el('span', 'sky-mon-hp', `HP ${Math.max(0, Math.min(maxHp, mon.hp))} / ${maxHp}`));
      // 배틀은 피로도를 쓴다 — 카드 밑에 피로도 게이지 (2026-10-29)
      info.append(fatigueGauge(mon));
      if (blocked) info.append(el('span', 'sky-mon-block', blocked));
      // [작전]은 카드 안 오른쪽 끝에 둔다 — 글자 영역은 info 가 줄어들며 말줄임된다.
      card.append(face, info, tacticsButtonFor(mon, entry.ko, this.options.onChangeTactics));
      card.addEventListener('click', (event) => {
        if ((event.target as HTMLElement).closest('.tactics-open')) return;
        if (!blocked) this.toggle(mon.id);
      });
      card.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if ((event.target as HTMLElement).closest('.tactics-open')) return;
        event.preventDefault();
        if (!blocked) this.toggle(mon.id);
      });
      grid.append(card);
    }
    wrap.append(grid);
    wrap.append(
      el(
        'p',
        'sky-scene-note',
        this.selected.length > 0
          ? `${this.selected.length}마리 선택 · 야생도 ${this.selected.length}마리 나옵니다.`
          : '포켓몬을 눌러 출전 순서를 정하세요.',
      ),
    );
    return wrap;
  }

  private renderFoot(): HTMLElement {
    const foot = el('footer', 'sky-scene-foot');
    const back = skyButton('뒤로');
    back.dataset.action = 'back';
    back.disabled = this.busy;
    back.addEventListener('click', () => this.back());
    foot.append(back);
    if (this.screen === 'team') {
      const start = skyButton('출전', 'is-primary');
      start.dataset.action = 'start';
      start.disabled = this.busy || this.selected.length === 0;
      start.textContent = this.busy ? '불러오는 중…' : `출전 (${this.selected.length}/3)`;
      start.addEventListener('click', () => void this.start());
      foot.append(start);
    }
    return foot;
  }

  private choiceButton(title: string, desc: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sky-choice';
    const strong = el('span', 'sky-choice-title', title);
    const text = el('span', 'sky-choice-desc', desc);
    button.append(strong, text);
    button.addEventListener('click', () => {
      if (button.disabled || button.getAttribute('aria-disabled') === 'true' || this.busy) return;
      onClick();
    });
    return button;
  }

  private toggle(id: string): void {
    if (this.busy) return;
    const index = this.selected.indexOf(id);
    if (index >= 0) {
      this.selected.splice(index, 1);
    } else if (this.selected.length >= 3) {
      this.error = '출전 포켓몬은 최대 3마리까지 고를 수 있습니다.';
      this.render();
      return;
    } else {
      this.selected.push(id);
    }
    this.error = '';
    this.render();
  }

  private async start(): Promise<void> {
    if (this.busy || !this.tier || this.selected.length === 0) return;
    this.busy = true;
    this.error = '';
    this.render();
    try {
      await this.options.onStart(this.tier, [...this.selected]);
      this.close();
    } catch (error) {
      console.error('프리배틀을 시작하지 못했습니다', error);
      this.busy = false;
      this.error = error instanceof Error ? error.message : '배틀을 시작하지 못했습니다.';
      this.render();
    }
  }
}
