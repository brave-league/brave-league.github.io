// 포켓몬 박스 화면 (목장 스카이 메뉴 '포켓몬 > 박스').
// 레이아웃은 자료/ui/pokemon box ui/preview.jfif(소드·실드 박스)를 따른다:
//   왼쪽 세로 줄 = 목장(지금 목장에 선 포켓몬, n/등급 수용량) · 가운데 = ◀ 박스 n ▶ + 6×5 칸 · 아래 [리스트](준비중) [검색]
//   · 오른쪽 = 목장 [정보] 창(MonInfoPanel)을 박스 UI 색으로 (사용자 결정 2026-10-20).
// - 칸을 누르면 오른쪽에 정보, 끌어서 다른 칸에 놓으면 옮긴다(차 있으면 서로 바꿈). 박스 ◀ ▶ 위에 끌고 잠깐 있으면 박스가 넘어간다.
// - 옮길 때마다 바로 저장한다(onChange). 규칙은 src/app/boxStorage.ts (목장 수용량·목장 최소 1마리·박스는 차면 늘어남).
// - 칸 그림은 박스 아이콘(자료/ui/pokemon box ui, 68×56 → assets/box/<regular|shiny>/<key>.png). 없으면 초상화.
// - [검색]: 이름(닉네임)으로 찾아 그 박스로 가서 칸을 반짝이고 정보를 띄운다.
// - [놓아주기] (2026-10-29 사용자): 박스에 있는 포켓몬을 골랐을 때만 눌린다 → '정말로 놓아주시겠습니까?' → 놓아준다(되돌릴 수 없음).
//   스타팅·합체·리그 등록 등은 까닭을 띄우고 막는다. 규칙은 src/app/release.ts. 놓아주기는 이 화면에만 있다.
import { ASSET_BASE, portraitUrl, type RosterEntry } from '../assets/roster';
import { findSpot, idAt, moveMon, normalizeBoxes, type BoxSpot } from '../app/boxStorage';
import { setNickname } from '../app/nickname';
import { releaseBlock, releaseMon } from '../app/release';
import { ranchCapacity } from '../app/safariCatch';
import { DATA } from '../game/data';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { appScale, el } from './dom';
import { MonInfoPanel } from './monInfoPanel';
import { promptNickname } from './nicknameDialog';
import { alertSky, confirmSky, skyButton, useSkyArt } from './skyDialog';
import { injuriesOf, injuryDef } from '../app/fatigue';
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

export class BoxScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private boxes: string[][];
  private boxIndex = 0;
  private icons: IconInfo = {};
  /** 아이콘 표가 오기 전에는 칸에 그림을 넣지 않는다 (초상화 → 박스 아이콘으로 두 번 불러오지 않게) */
  private iconsReady = false;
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
  private readonly releaseButton: HTMLButtonElement;
  private press: { spot: BoxSpot; id: string; x: number; y: number; pointerId: number } | null = null;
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

    const close = skyButton('나가기');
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
    // 놓아주기: 박스에 있는 포켓몬을 골랐을 때만 눌린다 (render 가 켜고 끈다)
    this.releaseButton = el('button', 'box-foot-button is-release');
    this.releaseButton.type = 'button';
    this.releaseButton.dataset.action = 'release';
    this.releaseButton.append(el('span', 'box-foot-icon', '✕'), el('span', '', '놓아주기'));
    this.releaseButton.addEventListener('click', () => void this.releaseSelected());
    foot.append(list, search, this.releaseButton);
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
    // 이름 옆 [이름바꾸기] = 별명 (2026-10-29)
    this.info = new MonInfoPanel(this.infoWrap, { onRename: (mon) => void this.rename(mon.id) });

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
    this.iconsReady = true;
    this.render();
  }

  close(): void {
    if (!this.root.isConnected || this.busy) return;
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    window.clearTimeout(this.flipTimer);
    this.root.remove();
    this.options.onClose(this.career);
  }

  /** 지금 보는 박스 번호 (probe 용) */
  get currentBox(): number {
    return this.boxIndex;
  }

  private onKey = (event: KeyboardEvent): void => {
    // 놓아주기 확인 창이 떠 있으면 그 창이 Esc 를 받는다 (박스가 닫히지 않게)
    if (event.code !== 'Escape' || document.querySelector('.sky-dialog-backdrop')) return;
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
    // 놓아주기: 포켓몬을 고르면 켠다. 놓아줄 수 있는 건 박스의 포켓몬뿐이고, 목장 포켓몬·스타팅 등은 눌렀을 때 까닭을 띄운다
    // (목장에 있는 스타팅도 '스타팅 포켓몬은 놓아줄 수 없습니다!' 를 보게)
    this.releaseButton.disabled = !(this.selected && this.monOf(this.selected)) || this.busy;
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
      if (this.iconsReady) {
        const img = document.createElement('img');
        img.className = 'box-icon';
        img.decoding = 'async';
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
      }
      if (found.mon.shiny) cell.append(el('span', 'box-shiny', '★'));
      const injuries = injuriesOf(found.mon);
      if (injuries.length > 0) {
        const badge = el('span', 'box-injury');
        const icon = document.createElement('img');
        icon.src = `${ASSET_BASE}ui/icons/bandage.webp`;
        icon.alt = '';
        icon.draggable = false;
        badge.append(icon);
        badge.title = injuries.map((type) => injuryDef(type).ko).join(' · ');
        cell.append(badge);
      }
      cell.setAttribute('aria-label', `${found.mon.nickname || found.entry.ko} Lv.${found.mon.level}`);
      if (id === this.selected) cell.classList.add('is-selected');
      // 칸 위 '이름 Lv.n' 은 마우스를 올렸을 때만 (손가락은 누르는 순간 pointerenter 가 와서 뜨지 않게, 2026-10-21 사용자 지시)
      cell.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') this.showCursor(cell, found);
      });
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

  /**
   * 누르기: 마우스·손가락 모두 홈 UI 처럼 누른 채 6px 넘게 움직이면 바로 집어 끈다 (2026-10-21 사용자 지시, 길게 누르기 없앰).
   * 포켓몬 칸은 touch-action: none 이라 손가락으로 칸 위를 끌어도 목록이 스크롤되지 않는다. 짧게 탭하면 정보.
   */
  private startPress(event: PointerEvent, spot: BoxSpot, id: string): void {
    if (event.button !== 0 || this.busy) return;
    event.preventDefault();
    this.press = { spot, id, x: event.clientX, y: event.clientY, pointerId: event.pointerId };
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

  private onMove = (event: PointerEvent): void => {
    const press = this.press;
    if (press && !this.drag && event.pointerId === press.pointerId) {
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_START_PX * appScale()) return;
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
    this.press = null;
    if (!this.drag) {
      // 끌지 않고 뗐다 = 누르기 → 정보
      this.select(press.id);
      return;
    }
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.box-slot');
    this.endDrag(under ? this.spotOf(under) : null);
  };

  private onCancel = (): void => {
    this.press = null;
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

  // ── 별명 ───────────────────────────────────────────────────────

  /** 별명을 묻고 저장한다 (probe 도 이 길로 부른다) */
  async rename(id: string): Promise<void> {
    if (this.busy) return;
    const found = this.monOf(id);
    if (!found) return;
    const answer = await promptNickname(found.mon.nickname, found.entry.ko);
    if (answer === undefined) return;
    const next = setNickname(this.career, this.options.byKey, id, answer);
    if (!next || next === this.career) return;
    this.busy = true;
    try {
      await this.options.onChange(next);
      this.career = next;
    } catch (error) {
      console.error('별명을 저장하지 못했습니다', error);
      this.say('저장하지 못했습니다');
    } finally {
      this.busy = false;
      this.render();
    }
  }

  // ── 놓아주기 ───────────────────────────────────────────────────

  /**
   * 고른 포켓몬을 놓아준다 (probe 도 이 길로 부른다). 막히면 까닭을 띄우고, 아니면 '정말로 놓아주시겠습니까?' 를 묻는다.
   * @returns 막힌 까닭 · 'cancel'(그만둠) · null(놓아줌)
   */
  async releaseSelected(): Promise<string | null> {
    if (this.busy || !this.selected) return null;
    const found = this.monOf(this.selected);
    if (!found) return null;
    const block = releaseBlock(this.career, found.mon.id);
    if (block) {
      await alertSky(block);
      return block;
    }
    const name = found.mon.nickname || found.entry.ko;
    const item = found.mon.item ? (DATA.items[found.mon.item]?.ko ?? found.mon.item) : '';
    const ok = await confirmSky(
      `${withObject(name)} 정말로 놓아주시겠습니까?\n놓아준 포켓몬은 다시 돌아오지 않습니다.` +
        (item ? `\n(지니고 있던 ${withTopic(item)} 가방으로 돌아옵니다)` : ''),
      document.body,
      { yes: '놓아준다', no: '그만둔다' },
    );
    if (!ok) return 'cancel';
    const result = releaseMon(this.career, found.mon.id);
    if ('error' in result) {
      this.say(result.error);
      return result.error;
    }
    this.busy = true;
    try {
      await this.options.onChange(result.career);
      this.career = result.career;
      this.boxes = normalizeBoxes(this.career);
      this.selected = null;
      this.say(`${withObject(name)} 놓아주었습니다. 잘 지내!`);
    } catch (error) {
      console.error('놓아준 결과를 저장하지 못했습니다', error);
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

/** 받침이 있는지 (한글 끝 글자 · 숫자 · 영문 L/M/N) */
function hasFinal(word: string): boolean {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return '013678'.includes(ch);
  return /[lmn]/i.test(ch);
}
/** '피카츄를' · '리자몽을' */
function withObject(word: string): string {
  return word + (hasFinal(word) ? '을' : '를');
}
/** '먹다남은음식은' · '구애스카프는' */
function withTopic(word: string): string {
  return word + (hasFinal(word) ? '은' : '는');
}
