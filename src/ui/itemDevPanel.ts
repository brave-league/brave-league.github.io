// 개발자 설정 '아이템' 탭 (2026-10-24): 도구·나무열매·메가스톤의 상점 판매가를 정한다.
// 메가스톤은 이 탭 안의 하위 탭(일반 도구 / 나무열매 / 메가스톤)으로 분류한다.
import { itemIconEl } from '../assets/itemIcon';
import {
  ITEM_GRADES,
  defaultItemGrade,
  isMonsterBallItem,
  loadItemGrades,
  loadItemPrices,
  type ItemGrades,
  type ItemPrices,
  type ItemGrade,
} from '../app/itemPrices';
import { DATA } from '../game/data';
import { el } from './dom';
import './itemDevPanel.css';

type ItemSubTab = 'held' | 'berry' | 'megaStone';

const SUB_TABS: { id: ItemSubTab; ko: string }[] = [
  { id: 'held', ko: '일반 도구' },
  { id: 'berry', ko: '나무열매' },
  { id: 'megaStone', ko: '메가스톤' },
];

export class ItemDevPanel {
  readonly root: HTMLElement;
  private prices: ItemPrices = {};
  private grades: ItemGrades = {};
  private subtab: ItemSubTab = 'held';
  private query = '';
  private status = '가격을 입력하고 [저장]을 누르세요. 0은 판매 안 함입니다.';
  private busy = false;

  constructor() {
    this.root = el('section', 'item-dev');
    this.root.hidden = true;
    void this.refresh();
  }

  async refresh(): Promise<void> {
    [this.prices, this.grades] = await Promise.all([loadItemPrices(), loadItemGrades()]);
    this.render();
  }

  private render(): void {
    const card = el('div', 'item-dev-card');
    const head = el('div', 'item-dev-head');
    head.append(
      el('h3', 'item-dev-title', '아이템 상점 판매가'),
      el('p', 'item-dev-hint', '상점에서 파는 가격을 정합니다. 0은 판매하지 않습니다. 메가스톤은 아래 하위 탭에서 따로 봅니다.'),
    );
    const tabs = el('div', 'item-dev-subtabs');
    for (const tab of SUB_TABS) {
      const button = el('button', `item-dev-subtab${tab.id === this.subtab ? ' is-active' : ''}`, tab.ko);
      button.type = 'button';
      button.dataset.subtab = tab.id;
      button.addEventListener('click', () => {
        this.subtab = tab.id;
        this.render();
      });
      tabs.append(button);
    }
    const tools = el('div', 'item-dev-tools');
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'item-dev-search';
    search.placeholder = '이름 검색';
    search.value = this.query;
    search.addEventListener('input', () => {
      this.query = search.value;
      this.render();
    });
    const save = el('button', 'item-dev-save', '저장');
    save.type = 'button';
    save.disabled = this.busy;
    save.addEventListener('click', () => void this.save());
    tools.append(search, save);
    const status = el('p', 'item-dev-status', this.status);
    card.append(head, tabs, tools);

    const list = el('div', 'item-dev-list');
    const items = Object.entries(DATA.items)
      .filter(([id, info]) => info.kind === this.subtab && !isMonsterBallItem(id))
      .filter(([id, info]) => {
        if (!this.query.trim()) return true;
        const needle = this.query.trim().toLowerCase();
        return id.toLowerCase().includes(needle) || info.ko.toLowerCase().includes(needle);
      })
      .sort((a, b) => a[1].ko.localeCompare(b[1].ko, 'ko'));
    if (items.length === 0) list.append(el('p', 'item-dev-empty', '해당 분류에 아이템이 없습니다.'));
    for (const [id, info] of items) list.append(this.row(id, info));
    card.append(list, status);
    this.root.replaceChildren(card);
  }

  private row(id: string, info: (typeof DATA.items)[string]): HTMLElement {
    const row = el('div', 'item-dev-row');
    row.dataset.item = id;
    const icon = itemIconEl(id);
    const text = el('div', 'item-dev-text');
    text.append(el('strong', '', info.ko), el('span', '', info.koDesc));
    if (info.kind === 'megaStone' && !info.mega) {
      text.append(el('em', 'item-dev-warn', '이 게임에 메가진화 모습이 없음'));
    }
    const gradeWrap = el('label', 'item-dev-grade');
    const grade = document.createElement('select');
    const currentGrade = this.grades[id] ?? defaultItemGrade(info.kind);
    grade.className = `item-dev-grade-select is-${currentGrade}`;
    grade.dataset.grade = id;
    grade.setAttribute('aria-label', `${info.ko} 등급`);
    for (const option of ITEM_GRADES) {
      const node = document.createElement('option');
      node.value = option.id;
      node.textContent = option.ko;
      grade.append(node);
    }
    grade.value = currentGrade;
    grade.addEventListener('change', () => {
      const value = grade.value as ItemGrade;
      this.grades[id] = value;
      grade.className = `item-dev-grade-select is-${value}`;
    });
    gradeWrap.append(grade);

    const field = el('label', 'item-dev-price');
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.max = '10000000';
    input.step = '100';
    input.value = String(this.prices[id] ?? 0);
    input.inputMode = 'numeric';
    input.dataset.price = id;
    input.addEventListener('input', () => {
      const price = Math.max(0, Math.min(10_000_000, Math.round(Number(input.value) || 0)));
      this.prices[id] = price;
    });
    field.append(input, el('span', '', 'G'));
    row.append(icon, text, gradeWrap, field);
    return row;
  }

  private async save(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.status = '저장 중…';
    this.render();
    try {
      const response = await fetch('/__dev/item-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prices: this.prices, grades: this.grades }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${await response.text().catch(() => '')}`);
      const sold = Object.values(this.prices).filter((price) => price > 0).length;
      this.status = `저장했습니다 (${sold}개 판매 · ${Object.keys(this.grades).length}개 등급).`;
    } catch (error) {
      this.status = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }
}
