// 플레이어 목장 건축 모드 판 (2026-10-26): 홈 왼쪽 위 망치를 누르면 열린다.
// - 판(팝업): 가진 울타리(가방, 크기별 개수) · 재질 고르기 · [설치] [이동] [철거] [닫기]
// - 설치/이동/철거를 고르면 판은 숨고, 땅을 가리지 않게 화면 위쪽에 얇은 띠만 남는다(무엇을 하는 중인지 + [돌아가기]).
//   우클릭·Esc·[돌아가기] = 판으로 돌아가기. 판에서 Esc·[닫기] = 건축 모드 끝.
// 지도 위 미리보기·클릭 처리는 devHomeScreen.ts 가 하고, 이 판은 고른 값과 하려는 일만 알려 준다.
// 2026-10-27: 탭 [울타리] [바닥] [가구] — 바닥 타일·가구는 가진 것만 놓는다. [구매]로 하나씩 사고(상점 > 시설·가구에서도),
//   카드 오른쪽 위에 ×개수, 가진 게 없으면 흑백. [이동]·[철거](걷기)는 보관함으로 (src/app/decor.ts).
import { FACILITY_SIZE_ORDER, FACILITY_SIZES, FENCE_MATERIALS, FLOOR_THEMES, fenceUrl, type FacilitySize, type FenceId } from './homeFacilities';
import {
  FLOOR_TILE_PRICE,
  FURNITURE,
  FURNITURE_CATEGORIES,
  furnitureDef,
  type FurnitureCategory,
  type FurnitureDef,
} from '../app/furnitureCatalog';
import type { DecorState } from '../shared/types';
import { floorTilesUrl, furnitureUrl, type DecorTool } from './homeDecor';
import { el } from './dom';
import './playerBuildPanel.css';

export type PlayerBuildAction = 'build' | 'move' | 'remove';

export interface PlayerBuildSelection {
  size: FacilitySize;
  fence: FenceId;
}

const ITEM_NAME: Record<FacilitySize, string> = { s: '소형 울타리', m: '중형 울타리', l: '대형 울타리' };
type BuildTab = 'fence' | 'floor' | 'decor';
/** 가구 분류 + 보관함에 있는 것만 모아 보는 '보유중' (2026-10-31 사용자) */
type DecorCategory = FurnitureCategory | 'owned';
const STORAGE_KEY = 'pbl-player-build-v1';

function loadSelection(): PlayerBuildSelection {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<PlayerBuildSelection> | null;
    return {
      size: FACILITY_SIZE_ORDER.includes(raw?.size as FacilitySize) ? (raw?.size as FacilitySize) : 's',
      fence: FENCE_MATERIALS.some((m) => m.id === raw?.fence) ? (raw?.fence as FenceId) : 'wood',
    };
  } catch {
    return { size: 's', fence: 'wood' };
  }
}

export class PlayerBuildPanel {
  /** 판(팝업) */
  readonly el = el('section', 'player-build');
  /** 하는 중일 때 위쪽 띠 */
  readonly bar = el('div', 'player-build-bar');
  private owned: Record<FacilitySize, number> = { s: 0, m: 0, l: 0 };
  private placedCount = 0;
  private selection = loadSelection();
  private notice = '';
  private readonly barText = el('span', 'player-build-bar-text');
  private tab: BuildTab = 'fence';
  private decor: DecorState = { owned: {}, placed: [], floors: {} };
  private money = 0;
  private floorTheme: string = FLOOR_THEMES[0].id;
  /** 가구는 '보유중'부터 보여 준다 (2026-10-31 사용자) */
  private category: DecorCategory = 'owned';
  private item: string = FURNITURE[0].id;

  constructor(
    private readonly options: {
      /** 설치/이동/철거를 골랐을 때 */
      onAction: (action: PlayerBuildAction, selection: PlayerBuildSelection) => void;
      /** 판을 닫을 때 (건축 모드 끝) */
      onClose: () => void;
      /** 띠의 [돌아가기] */
      onBack: () => void;
      /** 바닥·가구 도구를 골랐을 때 (2026-10-27) */
      onDecorTool?: (tool: DecorTool) => void;
      /** [구매]: 가구 id 또는 'floor:<테마>' 하나 */
      onDecorBuy?: (key: string) => void;
    },
  ) {
    this.el.hidden = true;
    this.el.dataset.playerBuild = '';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', '건축 모드');
    // 지도 끌기·포켓몬 클릭으로 번지지 않게
    this.el.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.el.addEventListener('wheel', (event) => event.stopPropagation());
    this.el.addEventListener('keydown', (event) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        this.options.onClose();
      }
      event.stopPropagation();
    });
    this.bar.hidden = true;
    this.bar.dataset.playerBuildBar = '';
    this.bar.addEventListener('pointerdown', (event) => event.stopPropagation());
    const back = el('button', 'player-build-back', '돌아가기');
    back.type = 'button';
    back.dataset.action = 'build-back';
    back.addEventListener('click', () => this.options.onBack());
    this.bar.append(el('span', 'player-build-bar-icon', '🔨'), this.barText, back);
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  getSelection(): PlayerBuildSelection {
    return { ...this.selection };
  }

  /** 가진 울타리 수(가방)와 설치한 수 */
  setState(owned: Record<FacilitySize, number>, placedCount: number): void {
    this.owned = { ...owned };
    this.placedCount = placedCount;
    if (this.open) this.render(true);
  }

  /** 꾸미기 상태와 가진 돈 (판에 보관함·값을 보인다) */
  setDecor(decor: DecorState, money: number): void {
    this.decor = decor;
    this.money = money;
    if (this.open) this.render(true);
  }

  ownedOf(size: FacilitySize): number {
    return this.owned[size] ?? 0;
  }

  setNotice(text: string): void {
    this.notice = text;
    if (this.open) this.render(true);
  }

  showPanel(): void {
    this.bar.hidden = true;
    this.el.hidden = false;
    // 건축 모드에 들어올 때마다 가구는 '보유중'부터 (2026-10-31 사용자)
    this.category = 'owned';
    this.render(false);
    this.el.querySelector<HTMLElement>('[data-build-action="build"], [data-action="build-close"]')?.focus({ preventScroll: true });
  }

  hidePanel(): void {
    this.el.hidden = true;
  }

  /** 하는 중 띠 (판은 숨긴다) */
  showBar(text: string): void {
    this.el.hidden = true;
    this.barText.textContent = text;
    this.bar.hidden = false;
  }

  hideAll(): void {
    this.el.hidden = true;
    this.bar.hidden = true;
  }

  private pick(patch: Partial<PlayerBuildSelection>): void {
    this.selection = { ...this.selection, ...patch };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.selection));
    } catch {
      // 저장 실패는 무시
    }
    this.notice = '';
    this.render(true);
  }

  private tabs(): HTMLElement {
    const nav = el('nav', 'player-build-tabs');
    for (const [id, label] of [['fence', '울타리'], ['floor', '바닥'], ['decor', '가구']] as [BuildTab, string][]) {
      const button = el('button', `player-build-tab${this.tab === id ? ' is-active' : ''}`, label);
      button.type = 'button';
      button.dataset.buildTab = id;
      button.addEventListener('click', () => {
        this.tab = id;
        this.notice = '';
        this.render();
      });
      nav.append(button);
    }
    return nav;
  }

  private head(sub: string): HTMLElement {
    const head = el('header', 'player-build-head');
    const titles = el('div', 'player-build-titles');
    titles.append(el('h2', 'player-build-title', '건축 모드'), el('p', 'player-build-sub', sub));
    const close = el('button', 'player-build-close', '닫기');
    close.type = 'button';
    close.dataset.action = 'build-close';
    close.addEventListener('click', () => this.options.onClose());
    head.append(titles, close);
    return head;
  }

  private buyButton(key: string, price: number): HTMLButtonElement {
    const button = el('button', 'player-build-action is-buy', '구매');
    button.type = 'button';
    button.dataset.decorBuy = key;
    button.disabled = price <= 0 || this.money < price;
    button.title = price > 0 ? `${price.toLocaleString('ko-KR')}G 에 하나 사서 보관함에 넣습니다` : '팔지 않습니다';
    button.addEventListener('click', () => this.options.onDecorBuy?.(key));
    return button;
  }

  private decorAction(label: string, tool: DecorTool, disabled = false, hint = ''): HTMLButtonElement {
    const kind = tool.kind === 'place' || tool.kind === 'paint' ? 'build' : tool.kind === 'move' || tool.kind === 'move-floor' ? 'move' : 'remove';
    const button = el('button', `player-build-action is-${kind}`, label);
    button.type = 'button';
    button.dataset.decorAction = tool.kind;
    button.disabled = disabled;
    if (hint) button.title = hint;
    button.addEventListener('click', () => this.options.onDecorTool?.(tool));
    return button;
  }

  private renderFloor(): void {
    const grid = el('div', 'player-build-floors');
    for (const theme of FLOOR_THEMES) {
      const have = this.decor.owned[`floor:${theme.id}`] ?? 0;
      const button = el('button', `player-build-floor${this.floorTheme === theme.id ? ' is-selected' : ''}${have <= 0 ? ' is-unowned' : ''}`);
      button.type = 'button';
      button.dataset.floorTheme = theme.id;
      const swatch = el('span', 'player-build-swatch');
      swatch.style.backgroundImage = `url("${floorTilesUrl(theme.id)}")`;
      button.append(swatch, el('span', '', theme.ko), el('span', 'player-build-badge', `×${have}`));
      button.addEventListener('click', () => {
        this.floorTheme = theme.id;
        this.notice = '';
        // 목록에서 고를 때는 보던 자리를 그대로 둔다 (2026-10-31 사용자)
        this.render(true);
      });
      grid.append(button);
    }
    const actions = el('div', 'player-build-actions');
    const laid = Object.keys(this.decor.floors).length;
    const have = this.decor.owned[`floor:${this.floorTheme}`] ?? 0;
    actions.append(
      this.decorAction('깔기', { kind: 'paint', theme: this.floorTheme }, have <= 0, have > 0 ? '보관함의 타일을 깝니다' : '먼저 [구매]로 사 주세요'),
      this.decorAction('이동', { kind: 'move-floor' }, laid === 0, '깔린 타일을 빈 칸으로 옮깁니다'),
      this.decorAction('걷기', { kind: 'erase' }, laid === 0, '걷은 타일은 보관함으로 돌아갑니다'),
      this.buyButton(`floor:${this.floorTheme}`, FLOOR_TILE_PRICE),
    );
    const body: HTMLElement[] = [
      this.head(`깔린 바닥 ${laid}칸 · 한 장 ${FLOOR_TILE_PRICE}G (상점 > 시설에서도 삽니다) · 가진 돈 ${this.money.toLocaleString('ko-KR')}G`),
      this.tabs(),
      el('p', 'player-build-label', '바닥 무늬 (포켓몬 한 칸 크기, 울타리 안 빈 곳에도 깔 수 있습니다)'),
      grid,
      actions,
    ];
    if (this.notice) body.push(el('p', 'player-build-notice', this.notice));
    this.el.replaceChildren(...body);
  }

  /** 지금 분류에서 보여 줄 가구. 'owned' 는 보관함에 있는 것만 모은다 (2026-10-31 사용자) */
  private furnitureInCategory(category: DecorCategory): FurnitureDef[] {
    const owned = this.decor.owned;
    return FURNITURE.filter((def) => {
      const have = owned[def.id] ?? 0;
      return category === 'owned' ? have > 0 : def.category === category && (def.price > 0 || have > 0);
    });
  }

  private renderDecor(): void {
    const owned = this.decor.owned;
    const visible = this.furnitureInCategory(this.category);
    // 고른 가구가 지금 분류에 없으면(보유중에서 보관함이 비었거나 분류를 바꿨으면) 첫 카드로 맞춘다.
    if (!visible.some((def) => def.id === this.item)) this.item = visible[0]?.id ?? '';

    const chips = el('div', 'player-build-cats');
    // 맨 첫 탭은 '보유중' — 건축 모드에 들어오면 이것부터 보여 준다 (2026-10-31 사용자)
    for (const category of ['owned', ...FURNITURE_CATEGORIES] as DecorCategory[]) {
      const items = this.furnitureInCategory(category);
      if (category === '트로피' && items.length === 0) continue;
      const label = category === 'owned' ? '보유중' : category;
      const chip = el('button', `player-build-cat${this.category === category ? ' is-active' : ''}`, label);
      chip.type = 'button';
      chip.dataset.category = category;
      chip.addEventListener('click', () => {
        this.category = category;
        const first = this.furnitureInCategory(category)[0];
        if (first) this.item = first.id;
        this.notice = '';
        // 분류가 바뀌면 새 목록의 처음부터 본다.
        this.render(false);
      });
      chips.append(chip);
    }

    const grid = el('div', 'player-build-furniture');
    for (const def of visible) {
      const have = owned[def.id] ?? 0;
      const card = el('button', `player-build-furn${this.item === def.id ? ' is-selected' : ''}${have <= 0 ? ' is-unowned' : ''}`);
      card.type = 'button';
      card.dataset.item = def.id;
      card.title = def.name;
      const img = document.createElement('img');
      img.src = furnitureUrl(def);
      img.alt = '';
      img.loading = 'lazy';
      img.draggable = false;
      card.append(
        img,
        el('span', 'player-build-furn-name', def.name),
        el('span', 'player-build-furn-price', def.price > 0 ? `${def.price.toLocaleString('ko-KR')}G` : '입상 기념'),
        el('span', 'player-build-badge', `×${have}`),
      );
      card.addEventListener('click', () => {
        this.item = def.id;
        this.notice = '';
        // 목록에서 고를 때는 보던 스크롤 자리를 그대로 둔다 (2026-10-31 사용자)
        this.render(true);
      });
      grid.append(card);
    }
    if (visible.length === 0) {
      grid.append(el('p', 'player-build-empty', '보유한 가구가 없습니다. 다른 분류에서 [구매]하거나 상점 > 가구에서 사세요.'));
    }

    const def = furnitureDef(this.item);
    const have = def ? owned[def.id] ?? 0 : 0;
    const actions = el('div', 'player-build-actions');
    actions.append(
      this.decorAction('놓기', { kind: 'place', item: this.item }, have <= 0, have > 0 ? '보관함의 것을 놓습니다' : '먼저 [구매]로 사 주세요'),
      this.decorAction('이동', { kind: 'move' }, this.decor.placed.length === 0, '놓은 가구를 옮깁니다 (책상은 위의 물건도 같이)'),
      this.decorAction('철거', { kind: 'remove' }, this.decor.placed.length === 0, '놓은 가구를 보관함으로 돌려놓습니다'),
      this.buyButton(this.item, def?.price ?? 0),
    );
    const stored = Object.values(owned).reduce((sum, n) => sum + n, 0);
    const body: HTMLElement[] = [
      this.head(`놓은 가구 ${this.decor.placed.length}개 · 보관함 ${stored}개 · 가진 돈 ${this.money.toLocaleString('ko-KR')}G`),
      this.tabs(),
      chips,
      grid,
      el('p', 'player-build-label', def ? `${def.name} · ${def.w}×${def.h}칸 · 보관 ${have}개${def.price > 0 ? ` · ${def.price.toLocaleString('ko-KR')}G` : ''}` : ''),
      actions,
    ];
    if (this.notice) body.push(el('p', 'player-build-notice', this.notice));
    this.el.replaceChildren(...body);
  }

  /**
   * 판을 다시 그린다. keepScroll 이면 보던 스크롤 자리(판 전체 + 가구 목록)를 그대로 둔다 (2026-10-31 사용자).
   * 목록에서 카드를 고르는 것만 true, 탭·분류를 바꿀 때는 false.
   */
  private render(keepScroll = false): void {
    const panelTop = keepScroll ? this.el.scrollTop : 0;
    const previousGrid = this.el.querySelector<HTMLElement>('.player-build-furniture');
    const gridTop = keepScroll ? (previousGrid?.scrollTop ?? 0) : 0;

    if (this.tab === 'floor') {
      this.renderFloor();
    } else if (this.tab === 'decor') {
      this.renderDecor();
    } else {
      const head = this.head(`설치한 시설 ${this.placedCount}개 · 시설은 상점 > 시설에서 삽니다`);

    // 가진 울타리 (크기)
    const items = el('div', 'player-build-items');
    for (const size of FACILITY_SIZE_ORDER) {
      const count = this.owned[size] ?? 0;
      const spec = FACILITY_SIZES[size];
      const card = el('button', `player-build-item${this.selection.size === size ? ' is-selected' : ''}${count <= 0 ? ' is-empty' : ''}`);
      card.type = 'button';
      card.dataset.size = size;
      const img = document.createElement('img');
      img.src = fenceUrl(this.selection.fence, size);
      img.alt = '';
      img.draggable = false;
      const text = el('span', 'player-build-item-text');
      text.append(el('strong', '', ITEM_NAME[size]), el('span', '', `${spec.cells}×${spec.cells}칸 · 안쪽 ${spec.inner}×${spec.inner}`));
      card.append(img, text, el('span', 'player-build-count', `보유 ${count}`));
      card.addEventListener('click', () => this.pick({ size }));
      items.append(card);
    }

    // 재질
    const materials = el('div', 'player-build-materials');
    for (const material of FENCE_MATERIALS) {
      const button = el('button', `player-build-material${this.selection.fence === material.id ? ' is-selected' : ''}`);
      button.type = 'button';
      button.dataset.fence = material.id;
      button.title = material.ko;
      const img = document.createElement('img');
      img.src = fenceUrl(material.id, 's');
      img.alt = '';
      img.loading = 'lazy';
      img.draggable = false;
      button.append(img, el('span', '', material.ko));
      button.addEventListener('click', () => this.pick({ fence: material.id }));
      materials.append(button);
    }

    // 하려는 일
    const actions = el('div', 'player-build-actions');
    const action = (id: PlayerBuildAction, label: string, disabled: boolean, hint: string): void => {
      const button = el('button', `player-build-action is-${id}`, label);
      button.type = 'button';
      button.dataset.buildAction = id;
      button.disabled = disabled;
      button.title = hint;
      button.addEventListener('click', () => this.options.onAction(id, this.getSelection()));
      actions.append(button);
    };
    const canBuild = (this.owned[this.selection.size] ?? 0) > 0;
    action('build', '설치', !canBuild, canBuild ? '고른 울타리를 땅에 놓습니다' : '가방에 이 크기 울타리가 없습니다');
    action('move', '이동', this.placedCount === 0, '설치한 시설을 다른 곳으로 옮깁니다');
    action('remove', '철거', this.placedCount === 0, '설치한 시설을 걷어 가방으로 돌려놓습니다');

    const body: HTMLElement[] = [
      head,
      this.tabs(),
      el('p', 'player-build-label', '가진 울타리'),
      items,
      el('p', 'player-build-label', '재질 (설치할 때 고릅니다 · 값 같음)'),
      materials,
      actions,
    ];
      if (this.notice) body.push(el('p', 'player-build-notice', this.notice));
      this.el.replaceChildren(...body);
    }

    this.el.scrollTop = panelTop;
    const grid = this.el.querySelector<HTMLElement>('.player-build-furniture');
    if (grid) grid.scrollTop = gridTop;
  }
}
