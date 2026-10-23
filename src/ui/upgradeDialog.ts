// 공통 업그레이드 팝업 (2026-10-23). 사파리·배틀 업그레이드에 쓴다.
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import { UpgradePanel, type UpgradeCategoryDef } from './upgradePanel';
import './upgradeDialog.css';

export interface UpgradeDialogOptions {
  title: string;
  categories: UpgradeCategoryDef[];
  levels: Record<string, number>;
  money: number;
  onBuy: (id: string) => Promise<{ levels: Record<string, number>; money: number } | null>;
  onClose: () => void;
}

export class UpgradeDialog {
  readonly root: HTMLElement;
  private levels: Record<string, number>;
  private money: number;
  private busy = false;
  private notice = '';

  constructor(private readonly options: UpgradeDialogOptions) {
    this.levels = { ...options.levels };
    this.money = options.money;
    this.root = el('div', 'upgrade-dialog-overlay');
    useSkyArt(this.root);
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
    if (!this.root.isConnected || this.busy) return;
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
    const panel = el('section', 'upgrade-dialog-panel');
    const head = el('header', 'upgrade-dialog-head');
    const titles = el('div', '');
    titles.append(el('p', 'upgrade-dialog-kicker', '업그레이드'), el('h2', 'upgrade-dialog-title', this.options.title));
    const close = skyButton('닫기');
    close.dataset.action = 'upgrade-dialog-close';
    close.addEventListener('click', () => this.close());
    head.append(titles, close);
    const body = el('div', 'upgrade-dialog-body');
    body.append(
      new UpgradePanel({
        categories: this.options.categories,
        levels: this.levels,
        money: this.money,
        busy: this.busy,
        onBuy: (id) => void this.buy(id),
      }).root,
    );
    if (this.notice) body.append(el('p', 'upgrade-dialog-notice', this.notice));
    panel.append(head, body);
    this.root.replaceChildren(panel);
  }

  private async buy(id: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = '';
    this.render();
    try {
      const result = await this.options.onBuy(id);
      if (result) {
        this.levels = result.levels;
        this.money = result.money;
      } else {
        this.notice = '돈이 부족하거나 최대 레벨입니다.';
      }
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }
}
