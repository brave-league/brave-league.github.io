// 개발 서버 전용 '홈 UI' 편집 화면.
// 로그인 후 보이는 지도 화면과 별개로, 지도 위에 포켓몬을 풀어 놓고 위치를 잡아 보는 화면이다.
// 여기서 만든 배치는 로그인 세이브와 섞이지 않도록 별도 localStorage 키에만 저장한다.
// (커리어 데이터가 아니라 개발용 배치 메모이므로 localStorage 를 쓴다.)

import { portraitUrl, type RosterEntry } from '../assets/roster';
import { loadSpriteSet, type Anim, type AnimName, type SpriteSet } from '../assets/spriteSet';
import { dirFromVector } from '../game/pokemon';
import { MAP_SCREEN_BACKGROUND } from './mapBackground';
import './devHomeScreen.css';

/** 지도에 풀어 놓은 포켓몬 한 마리. x·y 는 화면 크기에 대한 백분율. */
interface DevHomeMon {
  id: string;
  key: string;
  x: number;
  y: number;
}

/** 한 종족의 배틀 스프라이트 묶음과 홈 화면 배율 (여러 마리가 같은 자료를 공유한다). */
interface MonSpriteData {
  set: SpriteSet;
  scale: number;
}

/** 화면 위 한 마리의 산책·대기 상태. 저장되는 값이 아니라 매번 다시 만든다. */
interface MonMotion {
  mon: DevHomeMon;
  el: HTMLElement;
  artEl: HTMLElement;
  data: MonSpriteData | null;
  idleImg: HTMLImageElement | null;
  walkImg: HTMLImageElement | null;
  hurtImg: HTMLImageElement | null;
  animName: AnimName | null;
  anim: Anim | null;
  /** 배틀과 같은 틱(1/60초) 단위 재생 위치. */
  animTick: number;
  slowTick: number;
  tickClock: number;
  frame: number;
  /** 0=아래, 1=오른쪽 아래, ... 7=왼쪽 아래 (배틀 DIR_VECTORS 순서). */
  dir: number;
  paintedAnim: AnimName | null;
  paintedFrame: number;
  paintedRow: number;
  mode: 'idle' | 'walk';
  targetX: number;
  targetY: number;
  /** px/초. 화면 백분율이 아니라 실제 픽셀 기준. */
  speed: number;
  idleUntil: number;
  dragging: boolean;
}

const STORAGE_KEY = 'pbl-dev-home-v1';
const TICK_MS = 1000 / 60;

function isDevHomeMon(value: unknown): value is DevHomeMon {
  if (typeof value !== 'object' || value === null) return false;
  const mon = value as Partial<DevHomeMon>;
  return (
    typeof mon.id === 'string' &&
    typeof mon.key === 'string' &&
    typeof mon.x === 'number' &&
    Number.isFinite(mon.x) &&
    typeof mon.y === 'number' &&
    Number.isFinite(mon.y)
  );
}

function clampPercent(value: number): number {
  return Math.min(98, Math.max(2, value));
}

export class DevHomeScreen {
  private readonly root: HTMLElement;
  private readonly layer: HTMLElement;
  private readonly badge: HTMLElement;
  private readonly picker: HTMLElement;
  private readonly list: HTMLElement;
  private readonly search: HTMLInputElement;
  private readonly openButton: HTMLButtonElement;
  private readonly trash: HTMLElement;
  private readonly count: HTMLElement;
  private roster: RosterEntry[] = [];
  private readonly byKey = new Map<string, RosterEntry>();
  private readonly artCache = new Map<string, Promise<MonSpriteData | null>>();
  private readonly motions = new Map<string, MonMotion>();
  private mons: DevHomeMon[] = [];
  private drag: { id: string; el: HTMLElement; dx: number; dy: number; trashRect: DOMRect } | null = null;
  private searchTimer = 0;
  private seq = 0;
  private raf = 0;
  private lastFrameTime = 0;
  private saveClock = 0;

  constructor() {
    this.root = document.createElement('div');
    this.root.id = 'dev-home-screen';
    this.root.className = 'dev-home-screen';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', '홈 UI 개발');
    this.root.innerHTML = `
      <img class="dev-home-bg" data-dev-home-bg alt="" draggable="false" />
      <div class="dev-home-bar">
        <div class="dev-home-badge" data-dev-home-badge>DEV · 홈 UI 개발중</div>
        <button class="dev-home-exit" type="button" data-dev-home-exit>나가기</button>
      </div>
      <div class="dev-home-layer" data-dev-home-layer></div>
      <div class="dev-home-top">
        <button class="dev-home-open" type="button" data-dev-home="open-picker" aria-expanded="false">
          포켓몬 불러오기
        </button>
      </div>
      <section class="dev-home-picker" data-dev-home-picker hidden aria-label="포켓몬 목록">
        <header class="dev-home-picker-head">
          <div class="dev-home-picker-title">
            <h2>포켓몬 불러오기</h2>
            <p>목록에서 고르면 지도에 풀려납니다.</p>
          </div>
          <button class="dev-home-close" type="button" data-dev-home="close-picker" aria-label="목록 닫기">×</button>
        </header>
        <input
          class="dev-home-search"
          type="search"
          placeholder="이름 또는 번호로 찾기"
          aria-label="포켓몬 검색"
          autocomplete="off"
          spellcheck="false"
        />
        <div class="dev-home-list" data-dev-home-list></div>
        <footer class="dev-home-picker-foot">
          <span data-dev-home-count>지도에 0마리</span>
          <span>끌어서 옮기고, 휴지통에 버리면 사라집니다.</span>
        </footer>
      </section>
      <div class="dev-home-trash" data-dev-home-trash role="img" aria-label="포켓몬을 여기에 끌어다 놓으면 사라집니다">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 3h6l1 2h4v2H4V5h4l1-2z" fill="currentColor" />
          <path d="M6 8h12l-1 12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 8zm3 2v9h2v-9H9zm4 0v9h2v-9h-2z" fill="currentColor" />
        </svg>
      </div>
    `;
    document.body.append(this.root);

    const bg = this.root.querySelector<HTMLImageElement>('[data-dev-home-bg]');
    const layer = this.root.querySelector<HTMLElement>('[data-dev-home-layer]');
    const badge = this.root.querySelector<HTMLElement>('[data-dev-home-badge]');
    const picker = this.root.querySelector<HTMLElement>('[data-dev-home-picker]');
    const list = this.root.querySelector<HTMLElement>('[data-dev-home-list]');
    const search = this.root.querySelector<HTMLInputElement>('.dev-home-search');
    const openButton = this.root.querySelector<HTMLButtonElement>('[data-dev-home="open-picker"]');
    const closeButton = this.root.querySelector<HTMLButtonElement>('[data-dev-home="close-picker"]');
    const trash = this.root.querySelector<HTMLElement>('[data-dev-home-trash]');
    const count = this.root.querySelector<HTMLElement>('[data-dev-home-count]');
    const exit = this.root.querySelector<HTMLButtonElement>('[data-dev-home-exit]');
    if (
      !bg ||
      !layer ||
      !badge ||
      !picker ||
      !list ||
      !search ||
      !openButton ||
      !closeButton ||
      !trash ||
      !count ||
      !exit
    ) {
      throw new Error('홈 UI 개발 화면 DOM 을 만들지 못했습니다');
    }
    bg.src = MAP_SCREEN_BACKGROUND;
    this.layer = layer;
    this.badge = badge;
    this.picker = picker;
    this.list = list;
    this.search = search;
    this.openButton = openButton;
    this.trash = trash;
    this.count = count;

    openButton.addEventListener('click', () => this.setPickerOpen(this.picker.hidden));
    closeButton.addEventListener('click', () => this.setPickerOpen(false));
    // 개발 화면을 닫고 로그인 화면으로 돌아간다 (로그인 화면은 새로 만드는 편이 확실하다).
    exit.addEventListener('click', () => {
      this.hide();
      window.location.reload();
    });
    this.search.addEventListener('input', () => {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => this.renderList(), 120);
    });
    // 1083마리 목록은 버튼마다 리스너를 붙이지 않고 한 곳에서 받는다.
    this.list.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('.dev-home-pick');
      const key = button?.dataset.key;
      if (key) this.addMon(key);
    });

    this.load();
    this.updateCount();

    window.addEventListener('pointermove', (event) => this.onPointerMove(event));
    window.addEventListener('pointerup', (event) => this.onPointerUp(event));
    window.addEventListener('pointercancel', (event) => this.onPointerUp(event));
  }

  /** 로스터가 준비되면 저장해 둔 배치와 목록을 그린다. 준비 전에 열렸으면 이때 채워진다. */
  setRoster(roster: RosterEntry[]): void {
    this.roster = roster;
    this.byKey.clear();
    for (const entry of roster) this.byKey.set(entry.key, entry);
    // 로스터에서 사라진 개체(자료 갱신 등)는 배치에서도 지운다.
    const before = this.mons.length;
    this.mons = this.mons.filter((mon) => this.byKey.has(mon.key));
    if (this.mons.length !== before) this.save();
    if (!this.root.hidden) {
      this.renderMons();
      if (!this.picker.hidden) this.renderList();
    }
    this.updateCount();
  }

  show(): void {
    // 지도 그림은 뒤의 map-screen 한 겹만 쓴다. 이 루트는 투명하게 두어 큰 배경 레이어를 줄인다.
    // CSS 로딩/브라우저 차이로 fixed 크기가 줄어들어도 창을 꽉 채우게 inline 으로도 고정한다.
    this.root.style.position = 'fixed';
    this.root.style.inset = '0';
    this.root.style.width = '100vw';
    this.root.style.height = '100vh';
    this.root.style.minWidth = '100vw';
    this.root.style.minHeight = '100vh';
    this.root.style.zIndex = '950';
    // 지도 그림은 별도 <img> 레이어가 그린다 (클릭/포커스 때 배경이 같이 리페인트되지 않게).
    this.root.style.backgroundColor = '#6cbf3a';
    this.root.hidden = false;
    // 지도 레이어가 리페인트 중 잠깐 빠져도 html 의 남색(#0b1530)이 드러나지 않게
    // html·body 자체를 초록으로 칠하고 body 높이도 화면 전체로 잡는다.
    document.documentElement.style.backgroundColor = '#6cbf3a';
    document.body.style.backgroundColor = '#6cbf3a';
    document.body.style.height = '100vh';
    document.body.style.minHeight = '100vh';
    document.body.classList.add('dev-home-open');
    if (this.byKey.size > 0) this.renderMons();
    this.updateCount();
    this.startMotion();
  }

  hide(): void {
    this.stopMotion();
    this.save();
    this.root.hidden = true;
    this.setPickerOpen(false);
    document.body.classList.remove('dev-home-open');
    document.documentElement.style.removeProperty('background-color');
    document.body.style.removeProperty('background-color');
    document.body.style.removeProperty('height');
    document.body.style.removeProperty('min-height');
  }

  private setPickerOpen(open: boolean): void {
    this.picker.hidden = !open;
    this.openButton.setAttribute('aria-expanded', String(open));
    if (!open) return;
    if (this.byKey.size === 0) {
      this.list.innerHTML = '<p class="dev-home-loading">포켓몬 목록을 불러오는 중입니다…</p>';
    } else {
      this.renderList();
    }
    this.search.focus({ preventScroll: true });
  }

  private renderList(): void {
    if (this.byKey.size === 0) return;
    const query = this.search.value.trim().toLowerCase();
    const matches = query
      ? this.roster.filter(
          (entry) =>
            entry.ko.toLowerCase().includes(query) ||
            entry.en.toLowerCase().includes(query) ||
            entry.no.includes(query) ||
            entry.key.includes(query),
        )
      : this.roster;
    const fragment = document.createDocumentFragment();
    for (const entry of matches) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dev-home-pick';
      button.dataset.key = entry.key;
      button.title = `${entry.ko} · ${entry.en}`;
      const img = document.createElement('img');
      // 1083마리 목록이 한꺼번에 받지 않도록 loading/decoding 을 src 보다 먼저 정한다.
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = '';
      img.draggable = false;
      img.src = portraitUrl(entry);
      const name = document.createElement('span');
      name.className = 'dev-home-pick-name';
      name.textContent = entry.ko;
      const no = document.createElement('span');
      no.className = 'dev-home-pick-no';
      no.textContent = `No.${entry.no}`;
      button.append(img, name, no);
      fragment.append(button);
    }
    if (matches.length === 0) {
      this.list.innerHTML = '<p class="dev-home-loading">해당하는 포켓몬이 없습니다.</p>';
    } else {
      this.list.replaceChildren(fragment);
    }
    this.list.scrollTop = 0;
  }

  /** 지도 위에 한 마리 추가한다. 겹치지 않게 여러 번 자리를 뽑아 본다. */
  private addMon(key: string): void {
    const entry = this.byKey.get(key);
    if (!entry) return;
    const spot = this.nextSpot();
    this.seq += 1;
    const mon: DevHomeMon = {
      id: `${Date.now().toString(36)}-${this.seq.toString(36)}`,
      key,
      x: spot.x,
      y: spot.y,
    };
    this.mons.push(mon);
    this.mountMon(mon, entry);
    this.save();
    this.updateCount();
  }

  private nextSpot(): { x: number; y: number } {
    // 위쪽 버튼·아래쪽 휴지통을 피해 놓는다. 목록 판이 열려 있으면 그 오른쪽을 피해 왼쪽에 놓는다.
    const maxX = this.picker.hidden ? 88 : 52;
    const randomSpot = (): { x: number; y: number } => ({
      x: 10 + Math.random() * (maxX - 10),
      y: 22 + Math.random() * 64,
    });
    for (let attempt = 0; attempt < 24; attempt++) {
      const spot = randomSpot();
      if (this.mons.every((mon) => Math.hypot(mon.x - spot.x, mon.y - spot.y) > 8)) return spot;
    }
    return randomSpot();
  }

  /** 저장된 한 마리를 화면에 붙이고 산책 상태를 만든다. */
  private mountMon(mon: DevHomeMon, entry: RosterEntry): void {
    const el = document.createElement('div');
    el.className = 'dev-home-mon';
    el.dataset.id = mon.id;
    el.dataset.key = mon.key;
    el.title = `${entry.ko} · 끌어서 옮기기`;
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `${entry.ko} (끌어서 옮기기)`);
    el.style.left = `${mon.x}%`;
    el.style.top = `${mon.y}%`;
    // 초상화는 목록에만 쓰고, 지도 위에서는 알파가 있는 Idle/Walk 시트를 잘라 쓴다.
    const art = document.createElement('div');
    art.className = 'dev-home-mon-art';
    el.append(art);
    el.addEventListener('pointerdown', (event) => this.startDrag(event, mon, el));
    this.layer.append(el);

    const motion: MonMotion = {
      mon,
      el,
      artEl: art,
      data: null,
      idleImg: null,
      walkImg: null,
      hurtImg: null,
      animName: null,
      anim: null,
      animTick: 0,
      slowTick: 0,
      tickClock: 0,
      frame: 0,
      dir: 0,
      paintedAnim: null,
      paintedFrame: -1,
      paintedRow: -1,
      mode: 'idle',
      targetX: mon.x,
      targetY: mon.y,
      speed: 0,
      idleUntil: performance.now() + 400 + Math.random() * 2400,
      dragging: false,
    };
    this.motions.set(mon.id, motion);
    void this.attachArt(motion, entry);
  }

  /** 배틀 시뮬레이터와 같은 SpriteSet 을 읽는다. 실패하면 초상화 한 장으로 대체한다. */
  private loadMonSprite(entry: RosterEntry): Promise<MonSpriteData | null> {
    const cached = this.artCache.get(entry.key);
    if (cached) return cached;
    const task = (async (): Promise<MonSpriteData | null> => {
      try {
        const set = await loadSpriteSet(entry);
        const idle = set.anims.Idle;
        const base = Math.max(
          1,
          Math.min(4, Math.floor(220 / Math.max(idle.meta.frameWidth, idle.meta.frameHeight))),
        );
        return { set, scale: base * (idle.meta.scale || 1) };
      } catch {
        return null;
      }
    })();
    this.artCache.set(entry.key, task);
    return task;
  }

  private makeAnimImage(anim: Anim): HTMLImageElement {
    const img = document.createElement('img');
    img.className = 'dev-home-mon-sheet';
    img.alt = '';
    img.draggable = false;
    img.src = anim.image.src;
    return img;
  }

  /** Idle/Walk/Hurt 이미지를 미리 만들어 두고, 지금 모션만 보이게 한다. */
  private async attachArt(motion: MonMotion, entry: RosterEntry): Promise<void> {
    const data = await this.loadMonSprite(entry);
    if (!motion.el.isConnected) return;
    if (!data) {
      this.applyPortraitFallback(motion.artEl, entry);
      return;
    }
    motion.data = data;
    const idleImg = this.makeAnimImage(data.set.anims.Idle);
    const walkImg = this.makeAnimImage(data.set.anims.Walk);
    const hurtImg = this.makeAnimImage(data.set.anims.Hurt);
    motion.idleImg = idleImg;
    motion.walkImg = walkImg;
    motion.hurtImg = hurtImg;
    motion.artEl.classList.remove('is-fallback');
    motion.artEl.removeAttribute('aria-hidden');
    motion.artEl.style.backgroundImage = '';
    motion.artEl.style.backgroundSize = '';
    motion.artEl.style.backgroundPosition = '';
    motion.artEl.style.backgroundRepeat = '';
    motion.artEl.replaceChildren(walkImg, idleImg, hurtImg);
    motion.animName = null;
    const name: AnimName = motion.dragging ? 'Hurt' : motion.mode === 'walk' ? 'Walk' : 'Idle';
    this.switchAnim(motion, name);
    this.paint(motion, true);
  }

  private applyPortraitFallback(art: HTMLElement, entry: RosterEntry): void {
    art.classList.add('is-fallback');
    art.style.width = '100%';
    art.style.height = '100%';
    art.style.backgroundImage = `url("${portraitUrl(entry)}")`;
    art.style.backgroundSize = 'contain';
    art.style.backgroundPosition = 'center';
    art.style.backgroundRepeat = 'no-repeat';
    art.setAttribute('aria-hidden', 'true');
  }

  /** 배틀의 play() 와 같다: 모션이 바뀔 때만 틱을 0으로 되돌린다. */
  private switchAnim(motion: MonMotion, name: AnimName): void {
    if (motion.animName === name) return;
    motion.animName = name;
    if (!motion.data) return;
    const anim = motion.data.set.anims[name];
    if (!anim) return;
    motion.anim = anim;
    motion.animTick = 0;
    motion.slowTick = 0;
    motion.tickClock = 0;
    motion.frame = 0;
    motion.paintedAnim = null;
    motion.paintedFrame = -1;
    motion.paintedRow = -1;
  }

  /** 배틀의 setAnimTick 과 같은 프레임 계산. */
  private setAnimFrame(motion: MonMotion): void {
    const anim = motion.anim;
    if (!anim) return;
    const { frameStarts } = anim.meta;
    let frame = frameStarts.length - 1;
    while (frame > 0 && frameStarts[frame] > motion.animTick) frame--;
    motion.frame = Math.max(0, frame);
    motion.paintedFrame = -1;
  }

  /** 배틀과 같은 60틱 기준으로 모션을 진행한다. */
  private advanceAnim(motion: MonMotion, dt: number): void {
    if (!motion.anim) return;
    motion.tickClock += dt;
    while (motion.tickClock >= TICK_MS) {
      motion.tickClock -= TICK_MS;
      this.advanceTick(motion);
    }
  }

  private advanceTick(motion: MonMotion): void {
    const anim = motion.anim;
    if (!anim) return;
    const kind = anim.procedural;
    // 그림을 빌려 쓰는 Idle·Hurt 는 배틀과 똑같이 세 틱에 한 번만 흘려보낸다.
    if (kind === 'idle' || kind === 'hurt') {
      motion.slowTick = (motion.slowTick + 1) % 3;
      if (motion.slowTick !== 0) return;
    }
    const total = Math.max(1, anim.meta.totalTicks);
    const next = motion.animTick + 1;
    motion.animTick = next >= total ? 0 : next;
    this.setAnimFrame(motion);
  }

  /** 배틀의 motionPose 와 같은 절차적 흔들기 (빌려 쓴 Idle 의 호흡, 드래그 중 피격). */
  private motionPose(motion: MonMotion): { dx: number; dy: number; rotate: number } {
    const anim = motion.anim;
    if (!anim) return { dx: 0, dy: 0, rotate: 0 };
    const unit = Math.max(1 / (anim.meta.scale || 1), anim.meta.frameHeight * 0.02);
    if (motion.dragging) {
      const shake = Math.sin(motion.animTick * 0.9) * unit * 0.8;
      return { dx: shake, dy: 0, rotate: shake * 0.3 };
    }
    if (anim.procedural === 'idle') {
      const cycle = (motion.animTick / Math.max(1, anim.meta.totalTicks)) * Math.PI * 4;
      return { dx: 0, dy: -Math.abs(Math.sin(cycle)) * unit, rotate: 0 };
    }
    return { dx: 0, dy: 0, rotate: 0 };
  }

  /**
   * 지금 프레임만 보이게 시트를 잘라 낸다. Idle/Walk/Hurt 이미지는 미리 만들어 두고
   * display 만 바꾸므로 전환 때 다시 내려받지 않는다.
   */
  private paint(motion: MonMotion, force = false): void {
    const data = motion.data;
    const anim = motion.anim;
    if (!data || !anim || !motion.idleImg || !motion.walkImg || !motion.hurtImg) return;
    const active =
      motion.animName === 'Hurt'
        ? motion.hurtImg
        : motion.animName === 'Walk'
          ? motion.walkImg
          : motion.idleImg;
    // 잡혀 있는 동안은 정면(0행) 피격, 평소에는 이동 방향 행.
    const row = motion.dragging ? 0 : motion.dir < anim.rows ? motion.dir : 0;
    const frame = motion.frame;

    if (force || motion.paintedAnim !== motion.animName) {
      for (const img of [motion.idleImg, motion.walkImg, motion.hurtImg]) {
        img.style.display = img === active ? 'block' : 'none';
      }
      active.style.width = `${anim.image.naturalWidth * data.scale}px`;
      active.style.height = `${anim.image.naturalHeight * data.scale}px`;
      const width = anim.meta.frameWidth * data.scale;
      const height = anim.meta.frameHeight * data.scale;
      motion.artEl.style.width = `${width}px`;
      motion.artEl.style.height = `${height}px`;
      motion.el.style.width = `${width}px`;
      motion.el.style.height = `${height}px`;
      motion.paintedAnim = motion.animName;
      motion.paintedFrame = -1;
      motion.paintedRow = -1;
    }
    if (force || motion.paintedFrame !== frame || motion.paintedRow !== row) {
      active.style.transform = `translate(${-frame * anim.meta.frameWidth * data.scale}px, ${-row * anim.meta.frameHeight * data.scale}px)`;
      motion.paintedFrame = frame;
      motion.paintedRow = row;
    }
    const pose = this.motionPose(motion);
    motion.el.style.transform =
      `translate(-50%, -50%) translate(${pose.dx * data.scale}px, ${pose.dy * data.scale}px) rotate(${pose.rotate}deg)`;
  }

  private startMotion(): void {
    if (this.raf) return;
    this.saveClock = 0;
    this.lastFrameTime = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(60, Math.max(0, now - this.lastFrameTime));
      this.lastFrameTime = now;
      this.stepMotions(dt, now);
      this.raf = window.requestAnimationFrame(tick);
    };
    this.raf = window.requestAnimationFrame(tick);
  }

  private stopMotion(): void {
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private stepMotions(dt: number, now: number): void {
    for (const motion of this.motions.values()) this.stepMon(motion, dt, now);
    this.saveClock += dt;
    if (this.saveClock >= 3000) {
      this.saveClock = 0;
      this.save();
    }
  }

  private stepMon(motion: MonMotion, dt: number, now: number): void {
    if (motion.dragging) {
      // 잡고 있는 동안: 정면 Hurt 모션 + 흔들기. 위치는 포인터가 직접 옮긴다.
      this.advanceAnim(motion, dt);
      this.paint(motion);
      return;
    }
    if (motion.mode === 'idle') {
      if (now >= motion.idleUntil) this.startWalk(motion);
    } else {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const dx = ((motion.targetX - motion.mon.x) / 100) * width;
      const dy = ((motion.targetY - motion.mon.y) / 100) * height;
      const distance = Math.hypot(dx, dy);
      if (distance < 3) {
        this.startIdle(motion, now);
      } else {
        const step = Math.min(distance, (motion.speed * dt) / 1000);
        motion.mon.x += ((dx / distance) * step * 100) / width;
        motion.mon.y += ((dy / distance) * step * 100) / height;
        motion.el.style.left = `${motion.mon.x}%`;
        motion.el.style.top = `${motion.mon.y}%`;
        const dir = dirFromVector(dx, dy);
        if (dir !== motion.dir) {
          motion.dir = dir;
          motion.paintedRow = -1;
        }
      }
    }
    this.advanceAnim(motion, dt);
    this.paint(motion);
  }

  private startWalk(motion: MonMotion): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const radius = 80 + Math.random() * 240;
    const angle = Math.random() * Math.PI * 2;
    const targetX = (motion.mon.x / 100) * width + Math.cos(angle) * radius;
    const targetY = (motion.mon.y / 100) * height + Math.sin(angle) * radius;
    motion.targetX = Math.min(92, Math.max(8, (targetX / width) * 100));
    motion.targetY = Math.min(88, Math.max(20, (targetY / height) * 100));
    motion.speed = 10 + Math.random() * 10;
    motion.mode = 'walk';
    this.switchAnim(motion, 'Walk');
  }

  private startIdle(motion: MonMotion, now: number): void {
    motion.mode = 'idle';
    motion.targetX = motion.mon.x;
    motion.targetY = motion.mon.y;
    const extra = Math.random() < 0.2 ? 3000 : 0;
    motion.idleUntil = now + 1200 + Math.random() * 2300 + extra;
    this.switchAnim(motion, 'Idle');
    this.save();
  }

  private renderMons(): void {
    this.layer.replaceChildren();
    this.motions.clear();
    for (const mon of this.mons) {
      const entry = this.byKey.get(mon.key);
      if (entry) this.mountMon(mon, entry);
    }
  }

  private startDrag(event: PointerEvent, mon: DevHomeMon, el: HTMLElement): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const rect = el.getBoundingClientRect();
    this.drag = {
      id: mon.id,
      el,
      dx: event.clientX - (rect.left + rect.width / 2),
      dy: event.clientY - (rect.top + rect.height / 2),
      // 드래그 중에는 휴지통 위치가 바뀌지 않으므로 한 번만 읽는다.
      trashRect: this.trash.getBoundingClientRect(),
    };
    const motion = this.motions.get(mon.id);
    if (motion) {
      motion.dragging = true;
      motion.mode = 'idle';
      this.switchAnim(motion, 'Hurt');
    }
    el.classList.add('is-dragging');
    this.setTrashHover(event.clientX, event.clientY, this.drag.trashRect);
  }

  private onPointerMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag) return;
    event.preventDefault();
    const x = clampPercent(((event.clientX - drag.dx) / window.innerWidth) * 100);
    const y = clampPercent(((event.clientY - drag.dy) / window.innerHeight) * 100);
    const mon = this.mons.find((item) => item.id === drag.id);
    if (mon) {
      mon.x = x;
      mon.y = y;
    }
    drag.el.style.left = `${x}%`;
    drag.el.style.top = `${y}%`;
    this.setTrashHover(event.clientX, event.clientY, drag.trashRect);
  }

  private onPointerUp(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag) return;
    const overTrash = this.isOverTrash(event.clientX, event.clientY, drag.trashRect);
    this.drag = null;
    drag.el.classList.remove('is-dragging');
    this.trash.classList.remove('is-over');
    if (overTrash) {
      this.removeMon(drag.id);
      return;
    }
    const motion = this.motions.get(drag.id);
    if (motion) {
      motion.dragging = false;
      motion.targetX = motion.mon.x;
      motion.targetY = motion.mon.y;
      motion.mode = 'idle';
      motion.idleUntil = performance.now() + 600 + Math.random() * 1200;
      this.switchAnim(motion, 'Idle');
    }
    this.save();
  }

  private removeMon(id: string): void {
    this.mons = this.mons.filter((mon) => mon.id !== id);
    this.motions.delete(id);
    this.layer.querySelector<HTMLElement>(`[data-id="${id}"]`)?.remove();
    this.save();
    this.updateCount();
  }

  private setTrashHover(clientX: number, clientY: number, rect: DOMRect): void {
    this.trash.classList.toggle('is-over', this.isOverTrash(clientX, clientY, rect));
  }

  private isOverTrash(clientX: number, clientY: number, rect: DOMRect): boolean {
    const pad = 10;
    return (
      clientX >= rect.left - pad &&
      clientX <= rect.right + pad &&
      clientY >= rect.top - pad &&
      clientY <= rect.bottom + pad
    );
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      this.mons = parsed.filter(isDevHomeMon).map((mon) => ({
        id: mon.id,
        key: mon.key,
        x: clampPercent(mon.x),
        y: clampPercent(mon.y),
      }));
    } catch {
      this.mons = [];
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.mons));
    } catch {
      // 개발용 배치 저장 실패는 화면 동작을 막지 않는다 (사생활 보호 모드 등).
    }
  }

  private updateCount(): void {
    this.count.textContent = `지도에 ${this.mons.length}마리`;
    this.badge.textContent = `DEV · 홈 UI 개발중 · ${this.mons.length}마리`;
  }
}
