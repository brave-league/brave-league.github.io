// 플레이어 목장 건축 모드 판 (2026-10-26): 홈 왼쪽 위 망치를 누르면 열린다.
// - 판(팝업): 가진 울타리(가방, 크기별 개수) · 재질 고르기 · [설치] [이동] [철거] [닫기]
// - 설치/이동/철거를 고르면 판은 숨고, 땅을 가리지 않게 화면 위쪽에 얇은 띠만 남는다(무엇을 하는 중인지 + [돌아가기]).
//   우클릭·Esc·[돌아가기] = 판으로 돌아가기. 판에서 Esc·[닫기] = 건축 모드 끝.
// 지도 위 미리보기·클릭 처리는 devHomeScreen.ts 가 하고, 이 판은 고른 값과 하려는 일만 알려 준다.
import { FACILITY_SIZE_ORDER, FACILITY_SIZES, FENCE_MATERIALS, fenceUrl, type FacilitySize, type FenceId } from './homeFacilities';
import { el } from './dom';
import './playerBuildPanel.css';

export type PlayerBuildAction = 'build' | 'move' | 'remove';

export interface PlayerBuildSelection {
  size: FacilitySize;
  fence: FenceId;
}

const ITEM_NAME: Record<FacilitySize, string> = { s: '소형 울타리', m: '중형 울타리', l: '대형 울타리' };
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

  constructor(
    private readonly options: {
      /** 설치/이동/철거를 골랐을 때 */
      onAction: (action: PlayerBuildAction, selection: PlayerBuildSelection) => void;
      /** 판을 닫을 때 (건축 모드 끝) */
      onClose: () => void;
      /** 띠의 [돌아가기] */
      onBack: () => void;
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
    if (this.open) this.render();
  }

  ownedOf(size: FacilitySize): number {
    return this.owned[size] ?? 0;
  }

  setNotice(text: string): void {
    this.notice = text;
    if (this.open) this.render();
  }

  showPanel(): void {
    this.bar.hidden = true;
    this.el.hidden = false;
    this.render();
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
    this.render();
  }

  private render(): void {
    const head = el('header', 'player-build-head');
    const titles = el('div', 'player-build-titles');
    titles.append(el('h2', 'player-build-title', '건축 모드'), el('p', 'player-build-sub', `설치한 시설 ${this.placedCount}개 · 시설은 상점 '시설' 탭에서 삽니다`));
    const close = el('button', 'player-build-close', '닫기');
    close.type = 'button';
    close.dataset.action = 'build-close';
    close.addEventListener('click', () => this.options.onClose());
    head.append(titles, close);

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
      el('p', 'player-build-label', '가진 울타리'),
      items,
      el('p', 'player-build-label', '재질 (설치할 때 고릅니다 · 값 같음)'),
      materials,
      actions,
    ];
    if (this.notice) body.push(el('p', 'player-build-notice', this.notice));
    this.el.replaceChildren(...body);
  }
}
