// 운영 > 뉴스 (2026-10-22). 최근 10건을 주차별로 묶어 최신이 위로.
// 항목을 누르면 그 주의 뉴스를 1/N 팝업으로 다시 본다.
import type { CareerSaveV1, NewsItem } from '../shared/types';
import { newsGroupLabel, newsGroups, type NewsGroup } from '../app/news';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import { NewsPopup } from './newsPopup';
import './newsArchive.css';

export interface NewsArchiveOptions {
  career: CareerSaveV1;
  onClose: () => void;
}

export class NewsArchive {
  readonly root: HTMLElement;
  private readonly list: HTMLElement;
  private popup: NewsPopup | null = null;

  constructor(private readonly options: NewsArchiveOptions) {
    this.root = el('div', 'news-archive-screen');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '뉴스');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('wheel', (event) => event.stopPropagation());

    const panel = el('section', 'news-archive-panel');
    const head = el('header', 'news-archive-head');
    const titles = el('div', 'news-archive-titles');
    titles.append(el('p', 'news-archive-kicker', '운영'), el('h2', 'news-archive-title', '뉴스'));
    const close = skyButton('닫기');
    close.dataset.action = 'close';
    close.addEventListener('click', () => this.close());
    head.append(titles, close);

    this.list = el('div', 'news-archive-list');
    panel.append(head, this.list);
    this.root.append(panel);
    this.renderList();
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
  }

  close(): void {
    if (!this.root.isConnected) return;
    if (this.popup) {
      this.popup.close();
      return;
    }
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (!this.root.isConnected || this.popup) return;
    if (event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private renderList(): void {
    this.list.replaceChildren();
    const groups = newsGroups(this.options.career);
    if (groups.length === 0) {
      this.list.append(el('p', 'news-archive-empty', '아직 뉴스가 없습니다. 월요일에 새 뉴스가 도착합니다.'));
      return;
    }
    for (const group of groups) {
      this.list.append(this.groupRow(group));
    }
  }

  private groupRow(group: NewsGroup): HTMLElement {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'news-archive-row';
    row.dataset.week = group.key;
    const label = el('span', 'news-archive-week', newsGroupLabel(group));
    const kinds = group.items.map((item) => kindLabel(item)).join(' · ');
    const sub = el('span', 'news-archive-sub', `${kinds} · ${group.items.length}건`);
    const preview = el('span', 'news-archive-preview', group.items[0]?.title ?? '');
    row.append(label, sub, preview);
    row.addEventListener('click', () => this.openGroup(group));
    return row;
  }

  private openGroup(group: NewsGroup): void {
    if (this.popup) return;
    const popup = new NewsPopup({
      items: group.items,
      kicker: newsGroupLabel(group),
      onClose: () => {
        this.popup = null;
        this.renderList();
      },
    });
    this.popup = popup;
    popup.show();
  }
}

function kindLabel(item: NewsItem): string {
  switch (item.kind) {
    case 'champion':
      return '챔피언';
    case 'league':
      return '리그';
    case 'weather':
      return '날씨';
    case 'economy':
      return '경제';
    case 'exploration':
      return '탐험';
  }
}
