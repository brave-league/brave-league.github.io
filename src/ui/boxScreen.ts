// 포켓몬 박스 화면 (목장 스카이 메뉴 '포켓몬 > 박스').
// 레이아웃은 자료/ui/pokemon box ui/preview.jfif(소드·실드 박스)를 따른다:
//   왼쪽 세로 줄 = 목장(지금 목장에 선 포켓몬, n/등급 수용량) · 가운데 = ◀ 박스 n ▶ + 6×5 칸 · 아래 [리스트](준비중) [검색]
//   · 오른쪽 = 목장 [정보] 창(MonInfoPanel)을 박스 UI 색으로 (사용자 결정 2026-10-20).
// - 칸을 누르면 오른쪽에 정보, 끌어서 다른 칸에 놓으면 옮긴다(차 있으면 서로 바꿈). 박스 ◀ ▶ 위에 끌고 잠깐 있으면 박스가 넘어간다.
// - 옮길 때마다 바로 저장한다(onChange). 규칙은 src/app/boxStorage.ts (목장 수용량·목장 최소 1마리·박스는 차면 늘어남).
// - 칸 그림은 박스 아이콘(자료/ui/pokemon box ui, 68×56 → assets/box/<regular|shiny>/<key>.png). 없으면 초상화.
// - [검색]: 이름(닉네임)으로 찾아 그 박스로 가서 칸을 반짝이고 정보를 띄운다.
import { ASSET_BASE, portraitUrl, type RosterEntry } from '../assets/roster';
import { findSpot, idAt, moveMon, normalizeBoxes, type BoxSpot } from '../app/boxStorage';
import { ranchCapacity } from '../app/safariCatch';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { appScale, el } from './dom';
import { MonInfoPanel } from './monInfoPanel';
import { skyButton, useSkyArt } from './skyDialog';
import './boxScreen.css';

export interface BoxScreenOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  /** 옮긴 뒤 저장한다 */
  onChange: (career: CareerSaveV1) => Promise<void>;
  /** 닫았다 (목장을 다시 세운다) */
  onClose: (career: CareerSaveV1) => void;
}

type IconInfo = Record<string, { shiny: boolean; female: boolean }>;
let iconTask: Promise<IconInfo> | null = null;

/** 어느 key 에 박스 아이콘이 있는지 (copy-assets 가 굽는 data/box_icons.json) */
function loadBoxIcons(): Promise<IconInfo> {
  iconTask ??= fetch(`${ASSET_BASE}data/box_icons.json`)
    .then((response) => (response.ok ? (response.json() as Promise<IconInfo>) : {}))
    .catch(() => ({}));
  return iconTask;
}

/** 박스 칸 그림: 박스 아이콘(이로치·암컷 그림 반영), 없으면 초상화 */
export function boxIconUrl(icons: IconInfo, entry: RosterEntry, mon: OwnedPokemon): string {
  const info = icons[entry.key];
  if (!info) return portraitUrl(entry, mon.shiny, mon.gender === 'female');
  const color = mon.shiny && info.shiny ? 'shiny' : 'regular';
  const female = mon.gender === 'female' && info.female ? '-f' : '';
  return `${ASSET_BASE}box/${color}/${entry.key}${female}.png`;
}

/** 드래그로 박스를 넘길 때 ◀ ▶ 위에 머무는 시간 */
const FLIP_HOLD_MS = 550;
/** 이만큼 움직이면 클릭이 아니라 끌기 */
const DRAG_START_PX = 6;
/**
 * 손가락(터치)은 이만큼 길게 눌러야 집는다 (2026-10-21 모바일 대응, 사용자 지시).
 * 그 전에 6px 넘게 움직이면 집지 않고 목록 스크롤(브라우저 기본)로 넘긴다. 짧게 탭하면 정보.
 */
export const LONG_PRESS_MS = 350;

export class BoxScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private boxes: string[][];
  private boxIndex = 0;
  private icons: IconInfo = {};
  private selected: string | null = null;
  private busy = false;
  private readonly ranchGrid: HTMLElement;
  private readonly ranchTitle: HTMLElement;
  private readonly boxGrid: HTMLElement;
  private readonly boxName: HTMLElement;
  private readonly prev: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly cursor: HTMLElement;
  private readonly toast: HTMLElement;
  private readonly infoWrap: HTMLElement;
  private readonly infoEmpty: HTMLElement;
  private readonly info: MonInfoPanel;
  private readonly searchRow: HTMLElement;
  private readonly searchInput: HTMLInputElement;
  private press: { spot: BoxSpot; id: string; x: number; y: number; pointerId: number; touch: boolean; timer: number } | null = null;
  private drag: { spot: BoxSpot; id: string; ghost: HTMLImageElement } | null = null;
  private flipTimer = 0;
  private flipDir = 0;
  private toastTimer = 0;

  constructor(private readonly options: BoxScreenOptions) {
    this.career = options.career;
    this.boxes = normalizeBoxes(this.career);
    this.root = el('div', 'box-screen');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '포켓몬 박스');
    // 목장 지도로 클릭·휠이 새지 않게
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('wheel', (event) => event.stopPropagation());
    // 손가락으로 집은 동안에는 목록이 스크롤되지 않게 한다 (집기 전에는 브라우저 스크롤 그대로)
    this.root.addEventListener(
      'touchmove',
      (event) => {
        if (this.drag) event.preventDefault();
      },
      { passive: false },
    );

    const close = skyButton('닫기');
    close.classList.add('box-close');
    close.dataset.action = 'close';
    close.addEventListener('click', () => this.close());

    // 왼쪽: 목장
    const ranch = el('section', 'box-ranch');
    this.ranchTitle = el('h2', 'box-ranch-title');
    this.ranchGrid = el('div', 'box-ranch-grid');
    ranch.append(this.ranchTitle, this.ranchGrid);

    // 가운데: ◀ 박스 n ▶ + 6×5
    const center = el('section', 'box-center');
    const head = el('div', 'box-head');
    this.prev = el('button', 'box-arrow is-prev', '◀');
    this.next = el('button', 'box-arrow is-next', '▶');
    this.prev.type = 'button';
    this.next.type = 'button';
    this.prev.dataset.flip = '-1';
    this.next.dataset.flip = '1';
    this.prev.setAttribute('aria-label', '이전 박스');
    this.next.setAttribute('aria-label', '다음 박스');
    this.prev.addEventListener('click', () => this.flip(-1));
    this.next.addEventListener('click', () => this.flip(1));
    this.boxName = el('span', 'box-name');
    head.append(this.prev, this.boxName, this.next);
    this.boxGrid = el('div', 'box-grid');
    const foot = el('div', 'box-foot');
    const list = el('button', 'box-foot-button is-soon');
    list.type = 'button';
    list.append(el('span', 'box-foot-icon', '▤'), el('span', '', '리스트'), el('span', 'box-soon', '준비중'));
    list.setAttribute('aria-disabled', 'true');
    const search = el('button', 'box-foot-button');
    search.type = 'button';
    search.dataset.action = 'search';
    search.append(el('span', 'box-foot-icon', '⌕'), el('span', '', '검색'));
    search.addEventListener('click', () => this.toggleSearch());
    foot.append(list, search);
    this.searchRow = el('form', 'box-search');
    this.searchRow.hidden = true;
    this.searchInput = document.createElement('input');
    this.searchInput.type = 'search';
    this.searchInput.placeholder = '포켓몬 이름';
    this.searchInput.setAttribute('aria-label', '포켓몬 이름으로 찾기');
    const go = el('button', 'box-search-go', '찾기');
    go.type = 'submit';
    this.searchRow.append(this.searchInput, go);
    this.searchRow.addEventListener('submit', (event) => {
      event.preventDefault();
      this.search(this.searchInput.value);
    });
    center.append(head, this.boxGrid, foot, this.searchRow);

    // 오른쪽: 정보 (목장 정보창을 박스 색으로)
    this.infoWrap = el('section', 'box-info');
    this.infoEmpty = el('p', 'box-info-empty', '포켓몬을 누르면 정보가 보입니다');
    this.infoWrap.append(this.infoEmpty);
    this.info = new MonInfoPanel(this.infoWrap);

    this.cursor = el('div', 'box-cursor');
    this.cursor.hidden = true;
    this.toast = el('p', 'box-toast');
    this.toast.hidden = true;

    this.root.append(el('div', 'box-deco'), ranch, center, this.infoWrap, close, this.cursor, this.toast);
  }

  async show(): Promise<void> {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
    this.render();
    this.icons = await loadBoxIcons();
    this.render();
  }

  close(): void {
    if (!this.root.isConnected || this.busy) return;
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    window.clearTimeout(this.flipTimer);
    window.clearTimeout(this.press?.timer);
    this.root.remove();
    this.options.onClose(this.career);
  }

  /** 지금 보는 박스 번호 (probe 용) */
  get currentBox(): number {
    return this.boxIndex;
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (this.drag) {
      this.endDrag(null);
      return;
    }
    if (!this.searchRow.hidden) {
      this.searchRow.hidden = true;
      return;
    }
    this.close();
  };

  // ── 그리기 ──────────────────────────────────────────────────────

  private monOf(id: string): { mon: OwnedPokemon; entry: RosterEntry } | null {
    const mon = this.career.owned.find((item) => item.id === id);
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    return mon && entry ? { mon, entry } : null;
  }

  private render(): void {
    const capacity = ranchCapacity(this.career.player.rank);
    this.ranchTitle.textContent = `목장 ${this.career.party.length}/${capacity}`;
    this.ranchGrid.replaceChildren(
      ...Array.from({ length: capacity }, (_, index) => this.slot({ area: 'ranch', index })),
    );
    this.boxIndex = Math.min(this.boxIndex, this.boxes.length - 1);
    this.boxName.textContent = `박스${this.boxIndex + 1}`;
    this.boxName.dataset.count = `${this.boxes[this.boxIndex].filter(Boolean).length}/30`;
    this.prev.disabled = this.boxes.length <= 1;
    this.next.disabled = this.boxes.length <= 1;
    this.boxGrid.replaceChildren(
      ...Array.from({ length: 30 }, (_, index) => this.slot({ area: 'box', box: this.boxIndex, index })),
    );
    this.showInfo();
  }

  private slot(spot: BoxSpot): HTMLElement {
    const id = idAt(this.career, this.boxes, spot);
    const cell = el('div', `box-slot${id ? ' has-mon' : ''}`);
    cell.dataset.area = spot.area;
    cell.dataset.index = String(spot.index);
    if (spot.area === 'box') cell.dataset.box = String(spot.box);
    const found = id ? this.monOf(id) : null;
    if (found) {
      cell.dataset.id = id;
      const img = document.createElement('img');
      img.className = 'box-icon';
      img.src = boxIconUrl(this.icons, found.entry, found.mon);
      img.alt = '';
      img.draggable = false;
      img.addEventListener('error', () => {
        if (!img.dataset.fallback) {
          img.dataset.fallback = '1';
          img.src = portraitUrl(found.entry, found.mon.shiny, found.mon.gender === 'female');
        }
      });
      cell.append(img);
      if (found.mon.shiny) cell.append(el('span', 'box-shiny', '★'));
      cell.setAttribute('aria-label', `${found.mon.nickname || found.entry.ko} Lv.${found.mon.level}`);
      if (id === this.selected) cell.classList.add('is-selected');
      cell.addEventListener('pointerenter', () => this.showCursor(cell, found));
      cell.addEventListener('pointerleave', () => {
        this.cursor.hidden = true;
      });
      cell.addEventListener('pointerdown', (event) => this.startPress(event, spot, id));
    }
    return cell;
  }

  /** 칸 위 '이름 Lv.n' + 빨간 ▼ (예시의 커서) */
  private showCursor(cell: HTMLElement, found: { mon: OwnedPokemon; entry: RosterEntry }): void {
    if (this.drag) return;
    const rect = cell.getBoundingClientRect();
    const rootRect = this.root.getBoundingClientRect();
    const scale = appScale();
    this.cursor.textContent = `${found.mon.nickname || found.entry.ko} Lv.${found.mon.level}`;
    this.cursor.style.left = `${(rect.left + rect.width / 2 - rootRect.left) / scale}px`;
    this.cursor.style.top = `${(rect.top - rootRect.top) / scale}px`;
    this.cursor.hidden = false;
  }

  private showInfo(): void {
    const found = this.selected ? this.monOf(this.selected) : null;
    if (!found) {
      this.info.close();
      this.infoEmpty.hidden = false;
      return;
    }
    this.infoEmpty.hidden = true;
    this.info.open(found.entry, found.mon);
  }

  select(id: string): void {
    this.selected = id;
    this.render();
  }

  private flip(dir: number): void {
    const n = this.boxes.length;
    this.boxIndex = (this.boxIndex + dir + n) % n;
    this.render();
  }

  private say(text: string): void {
    this.toast.textContent = text;
    this.toast.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.hidden = true;
    }, 1800);
  }

  // ── 누르기·끌기 ────────────────────────────────────────────────

  private startPress(event: PointerEvent, spot: BoxSpot, id: string): void {
    if (event.button !== 0 || this.busy) return;
    const touch = event.pointerType === 'touch';
    // 마우스는 바로 끌기 준비 (글자 선택·이미지 끌기를 막는다). 손가락은 막지 않아야 짧게 끌 때 목록이 스크롤된다.
    if (!touch) event.preventDefault();
    window.clearTimeout(this.press?.timer);
    const press = { spot, id, x: event.clientX, y: event.clientY, pointerId: event.pointerId, touch, timer: 0 };
    if (touch) {
      // 길게 누르면 집는다
      (event.currentTarget as HTMLElement | null)?.classList.add('is-holding');
      press.timer = window.setTimeout(() => {
        if (this.press !== press || this.drag) return;
        this.lift(press, press.x, press.y);
        navigator.vibrate?.(25);
      }, LONG_PRESS_MS);
    }
    this.press = press;
  }

  /** 누른 포켓몬을 집어 든다 (반투명 그림이 포인터를 따라온다) */
  private lift(press: NonNullable<BoxScreen['press']>, clientX: number, clientY: number): void {
    const found = this.monOf(press.id);
    if (!found) return;
    const ghost = document.createElement('img');
    ghost.className = 'box-ghost';
    ghost.src = boxIconUrl(this.icons, found.entry, found.mon);
    ghost.alt = '';
    this.root.append(ghost);
    this.drag = { spot: press.spot, id: press.id, ghost };
    this.cursor.hidden = true;
    this.root.classList.add('is-dragging');
    this.root.querySelectorAll('.box-slot.is-holding').forEach((node) => node.classList.remove('is-holding'));
    this.root.querySelector(`.box-slot[data-id="${press.id}"]`)?.classList.add('is-lifted');
    this.placeGhost(clientX, clientY);
  }

  private placeGhost(clientX: number, clientY: number): void {
    if (!this.drag) return;
    const rootRect = this.root.getBoundingClientRect();
    const scale = appScale();
    this.drag.ghost.style.left = `${(clientX - rootRect.left) / scale}px`;
    this.drag.ghost.style.top = `${(clientY - rootRect.top) / scale}px`;
  }

  /** 길게 누르기를 그만둔다 (손가락이 먼저 움직였거나 뗐다) */
  private dropPress(): void {
    window.clearTimeout(this.press?.timer);
    this.press = null;
    this.root.querySelectorAll('.box-slot.is-holding').forEach((node) => node.classList.remove('is-holding'));
  }

  private onMove = (event: PointerEvent): void => {
    const press = this.press;
    if (press && !this.drag && event.pointerId === press.pointerId) {
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y) >= DRAG_START_PX * appScale();
      if (press.touch) {
        // 집기 전에 움직였다 = 스크롤. 집지 않는다.
        if (moved) this.dropPress();
        return;
      }
      if (!moved) return;
      this.lift(press, event.clientX, event.clientY);
    }
    if (!this.drag) return;
    this.placeGhost(event.clientX, event.clientY);
    // 놓을 칸 표시 · ◀ ▶ 위에 머물면 박스 넘기기
    const under = document.elementFromPoint(event.clientX, event.clientY);
    this.root.querySelectorAll('.box-slot.is-target').forEach((node) => node.classList.remove('is-target'));
    under?.closest('.box-slot')?.classList.add('is-target');
    const arrow = under?.closest<HTMLElement>('.box-arrow');
    const dir = arrow ? Number(arrow.dataset.flip) : 0;
    if (dir !== this.flipDir) {
      this.flipDir = dir;
      window.clearTimeout(this.flipTimer);
      if (dir) {
        this.flipTimer = window.setTimeout(() => {
          this.flip(dir);
          this.flipDir = 0;
          this.root.querySelector(`.box-slot[data-id="${this.drag?.id}"]`)?.classList.add('is-lifted');
        }, FLIP_HOLD_MS);
      }
    }
  };

  private onUp = (event: PointerEvent): void => {
    const press = this.press;
    if (!press || event.pointerId !== press.pointerId) return;
    this.dropPress();
    if (!this.drag) {
      // 끌지 않고 뗐다 = 누르기 → 정보
      this.select(press.id);
      return;
    }
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.box-slot');
    this.endDrag(under ? this.spotOf(under) : null);
  };

  private onCancel = (): void => {
    this.dropPress();
    if (this.drag) this.endDrag(null);
  };

  private spotOf(cell: HTMLElement): BoxSpot {
    const index = Number(cell.dataset.index);
    return cell.dataset.area === 'ranch' ? { area: 'ranch', index } : { area: 'box', box: Number(cell.dataset.box), index };
  }

  private endDrag(to: BoxSpot | null): void {
    const drag = this.drag;
    this.drag = null;
    window.clearTimeout(this.flipTimer);
    this.flipDir = 0;
    this.root.classList.remove('is-dragging');
    drag?.ghost.remove();
    if (!drag || !to) {
      this.render();
      return;
    }
    void this.move(drag.spot, to, drag.id);
  }

  /** 옮기고 저장한다 (probe 도 이 길로 부를 수 있다) */
  async move(from: BoxSpot, to: BoxSpot, id?: string): Promise<string | null> {
    if (this.busy) return '잠시만 기다려 주세요';
    const result = moveMon(this.career, from, to);
    if (result.error) {
      this.say(result.error);
      this.render();
      return result.error;
    }
    if (result.career === this.career) {
      this.render();
      return null;
    }
    this.busy = true;
    try {
      await this.options.onChange(result.career);
      this.career = result.career;
      this.boxes = normalizeBoxes(this.career);
      if (id) this.selected = id;
    } catch (error) {
      console.error('박스를 저장하지 못했습니다', error);
      this.say('저장하지 못했습니다');
    } finally {
      this.busy = false;
      this.render();
    }
    return null;
  }

  // ── 검색 ───────────────────────────────────────────────────────

  private toggleSearch(): void {
    this.searchRow.hidden = !this.searchRow.hidden;
    if (!this.searchRow.hidden) this.searchInput.focus();
  }

  /** 이름(닉네임)으로 찾는다: 목장 → 박스1 → … 순서로 첫 포켓몬. 그 박스로 가서 칸을 반짝이고 정보 */
  search(query: string): boolean {
    const q = query.trim();
    if (!q) return false;
    const order = [...this.career.party, ...this.boxes.flat().filter(Boolean)];
    const id = order.find((candidate) => {
      const found = this.monOf(candidate);
      return found && (found.entry.ko.includes(q) || (found.mon.nickname ?? '').includes(q));
    });
    if (!id) {
      this.say('찾는 포켓몬이 없습니다');
      return false;
    }
    const spot = findSpot(this.career, this.boxes, id);
    if (spot?.area === 'box') this.boxIndex = spot.box;
    this.select(id);
    const cell = this.root.querySelector<HTMLElement>(`.box-slot[data-id="${id}"]`);
    cell?.classList.add('is-found');
    window.setTimeout(() => cell?.classList.remove('is-found'), 1600);
    return true;
  }
}
