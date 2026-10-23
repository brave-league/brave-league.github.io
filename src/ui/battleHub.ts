// 배틀 팝업 (2026-10-23, 자료/계획/업그레이드2.txt).
// 프리배틀·타이틀매치 카드를 가로로 나열(세로로 긴 카드), 업그레이드 탭.
import { ASSET_BASE } from '../assets/roster';
import type { CareerSaveV1 } from '../shared/types';
import { BATTLE_UPGRADE_CATEGORIES, battleLevel, buyBattleUpgrade, type BattleUpgradeId } from '../app/battleUpgrades';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import { UpgradePanel } from './upgradePanel';
import './battleHub.css';

export interface BattleHubOptions {
  career: CareerSaveV1;
  onSave: (career: CareerSaveV1) => Promise<void>;
  onFree: () => void;
  onTitle: () => void;
  onClose: () => void;
}

export class BattleHub {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private phase: 'cards' | 'upgrade' = 'cards';
  private busy = false;
  private notice = '';

  constructor(private readonly options: BattleHubOptions) {
    this.career = options.career;
    this.root = el('div', 'battle-hub-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '배틀');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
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

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private render(): void {
    const panel = el('section', 'battle-hub-panel');
    const head = el('header', 'battle-hub-head');
    const titles = el('div', '');
    titles.append(
      el('p', 'battle-hub-kicker', '배틀'),
      el('h2', 'battle-hub-title', this.phase === 'upgrade' ? '배틀 업그레이드' : '배틀'),
      el('p', 'battle-hub-sub', `소지금 ${this.career.player.money.toLocaleString('ko-KR')}G`),
    );
    const actions = el('div', 'battle-hub-actions');
    if (this.phase === 'cards') {
      const up = skyButton('업그레이드');
      up.dataset.action = 'battle-upgrade';
      up.addEventListener('click', () => {
        this.phase = 'upgrade';
        this.render();
      });
      actions.append(up);
    } else {
      const back = skyButton('돌아가기');
      back.dataset.action = 'battle-back';
      back.addEventListener('click', () => {
        this.phase = 'cards';
        this.render();
      });
      actions.append(back);
    }
    const close = skyButton('닫기');
    close.dataset.action = 'battle-close';
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);

    const body = el('div', 'battle-hub-body');
    if (this.phase === 'cards') {
      body.append(this.card('free'), this.card('title'));
    } else {
      body.append(
        new UpgradePanel({
          categories: BATTLE_UPGRADE_CATEGORIES,
          levels: {
            intermediate: battleLevel(this.career, 'intermediate'),
            advanced: battleLevel(this.career, 'advanced'),
            exp: battleLevel(this.career, 'exp'),
            stamina: battleLevel(this.career, 'stamina'),
          },
          money: this.career.player.money,
          busy: this.busy,
          onBuy: (id) => void this.buy(id),
        }).root,
      );
    }
    if (this.notice) body.append(el('p', 'battle-hub-notice', this.notice));
    panel.append(head, body);
    this.root.replaceChildren(panel);
  }

  private card(kind: 'free' | 'title'): HTMLElement {
    const card = el('button', `battle-hub-card is-${kind}`);
    card.type = 'button';
    card.dataset.action = kind;
    const figure = el('div', 'battle-hub-figure');
    const img = document.createElement('img');
    img.src = `${ASSET_BASE}ui/battle/${kind}.png`;
    img.alt = '';
    img.draggable = false;
    const empty = el('span', 'battle-hub-figure-empty', kind === 'free' ? '프리배틀 이미지' : '타이틀매치 이미지');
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
      el('strong', 'battle-hub-card-title', kind === 'free' ? '프리배틀' : '타이틀매치'),
      el(
        'span',
        'battle-hub-card-desc',
        kind === 'free' ? '야생 포켓몬과 3v3로 싸웁니다.' : '계절 타이틀 매치에 도전합니다.',
      ),
    );
    card.addEventListener('click', () => {
      if (this.busy) return;
      window.removeEventListener('keydown', this.onKey, true);
      this.root.remove();
      if (kind === 'free') this.options.onFree();
      else this.options.onTitle();
    });
    return card;
  }

  private async buy(id: string): Promise<void> {
    if (this.busy) return;
    const next = buyBattleUpgrade(this.career, id as BattleUpgradeId);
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
