// 홈·사파리 카메라: 지도(세계) 위에서 화면(1280×720)이 어디를 얼마나 크게 보는지. 지도마다 MapLayout 을 넘긴다.
// - 목장(FARM_LAYOUT, 2026-10-20 새 지도 4320×1320): 둘레 240px 는 나무 숲, 포켓몬은 가운데 3840×840 만 다닌다. (구조물 설치만 아래 한 줄 더 가능)
//   줌 0.72 고정(휠 줌 없음) · **세로 고정**(가로로만 끈다). 위·아래 나무 띠가 각각 1/3(80px)만 보이는 배율 (사용자 결정).
// - 사파리(SAFARI_LAYOUT, 4320×2640): 둘레 240px 숲, 땅 3840×2160. 기본·최대 줌 2/3(세계 1920×1080),
//   최소 0.46(세계 약 2780×1565, 사용자 지시). 휠 줌은 커서 아래의 세계 점을 고정한 채 부드럽게 따라간다 (anchor).
// - 드래그 이동은 포인터를 그대로 따라가고(보간 없음), 놓으면 약한 관성으로 미끄러진다.
// - 지도 밖이 보이지 않도록 언제나 경계 안에 붙잡는다.
// 배틀의 `src/render/camera.ts`(BattleCamera)처럼 목표값을 지수 보간으로 따라간다.

/** 포켓몬 그림 크기를 정한 기준 줌 (예전 홈·지금 사파리의 기본: 세계 1920×1080 이 화면에 보인다) */
export const HOME_DEFAULT_ZOOM = 1280 / 1920;

export interface MapLayout {
  world: { width: number; height: number };
  /**
   * 포켓몬이 다닐 수 있는 땅 (세계 px). 밖은 배틀의 fieldBox 처럼 벽이다.
   * 배틀과 같이 포켓몬의 위치 점(그림 가운데)을 이 박스 안으로 붙잡는다.
   */
  field: { left: number; top: number; right: number; bottom: number };
  /** 카메라가 비출 수 있는 세계 사각형. 없으면 지도 전체. */
  cameraBounds?: { left: number; top: number; right: number; bottom: number };
  defaultZoom: number;
  minZoom: number;
  maxZoom: number;
  /** 세로 시점 고정 (가로로만 움직인다, y 는 늘 지도 가운데) */
  lockY: boolean;
}

/** 목장 줌: 화면 세로 720 = 세계 1000 (땅 840 + 위·아래 나무 띠 240 의 1/3 씩) */
const FARM_ZOOM = 720 / 1000;

export const FARM_LAYOUT: MapLayout = {
  world: { width: 4320, height: 1320 },
  field: { left: 240, top: 240, right: 4080, bottom: 1080 },
  defaultZoom: FARM_ZOOM,
  minZoom: FARM_ZOOM,
  maxZoom: FARM_ZOOM,
  lockY: true,
};

export const SAFARI_LAYOUT: MapLayout = {
  world: { width: 4320, height: 2640 },
  field: { left: 240, top: 240, right: 4080, bottom: 2400 },
  defaultZoom: HOME_DEFAULT_ZOOM,
  minZoom: 0.46,
  maxZoom: HOME_DEFAULT_ZOOM,
  lockY: false,
};

export interface HomeView {
  /** 화면 가운데가 보는 세계 좌표 */
  x: number;
  y: number;
  zoom: number;
}

export interface Point {
  x: number;
  y: number;
}

/** 줌이 목표에 다가가는 빠르기 (ms 기준 시간 상수) */
const ZOOM_EASE_MS = 90;
/** 관성 감쇠 시간 상수 (ms) — 작을수록 빨리 멈춘다 */
const INERTIA_DECAY_MS = 140;
/** 이보다 느리면 (세계 px/ms) 관성을 멈춘다 */
const INERTIA_STOP = 0.005;

export class HomeCamera {
  x: number;
  y: number;
  zoom: number;
  private targetZoom: number;
  /** 휠 줌 동안 화면의 이 점 아래에 이 세계 점이 머문다 */
  private anchor: { screen: Point; world: Point } | null = null;
  /** 관성 속도 (세계 px/ms) */
  private vx = 0;
  private vy = 0;

  /** @param screenW,screenH 화면 크기 (1280×720 고정) */
  constructor(
    private readonly screenW: number,
    private readonly screenH: number,
    readonly layout: MapLayout,
  ) {
    this.x = layout.world.width / 2;
    this.y = layout.world.height / 2;
    this.zoom = this.targetZoom = layout.defaultZoom;
  }

  /** 가장 넓게 보는 줌 (지도 배치의 최소, 그리고 지도가 화면을 빈틈없이 채우는 줌 중 큰 쪽) */
  minZoom(): number {
    const { world } = this.layout;
    return Math.max(this.layout.minZoom, this.screenW / world.width, this.screenH / world.height);
  }

  view(): HomeView {
    return { x: this.x, y: this.y, zoom: this.zoom };
  }

  /** 저장해 둔 시점으로 바로 옮긴다 (보간 없이). */
  setView(view: Partial<HomeView>): void {
    const zoom = Number(view.zoom);
    this.zoom = this.targetZoom = this.clampZoom(Number.isFinite(zoom) ? zoom : this.layout.defaultZoom);
    if (Number.isFinite(view.x)) this.x = Number(view.x);
    if (Number.isFinite(view.y)) this.y = Number(view.y);
    this.anchor = null;
    this.stopInertia();
    this.clampCenter();
  }

  /** 처음 시점: 지도 가운데, 기본 줌. */
  reset(): void {
    this.setView({ x: this.layout.world.width / 2, y: this.layout.world.height / 2, zoom: this.layout.defaultZoom });
  }

  screenToWorld(p: Point): Point {
    return {
      x: (p.x - this.screenW / 2) / this.zoom + this.x,
      y: (p.y - this.screenH / 2) / this.zoom + this.y,
    };
  }

  worldToScreen(p: Point): Point {
    return {
      x: (p.x - this.x) * this.zoom + this.screenW / 2,
      y: (p.y - this.y) * this.zoom + this.screenH / 2,
    };
  }

  /** 세계 층에 줄 transform (transform-origin: 0 0) */
  transform(): string {
    const tx = this.screenW / 2 - this.x * this.zoom;
    const ty = this.screenH / 2 - this.y * this.zoom;
    return `translate(${tx}px, ${ty}px) scale(${this.zoom})`;
  }

  /** 화면에 보이는 세계 사각형 */
  visibleWorld(): { left: number; top: number; width: number; height: number } {
    const width = this.screenW / this.zoom;
    const height = this.screenH / this.zoom;
    return { left: this.x - width / 2, top: this.y - height / 2, width, height };
  }

  /** 화면의 한 점(커서)을 고정한 채 목표 줌을 factor 배로 바꾼다. 실제 줌은 step() 에서 따라간다. */
  zoomAt(screen: Point, factor: number): void {
    // 줌이 하나로 고정된 지도(목장)는 휠 줌을 받지 않는다
    if (this.layout.minZoom >= this.layout.maxZoom) return;
    const next = this.clampZoom(this.targetZoom * factor);
    if (next === this.targetZoom) return;
    this.targetZoom = next;
    // 이미 휠 줌 중이면 같은 세계 점을 계속 붙잡는다 (커서가 그대로일 때 점이 미끄러지지 않게).
    const world =
      this.anchor && Math.hypot(this.anchor.screen.x - screen.x, this.anchor.screen.y - screen.y) < 1
        ? this.anchor.world
        : this.screenToWorld(screen);
    this.anchor = { screen: { ...screen }, world };
    this.stopInertia();
  }

  /** 화면 px 만큼 시점을 옮긴다 (드래그: 손으로 지도를 끄는 방향 = 시점은 반대로). */
  panBy(dxScreen: number, dyScreen: number): void {
    this.x -= dxScreen / this.zoom;
    if (!this.layout.lockY) this.y -= dyScreen / this.zoom;
    if (this.anchor) {
      this.anchor.world.x -= dxScreen / this.zoom;
      this.anchor.world.y -= dyScreen / this.zoom;
    }
    this.clampCenter();
  }

  /** 드래그를 놓을 때의 속도 (화면 px/ms) 로 관성을 건다. */
  fling(vxScreen: number, vyScreen: number): void {
    this.vx = -vxScreen / this.zoom;
    this.vy = this.layout.lockY ? 0 : -vyScreen / this.zoom;
  }

  stopInertia(): void {
    this.vx = 0;
    this.vy = 0;
  }

  /** 한 프레임 진행. 무언가 움직였으면 true (배경을 다시 그릴지 판단). */
  step(dt: number): boolean {
    let moved = false;
    if (this.zoom !== this.targetZoom) {
      const k = 1 - Math.exp(-dt / ZOOM_EASE_MS);
      // 줌은 비율이라 로그 공간에서 보간해야 확대/축소 빠르기가 같다.
      const next = Math.exp(Math.log(this.zoom) + (Math.log(this.targetZoom) - Math.log(this.zoom)) * k);
      this.zoom = Math.abs(next - this.targetZoom) / this.targetZoom < 0.001 ? this.targetZoom : next;
      if (this.anchor) {
        this.x = this.anchor.world.x - (this.anchor.screen.x - this.screenW / 2) / this.zoom;
        this.y = this.anchor.world.y - (this.anchor.screen.y - this.screenH / 2) / this.zoom;
      }
      if (this.zoom === this.targetZoom) this.anchor = null;
      this.clampCenter();
      moved = true;
    }
    if (this.vx !== 0 || this.vy !== 0) {
      const beforeX = this.x;
      const beforeY = this.y;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const decay = Math.exp(-dt / INERTIA_DECAY_MS);
      this.vx *= decay;
      this.vy *= decay;
      this.clampCenter();
      // 벽에 닿았거나 충분히 느려지면 멈춘다.
      if (Math.hypot(this.vx, this.vy) < INERTIA_STOP || (this.x === beforeX && this.y === beforeY)) {
        this.stopInertia();
      }
      moved = true;
    }
    return moved;
  }

  /** 줌이 아직 목표로 가는 중인지 (probe·저장 시점 판단용) */
  settled(): boolean {
    return this.zoom === this.targetZoom && this.vx === 0 && this.vy === 0;
  }

  private clampZoom(zoom: number): number {
    return Math.min(this.layout.maxZoom, Math.max(this.minZoom(), zoom));
  }

  private clampCenter(): void {
    const halfW = this.screenW / 2 / this.zoom;
    const halfH = this.screenH / 2 / this.zoom;
    const { world } = this.layout;
    const bounds = this.layout.cameraBounds ?? { left: 0, top: 0, right: world.width, bottom: world.height };
    const width = bounds.right - bounds.left;
    const height = bounds.bottom - bounds.top;
    this.x =
      halfW * 2 >= width
        ? (bounds.left + bounds.right) / 2
        : Math.min(bounds.right - halfW, Math.max(bounds.left + halfW, this.x));
    if (this.layout.lockY) this.y = world.height / 2;
    else
      this.y =
        halfH * 2 >= height
          ? (bounds.top + bounds.bottom) / 2
          : Math.min(bounds.bottom - halfH, Math.max(bounds.top + halfH, this.y));
  }
}
