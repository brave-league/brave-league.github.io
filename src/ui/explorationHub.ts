// 탐험 선택 팝업 (2026-10-24, 자료/계획/탐험.txt).
// 간단/보통/어려운 탐험 카드 → 포켓몬 선택 → 파견. 보상 확률은 ? 툴팁.
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import { canParticipate, participationBlockReason } from '../app/fatigue';
import { EXPLORATIONS, explorationDef, explorationRateText, explorationsOf, type ExplorationDef } from '../app/exploration';
import {
  EXPLORATION_UPGRADE_CATEGORIES,
  buyExplorationUpgrade,
  explorationCapacity,
  explorationFatigueCost,
  explorationLevel,
  type ExplorationUpgradeId,
} from '../app/explorationUpgrades';
import type { CareerSaveV1, ExplorationKind } from '../shared/types';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import { UpgradePanel } from './upgradePanel';
import './choiceCards.css';
import './explorationHub.css';

export interface ExplorationHubOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  onSend: (kind: ExplorationKind, monId: string) => Promise<CareerSaveV1>;
  onSave: (career: CareerSaveV1) => Promise<void>;
  onClose: () => void;
}

export class ExplorationHub {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private phase: 'choose' | 'team' | 'upgrade' = 'choose';
  private kind: ExplorationKind = 'simple';
  private upgradeCategory: ExplorationUpgradeId = 'device';
  private busy = false;
  private notice = '';

  constructor(private readonly options: ExplorationHubOptions) {
    this.career = options.career;
    this.root = el('div', 'explore-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '탐험');
    this.root.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      if (!(event.target as Element | null)?.closest('.explore-help')) this.closeTips();
    });
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private closeTips(): void {
    for (const help of this.root.querySelectorAll<HTMLElement>('.explore-help.is-open')) {
      help.classList.remove('is-open');
      help.setAttribute('aria-expanded', 'false');
    }
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    const openTip = this.root.querySelector('.explore-help.is-open');
    if (openTip) {
      this.closeTips();
      return;
    }
    if (this.phase === 'team' || this.phase === 'upgrade') {
      this.phase = 'choose';
      this.notice = '';
      this.render();
      return;
    }
    this.close();
  };

  private render(): void {
    const panel = el('section', 'explore-panel art-card-panel');
    const head = el('header', 'explore-head');
    const titles = el('div', '');
    const def = explorationDef(this.kind);
    const title =
      this.phase === 'upgrade'
        ? '탐험 업그레이드'
        : this.phase === 'choose'
          ? '탐험'
          : `${def.ko} · 포켓몬 선택`;
    const sub =
      this.phase === 'upgrade'
        ? `탐험 시설을 업그레이드해 효율을 높이세요. · 소지금 ${this.career.player.money.toLocaleString('ko-KR')}G`
        : this.phase === 'choose'
          ? `보낸 날을 1일로 세고 날짜가 바뀔 때마다 하루가 지납니다. 동시에 ${explorationCapacity(this.career)}마리까지 보낼 수 있습니다 (지금 ${explorationsOf(this.career).length}마리 탐험 중).`
          : `${def.days}일 뒤 귀환 · 피로도 +${explorationFatigueCost(this.career)}`;
    titles.append(el('p', 'explore-kicker', '외출 · 탐험'), el('h2', 'explore-title', title), el('p', 'explore-sub', sub));
    const actions = el('div', 'explore-actions');
    if (this.phase === 'choose') {
      const upgrade = skyButton('업그레이드');
      upgrade.dataset.action = 'explore-upgrade-open';
      upgrade.addEventListener('click', () => {
        this.phase = 'upgrade';
        this.notice = '';
        this.render();
      });
      actions.append(upgrade);
    } else {
      const back = skyButton('돌아가기');
      back.dataset.action = this.phase === 'upgrade' ? 'explore-upgrade-back' : 'explore-back';
      back.addEventListener('click', () => {
        this.phase = 'choose';
        this.notice = '';
        this.render();
      });
      actions.append(back);
    }
    const close = skyButton('닫기');
    close.dataset.action = 'explore-close';
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);
    const body = el('div', `explore-body${this.phase === 'upgrade' ? ' is-upgrade' : ''}`);
    if (this.phase === 'choose') for (const entry of EXPLORATIONS) body.append(this.card(entry));
    else if (this.phase === 'team') body.append(this.team());
    else {
      body.append(
        new UpgradePanel({
          categories: EXPLORATION_UPGRADE_CATEGORIES,
          levels: {
            device: explorationLevel(this.career, 'device'),
            quick: explorationLevel(this.career, 'quick'),
            party: explorationLevel(this.career, 'party'),
            smell: explorationLevel(this.career, 'smell'),
          },
          money: this.career.player.money,
          busy: this.busy,
          initialCategory: this.upgradeCategory,
          onCategory: (id) => {
            this.upgradeCategory = id as ExplorationUpgradeId;
          },
          onBuy: (id) => void this.buyUpgrade(id as ExplorationUpgradeId),
        }).root,
      );
    }
    panel.append(head, body);
    if (this.notice) panel.append(el('p', 'explore-notice', this.notice));
    this.root.replaceChildren(panel);
  }

  private card(entry: ExplorationDef): HTMLElement {
    const card = el('button', `explore-card is-${entry.id}`);
    card.type = 'button';
    card.dataset.explore = entry.id;
    card.style.setProperty('--explore-art', `url("${ASSET_BASE}ui/exploration/${entry.art}.png")`);
    card.addEventListener('click', () => {
      this.kind = entry.id;
      this.phase = 'team';
      this.notice = '';
      this.render();
    });
    const top = el('div', 'explore-card-top');
    const heading = el('div', 'explore-card-heading');
    heading.append(
      el('span', 'explore-card-place', entry.place),
      el('strong', 'explore-card-title', entry.ko),
      el('span', 'explore-card-days', `${entry.days}일`),
    );
    const help = el('span', 'explore-help', '?');
    const rateText = explorationRateText(this.career, entry.id);
    help.dataset.tip = rateText;
    help.setAttribute('aria-label', rateText);
    help.setAttribute('role', 'button');
    help.setAttribute('aria-expanded', 'false');
    help.tabIndex = 0;
    const toggleTip = (): void => {
      const open = !help.classList.contains('is-open');
      help.classList.toggle('is-open', open);
      help.setAttribute('aria-expanded', String(open));
    };
    help.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleTip();
    });
    help.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      toggleTip();
    });
    help.addEventListener('blur', () => {
      help.classList.remove('is-open');
      help.setAttribute('aria-expanded', 'false');
    });
    top.append(heading, help);
    const foot = el('div', 'explore-card-foot');
    foot.append(
      el('span', 'explore-card-meta', `피로도 +${explorationFatigueCost(this.career)}`),
      el('span', 'explore-card-go', '탐험 보내기 →'),
    );
    card.append(top, foot);
    return card;
  }

  private team(): HTMLElement {
    const wrap = el('div', 'explore-team');
    const party = this.career.owned.filter((mon) => this.career.party.includes(mon.id));
    if (party.length === 0) wrap.append(el('p', 'explore-empty', '목장에 포켓몬이 없습니다.'));
    for (const mon of party) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      const reason = participationBlockReason(mon);
      const disabled = !canParticipate(mon) || Boolean(reason) || this.busy;
      const row = el('button', `explore-member${disabled ? ' is-disabled' : ''}`);
      row.type = 'button';
      row.dataset.mon = mon.id;
      row.disabled = disabled;
      const img = document.createElement('img');
      img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      const text = el('span', 'explore-member-text');
      text.append(el('strong', '', mon.nickname || entry.ko), el('span', '', `Lv.${mon.level} · 피로도 ${mon.fatigue}`));
      if (reason) text.append(el('em', '', reason));
      row.append(img, text);
      row.addEventListener('click', () => void this.send(mon.id));
      wrap.append(row);
    }
    return wrap;
  }

  private async buyUpgrade(id: ExplorationUpgradeId): Promise<void> {
    if (this.busy) return;
    const next = buyExplorationUpgrade(this.career, id);
    if (!next) {
      this.notice = '돈이 부족하거나 최대 레벨입니다.';
      this.render();
      return;
    }
    this.busy = true;
    this.notice = '';
    this.render();
    try {
      await this.options.onSave(next);
      this.career = next;
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      if (this.root.isConnected) this.render();
    }
  }

  private async send(monId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      this.career = await this.options.onSend(this.kind, monId);
      this.notice = '탐험을 보냈습니다.';
      this.close();
    } catch (error) {
      this.notice = `탐험을 보내지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      if (this.root.isConnected) this.render();
    }
  }
}
