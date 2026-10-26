// 상점 도구 탭 (2026-10-24): 배틀 / 진화 / 나무열매 / 메가스톤을 가격순·가나다순으로 보고 산다.
// 상점 시설 (2026-10-26): 홈 메뉴 '상점 > 시설'로 따로 연다 (울타리만, 탭 줄 없음).
import type { CareerSaveV1 } from '../shared/types';
import { itemIconEl } from '../assets/itemIcon';
import { isEvolutionItem, isMonsterBallItem, type ItemGrades, type ItemPrices } from '../app/itemPrices';
import type { ShopSort } from '../app/inventory';
import { DATA } from '../game/data';
import { el } from './dom';
import { itemGradeBadge } from './itemGradeBadge';
import { skyButton } from './skyDialog';
import './shopScreen.css';

type ShopTab = 'battle' | 'evolution' | 'berry' | 'megaStone' | 'facility';

const TABS: { id: ShopTab; ko: string }[] = [
  { id: 'battle', ko: '배틀' },
  { id: 'evolution', ko: '진화' },
  { id: 'berry', ko: '나무열매' },
  { id: 'megaStone', ko: '메가스톤' },
];

export interface ShopScreenOptions {
  career: CareerSaveV1;
  prices: ItemPrices;
  grades: ItemGrades;
  layout?: 'a' | 'b' | 'c';
  /** tools = 도구(탭 4개), facility = 시설(울타리) */
  section?: 'tools' | 'facility';
  onBuy: (id: string) => Promise<CareerSaveV1>;
  onClose: () => void;
}

export class ShopScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private tab: ShopTab = 'battle';
  private sort: ShopSort = 'price';
  private busy = false;
  private notice = '';

  constructor(private readonly options: ShopScreenOptions) {
    this.career = options.career;
    if (options.section === 'facility') this.tab = 'facility';
    this.root = el('div', 'shop-overlay');
    this.root.dataset.layout = options.layout ?? 'b';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', options.section === 'facility' ? '상점 · 시설' : '상점 · 도구');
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
    const panel = el('section', 'shop-panel');
    const head = el('header', 'shop-head');
    const titles = el('div', 'shop-titles');
    titles.append(el('p', 'shop-kicker', '상점'), el('h2', 'shop-title', this.options.section === 'facility' ? '시설' : '도구'));
    const actions = el('div', 'shop-actions');
    actions.append(el('span', 'shop-money', `${this.career.player.money.toLocaleString('ko-KR')}G`));
    const close = skyButton('닫기');
    close.dataset.action = 'shop-close';
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);

    const tabs = el('div', 'shop-tabs');
    // 시설은 한 가지라 탭 줄을 두지 않는다
    for (const tab of this.options.section === 'facility' ? [] : TABS) {
      const button = el('button', `shop-tab${tab.id === this.tab ? ' is-active' : ''}`, tab.ko);
      button.type = 'button';
      button.dataset.tab = tab.id;
      button.addEventListener('click', () => {
        this.tab = tab.id;
        this.render();
      });
      tabs.append(button);
    }
    const toolbar = el('div', 'shop-toolbar');
    const sorts = el('div', 'shop-sorts');
    for (const [id, label] of [
      ['price', '가격순'],
      ['name', '가나다순'],
    ] as [ShopSort, string][]) {
      const button = el('button', `shop-sort${this.sort === id ? ' is-active' : ''}`, label);
      button.type = 'button';
      button.dataset.sort = id;
      button.addEventListener('click', () => {
        this.sort = id;
        this.render();
      });
      sorts.append(button);
    }
    toolbar.append(
      sorts,
      el(
        'span',
        'shop-hint',
        this.tab === 'facility'
          ? "산 울타리는 가방 '시설'에 들어갑니다. 홈 왼쪽 위 망치(건축 모드)로 설치하세요."
          : this.tab === 'megaStone' && this.sort === 'price'
            ? '메가스톤은 도감번호순입니다.'
            : '',
      ),
    );
    const list = el('div', 'shop-list');
    const items = Object.entries(DATA.items)
      .filter(([id, info]) => this.inTab(id, info))
      .sort((a, b) => this.compare(a[0], b[0]));
    if (items.length === 0) list.append(el('p', 'shop-empty', '판매하는 아이템이 없습니다.'));
    for (const [id] of items) list.append(this.card(id));
    panel.append(head, ...(this.options.section === 'facility' ? [] : [tabs]), toolbar, list);
    if (this.notice) panel.append(el('p', 'shop-notice', this.notice));
    this.root.replaceChildren(panel);
  }

  private inTab(id: string, info: (typeof DATA.items)[string]): boolean {
    if (isMonsterBallItem(id)) return false;
    if (this.tab === 'facility') return info.kind === 'facility';
    if (this.tab === 'battle') return info.kind === 'held' && !isEvolutionItem(id);
    if (this.tab === 'evolution') return isEvolutionItem(id);
    if (this.tab === 'berry') return info.kind === 'berry';
    return info.kind === 'megaStone';
  }

  private dexOf(id: string): number {
    const mega = DATA.items[id]?.mega;
    const dex = mega ? Number(mega.slice(0, 4)) : NaN;
    return Number.isFinite(dex) ? dex : 99_999;
  }

  private compare(a: string, b: string): number {
    if (this.sort === 'name') return (DATA.items[a]?.ko ?? a).localeCompare(DATA.items[b]?.ko ?? b, 'ko');
    if (this.tab === 'megaStone') {
      const dex = this.dexOf(a) - this.dexOf(b);
      if (dex !== 0) return dex;
    }
    return (this.options.prices[a] ?? 0) - (this.options.prices[b] ?? 0);
  }

  private card(id: string): HTMLElement {
    const info = DATA.items[id];
    const price = this.options.prices[id] ?? 0;
    const grade = this.options.grades[id] ?? (info?.kind === 'megaStone' ? 'unique' : 'normal');
    const card = el('article', 'shop-item');
    card.dataset.item = id;
    const figure = el('div', 'shop-item-figure');
    figure.append(itemIconEl(id));
    if (info?.kind === 'facility') card.classList.add('is-facility');
    const title = el('div', 'shop-item-title');
    title.append(el('strong', '', info?.ko ?? id));
    if (info?.kind === 'facility') {
      // 시설은 등급 대신 지금 가진 수 (가방에 있는 것)
      const owned = this.career.inventory?.[id] ?? 0;
      if (owned > 0) title.append(el('span', 'shop-item-owned', `보유 ${owned}`));
    } else {
      title.append(itemGradeBadge(grade));
    }
    const desc = el('p', 'shop-item-desc', info?.koDesc ?? '');
    const foot = el('div', 'shop-item-foot');
    foot.append(el('span', 'shop-item-price', price > 0 ? `${price.toLocaleString('ko-KR')}G` : '판매 안 함'));
    const buy = el('button', 'shop-buy', '구매');
    buy.type = 'button';
    buy.dataset.buy = id;
    buy.disabled = this.busy || price <= 0 || this.career.player.money < price;
    buy.addEventListener('click', () => void this.buy(id));
    foot.append(buy);
    card.append(figure, title, desc, foot);
    return card;
  }

  private async buy(id: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const next = await this.options.onBuy(id);
      this.career = next;
      this.notice = `${DATA.items[id]?.ko ?? id}을(를) 구매했습니다.`;
    } catch (error) {
      this.notice = `구매하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }
}
