// 운영 > 포켓몬센터 (2026-10-23, 자료/계획/포켓몬센터.txt).
// 회복·입원 카드 두 개를 가로로 나열(세로로 긴 카드). 이용은 무료·턴 없음.
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import {
  CENTER_CATEGORIES,
  buyCenterUpgrade,
  centerHealAmount,
  centerLevel,
  healAtCenter,
  hospitalTurnsFor,
  hospitalizeAtCenter,
  isHospitalized,
} from '../app/center';
import { injuriesOf, injuryDef } from '../app/fatigue';
import { partyMons } from '../app/career';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import { UpgradePanel } from './upgradePanel';
import './centerScreen.css';

export interface CenterScreenOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  onSave: (career: CareerSaveV1) => Promise<void>;
  onClose: () => void;
}

export class CenterScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private phase: 'services' | 'upgrade' = 'services';
  private notice = '';
  private busy = false;

  constructor(private readonly options: CenterScreenOptions) {
    this.career = options.career;
    this.root = el('div', 'center-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '포켓몬센터');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.root.querySelector<HTMLButtonElement>('[data-action="center-close"]')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private render(): void {
    const panel = el('section', 'center-panel');
    const head = el('header', 'center-head');
    const titles = el('div', 'center-titles');
    titles.append(
      el('p', 'center-kicker', '운영 · 포켓몬센터'),
      el('h2', 'center-title', this.phase === 'upgrade' ? '포켓몬센터 업그레이드' : '포켓몬센터'),
      el(
        'p',
        'center-sub',
        this.phase === 'upgrade'
          ? `소지금 ${this.career.player.money.toLocaleString('ko-KR')}G`
          : `회복 ${centerHealAmount(this.career)} · 입원 ${hospitalTurnsFor(this.career)}턴`,
      ),
    );
    const actions = el('div', 'center-head-actions');
    if (this.phase === 'services') {
      const up = skyButton('업그레이드');
      up.dataset.action = 'center-upgrade';
      up.addEventListener('click', () => {
        this.phase = 'upgrade';
        this.render();
      });
      actions.append(up);
    } else {
      const back = skyButton('돌아가기');
      back.dataset.action = 'center-back';
      back.addEventListener('click', () => {
        this.phase = 'services';
        this.render();
      });
      actions.append(back);
    }
    const close = skyButton('닫기');
    close.dataset.action = 'center-close';
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);

    const body = el('div', 'center-body');
    if (this.phase === 'services') {
      body.append(this.card('heal'), this.card('hospital'));
    } else {
      body.append(
        new UpgradePanel({
          categories: CENTER_CATEGORIES,
          levels: {
            facility: centerLevel(this.career, 'facility'),
            nurse: centerLevel(this.career, 'nurse'),
          },
          money: this.career.player.money,
          busy: this.busy,
          onBuy: (id) => void this.buy(id),
        }).root,
      );
    }
    if (this.notice) body.append(el('p', 'center-notice', this.notice));
    panel.append(head, body);
    this.root.replaceChildren(panel);
  }

  private card(kind: 'heal' | 'hospital'): HTMLElement {
    const card = el('section', `center-card is-${kind}`);
    const figure = el('div', 'center-figure');
    const img = document.createElement('img');
    img.src = `${ASSET_BASE}ui/center/${kind}.png`;
    img.alt = '';
    img.draggable = false;
    const empty = el('span', 'center-figure-empty', kind === 'heal' ? '회복 이미지' : '입원 이미지');
    img.addEventListener('load', () => {
      img.hidden = false;
      empty.hidden = true;
    });
    img.addEventListener('error', () => {
      img.hidden = true;
      empty.hidden = false;
    });
    figure.append(img, empty);
    card.append(
      figure,
      el('h3', 'center-card-title', kind === 'heal' ? '회복' : '입원'),
      el(
        'p',
        'center-card-desc',
        kind === 'heal'
          ? `포켓몬의 피로도를 ${centerHealAmount(this.career)} 회복합니다. (무료 · 턴 없음)`
          : `포켓몬의 부상을 치료합니다. 입원한 포켓몬은 ${hospitalTurnsFor(this.career)}턴 동안 행동할 수 없습니다. (무료 · 턴 없음)`,
      ),
    );
    const list = el('div', 'center-list');
    const party = partyMons(this.career, this.options.byKey);
    for (const mon of party) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      list.append(this.row(kind, mon, entry));
    }
    card.append(list);
    return card;
  }

  private row(kind: 'heal' | 'hospital', mon: OwnedPokemon, entry: RosterEntry): HTMLElement {
    const row = el('div', 'center-row');
    row.dataset.mon = mon.id;
    const face = document.createElement('img');
    face.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
    face.alt = '';
    face.draggable = false;
    const info = el('div', 'center-row-info');
    info.append(el('strong', '', mon.nickname || entry.ko), el('span', '', `Lv.${mon.level}`));
    if (isHospitalized(mon)) info.append(el('span', 'center-warn', `입원 ${mon.hospitalTurns}턴`));
    if (injuriesOf(mon).length) {
      info.append(el('span', 'center-injuries', injuriesOf(mon).map((type) => injuryDef(type).ko).join(' · ')));
    }
    if (kind === 'heal') info.append(el('span', 'center-fatigue', `피로도 ${mon.fatigue} / 100`));
    const button = skyButton(kind === 'heal' ? '회복' : '입원', 'is-primary');
    button.dataset.action = kind;
    const disabled =
      kind === 'heal'
        ? mon.fatigue <= 0
        : isHospitalized(mon) || injuriesOf(mon).length === 0;
    button.disabled = disabled || this.busy;
    button.addEventListener('click', () => void this.apply(kind, mon));
    row.append(face, info, button);
    return row;
  }

  private async apply(kind: 'heal' | 'hospital', mon: OwnedPokemon): Promise<void> {
    if (this.busy) return;
    const next = kind === 'heal' ? healAtCenter(this.career, mon.id) : hospitalizeAtCenter(this.career, mon.id);
    if (!next) return;
    this.busy = true;
    try {
      await this.options.onSave(next);
      this.career = next;
      this.notice = kind === 'heal' ? `${mon.nickname || '포켓몬'}의 피로도를 회복했습니다.` : `${mon.nickname || '포켓몬'}을 입원시켰습니다.`;
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async buy(id: string): Promise<void> {
    if (this.busy) return;
    const next = buyCenterUpgrade(this.career, id as 'facility' | 'nurse');
    if (!next) {
      this.notice = '돈이 부족하거나 최대 레벨입니다.';
      this.render();
      return;
    }
    this.busy = true;
    try {
      await this.options.onSave(next);
      this.career = next;
      this.notice = '';
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }
}
