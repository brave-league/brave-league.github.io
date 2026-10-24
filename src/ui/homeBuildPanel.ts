// 홈 화면 왼쪽 '설치' 판: 목장 크기·울타리·바닥을 고르고, 설치/바닥 변경/철거 모드를 바꾼다 (DEV 홈 UI).
// 지도 위의 미리보기·클릭 처리는 devHomeScreen.ts 가 하고, 이 판은 고른 값과 모드만 알려 준다.

import {
  FACILITY_SIZE_ORDER,
  FACILITY_SIZES,
  FENCE_MATERIALS,
  FLOOR_THEMES,
  fenceUrl,
  floorUrl,
  type FacilitySize,
  type FenceId,
  type FloorId,
} from './homeFacilities';

/** build = 설치, floor = 이미 놓은 목장의 바닥 바꾸기, remove = 철거 */
export type BuildMode = 'build' | 'move' | 'floor' | 'remove';
const MODES: BuildMode[] = ['build', 'move', 'floor', 'remove'];

export interface BuildSelection {
  size: FacilitySize;
  fence: FenceId;
  floor: FloorId | null;
}

// v2: 바닥 기본값이 '없음'으로 바뀌어, 예전 선택(잔디)이 남지 않게 키를 올렸다.
const STORAGE_KEY = 'pbl-dev-home-build-v2';
const DEFAULT_SELECTION: BuildSelection = { size: 's', fence: 'wood', floor: null };

function loadSelection(): BuildSelection {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<BuildSelection> | null;
    return {
      size: FACILITY_SIZE_ORDER.includes(raw?.size as FacilitySize) ? (raw?.size as FacilitySize) : DEFAULT_SELECTION.size,
      fence: FENCE_MATERIALS.some((m) => m.id === raw?.fence) ? (raw?.fence as FenceId) : DEFAULT_SELECTION.fence,
      floor: FLOOR_THEMES.some((t) => t.id === raw?.floor) ? (raw?.floor as FloorId) : null,
    };
  } catch {
    return { ...DEFAULT_SELECTION };
  }
}

export class HomeBuildPanel {
  readonly el: HTMLElement;
  private selection = loadSelection();
  private mode: BuildMode = 'build';
  private readonly modeButtons: Record<BuildMode, HTMLButtonElement>;
  private readonly hint: HTMLElement;

  /**
   * @param onChange 고른 값이나 모드가 바뀔 때
   * @param onClose 판을 닫을 때 (× 버튼)
   */
  constructor(
    private readonly onChange: (selection: BuildSelection, mode: BuildMode) => void,
    onClose: () => void,
  ) {
    this.el = document.createElement('section');
    this.el.className = 'home-build';
    this.el.dataset.homeBuild = '';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', '목장 설치');
    this.el.innerHTML = `
      <header class="home-build-head">
        <div class="home-build-title">
          <h2>목장 설치</h2>
          <p>칸에 맞춰서만 놓을 수 있습니다.</p>
        </div>
        <button class="dev-home-close" type="button" data-build-close aria-label="설치 닫기">×</button>
      </header>
      <div class="home-build-modes" role="group" aria-label="모드">
        <button type="button" class="home-build-mode" data-build-mode="build">설치</button>
        <button type="button" class="home-build-mode" data-build-mode="move">이동</button>
        <button type="button" class="home-build-mode" data-build-mode="floor">바닥 변경</button>
        <button type="button" class="home-build-mode" data-build-mode="remove">철거</button>
      </div>
      <div class="home-build-body">
        <div class="home-build-section" data-build-section="shape">
          <p class="home-build-label">크기</p>
          <div class="home-build-sizes" data-build-sizes></div>
          <p class="home-build-label">울타리</p>
          <div class="home-build-grid" data-build-fences></div>
        </div>
        <div class="home-build-section" data-build-section="floor">
          <p class="home-build-label">바닥</p>
          <div class="home-build-grid" data-build-floors></div>
        </div>
      </div>
      <footer class="home-build-foot" data-build-hint></footer>
    `;
    const q = <T extends HTMLElement>(selector: string): T => {
      const found = this.el.querySelector<T>(selector);
      if (!found) throw new Error(`설치 판 ${selector} 을 만들지 못했습니다`);
      return found;
    };
    this.hint = q('[data-build-hint]');
    this.modeButtons = {
      build: q<HTMLButtonElement>('[data-build-mode="build"]'),
      move: q<HTMLButtonElement>('[data-build-mode="move"]'),
      floor: q<HTMLButtonElement>('[data-build-mode="floor"]'),
      remove: q<HTMLButtonElement>('[data-build-mode="remove"]'),
    };
    q('[data-build-close]').addEventListener('click', onClose);
    for (const mode of MODES) {
      this.modeButtons[mode].addEventListener('click', () => this.setMode(mode));
    }
    // 입력 중에 지도 키보드 조작(WASD·Space)이나 뒤쪽 화면 단축키가 같이 반응하지 않게 한다.
    this.el.addEventListener('keydown', (event) => {
      if (event.code !== 'Escape') event.stopPropagation();
    });

    const sizes = q('[data-build-sizes]');
    for (const size of FACILITY_SIZE_ORDER) {
      const spec = FACILITY_SIZES[size];
      const button = this.choice('home-build-size', () => this.pick({ size }));
      button.dataset.size = size;
      button.innerHTML = `<strong>${spec.label}</strong><span>${spec.cells}×${spec.cells}칸 · 안쪽 ${spec.inner}×${spec.inner}</span>`;
      sizes.append(button);
    }
    const fences = q('[data-build-fences]');
    for (const fence of FENCE_MATERIALS) {
      const button = this.choice('home-build-item', () => this.pick({ fence: fence.id }));
      button.dataset.fence = fence.id;
      button.append(this.thumb(fenceUrl(fence.id, 's'), true), this.caption(fence.ko));
      fences.append(button);
    }
    const floors = q('[data-build-floors]');
    const none = this.choice('home-build-item', () => this.pick({ floor: null }));
    none.dataset.floor = '';
    const noneThumb = document.createElement('span');
    noneThumb.className = 'home-build-thumb home-build-none';
    noneThumb.textContent = '없음';
    none.append(noneThumb, this.caption('바닥 없음'));
    floors.append(none);
    for (const floor of FLOOR_THEMES) {
      const button = this.choice('home-build-item', () => this.pick({ floor: floor.id }));
      button.dataset.floor = floor.id;
      button.append(this.thumb(floorUrl(floor.id, 's'), false), this.caption(floor.ko));
      floors.append(button);
    }
    this.refresh();
  }

  getSelection(): BuildSelection {
    return { ...this.selection };
  }

  getMode(): BuildMode {
    return this.mode;
  }

  setMode(mode: BuildMode): void {
    this.mode = mode;
    this.refresh();
    this.onChange(this.getSelection(), mode);
  }

  private pick(patch: Partial<BuildSelection>): void {
    this.selection = { ...this.selection, ...patch };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.selection));
    } catch {
      // 개발용 저장 실패는 무시한다.
    }
    // 바닥 변경 중에 바닥을 고르는 것은 '이 바닥으로 바꾸겠다'는 뜻이라 모드를 유지한다.
    // 그 밖(철거 중 바닥 선택, 어느 모드든 크기·울타리 선택)은 설치하려는 뜻이라 설치 모드로 돌아간다.
    const keepFloorMode = this.mode === 'floor' && Object.keys(patch).every((key) => key === 'floor');
    if (!keepFloorMode) this.mode = 'build';
    this.refresh();
    this.onChange(this.getSelection(), this.mode);
  }

  private refresh(): void {
    const s = this.selection;
    for (const button of this.el.querySelectorAll<HTMLElement>('[data-size]')) {
      button.classList.toggle('is-selected', button.dataset.size === s.size);
    }
    for (const button of this.el.querySelectorAll<HTMLElement>('[data-fence]')) {
      button.classList.toggle('is-selected', button.dataset.fence === s.fence);
    }
    for (const button of this.el.querySelectorAll<HTMLElement>('[data-floor]')) {
      button.classList.toggle('is-selected', (button.dataset.floor || null) === s.floor);
    }
    for (const mode of MODES) {
      this.modeButtons[mode].classList.toggle('is-selected', this.mode === mode);
      this.modeButtons[mode].setAttribute('aria-pressed', String(this.mode === mode));
    }
    this.el.dataset.mode = this.mode;
    this.el.classList.toggle('is-removing', this.mode === 'remove');
    this.hint.textContent = {
      move: '옮길 구조물 클릭 → 옮길 땅 클릭 · 우클릭/Esc: 닫기',
      build: '클릭: 설치 · 드래그: 시점 이동 · 우클릭/Esc: 끝내기',
      floor: '바닥을 고르고 목장을 클릭하면 바닥을 바꿉니다 · 우클릭/Esc: 끝내기',
      remove: '목장을 클릭하면 철거합니다 · 우클릭/Esc: 끝내기',
    }[this.mode];
  }

  private choice(className: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.addEventListener('click', onClick);
    return button;
  }

  private thumb(src: string, fence: boolean): HTMLImageElement {
    const img = document.createElement('img');
    img.className = fence ? 'home-build-thumb is-fence' : 'home-build-thumb';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.draggable = false;
    img.src = src;
    return img;
  }

  private caption(text: string): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = 'home-build-name';
    span.textContent = text;
    return span;
  }
}
