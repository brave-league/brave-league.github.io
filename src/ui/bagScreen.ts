// 플레이어 가방 (2026-10-24): 보유 아이템을 최신순·가격순·가나다순으로 보고, 상점가의 반값에 판다.
import type { CareerSaveV1 } from '../shared/types';
import { itemIconEl } from '../assets/itemIcon';
import { portraitUrl, type RosterEntry } from '../assets/roster';
import { isEvolutionItem, isMonsterBallItem, type ItemGrades, type ItemPrices } from '../app/itemPrices';
import { inventoryEntries, recentIndex, type BagSort } from '../app/inventory';
import { partyMons } from '../app/career';
import { isConsumable, type ConsumableId } from '../app/consumables';
import { ConsumablePanel } from './consumablePanel';
import { DATA } from '../game/data';
import { el } from './dom';
import { itemGradeBadge } from './itemGradeBadge';
import { alertSky, confirmSky, skyButton } from './skyDialog';
import './bagScreen.css';

export interface BagScreenOptions {
  career: CareerSaveV1;
  prices: ItemPrices;
  grades: ItemGrades;
  layout?: 'a' | 'b' | 'c';
  byKey: Map<string, RosterEntry>;
  onSell: (id: string) => Promise<CareerSaveV1>;
  onEquip: (id: string, monId: string) => Promise<CareerSaveV1>;
  onUseItem: (
    id: string,
    monId: string,
    moveId: string | null,
    replaceIndex: number | null,
  ) => Promise<CareerSaveV1>;
  onClose: () => void;
}

/** 받침에 맞춰 '을/를'을 고른다. */
function objectParticle(name: string): string {
  const code = name.charCodeAt(name.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return '을';
  return (code - 0xac00) % 28 > 0 ? '을' : '를';
}

export class BagScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private sort: BagSort = 'recent';
  private tab: 'all' | 'battle' | 'evolution' | 'berry' | 'megaStone' | 'egg' | 'consumable' | 'facility' = 'all';
  private busy = false;
  private notice = '';
  private equipItem: string | null = null;
  private useItem: string | null = null;

  constructor(private readonly options: BagScreenOptions) {
    this.career = options.career;
    this.root = el('div', 'bag-overlay');
    this.root.dataset.layout = options.layout ?? 'a';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '가방');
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
    const panel = el('section', 'bag-panel');
    const head = el('header', 'bag-head');
    const titles = el('div', 'bag-titles');
    titles.append(el('p', 'bag-kicker', '포켓몬 · 가방'), el('h2', 'bag-title', '가방'));
    const actions = el('div', 'bag-actions');
    actions.append(el('span', 'bag-money', `${this.career.player.money.toLocaleString('ko-KR')}G`));
    const close = skyButton('닫기');
    close.dataset.action = 'bag-close';
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);

    const subTabs = el('div', 'bag-tabs');
    for (const [id, label] of [
      ['all', '모두'],
      ['battle', '배틀'],
      ['evolution', '진화'],
      ['berry', '나무열매'],
      ['megaStone', '메가스톤'],
      ['egg', '알'],
      ['consumable', '소모품'],
      // 목장 시설 (2026-10-26): 설치하지 않은 울타리. 반값에 판다
      ['facility', '시설'],
    ] as const) {
      const button = el('button', `bag-tab${this.tab === id ? ' is-active' : ''}`, label);
      button.type = 'button';
      button.dataset.tab = id;
      button.addEventListener('click', () => {
        this.tab = id;
        this.render();
      });
      subTabs.append(button);
    }
    const toolbar = el('div', 'bag-toolbar');
    const tabs = el('div', 'bag-sorts');
    for (const [id, label] of [
      ['recent', '최신순'],
      ['price', '가격순'],
      ['name', '가나다순'],
    ] as [BagSort, string][]) {
      const button = el('button', `bag-sort${this.sort === id ? ' is-active' : ''}`, label);
      button.type = 'button';
      button.dataset.sort = id;
      button.addEventListener('click', () => {
        this.sort = id;
        this.render();
      });
      tabs.append(button);
    }
    toolbar.append(
      tabs,
      el(
        'span',
        'bag-hint',
        this.tab === 'all'
          ? '최근에 들어온 아이템부터 보여 줍니다. · 판매가는 상점가의 반값입니다.'
          : this.tab === 'egg'
            ? '알은 알 부화장에서 사용합니다.'
            : this.tab === 'consumable'
              ? '소모품은 포켓몬에게 바로 사용합니다.'
              : this.tab === 'facility'
                ? '설치하지 않은 시설입니다. 홈 왼쪽 위 망치로 설치하고, 판매가는 상점가의 반값입니다.'
                : '판매가는 상점가의 반값입니다.',
      ),
    );
    const headRow = el('div', 'bag-tab-row');
    headRow.append(subTabs);
    const list = el('div', 'bag-list');
    const entries = inventoryEntries(this.career)
      .filter((entry) => this.inTab(entry.id))
      .sort((a, b) => this.compare(a.id, b.id));
    if (entries.length === 0) {
      list.append(
        el(
          'p',
          'bag-empty',
          this.tab === 'egg'
            ? '알이 없습니다. 탐험에서 포켓몬이 알을 가져올 수 있습니다.'
            : this.tab === 'consumable'
              ? '소모품이 없습니다. 목장에서 생산물을 받아 보세요.'
              : this.tab === 'facility'
                ? "가진 시설이 없습니다. 상점 > 시설에서 울타리를 살 수 있습니다. (설치한 시설은 건축 모드에서 철거하면 여기로 돌아옵니다)"
                : '이 분류에 아이템이 없습니다. 상점에서 구매해 보세요.',
        ),
      );
    } else {
      for (const entry of entries) list.append(this.row(entry.id, entry.qty));
    }
    panel.append(head, headRow, toolbar, list);
    if (this.notice) panel.append(el('p', 'bag-notice', this.notice));
    this.root.replaceChildren(panel);
    if (this.equipItem) this.root.append(this.equipModal(this.equipItem));
    if (this.useItem && isConsumable(this.useItem)) this.root.append(this.usePanel(this.useItem));
  }

  /** 열려 있는 사용 창 (가방을 다시 그려도 같은 창을 붙여, 목록·스크롤이 그대로다 — 2026-10-27) */
  private consumablePanel: { itemId: string; root: HTMLElement } | null = null;

  private usePanel(itemId: ConsumableId): HTMLElement {
    if (this.consumablePanel?.itemId === itemId) return this.consumablePanel.root;
    const panelRoot = new ConsumablePanel({
      itemId,
      career: this.career,
      byKey: this.options.byKey,
      use: (id, monId, moveId, replaceIndex) =>
        this.options.onUseItem(id, monId, moveId, replaceIndex),
      onDone: (next, message) => {
        this.career = next;
        this.useItem = null;
        this.consumablePanel = null;
        this.notice = message;
        this.render();
        // 사용 결과를 팝업으로도 보여 준다 (2026-10-26)
        void alertSky(message, this.root, { icon: itemIconEl(itemId) });
      },
      // 창을 닫지 않고 쓴 뒤: 가방 개수만 맞춰 두고, 창을 닫을 때 다시 그린다
      onUsed: (next, message) => {
        this.career = next;
        this.notice = message;
      },
      onClose: () => {
        this.useItem = null;
        this.consumablePanel = null;
        this.render();
      },
    }).root;
    this.consumablePanel = { itemId, root: panelRoot };
    return panelRoot;
  }

  private inTab(id: string): boolean {
    const info = DATA.items[id];
    if (!info || isMonsterBallItem(id)) return false;
    if (this.tab === 'all') return true;
    if (this.tab === 'battle') return info.kind === 'held' && !isEvolutionItem(id);
    if (this.tab === 'evolution') return isEvolutionItem(id);
    if (this.tab === 'berry') return info.kind === 'berry';
    if (this.tab === 'egg') return info.kind === 'egg';
    if (this.tab === 'consumable') return info.kind === 'consumable' || info.kind === 'tm';
    if (this.tab === 'facility') return info.kind === 'facility';
    return info.kind === 'megaStone';
  }

  private compare(a: string, b: string): number {
    if (this.sort === 'name') return (DATA.items[a]?.ko ?? a).localeCompare(DATA.items[b]?.ko ?? b, 'ko');
    if (this.sort === 'price') return (this.options.prices[a] ?? 0) - (this.options.prices[b] ?? 0);
    const index = recentIndex(this.career);
    return (index.get(a) ?? 9999) - (index.get(b) ?? 9999);
  }

  private row(id: string, qty: number): HTMLElement {
    const info = DATA.items[id];
    const price = this.options.prices[id] ?? 0;
    const grade = this.options.grades[id] ?? (info?.kind === 'megaStone' ? 'unique' : 'normal');
    const row = el('article', 'bag-item');
    row.dataset.item = id;
    const icon = itemIconEl(id);
    const body = el('div', 'bag-item-body');
    const title = el('div', 'bag-item-title');
    title.append(el('strong', '', info?.ko ?? id));
    const isFacility = info?.kind === 'facility';
    if (info?.kind !== 'egg' && !isConsumable(id) && !isFacility) title.append(itemGradeBadge(grade));
    body.append(title, el('span', 'bag-item-desc', info?.koDesc ?? ''));
    const isEgg = info?.kind === 'egg';
    const isUseItem = isConsumable(id);
    const side = el('div', 'bag-item-side');
    side.append(
      el('span', 'bag-item-qty', `×${qty}`),
      el(
        'span',
        'bag-item-price',
        isEgg
          ? '부화장에서 사용'
          : isUseItem
            ? '포켓몬에게 사용'
            : price > 0
              ? `${price.toLocaleString('ko-KR')}G`
              : '판매 안 함',
      ),
    );
    const buttons = el('div', 'bag-item-actions');
    if (isUseItem) {
      const use = el('button', 'bag-use', '사용');
      use.type = 'button';
      use.dataset.use = id;
      use.disabled = this.busy;
      use.addEventListener('click', () => {
        this.useItem = id;
        this.render();
      });
      buttons.append(use);
      side.append(buttons);
    } else if (!isEgg) {
      const hold = el('button', 'bag-hold', '지니게 한다');
      hold.type = 'button';
      hold.dataset.hold = id;
      hold.disabled = this.busy;
      hold.addEventListener('click', () => {
        this.equipItem = id;
        this.render();
      });
      const sell = el('button', 'bag-sell', '판매');
      sell.type = 'button';
      sell.dataset.sell = id;
      sell.disabled = this.busy || price <= 0;
      sell.addEventListener('click', () => void this.sell(id));
      // 시설(울타리)은 포켓몬에게 지니게 할 수 없다 — 판매만
      if (isFacility) buttons.append(sell);
      else buttons.append(hold, sell);
      side.append(buttons);
    }
    row.append(icon, body, side);
    return row;
  }

  private async sell(id: string): Promise<void> {
    if (this.busy) return;
    const price = this.options.prices[id] ?? 0;
    const gain = Math.floor(price / 2);
    const name = DATA.items[id]?.ko ?? id;
    const ok = await confirmSky(`${name}${objectParticle(name)} ${gain.toLocaleString('ko-KR')}G에 판매할까요?`, document.body, { yes: '예', no: '아니오' });
    if (!ok) return;
    this.busy = true;
    try {
      const next = await this.options.onSell(id);
      this.career = next;
      this.notice = `${name}을(를) ${gain.toLocaleString('ko-KR')}G에 팔았습니다.`;
    } catch (error) {
      this.notice = `판매하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async equip(id: string, monId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const next = await this.options.onEquip(id, monId);
      this.career = next;
      this.notice = `${DATA.items[id]?.ko ?? id}을(를) 지니게 했습니다.`;
      this.equipItem = null;
    } catch (error) {
      this.notice = `지니게 하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private equipModal(id: string): HTMLElement {
    const overlay = el('div', 'bag-equip-overlay');
    const panel = el('section', 'bag-equip-panel');
    const head = el('header', 'bag-equip-head');
    const itemName = DATA.items[id]?.ko ?? id;
    head.append(el('h3', '', `${itemName}${objectParticle(itemName)} 누구에게 지니게 할까요?`));
    const close = skyButton('취소');
    close.addEventListener('click', () => {
      this.equipItem = null;
      this.render();
    });
    head.append(close);
    const list = el('div', 'bag-equip-list');
    const party = partyMons(this.career, this.options.byKey);
    if (party.length === 0) list.append(el('p', 'bag-empty', '목장에 포켓몬이 없습니다.'));
    for (const mon of party) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      const button = el('button', 'bag-equip-row');
      button.type = 'button';
      button.dataset.mon = mon.id;
      const img = document.createElement('img');
      img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      const text = el('span', 'bag-equip-text');
      text.append(el('strong', '', mon.nickname || entry.ko), el('span', '', `Lv.${mon.level} · ${mon.item ? `지닌 도구 ${DATA.items[mon.item]?.ko ?? mon.item}` : '지닌 도구 없음'}`));
      button.append(img, text);
      button.addEventListener('click', () => void this.equip(id, mon.id));
      list.append(button);
    }
    panel.append(head, list);
    overlay.append(panel);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        this.equipItem = null;
        this.render();
      }
    });
    return overlay;
  }

}
