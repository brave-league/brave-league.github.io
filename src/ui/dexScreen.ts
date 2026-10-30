// 도감 (2026-10-29 사용자, 홈 가방 밑 아이콘). 박스 UI 를 흑백으로 바꾼 느낌.
// - 왼쪽: 모든 포켓몬(지역폼은 한 칸씩)을 도감 번호순으로. 한 번이라도 가져 본 포켓몬에는 볼 표시, 위에 '잡은 수 n / 전체'.
// - 이름·번호 검색 · [타입] 18타입 칸 · [잡은 것만].
// - 오른쪽: 누른 포켓몬의 그림·번호·타입·종족값, 진화 전 / 진화할 수 있는 종과 조건(src/app/evolution.ts evolutionPaths — 게임 판정과 같은 표).
import { ASSET_BASE, portraitUrl, type RosterEntry } from '../assets/roster';
import { evolutionPaths, type EvolutionPath } from '../app/evolution';
import { DATA } from '../game/data';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import './dexScreen.css';

export interface DexScreenOptions {
  byKey: Map<string, RosterEntry>;
  /** 잡아 본 종 key */
  caught: Set<string>;
  onClose: () => void;
}

const TYPE_ORDER = ['Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];
const STAT_LABELS = ['HP', '공격', '방어', '특공', '특방', '스피드'];

type IconInfo = Record<string, { shiny: boolean; female: boolean }>;
let iconTask: Promise<IconInfo> | null = null;
/** 박스 아이콘이 있는 종 (copy-assets 가 굽는 data/box_icons.json, 박스 화면과 같은 그림) */
function loadBoxIcons(): Promise<IconInfo> {
  iconTask ??= fetch(`${ASSET_BASE}data/box_icons.json`)
    .then((response) => (response.ok ? (response.json() as Promise<IconInfo>) : {}))
    .catch(() => ({}));
  return iconTask;
}

const typeKo = (type: string): string => DATA.types[type]?.ko ?? type;
const noText = (entry: RosterEntry): string => `No.${entry.no}`;

export class DexScreen {
  readonly root: HTMLElement;
  private readonly entries: RosterEntry[];
  /** 진화형 key → 그 종으로 진화하는 갈래 (진화 전 보기) */
  private readonly from = new Map<string, Array<{ entry: RosterEntry; text: string }>>();
  private readonly pathsOf = new Map<string, EvolutionPath[]>();
  private icons: IconInfo = {};
  /** 박스 아이콘 목록을 받았는지. 받기 전에는 칸을 그리지 않는다 — 초상화로 먼저 그렸다가 박스 아이콘으로 다시 그리면
   *  1,100여 장을 두 번 불러와 버벅였다 (2026-10-30 제보) */
  private iconsReady = false;
  private query = '';
  private type: string | null = null;
  private typeOpen = false;
  private caughtOnly = false;
  private selected: RosterEntry | null = null;
  private readonly grid: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly controls: HTMLElement;
  private readonly count: HTMLElement;

  constructor(private readonly options: DexScreenOptions) {
    // 도감 번호순, 같은 번호는 기본 모습 다음에 지역폼·다른 모습 (key 순)
    this.entries = [...options.byKey.values()]
      .filter((entry) => entry.available)
      .sort((a, b) => a.no.localeCompare(b.no) || a.key.localeCompare(b.key));
    for (const entry of this.entries) {
      const paths = evolutionPaths(entry, options.byKey);
      this.pathsOf.set(entry.key, paths);
      for (const path of paths) {
        const list = this.from.get(path.to.key) ?? [];
        list.push({ entry, text: path.text });
        this.from.set(path.to.key, list);
      }
    }

    this.root = el('div', 'dex-screen');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '도감');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.append(el('div', 'dex-deco'));

    const head = el('div', 'dex-head');
    this.count = el('span', 'dex-count');
    head.append(el('strong', 'dex-title', '도감'), this.count);
    const close = skyButton('나가기', 'dex-close');
    close.dataset.action = 'dex-close';
    close.addEventListener('click', () => this.close());

    const left = el('section', 'dex-left');
    this.controls = el('div', 'dex-controls');
    this.grid = el('div', 'dex-grid');
    left.append(this.controls, this.grid);
    this.detail = el('aside', 'dex-detail');
    this.root.append(head, close, left, this.detail);

    this.renderControls();
    this.renderGrid();
    this.renderDetail();
    void loadBoxIcons().then((icons) => {
      this.icons = icons;
      this.iconsReady = true;
      this.renderGrid();
    });
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.controls.querySelector<HTMLInputElement>('.dex-search')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    // 검색칸에 글을 쓰는 동안 목장 단축키로 번지지 않게
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (this.typeOpen) {
        this.typeOpen = false;
        this.renderControls();
      } else {
        this.close();
      }
    }
  };

  private iconUrl(entry: RosterEntry): string {
    return this.icons[entry.key] ? `${ASSET_BASE}box/regular/${entry.key}.png` : portraitUrl(entry, false, false);
  }

  private visible(): RosterEntry[] {
    const raw = this.query.trim().toLowerCase();
    const number = /^\d+$/.test(raw) ? Number(raw) : null;
    return this.entries.filter((entry) => {
      if (this.caughtOnly && !this.options.caught.has(entry.key)) return false;
      if (this.type && !entry.types.includes(this.type)) return false;
      if (!raw) return true;
      if (number !== null) return Number(entry.no) === number;
      return entry.ko.toLowerCase().includes(raw) || entry.en.toLowerCase().includes(raw);
    });
  }

  private renderControls(): void {
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'dex-search';
    search.placeholder = '이름·번호로 찾기';
    search.value = this.query;
    search.spellcheck = false;
    search.autocomplete = 'off';
    search.setAttribute('aria-label', '도감 검색');
    search.addEventListener('input', () => {
      this.query = search.value;
      this.renderGrid();
    });
    const typeButton = el('button', `dex-type-button${this.type ? ' is-on' : ''}`, `타입 · ${this.type ? typeKo(this.type) : '전체'} ${this.typeOpen ? '▲' : '▼'}`);
    typeButton.type = 'button';
    typeButton.dataset.action = 'dex-type';
    typeButton.addEventListener('click', () => {
      this.typeOpen = !this.typeOpen;
      this.renderControls();
    });
    const caughtButton = el('button', `dex-caught-button${this.caughtOnly ? ' is-on' : ''}`, '잡은 것만');
    caughtButton.type = 'button';
    caughtButton.dataset.action = 'dex-caught';
    caughtButton.setAttribute('aria-pressed', String(this.caughtOnly));
    caughtButton.addEventListener('click', () => {
      this.caughtOnly = !this.caughtOnly;
      this.renderControls();
      this.renderGrid();
    });
    const row = el('div', 'dex-control-row');
    row.append(search, typeButton, caughtButton);
    const nodes: HTMLElement[] = [row];
    if (this.typeOpen) {
      const chips = el('div', 'dex-type-grid');
      const choose = (type: string | null): void => {
        this.type = type;
        this.typeOpen = false;
        this.renderControls();
        this.renderGrid();
      };
      const all = el('button', `dex-type-chip is-all${this.type === null ? ' is-on' : ''}`, '전체');
      all.type = 'button';
      all.dataset.type = '';
      all.addEventListener('click', () => choose(null));
      chips.append(all);
      for (const type of TYPE_ORDER) {
        const chip = el('button', `dex-type-chip${this.type === type ? ' is-on' : ''}`, typeKo(type));
        chip.type = 'button';
        chip.dataset.type = type;
        chip.style.setProperty('--type-color', DATA.types[type]?.color ?? '#888');
        chip.addEventListener('click', () => choose(type));
        chips.append(chip);
      }
      nodes.push(chips);
    }
    // 검색칸에 쓰던 중이면 다시 그린 뒤에도 이어 쓰게
    const typing = document.activeElement?.classList.contains('dex-search');
    this.controls.replaceChildren(...nodes);
    if (typing) search.focus({ preventScroll: true });
  }

  private renderGrid(): void {
    const caughtCount = this.entries.filter((entry) => this.options.caught.has(entry.key)).length;
    this.count.textContent = `잡은 수 ${caughtCount} / ${this.entries.length}`;
    if (!this.iconsReady) {
      this.grid.replaceChildren(el('p', 'dex-empty', '도감을 불러오는 중…'));
      return;
    }
    const list = this.visible();
    const cells: HTMLElement[] = [];
    for (const entry of list) {
      const caught = this.options.caught.has(entry.key);
      const cell = el('button', `dex-cell${caught ? ' is-caught' : ''}${this.selected?.key === entry.key ? ' is-selected' : ''}`);
      cell.type = 'button';
      cell.dataset.key = entry.key;
      cell.setAttribute('aria-label', `${noText(entry)} ${entry.ko}${caught ? ' (잡음)' : ''}`);
      const img = document.createElement('img');
      img.src = this.iconUrl(entry);
      img.alt = '';
      img.loading = 'lazy';
      img.draggable = false;
      cell.append(el('span', 'dex-cell-no', entry.no), img, el('span', 'dex-cell-name', entry.ko));
      if (caught) cell.append(el('span', 'dex-cell-ball'));
      cell.addEventListener('click', () => this.select(entry));
      cells.push(cell);
    }
    if (cells.length === 0) cells.push(el('p', 'dex-empty', '찾는 포켓몬이 없습니다.'));
    this.grid.replaceChildren(...cells);
  }

  private select(entry: RosterEntry): void {
    this.selected = entry;
    for (const cell of this.grid.querySelectorAll<HTMLElement>('.dex-cell')) {
      cell.classList.toggle('is-selected', cell.dataset.key === entry.key);
    }
    this.renderDetail();
  }

  /** 진화 줄 하나: 그림 + 이름 + 조건 (누르면 그 포켓몬으로) */
  private evoRow(target: RosterEntry, text: string): HTMLElement {
    const row = el('button', 'dex-evo-row');
    row.type = 'button';
    row.dataset.key = target.key;
    const img = document.createElement('img');
    img.src = this.iconUrl(target);
    img.alt = '';
    img.draggable = false;
    const body = el('span', 'dex-evo-body');
    body.append(el('strong', '', target.ko), el('span', 'dex-evo-text', text));
    row.append(img, body);
    row.addEventListener('click', () => {
      this.select(target);
      // 목록에서도 그 칸이 보이게
      this.grid.querySelector(`[data-key="${CSS.escape(target.key)}"]`)?.scrollIntoView({ block: 'nearest' });
    });
    return row;
  }

  private renderDetail(): void {
    const entry = this.selected;
    if (!entry) {
      this.detail.replaceChildren(el('p', 'dex-detail-empty', '포켓몬을 누르면 정보와 진화 조건이 보입니다'));
      return;
    }
    const caught = this.options.caught.has(entry.key);
    const top = el('div', 'dex-detail-top');
    const face = el('div', 'dex-detail-face');
    const img = document.createElement('img');
    img.src = portraitUrl(entry, false, false);
    img.alt = '';
    img.draggable = false;
    face.append(img);
    const title = el('div', 'dex-detail-title');
    title.append(el('span', 'dex-detail-no', noText(entry)), el('strong', 'dex-detail-name', entry.ko), el('span', 'dex-detail-en', entry.en));
    const types = el('div', 'dex-detail-types');
    for (const type of entry.types) {
      const chip = el('span', 'dex-type-tag', typeKo(type));
      chip.style.setProperty('--type-color', DATA.types[type]?.color ?? '#888');
      types.append(chip);
    }
    title.append(types, el('span', `dex-detail-caught${caught ? ' is-caught' : ''}`, caught ? '● 잡은 적 있음' : '○ 아직 못 잡음'));
    top.append(face, title);

    const parts: HTMLElement[] = [top];
    if (entry.base) {
      const stats = el('div', 'dex-stats');
      entry.base.forEach((value, index) => {
        const row = el('div', 'dex-stat');
        const bar = el('span', 'dex-stat-bar');
        const fill = el('span', 'dex-stat-fill');
        fill.style.width = `${Math.min(100, (value / 200) * 100)}%`;
        bar.append(fill);
        row.append(el('span', 'dex-stat-label', STAT_LABELS[index] ?? ''), el('span', 'dex-stat-value', String(value)), bar);
        stats.append(row);
      });
      stats.append(el('div', 'dex-stat-total', `합계 ${entry.base.reduce((sum, value) => sum + value, 0)}`));
      parts.push(stats);
    }

    const before = this.from.get(entry.key) ?? [];
    if (before.length > 0) {
      const section = el('section', 'dex-evo');
      section.append(el('h3', 'dex-evo-title', '진화 전'));
      for (const row of before) section.append(this.evoRow(row.entry, row.text));
      parts.push(section);
    }
    const next = this.pathsOf.get(entry.key) ?? [];
    const section = el('section', 'dex-evo');
    section.append(el('h3', 'dex-evo-title', '진화'));
    if (next.length === 0) section.append(el('p', 'dex-evo-none', '더 진화하지 않습니다.'));
    for (const path of next) section.append(this.evoRow(path.to, path.text));
    parts.push(section);
    this.detail.replaceChildren(...parts);
    this.detail.scrollTop = 0;
  }
}
