// 공통 업그레이드 패널 (2026-10-23). 훈련 업그레이드 B안과 같은 배치.
// 왼쪽 시설 목록(가운데 정렬), 오른쪽 LV 목록, 아래 구매.
import { el } from './dom';
import { skyButton } from './skyDialog';
import './upgradePanel.css';

export interface UpgradeLevelDef {
  level: number;
  effect: string;
  price: number;
}

export interface UpgradeCategoryDef {
  id: string;
  ko: string;
  desc: string;
  levels: UpgradeLevelDef[];
}

export interface UpgradePanelOptions {
  categories: UpgradeCategoryDef[];
  levels: Record<string, number>;
  money: number;
  busy?: boolean;
  /** 다시 그릴 때도 같은 항목을 고른 채로 둔다 */
  initialCategory?: string;
  onCategory?: (id: string) => void;
  onBuy: (id: string) => void;
}

export class UpgradePanel {
  readonly root: HTMLElement;
  private categoryId: string;

  constructor(private options: UpgradePanelOptions) {
    const initial = options.initialCategory;
    this.categoryId =
      initial && options.categories.some((item) => item.id === initial)
        ? initial
        : (options.categories[0]?.id ?? '');
    this.root = el('div', 'upgrade-panel-root');
    this.render();
  }

  private render(): void {
    const category = this.options.categories.find((item) => item.id === this.categoryId) ?? this.options.categories[0];
    if (!category) {
      this.root.replaceChildren(el('p', 'upgrade-empty', '업그레이드 항목이 없습니다.'));
      return;
    }
    const level = this.options.levels[category.id] ?? 0;
    const next = category.levels[level + 1] ?? null;
    const panel = el('div', 'upgrade-panel');
    const nav = el('nav', 'upgrade-nav');
    for (const item of this.options.categories) {
      const current = this.options.levels[item.id] ?? 0;
      const button = el('button', `upgrade-cat${item.id === this.categoryId ? ' is-active' : ''}`);
      button.type = 'button';
      button.dataset.upgradeCat = item.id;
      button.append(
        el('strong', '', item.ko),
        el('small', '', `현재 LV.${current}`),
        el('small', '', `최대 LV.${item.levels.length - 1}`),
      );
      button.addEventListener('click', () => {
        this.categoryId = item.id;
        this.options.onCategory?.(item.id);
        this.render();
      });
      nav.append(button);
    }

    const detail = el('section', 'upgrade-detail');
    detail.append(el('h3', 'upgrade-title', category.ko), el('p', 'upgrade-desc', category.desc));
    const levels = el('div', 'upgrade-levels');
    for (const entry of category.levels) {
      const row = el('div', 'upgrade-level');
      row.dataset.level = String(entry.level);
      row.classList.toggle('is-owned', entry.level < level);
      row.classList.toggle('is-current', entry.level === level);
      row.classList.toggle('is-locked', entry.level > level);
      row.append(
        el('b', '', `LV.${entry.level}`),
        el('span', '', entry.effect),
        el('em', '', entry.level === 0 ? '기본' : `${entry.price.toLocaleString('ko-KR')}G`),
      );
      levels.append(row);
    }
    detail.append(levels);

    const foot = el('div', 'upgrade-foot');
    const nextText = el('span', 'upgrade-next');
    if (next) {
      nextText.append(el('span', '', `다음 LV.${next.level}`), el('span', '', next.effect));
    } else {
      nextText.append(el('span', '', '최대 레벨입니다.'));
    }
    foot.append(nextText);
    const buy = skyButton(next ? `${next.price.toLocaleString('ko-KR')}G 구매` : '최대', 'is-primary');
    buy.dataset.action = 'upgrade-buy';
    buy.disabled = !next || Boolean(this.options.busy) || this.options.money < next.price;
    buy.addEventListener('click', () => {
      if (next) this.options.onBuy(category.id);
    });
    foot.append(buy);
    detail.append(foot);

    const money = el('span', 'upgrade-money', `소지금 ${this.options.money.toLocaleString('ko-KR')}G`);
    panel.append(nav, detail);
    const bodyWrap = el('div', 'upgrade-body');
    bodyWrap.append(panel);
    this.root.replaceChildren(el('div', 'upgrade-head', '시설 업그레이드'), bodyWrap, money);
  }
}
