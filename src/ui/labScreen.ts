// 훈련 > 연구소 (2026-10-26, 규칙 src/app/lab.ts). 탐험과 같은 세로 카드 화면.
// 카드(특성 변경 3,000G / 성격 변경 500G) → 목장 포켓몬 고르기 → 확인 → 결과 팝업. 턴은 쓰지 않는다.
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import { abilityName, LAB_PRICES, labBlockReason, natureName, type LabService } from '../app/lab';
import type { CareerSaveV1 } from '../shared/types';
import { el } from './dom';
import { alertSky, confirmSky, skyButton, useSkyArt } from './skyDialog';
import './choiceCards.css';
import './explorationHub.css';
import './labScreen.css';

interface LabCard {
  id: LabService;
  ko: string;
  desc: string;
  art: string;
}

const CARDS: LabCard[] = [
  { id: 'ability', ko: '특성 변경', desc: '특성을 랜덤으로 변경합니다.', art: 'ability.webp' },
  { id: 'nature', ko: '성격 변경', desc: '성격을 랜덤으로 변경합니다.', art: 'nature.webp' },
];

export interface LabScreenOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  /** 돈을 내고 바꾼다. 바뀐 세이브와 전·후 이름을 돌려준다 (못 하면 오류) */
  onUse: (service: LabService, monId: string) => Promise<{ career: CareerSaveV1; from: string; to: string }>;
  onClose: () => void;
}

export class LabScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private service: LabService | null = null;
  private busy = false;
  private notice = '';

  constructor(private readonly options: LabScreenOptions) {
    this.career = options.career;
    this.root = el('div', 'explore-overlay lab-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '연구소');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root && !this.busy) this.close();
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

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || this.busy) return;
    // 확인·결과 팝업이 떠 있으면 그쪽이 Esc 를 받는다
    if (document.querySelector('.sky-dialog-backdrop')) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.service) {
      this.service = null;
      this.notice = '';
      this.render();
      return;
    }
    this.close();
  };

  private render(): void {
    const card = this.service ? CARDS.find((item) => item.id === this.service)! : null;
    const panel = el('section', 'explore-panel art-card-panel lab-panel');
    const head = el('header', 'explore-head');
    const titles = el('div', '');
    const money = `소지금 ${this.career.player.money.toLocaleString('ko-KR')}G`;
    titles.append(
      el('p', 'explore-kicker', '훈련 · 연구소'),
      el('h2', 'explore-title', card ? `${card.ko} · 포켓몬 선택` : '연구소'),
      el(
        'p',
        'explore-sub',
        card
          ? `${card.desc} ${LAB_PRICES[card.id].toLocaleString('ko-KR')}G · 턴을 쓰지 않습니다. · ${money}`
          : `턴을 쓰지 않습니다. · ${money}`,
      ),
    );
    const actions = el('div', 'explore-actions');
    if (card) {
      const back = skyButton('돌아가기');
      back.dataset.action = 'lab-back';
      back.disabled = this.busy;
      back.addEventListener('click', () => {
        this.service = null;
        this.notice = '';
        this.render();
      });
      actions.append(back);
    }
    const close = skyButton('닫기');
    close.dataset.action = 'lab-close';
    close.disabled = this.busy;
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);
    const body = el('div', 'explore-body');
    if (card) body.append(this.team(card));
    else for (const item of CARDS) body.append(this.card(item));
    panel.append(head, body);
    if (this.notice) panel.append(el('p', 'explore-notice lab-notice', this.notice));
    this.root.replaceChildren(panel);
  }

  private card(item: LabCard): HTMLElement {
    const price = LAB_PRICES[item.id];
    const card = el('button', `explore-card lab-card is-${item.id}`);
    card.type = 'button';
    card.dataset.lab = item.id;
    card.style.setProperty('--explore-art', `url("${ASSET_BASE}ui/lab/${item.art}")`);
    card.addEventListener('click', () => {
      this.service = item.id;
      this.notice = '';
      this.render();
    });
    const top = el('div', 'explore-card-top');
    const heading = el('div', 'explore-card-heading');
    heading.append(
      el('span', 'explore-card-place', '연구소'),
      el('strong', 'explore-card-title', item.ko),
      el('span', 'explore-card-days', `${price.toLocaleString('ko-KR')}G`),
    );
    top.append(heading);
    const foot = el('div', 'explore-card-foot lab-card-foot');
    foot.append(el('span', 'lab-card-desc', item.desc), el('span', 'explore-card-go', '포켓몬 고르기 →'));
    card.append(top, foot);
    return card;
  }

  private team(card: LabCard): HTMLElement {
    const wrap = el('div', 'explore-team');
    const price = LAB_PRICES[card.id];
    const party = this.career.owned.filter((mon) => this.career.party.includes(mon.id));
    if (party.length === 0) wrap.append(el('p', 'explore-empty', '목장에 포켓몬이 없습니다.'));
    for (const mon of party) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      const reason = labBlockReason(this.career, card.id, mon, entry) ?? (this.career.player.money < price ? '돈이 부족합니다' : null);
      const disabled = Boolean(reason) || this.busy;
      const row = el('button', `explore-member${disabled ? ' is-disabled' : ''}`);
      row.type = 'button';
      row.dataset.mon = mon.id;
      row.disabled = disabled;
      const img = document.createElement('img');
      img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      const text = el('span', 'explore-member-text');
      const now = card.id === 'ability' ? `특성 ${abilityName(mon.ability)}` : `성격 ${natureName(mon.nature)}`;
      text.append(el('strong', '', mon.nickname || entry.ko), el('span', '', `Lv.${mon.level} · ${now}`));
      if (reason) text.append(el('em', '', reason));
      row.append(img, text);
      row.addEventListener('click', () => void this.use(card, mon.id, mon.nickname || entry.ko));
      wrap.append(row);
    }
    return wrap;
  }

  private async use(card: LabCard, monId: string, name: string): Promise<void> {
    if (this.busy) return;
    const price = LAB_PRICES[card.id];
    const what = card.id === 'ability' ? '특성' : '성격';
    const ok = await confirmSky(
      `${price.toLocaleString('ko-KR')}G를 내고 ${name}의 ${what}을 랜덤으로 바꿀까요?\n(지금과 다른 ${what}이 나옵니다)`,
      document.body,
      { yes: '바꾸기', no: '그만두기' },
    );
    if (!ok) return;
    this.busy = true;
    this.render();
    try {
      const result = await this.options.onUse(card.id, monId);
      this.career = result.career;
      this.notice = '';
      this.busy = false;
      this.render();
      await alertSky(`${name}의 ${what}이 바뀌었다!\n${result.from} → ${result.to}`, document.body);
    } catch (error) {
      this.notice = `바꾸지 못했습니다: ${(error as Error).message}`;
      this.busy = false;
      this.render();
    }
  }
}
