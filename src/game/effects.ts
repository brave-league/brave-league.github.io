// 화면에 잠깐 나타나는 것들: 기술 이펙트, 투사체, 떠오르는 글자.
import { weatherNow } from './climate';
import { DATA, VFX_NONE, defaultStatusCharge, isMelee, type VfxRef, type VfxRole, type VfxSheet } from './data';
import type { MoveDef, Weather } from './moveParser';
import type { Pokemon } from './pokemon';

/** 이펙트 하나를 어떻게 그릴지 */
export interface VfxLook {
  /** 이펙트 시트 키. 맞는 시트가 없으면 null 이고, 그때는 role 에 따라 도형으로 그린다. */
  key: string | null;
  sheet: VfxSheet | null;
  /** 시트에 입힐 색 (입히지 않으면 null) */
  tint: string | null;
  scale: number;
  /** 프레임 하나를 보여 주는 틱 수 */
  tpf: number;
  /** 도형으로 그릴 때와 색을 입힐 때 쓰는 색 */
  color: string;
  role: string;
  /** true 면 아무것도 그리지 않는다 (투명) */
  hidden: boolean;
}

export interface VfxInstance {
  look: VfxLook;
  x: number;
  y: number;
  /** 이 포켓몬을 따라다닌다 */
  follow: Pokemon | null;
  tick: number;
  life: number;
  /** 틱마다 위로 올라가는 양 (px). 바닥에서 솟는 낙하형이 쓴다. 보통은 0 */
  rise: number;
  /**
   * 시전 대기 이펙트: 이 포켓몬이 시전 대기 중일 때만 남고,
   * 대기가 끝나 기술 동작을 시작하거나 맞아서 끊기면 바로 사라진다.
   */
  chargeOf: Pokemon | null;
}

export interface Projectile {
  owner: Pokemon;
  move: MoveDef;
  look: VfxLook;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 속도 (px/틱) */
  speed: number;
  traveled: number;
  tick: number;
  /**
   * 연속 공격의 두 번째 발부터는 true. 앞의 발에 맞아 생긴 무적 시간을 무시하고 맞는다.
   * (그러지 않으면 첫 발만 맞고 나머지는 전부 통과해 버린다.)
   */
  ignoreInvuln: boolean;
  /** 이 기술의 몇 번째 타격인지 (0 부터). 맞을 때의 피해 계산에 쓰인다 */
  index: number;
  /** 유도형: 한 틱에 상대 쪽으로 꺾을 수 있는 각도 (라디안). 0 이면 직진. */
  turnRate: number;
}

/** 방사형 기술의 파동: 쓴 자리에서 사방으로 원을 그리며 퍼지고, 그 앞이 닿으면 맞는다. */
export interface Wave {
  owner: Pokemon;
  move: MoveDef;
  look: VfxLook;
  /** 중심 (쓴 순간의 위치. 쓴 포켓몬을 따라가지 않는다) */
  x: number;
  y: number;
  /** 지금 퍼진 반경과, 다 퍼졌을 때의 반경 (px) */
  radius: number;
  maxRadius: number;
  /** 퍼지는 속도 (px/틱) */
  speed: number;
  tick: number;
  /** 쓸 때 굴린 명중 판정. false 면 닿아도 맞지 않는다 */
  accurate: boolean;
  /** 연속 공격의 두 번째부터는 앞의 것에 맞아 생긴 무적 시간을 무시한다 */
  ignoreInvuln: boolean;
  /** 이 기술의 몇 번째 타격인지 (0 부터). 맞을 때의 피해 계산에 쓰인다 */
  index: number;
  /** 상대에게 이미 닿았는지 (한 번만 판정한다) */
  done: boolean;
  /** 근거리 방사형: 투사체가 아니라 근접 타격으로 맞는다 (상대의 기술이 끊기고 밀려난다) */
  melee: boolean;
}

/** 낙하형 기술: 정해진 자리의 동그란 범위에 위에서 떨어지고, 떨어지는 순간 그 안에 있으면 맞는다. */
export interface Drop {
  owner: Pokemon;
  move: MoveDef;
  look: VfxLook;
  /** 떨어질 자리 (범위의 중심) */
  x: number;
  y: number;
  /** 범위의 반경 (px) */
  radius: number;
  /** 떨어질 때까지 남은 틱과, 처음의 틱 수 */
  left: number;
  total: number;
  tick: number;
  /** true 면 위에서 떨어지지 않고, 때가 됐을 때 그 자리 바닥에서 솟아오른다 */
  fromGround: boolean;
  /** 연속 공격의 두 번째부터는 앞의 것에 맞아 생긴 무적 시간을 무시한다 */
  ignoreInvuln: boolean;
  /** 이 기술의 몇 번째 타격인지 (0 부터). 맞을 때의 피해 계산에 쓰인다 */
  index: number;
}

/** 레이저형 기술의 빔. 판정은 발동 순간에 끝났고, 이것은 화면에 잠깐 보여 주는 용도다. */
export interface Beam {
  look: VfxLook;
  /** 쏜 위치 */
  x: number;
  y: number;
  /** 뻗는 방향 (라디안) */
  angle: number;
  length: number;
  tick: number;
  life: number;
}

/**
 * 부채꼴형 기술의 부채꼴. 꼭짓점에서 뻗는 부채꼴 모양 그대로가 판정이고, 정해진 시간 동안 남는다.
 * 그래서 레이저형처럼 "발동 순간 한 번"이 아니라, 남아 있는 동안 안에 있는 상대가 맞는다
 * (보이는 것과 맞는 것이 어긋나지 않는다).
 */
export interface Fan {
  owner: Pokemon;
  move: MoveDef;
  look: VfxLook;
  /** 꼭짓점 (쓴 순간의 위치. 쓴 포켓몬을 따라가지 않는다. 근거리형은 달려든 자리) */
  x: number;
  y: number;
  /** 부채꼴이 뻗는 방향 (라디안) */
  angle: number;
  /** 꼭짓점에서 뻗는 길이 (px)와 한쪽으로 벌어지는 각도 (라디안) */
  range: number;
  halfAngle: number;
  tick: number;
  /** 이 부채꼴이 남아 있는 시간 (틱) */
  life: number;
  /** 쓸 때 굴린 명중 판정. false 면 안에 있어도 맞지 않는다 */
  accurate: boolean;
  /** 연속 공격의 두 번째부터는 앞의 것에 맞아 생긴 무적 시간을 무시한다 */
  ignoreInvuln: boolean;
  /** 이 기술의 몇 번째 타격인지 (0 부터). 맞을 때의 피해 계산에 쓰인다 */
  index: number;
  /** 상대에게 이미 닿았는지 (한 번만 판정한다) */
  done: boolean;
  /** 근거리 부채꼴형: 투사체가 아니라 근접 타격으로 맞는다 (상대의 기술이 끊기고 밀려난다) */
  melee: boolean;
}

/**
 * (x, y) 가 이 부채꼴 안에 있는지. 부채꼴은 꼭짓점에서 뻗는 길이와 벌어진 각도로 정해지고,
 * 상대의 몸 크기(hitRadius)만큼은 어느 쪽으로든 봐준다 (꼭짓점에 붙어 있어도 맞고,
 * 부채꼴 끝에 걸쳐 있어도 맞는다).
 */
export function insideFan(fan: Fan, x: number, y: number, hitRadius: number): boolean {
  const dx = x - fan.x;
  const dy = y - fan.y;
  // 꼭짓점에서의 거리: 화면에 그리는 부채꼴도 꼭짓점에서 range 만큼 뻗는 부챗살이라,
  // 보이는 부채꼴 밖은 맞지 않는다 (몸 크기만큼은 봐준다).
  if (Math.hypot(dx, dy) > fan.range + hitRadius) return false;
  const cos = Math.cos(fan.angle);
  const sin = Math.sin(fan.angle);
  // 꼭짓점에서 뻗는 방향으로 얼마나 나아갔는지(along)와 옆으로 얼마나 벗어났는지(lateral)
  const along = dx * cos + dy * sin;
  if (along < -hitRadius) return false;
  // 옆으로 벌어지는 폭은 꼭짓점에서 0 이고 멀수록 넓어진다 (몸 크기만큼은 항상 봐준다).
  const lateral = Math.abs(-dx * sin + dy * cos);
  return lateral <= Math.tan(fan.halfAngle) * Math.max(0, along) + hitRadius;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  age: number;
  color: string;
  size: number;
  /**
   * true 면 카메라를 따라가지 않고 화면에 붙어 있는 글자다 (화면 위쪽 가운데에 뜨는 날씨·필드 알림).
   * 확대해서 보는 동안에도 늘 같은 자리에 보여야 해서, x·y 도 월드가 아니라 화면 좌표로 넣는다.
   */
  screen?: boolean;
}

export const FLOATER_TICKS = 50;
/** 이펙트의 기본 확대 배율. 포켓몬 스프라이트와 같다 (config 의 SPRITE_SCALE). */
export const DEFAULT_VFX_SCALE = 3;
/** 이펙트의 기본 속도: 프레임 하나를 보여 주는 틱 수 */
export const DEFAULT_VFX_TPF = 2;
/** 시트 없이 도형으로 그리는 이펙트의 길이 (틱) */
const SHAPE_LIFE = 20;

/** 상태이상별 표시 이름과 색 */
export const AILMENT_INFO: Record<string, { ko: string; color: string }> = {
  brn: { ko: '화상', color: '#ff7a3c' },
  psn: { ko: '독', color: '#b565e0' },
  tox: { ko: '맹독', color: '#9141cb' },
  par: { ko: '마비', color: '#f5c518' },
  slp: { ko: '잠듦', color: '#9fb3dc' },
  frz: { ko: '얼음', color: '#5fd6f5' },
  confusion: { ko: '혼란', color: '#ef70c0' },
};

/** 속박(이동 불가) 표시 색 */
export const BIND_COLOR = '#e0b565';
/** 방어 태세 표시 색 */
export const GUARD_COLOR = '#8fe3d0';

function toLook(ref: VfxRef | undefined, role: string, color: string): VfxLook {
  const options = typeof ref === 'string' ? { s: ref } : ref;
  const sheet = options ? (DATA.vfx.sheets[options.s] ?? null) : null;
  return {
    key: sheet && options ? options.s : null,
    sheet,
    tint: sheet && options?.tint ? color : null,
    scale: options?.scale ?? DEFAULT_VFX_SCALE,
    tpf: options?.tpf ?? DEFAULT_VFX_TPF,
    color,
    role,
    // '없음' 으로 지정한 칸
    hidden: options?.s === VFX_NONE,
  };
}

/**
 * 이 기술·역할의 이펙트가 기본으로는 없는(투명한) 것인지. 이 기술에 따로 지정했을 때만 나온다.
 * - 시전 대기: 모든 기술
 * - 근거리 공격기의 '쓰는 순간 (자신에게)'
 * (타입 기본이나 공통 이펙트를 그대로 물려받으면 모든 기술에 고리가 생긴다.)
 */
export function hiddenByDefault(move: MoveDef, role: VfxRole): boolean {
  // 변화기는 시전 대기가 기본으로 있어서 공통 기본 이펙트(common.charge)가 나온다.
  if (role === 'charge') return move.category !== 'Status';
  return role === 'cast' && isMelee(move);
}

/** 기술의 이펙트: 기술 전용 → 타입 기본 → 공통 순으로 찾는다. */
export function moveLook(move: MoveDef, role: VfxRole): VfxLook {
  const map = DATA.vfx.map;
  const color = DATA.types[move.type]?.color ?? '#ffffff';
  const own = map.moves[move.id]?.[role];
  if (!own && hiddenByDefault(move, role)) return { ...toLook(undefined, role, color), hidden: true };
  return toLook(own ?? map.types[move.type]?.[role] ?? map.common[role], role, color);
}

/** 기술과 무관한 공통 이펙트 (상태이상, 회복 등) */
export function commonLook(name: string, color: string): VfxLook {
  return toLook(DATA.vfx.map.common[name], name, color);
}

export function vfxLife(look: VfxLook): number {
  return look.sheet ? look.sheet.frames * look.tpf : SHAPE_LIFE;
}

/**
 * 시전 대기 시간 (틱). 이 시간 동안 제자리에서 기를 모은 뒤에야 돌진·발사 같은 기술 동작을 시작한다.
 * - 기술별로 따로 정한 값이 있으면 그것.
 * - 변화기는 기본으로 data.ts 의 defaultStatusCharge (이펙트를 없음으로 해도 시간은 그대로다).
 * - 공격기는 시전 대기 이펙트를 지정했을 때만 있고, 길이는 그 이펙트가 한 번 재생되는 길이다.
 */
export function chargeTicksOf(move: MoveDef, weather: Weather | null = weatherNow()): number {
  const own = DATA.tuning[move.id]?.charge;
  // 방어류는 보고 바로 써야 하므로 시전 대기가 없다.
  if (move.guard) return own ?? 0;
  if (move.category === 'Status') return own ?? defaultStatusCharge(move);
  // 솔라빔처럼 특정 날씨에서는 모으지 않는 기술: 그 날씨에서는 시전 대기도 건너뛴다.
  if (move.env.noChargeIn !== undefined && move.env.noChargeIn === weather) return 0;
  const look = moveLook(move, 'charge');
  if (look.hidden) return 0;
  return own ?? vfxLife(look);
}
