// 뉴스 팝업 (2026-10-22). 포켓몬 박스 UI(흰 라벤더 판 + 초록 장식)를 그대로 쓴다.
// - 1 / N 표시, [이전으로] [다음 뉴스] [닫기].
// - 날씨는 타입 칩(색·아이콘), 경제는 모든 아르바이트 시급 표를 보여준다.
import { ASSET_BASE } from '../assets/roster';
import type { NewsItem } from '../shared/types';
import { DATA } from '../game/data';
import { PART_TIME_JOBS, jobById } from '../app/partTime';
import { multiplierLabel } from '../app/economy';
import { el } from './dom';
import './newsPopup.css';

export interface NewsPopupOptions {
  items: NewsItem[];
  onClose: () => void;
  kicker?: string;
}

const KIND_LABEL: Record<NewsItem['kind'], string> = {
  champion: '리그 소식',
  league: '리그 소식',
  weather: '날씨 소식',
  economy: '경제 소식',
  exploration: '탐험 소식',
};

export class NewsPopup {
  readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private index = 0;

  constructor(private readonly options: NewsPopupOptions) {
    this.root = el('div', 'news-overlay');
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '뉴스');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => event.stopPropagation());
    this.panel = el('section', 'news-panel');
    this.root.append(this.panel);
    this.render();
  }

  get items(): NewsItem[] {
    return this.options.items;
  }

  /** probe·디버그용 */
  state(): { index: number; count: number; title: string; kind: string } {
    const item = this.options.items[this.index];
    return { index: this.index, count: this.options.items.length, title: item?.title ?? '', kind: item?.kind ?? '' };
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.panel.querySelector<HTMLButtonElement>('[data-news="next"]')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (!this.root.isConnected) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.code === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      this.move(-1);
    } else if (event.code === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      this.move(1);
    }
  };

  private move(delta: number): void {
    const next = Math.max(0, Math.min(this.options.items.length - 1, this.index + delta));
    if (next === this.index) return;
    this.index = next;
    this.render();
  }

  private render(): void {
    const item = this.options.items[this.index];
    const head = el('header', 'news-head');
    const titleWrap = el('div', 'news-head-title');
    titleWrap.append(
      el('p', 'news-kicker', this.options.kicker ?? '이번 주 뉴스'),
      el('p', 'news-page', `${this.index + 1} / ${Math.max(1, this.options.items.length)}`),
    );
    const close = el('button', 'news-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '뉴스 닫기');
    close.dataset.news = 'close';
    close.addEventListener('click', () => this.close());
    head.append(titleWrap, close);

    const body = el('div', 'news-body');
    if (!item) {
      body.append(el('p', 'news-empty', '아직 뉴스가 없습니다. 월요일에 새 뉴스가 도착합니다.'));
    } else {
      // 경제 뉴스는 그림이 없으면 처음부터 텍스트+표만. 올린 그림이 로드되면 그때 그림 칸을 편다.
      if (item.kind === 'economy') body.classList.add('is-text-only');
      const figure = this.figure(item, body);
      if (figure) body.append(figure);
      body.append(this.copy(item));
    }

    const foot = el('footer', 'news-foot');
    const prev = el('button', 'news-button', '이전으로');
    prev.type = 'button';
    prev.dataset.news = 'prev';
    prev.disabled = this.index <= 0;
    prev.addEventListener('click', () => this.move(-1));
    const next = el('button', 'news-button is-primary', '다음 뉴스');
    next.type = 'button';
    next.dataset.news = 'next';
    next.disabled = this.index >= this.options.items.length - 1;
    next.addEventListener('click', () => this.move(1));
    const done = el('button', 'news-button is-done', '닫기');
    done.type = 'button';
    done.dataset.news = 'done';
    done.addEventListener('click', () => this.close());
    foot.append(prev, el('span', 'news-foot-page', `${this.index + 1} / ${Math.max(1, this.options.items.length)}`), next, done);

    this.panel.replaceChildren(head, body, foot);
    this.panel.dataset.kind = item?.kind ?? 'empty';
  }

  private figure(item: NewsItem, body: HTMLElement): HTMLElement | null {
    // 올린 경제 그림이 없으면 그림 칸 자체를 만들지 않는다 (텍스트+표만).
    if (item.kind === 'economy' && !item.image) return null;
    const wrap = el('div', 'news-figure');
    if (item.kind === 'economy') wrap.hidden = true;
    if (item.portrait) wrap.classList.add('is-portrait');
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.addEventListener('load', () => {
      img.hidden = false;
      placeholder.hidden = true;
      if (item.kind === 'economy') {
        wrap.hidden = false;
        body.classList.remove('is-text-only');
      }
    });
    const placeholder = el('div', 'news-figure-empty');
    placeholder.append(el('span', 'news-figure-mark', item.kind === 'champion' ? 'CHAMPION' : item.kind === 'weather' ? 'WEATHER' : 'NEWS'));
    placeholder.append(el('span', '', item.kind === 'weather' ? '날씨 이미지 자리' : '그림 준비 중'));
    const fallback = item.fallbackImage ?? null;
    let triedFallback = false;
    const missing = (): void => {
      img.hidden = true;
      if (item.kind === 'economy') {
        // 올린 경제 그림이 없으면 그림 칸을 접고 텍스트+시급표만 넓게 보여 준다.
        body.classList.add('is-text-only');
        wrap.remove();
        return;
      }
      placeholder.hidden = false;
    };
    img.addEventListener('error', () => {
      if (fallback && !triedFallback) {
        triedFallback = true;
        img.hidden = false;
        img.src = `${ASSET_BASE}${fallback}`;
        return;
      }
      missing();
    });
    if (item.image) {
      img.src = `${ASSET_BASE}${item.image}`;
      placeholder.hidden = true;
    } else {
      img.hidden = true;
      missing();
    }
    wrap.append(img, placeholder);
    return wrap;
  }

  private copy(item: NewsItem): HTMLElement {
    const copy = el('div', 'news-copy');
    copy.append(el('span', `news-kind is-${item.kind}`, KIND_LABEL[item.kind]));
    copy.append(el('h2', 'news-title', item.title));
    for (const line of item.lines) copy.append(el('p', 'news-line', line));
    if (item.kind === 'weather') copy.append(this.weatherTypes(item));
    if (item.kind === 'economy') copy.append(this.economyTable(item));
    return copy;
  }

  private weatherTypes(item: NewsItem): HTMLElement {
    const wrap = el('div', 'news-weather');
    wrap.append(this.weatherRow('노력치 2배', item.typesUp ?? [], 'up'));
    wrap.append(this.weatherRow('성공률 15% 감소', item.typesDown ?? [], 'down'));
    return wrap;
  }

  private weatherRow(label: string, types: string[], tone: 'up' | 'down'): HTMLElement {
    const row = el('div', `news-weather-row is-${tone}`);
    row.append(el('span', 'news-weather-label', label));
    const chips = el('span', 'news-type-chips');
    for (const type of types) {
      const info = DATA.types[type];
      const chip = el('span', 'news-type-chip');
      chip.style.setProperty('--type-color', info?.color ?? '#8a86a0');
      const icon = document.createElement('img');
      icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
      icon.alt = '';
      icon.draggable = false;
      chip.append(icon, el('span', '', info?.ko ?? type));
      chips.append(chip);
    }
    row.append(chips);
    return row;
  }

  private economyTable(item: NewsItem): HTMLElement {
    const wrap = el('div', 'news-economy');
    wrap.append(el('p', 'news-economy-title', '이번 주 아르바이트 시급'));
    const upIds = new Set((item.economy?.up ?? []).map((move) => move.jobId));
    const downIds = new Set((item.economy?.down ?? []).map((move) => move.jobId));
    for (const job of PART_TIME_JOBS) {
      const value = item.economy?.multipliers[job.id] ?? 1;
      const specialDown = downIds.has(job.id);
      const row = el('div', 'news-economy-row');
      row.dataset.job = job.id;
      row.dataset.multiplier = String(value);
      if (upIds.has(job.id)) row.classList.add('is-up');
      else if (downIds.has(job.id)) row.classList.add('is-down');
      row.append(el('span', 'news-economy-job', jobById(job.id)?.name ?? job.name));
      row.append(el('span', 'news-economy-mult', specialDown ? `÷${(1 / value).toFixed(1)}` : multiplierLabel(value)));
      wrap.append(row);
    }
    return wrap;
  }
}
