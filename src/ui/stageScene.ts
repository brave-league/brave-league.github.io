// 훈련·아르바이트가 함께 쓰는 팝업 조각 (2026-10-20).
//  - pickMonList: 목장 포켓몬 카드 목록에서 한 마리 고르기 (배틀 로비 .sky-mon-card 모양)
//  - StageView: 테두리 친 250×143 픽셀 배경(×2.4 = 600×343) 위에 포켓몬 하나를 캔버스로 그린다.
//      모션: idle(제자리) · attack(목표 앞까지 걸어가 공격 반복, 훈련) · pace(좌우 왕복, 아르바이트)
//      결과 글자는 배틀 기술명과 같은 BattleFX.announce 로 띄울 수 있다.
// 화면은 1280×720 한 장 기준 px.
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import { loadSpriteSet, type Anim, type AnimName, type SpriteSet } from '../assets/spriteSet';
import type { OwnedPokemon } from '../shared/types';
import { BattleFX } from './battleFx';
import { el } from './dom';
import { fatigueGauge } from './fatigueGauge';
import './stageScene.css';

/** 배경 그림 원본 크기와 판 안에서의 배율 (픽셀 그대로 키운다) */
export const STAGE_SCALE = 2.4;
export const STAGE_W = 250 * STAGE_SCALE;
export const STAGE_H = 143 * STAGE_SCALE;
/** 발이 닿는 땅 높이 (배경 아래쪽, 원본 112/143) */
export const GROUND_Y = Math.round(112 * STAGE_SCALE);
/** PMD 시트 행: 2 오른쪽, 6 왼쪽 */
const ROW_RIGHT = 2;
const ROW_LEFT = 6;
/** 걷는 빠르기 (판 px / 초) */
const WALK_SPEED = 170;

export interface PickMonOptions {
  mons: OwnedPokemon[];
  byKey: Map<string, RosterEntry>;
  selectedId: string | null;
  /** 카드 이름 오른쪽에 타입 아이콘 표시 (훈련 고르기) */
  showTypes?: boolean;
  /** 피로도 100 등으로 고를 수 없으면 이유 (카드 잠금) */
  disabledReason?: (mon: OwnedPokemon, entry: RosterEntry) => string | null;
  /** 카드에 붙일 상태 배지 (훈련 날씨: 노력치 2배/성공률 감소) */
  badges?: (mon: OwnedPokemon, entry: RosterEntry) => Array<{ text: string; tone: 'up' | 'down' }>;
  /** 여러 마리 고르기 (고른 순서 = 이 배열 순서) */
  selectedIds?: string[];
  /** 여러 마리일 때 최대 수 */
  maxSelected?: number;
  onPick: (id: string) => void;
  /** 카드 셋째 줄 (예: 노력치 합계, 타입) */
  detail?: (mon: OwnedPokemon, entry: RosterEntry) => string;
  /** 카드 왼쪽 위 표시 (예: '우대'), 없으면 null */
  badge?: (mon: OwnedPokemon, entry: RosterEntry) => string | null;
  /** 카드 밑에 피로도 게이지 (피로도를 쓰는 아르바이트·훈련, 2026-10-29) */
  showFatigue?: boolean;
}

/** 목장 포켓몬 카드 목록 (한 마리 고르기). 같은 카드를 두 번 누르면 고른 채로 둔다. */
export function pickMonList(options: PickMonOptions): HTMLElement {
  const grid = el('div', 'sky-party-grid stage-pick-grid');
  for (const mon of options.mons) {
    const entry = options.byKey.get(mon.speciesKey);
    if (!entry) continue;
    const order = options.selectedIds?.indexOf(mon.id) ?? -1;
    const blocked = options.disabledReason?.(mon, entry) ?? null;
    const selected = !blocked && (order >= 0 || mon.id === options.selectedId);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'sky-mon-card';
    card.dataset.id = mon.id;
    card.classList.toggle('is-selected', selected);
    if (blocked) {
      card.disabled = true;
      card.classList.add('is-blocked');
      card.setAttribute('aria-disabled', 'true');
    }
    card.setAttribute('aria-pressed', String(selected));
    const face = el('span', 'sky-mon-face');
    const img = document.createElement('img');
    img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
    img.alt = '';
    img.draggable = false;
    face.append(img);
    const badge = options.badge?.(mon, entry);
    if (badge) face.append(el('span', 'sky-mon-order stage-pick-badge', badge));
    if (order >= 0 && (options.maxSelected ?? 1) > 1) {
      face.append(el('span', 'stage-pick-order', String(order + 1)));
    }
    const info = el('span', 'sky-mon-info');
    const nameRow = el('span', 'stage-pick-name-row');
    nameRow.append(el('strong', 'sky-mon-name', mon.nickname || entry.ko));
    if (options.showTypes) {
      for (const type of entry.types) {
        const icon = document.createElement('img');
        icon.className = 'stage-pick-type';
        icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
        icon.alt = '';
        icon.draggable = false;
        nameRow.append(icon);
      }
    }
    info.append(nameRow, el('span', 'sky-mon-level', `Lv.${mon.level}`));
    const badges = options.badges?.(mon, entry) ?? [];
    if (badges.length > 0) {
      const badgeRow = el('span', 'stage-pick-badges');
      for (const badge of badges) {
        badgeRow.append(el('span', `stage-pick-badge is-${badge.tone}`, badge.text));
      }
      info.append(badgeRow);
    }
    const detail = options.detail?.(mon, entry);
    if (detail) info.append(el('span', 'sky-mon-hp', detail));
    if (blocked) info.append(el('span', 'sky-mon-block', blocked));
    if (options.showFatigue) info.append(fatigueGauge(mon));
    card.append(face, info);
    card.addEventListener('click', () => { if (!blocked) options.onPick(mon.id); });
    grid.append(card);
  }
  return grid;
}

export type StageMode = 'idle' | 'attack' | 'pace';

export class StageView {
  /** 테두리 판 (안에 stage) */
  readonly frame: HTMLElement;
  readonly stage: HTMLElement;
  /** 매 프레임 (dt ms, now) — 화면이 게이지 등을 움직인다 */
  onTick: ((dt: number, now: number) => void) | null = null;
  /** attack 모드에서 공격이 닿을 때마다 */
  onHit: (() => void) | null = null;

  private readonly canvas: HTMLCanvasElement;
  private readonly fxField: HTMLElement;
  private fx: BattleFX | null = null;
  private sprites: SpriteSet | null = null;
  private loadKey = '';
  private mode: StageMode = 'idle';
  private animName: AnimName = 'Idle';
  private animTick = 0;
  private homeX: number;
  private x: number;
  private facing: 'right' | 'left' = 'right';
  private attackX = 0;
  private paceMin = 0;
  private paceMax = 0;
  private turns = 0;
  private lastHitLoop = -1;
  private hits = 0;
  private frozen = false;
  private raf = 0;
  private lastTime = 0;
  private readonly rowsSeen = new Set<number>();

  constructor(background: string, homeX = 165) {
    this.homeX = homeX;
    this.x = homeX;
    this.frame = el('div', 'training-frame');
    this.stage = el('div', 'training-stage');
    this.setBackground(background);
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'training-canvas';
    this.canvas.width = STAGE_W;
    this.canvas.height = STAGE_H;
    this.fxField = el('div', 'stage-fx');
    this.stage.append(this.canvas, this.fxField);
    this.frame.append(this.stage);
  }

  /** assets 기준 경로 (예: ui/training/training-bg.png) */
  setBackground(path: string): void {
    this.stage.style.setProperty('--training-bg', `url("${ASSET_BASE}${path}")`);
    this.stage.dataset.bg = path;
  }

  get loaded(): boolean {
    return Boolean(this.sprites);
  }

  /** 포켓몬 그림을 불러온다. 다른 포켓몬을 그 사이 불렀으면 버린다. */
  async setMon(mon: OwnedPokemon, entry: RosterEntry): Promise<void> {
    const key = mon.id;
    this.loadKey = key;
    this.sprites = null;
    const set = await loadSpriteSet(entry, mon.shiny, mon.gender === 'female');
    if (this.loadKey !== key) return;
    this.sprites = set;
    this.toIdle();
  }

  /** 제자리에서 오른쪽을 본다 */
  toIdle(): void {
    this.mode = 'idle';
    this.frozen = false;
    this.x = this.homeX;
    this.facing = 'right';
    this.setAnim('Idle');
  }

  /** 목표(왼쪽 끝 x) 앞까지 걸어가 공격을 되풀이한다 */
  startAttack(targetLeft: number): void {
    if (!this.sprites) return;
    const half = this.visibleHalfWidth(this.sprites.anims.Attack);
    this.attackX = Math.max(this.homeX, targetLeft - half - 2);
    this.mode = 'attack';
    this.frozen = false;
    this.hits = 0;
    this.lastHitLoop = -1;
    this.facing = 'right';
    this.setAnim('Walk');
  }

  /** minX ~ maxX 사이를 걸어서 왕복한다 */
  startPace(minX: number, maxX: number): void {
    this.mode = 'pace';
    this.frozen = false;
    this.paceMin = minX;
    this.paceMax = maxX;
    this.turns = 0;
    this.rowsSeen.clear();
    this.facing = 'right';
    this.setAnim('Walk');
  }

  /** 지금 프레임에서 멈춘다 */
  freeze(): void {
    this.frozen = true;
  }

  /** 판 가운데 위에 배틀 기술명과 같은 팝업 글자 */
  announce(text: string, color: string, options: { size?: number; life?: number; y?: number } = {}): void {
    if (!this.fx) {
      this.fx = new BattleFX(this.fxField, {
        assetBase: `${ASSET_BASE}hud/1x/`,
        view: { width: STAGE_W, height: STAGE_H },
        camera: () => null,
      });
    }
    void this.fx.announce({ id: `stage-${text}`, x: STAGE_W / 2, y: options.y ?? STAGE_H * 0.36 }, text, color, {
      size: options.size ?? 46,
      life: options.life ?? 100000,
    });
  }

  clearAnnounce(): void {
    this.fxField.querySelectorAll('.fx-world > *, .fx-top > *').forEach((node) => node.remove());
  }

  start(): void {
    if (this.raf) return;
    this.lastTime = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(60, Math.max(0, now - this.lastTime));
      this.lastTime = now;
      this.step(dt);
      this.onTick?.(dt, now);
      this.draw();
      this.raf = window.requestAnimationFrame(tick);
    };
    this.raf = window.requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** probe·디버그용 */
  state(): { mode: StageMode; anim: AnimName; row: number; x: number; hits: number; turns: number; rowsSeen: number[]; frozen: boolean; loaded: boolean } {
    return {
      mode: this.mode,
      anim: this.animName,
      row: this.rowOf(this.anim()),
      x: this.x,
      hits: this.hits,
      turns: this.turns,
      rowsSeen: [...this.rowsSeen].sort(),
      frozen: this.frozen,
      loaded: this.loaded,
    };
  }

  // ---- 모션 ----

  private anim(): Anim | null {
    return this.sprites?.anims[this.animName] ?? null;
  }

  private rowOf(anim: Anim | null): number {
    if (!anim) return 0;
    const want = this.facing === 'right' ? ROW_RIGHT : ROW_LEFT;
    return want < anim.rows ? want : 0;
  }

  private setAnim(name: AnimName): void {
    if (this.animName === name) return;
    this.animName = name;
    this.animTick = 0;
  }

  private spriteScale(anim: Anim): number {
    return STAGE_SCALE * (anim.meta.scale || 1);
  }

  /** 오른쪽을 보는 첫 칸에서 몸 중심 → 오른쪽 끝 거리 (투명 여백 제외) */
  private visibleHalfWidth(anim: Anim): number {
    const { frameWidth: fw, frameHeight: fh } = anim.meta;
    const canvas = document.createElement('canvas');
    canvas.width = fw;
    canvas.height = fh;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return (fw * this.spriteScale(anim)) / 4;
    const row = ROW_RIGHT < anim.rows ? ROW_RIGHT : 0;
    ctx.drawImage(anim.image, 0, row * fh, fw, fh, 0, 0, fw, fh);
    const { data } = ctx.getImageData(0, 0, fw, fh);
    let right = -1;
    for (let y = 0; y < fh; y++) {
      for (let x = fw - 1; x > right; x--) {
        if (data[(y * fw + x) * 4 + 3] > 16) {
          right = x;
          break;
        }
      }
    }
    const reach = right < 0 ? fw / 4 : right + 1 - fw / 2;
    return Math.max(8, reach * this.spriteScale(anim));
  }

  private step(dt: number): void {
    if (this.frozen || !this.sprites) return;
    this.animTick += (dt * 60) / 1000;
    const move = (WALK_SPEED * dt) / 1000;
    if (this.mode === 'attack') {
      if (this.animName === 'Walk') {
        this.x = Math.min(this.attackX, this.x + move);
        if (this.x >= this.attackX) this.setAnim('Attack');
      } else if (this.animName === 'Attack') {
        const meta = this.sprites.anims.Attack.meta;
        const loop = Math.floor(this.animTick / Math.max(1, meta.totalTicks));
        const within = this.animTick - loop * meta.totalTicks;
        const hitFrame = meta.hitFrame ?? Math.floor(meta.durations.length / 2);
        if (loop !== this.lastHitLoop && within >= (meta.frameStarts[hitFrame] ?? 0)) {
          this.lastHitLoop = loop;
          this.hits += 1;
          this.onHit?.();
        }
      }
    } else if (this.mode === 'pace') {
      if (this.facing === 'right') {
        this.x = Math.min(this.paceMax, this.x + move);
        if (this.x >= this.paceMax) {
          this.facing = 'left';
          this.turns += 1;
        }
      } else {
        this.x = Math.max(this.paceMin, this.x - move);
        if (this.x <= this.paceMin) {
          this.facing = 'right';
          this.turns += 1;
        }
      }
      this.rowsSeen.add(this.rowOf(this.anim()));
    }
  }

  private draw(): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const anim = this.anim();
    if (!anim) return;
    const meta = anim.meta;
    const frames = meta.durations.length;
    const t = meta.totalTicks > 0 ? this.animTick % meta.totalTicks : 0;
    let frame = 0;
    for (let i = 0; i < frames; i++) if (meta.frameStarts[i] <= t) frame = i;
    frame = Math.min(frame, Math.max(0, Math.floor(anim.image.width / meta.frameWidth) - 1));
    const row = this.rowOf(anim);
    const scale = this.spriteScale(anim);
    const w = meta.frameWidth * scale;
    const h = meta.frameHeight * scale;
    // 그림자 중심이 땅에 오게 (Shadow 시트에서 잰 프레임별 오프셋)
    const si = (row * frames + frame) * 2;
    const sx = anim.shadow[si] ?? 0;
    const sy = anim.shadow[si + 1] ?? 0;
    let dx = 0;
    // 공격 그림을 다른 모션에서 빌린 포켓몬은 앞으로 내지르기를 얹는다
    if (anim.procedural === 'attack' && this.animName === 'Attack') dx = Math.sin((t / Math.max(1, meta.totalTicks)) * Math.PI) * 10;
    const cx = this.x + dx - sx * scale;
    const cy = GROUND_Y - sy * scale;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(anim.image, frame * meta.frameWidth, row * meta.frameHeight, meta.frameWidth, meta.frameHeight, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h));
  }
}
