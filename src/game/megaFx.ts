/**
 * 메가진화 연출(빛이 감기며 집광 → 흰 구체 → 무지개 마크 → 금빛 섬광 → 진화 후 공개)의 시간표.
 *
 * 자료/ui/mega_evolution 의 animation.json·mega-evolution.mjs(화면 좌표 샘플러)와 AI_GUIDE.md 를
 * 이 게임에 맞춰 옮긴 것이다 — 게임의 로직은 60Hz 틱으로 돌므로 시간을 전부 틱으로 세고, 좌표는 화면
 * 픽셀이 아니라 **월드 좌표**로 다룬다(카메라가 확대해 비추기 때문).
 *
 * 여기에는 그리기 코드가 없다. 매 틱 megaFrame·megaPokemonVisible 로 시트 칸과 몸의 가시성을 읽어
 * 그린다(render/renderer.ts). 모습을 갈아 끼우는 시점(1680ms)도 여기 있다 — Game 이 그 틱을 넘을 때
 * 한 번 부른다(프레임이 건너뛰어도 확정되도록 프레임 번호가 아니라 시간으로 본다).
 */
import { MEGA_SHEET } from '../assets/megaFx';
import { visibleBoxOf, type SpriteSet } from '../assets/spriteSet';
import { SPRITE_SCALE, TICK_MS } from '../config';

/**
 * 원본 시간표 (ms). 160×160 칸 36개(6열×6행)를 80ms 씩 한 번만 재생한다.
 * 0~560 빛이 위로 감김 · 560~800 흰 구체 · 800~1040 무지개 마크 팝업 · 1040~1440 유지 ·
 * 1440~1680 마크 소멸 · 1680 금빛 섬광 · 1840 메가 공개 · 2720 효과 소멸 · 2880 제거.
 */
const FRAME_MS = 80;
const TOTAL_MS = 2880;
/** 여기서부터 1840ms 까지 몸을 감춘다 (구체·마크·섬광이 몸을 덮는다). 그 사이 1680ms 에 모습이 바뀐다. */
const HIDE_MS = 800;
const SWAP_MS = 1680;
const REVEAL_MS = 1840;

/** 연출 한 번의 길이 (틱). 이만큼 지나면 Game 이 연출을 지운다. */
export const MEGA_FX_TICKS = Math.round(TOTAL_MS / TICK_MS); // 173
/** 숨겨진 채로 메가진화한 모습으로 갈아 끼우는 시점 (틱) — 1680ms */
export const MEGA_SWAP_TICKS = Math.round(SWAP_MS / TICK_MS); // 101

/** 구체 내부를 기준으로 한 여유 있는 직경 (가이드의 sizingCoreDiameter) */
const CORE_DIAMETER = 56;
/** 합집합 사각형에 얹는 여유값 (가이드의 1.15) */
const SAFETY_FACTOR = 1.15;
/** 아주 작은 포켓몬에서도 연출이 사라지지 않게 하는 최소 배율 (가이드의 min 0.5) */
const MIN_SCALE = 0.5;

/**
 * 연출의 진행 상태 (Game 이 한 쪽에만 건다).
 * 자리와 크기는 연출이 시작될 때 정하고 끝까지 그대로 쓴다 — 도중에 모습이 바뀌어도(1680ms) 이펙트가
 * 튀며 커지지 않게 하려는 것이다 (가이드: "시작 시 크기를 고정하고 이동/카메라에는 중심만 따라갑니다").
 */
export interface MegaFxState {
  /** 진화하는 쪽 */
  side: 0 | 1;
  /** 연출이 시작된 뒤 지난 틱 */
  tick: number;
  /** 모습을 메가진화한 것으로 갈아 끼웠는지 (1680ms 를 넘을 때 정확히 한 번) */
  committed: boolean;
  /** 이펙트의 중심 (월드 좌표) */
  x: number;
  y: number;
  /** 이펙트 한 변의 길이 (월드 px). 시트 한 칸이 이 정사각형에 맞춰 그려진다 */
  size: number;
}

/** 이펙트를 놓을 자리와 크기 */
export interface MegaPlacement {
  x: number;
  y: number;
  size: number;
}

/** 지금 그릴 시트 칸 (0~35). 연출이 끝났으면 −1 */
export function megaFrame(tick: number): number {
  const ms = Math.max(0, tick) * TICK_MS;
  if (ms >= TOTAL_MS) return -1;
  return Math.min(MEGA_SHEET.frames - 1, Math.floor(ms / FRAME_MS));
}

/**
 * 이 틱에 포켓몬의 몸이 보이는지. 800~1840ms 동안은 연출이 몸을 덮고 있고(그 사이 1680ms 에 모습이
 * 바뀐다), 그 뒤로는 메가진화한 모습으로 나온다. 감춘 동안에는 그림자도 같이 감춘다.
 */
export function megaPokemonVisible(tick: number): boolean {
  const ms = Math.max(0, tick) * TICK_MS;
  return ms < HIDE_MS || ms >= REVEAL_MS;
}

/**
 * 한 모습이 화면에 차지하는 사각형 — **실제로 그려지는 부분**(alpha > 16)만 잰 값이다.
 * 투명 여백까지 넣은 프레임 크기를 쓰면 연출이 실제 몸보다 훨씬 커지므로 쓰지 않는다 (자료의 안내).
 */
export interface MegaBox {
  width: number;
  height: number;
  /** 모습의 중심(그리는 쪽이 프레임 중심을 맞추는 자리) 대비 사각형 중심의 오프셋 (월드 px) */
  cx: number;
  cy: number;
}

/** 그 모습이 서 있을 때(Idle 첫 칸) 실제로 차지하는 사각형 (월드 px) */
export function megaBoxOf(sprites: SpriteSet): MegaBox {
  const box = visibleBoxOf(sprites.anims.Idle);
  // 칸 크기가 커진 새 메가 그래픽은 meta.scale 로 예전과 같은 세계 크기로 잰다.
  const scale = SPRITE_SCALE * sprites.anims.Idle.meta.scale;
  return {
    width: box.width * scale,
    height: box.height * scale,
    cx: box.cx * scale,
    cy: box.cy * scale,
  };
}

/**
 * 이펙트의 중심과 크기. 진화 전/후 모습을 **같은 자리**(그리는 쪽과 같이 모습의 중심이 x, y)에 놓고
 * 두 사각형을 합친 외접 사각형으로 잡는다 — 큰 메가 모습이 나와도 이펙트가 도중에 커지지 않는다.
 * 한 변의 길이는 그 대각선으로 정해서, 납작하거나 큰 포켓몬도 모서리까지 감싼다(시트 칸 160 × 배율).
 * 아주 작은 포켓몬은 최소 배율을 지킨다.
 */
export function megaPlacement(before: MegaBox, after: MegaBox, x: number, y: number): MegaPlacement {
  const left = Math.min(before.cx - before.width / 2, after.cx - after.width / 2);
  const right = Math.max(before.cx + before.width / 2, after.cx + after.width / 2);
  const top = Math.min(before.cy - before.height / 2, after.cy - after.height / 2);
  const bottom = Math.max(before.cy + before.height / 2, after.cy + after.height / 2);
  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
  const scale = Math.max(MIN_SCALE, (SAFETY_FACTOR * Math.hypot(width, height)) / CORE_DIAMETER);
  return { x: x + (left + right) / 2, y: y + (top + bottom) / 2, size: MEGA_SHEET.cell * scale };
}
