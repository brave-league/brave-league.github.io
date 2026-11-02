// 기술·타입·이펙트 데이터. scripts/copy-assets.mjs 가 자료/data 에서 내보낸 JSON 을 읽는다.
import { ASSET_BASE, type RosterEntry } from '../assets/roster';
import { parseMove, type MoveData, type MoveDef, type Weather } from './moveParser';
import { weatherNow } from './climate';
import { applyDurations } from './durations';
import { applyDamage } from './damage';
import { applyAilmentFx } from './ailmentFx';
import { loadExpData } from './exp';
import { STATS } from './stats';
import { FENCE_ITEM_INFO } from '../app/facilityItems';

export interface TypeInfo {
  ko: string;
  color: string;
}

/** 특성: 한글 이름과 설명 (효과는 아직 구현하지 않았다) */
export interface AbilityInfo {
  ko: string;
  koDesc: string;
}

export interface ItemInfo {
  ko: string;
  koDesc: string;
  /** held = 일반 도구, berry = 나무열매, megaStone = 메가스톤, egg = 포켓몬 알 */
  kind: 'held' | 'berry' | 'megaStone' | 'egg' | 'consumable' | 'tm' | 'facility';
  /** 포켓몬 챔피언스에서 쓸 수 있는 도구인지 */
  champions: boolean;
  /**
   * 메가스톤일 때, 메가진화한 모습의 roster 키 (예: 리자몽X 는 "0006-0001").
   * 이 게임에 그 모습(스프라이트)이 없으면 null 이고, 고를 수 없다.
   */
  mega?: string | null;
}

/** 여러 프레임을 한 장에 모은 이펙트 시트 */
export interface VfxSheet {
  file: string;
  w: number;
  h: number;
  frames: number;
  cols: number;
}

/**
 * charge = 시전 대기(기술을 시작해서 발동할 때까지 자신에게 반복 재생),
 * cast = 쓰는 순간 자신에게, projectile = 날아가는 것, impact = 맞았을 때,
 * buff / debuff = 변화기의 효과,
 * install = 변화기의 설치형 (설치기가 깔려 있는 동안 깔린 진영의 맵 끝에 늘어선다)
 */
export type VfxRole = 'charge' | 'projectile' | 'impact' | 'cast' | 'buff' | 'debuff' | 'install';
/** 이펙트 번호 자리에 쓰면 '없음 (투명)'. 타입 기본 이펙트가 있는 칸을 비울 때 쓴다. */
export const VFX_NONE = 'none';
/** "이펙트번호/시퀀스번호" 또는 옵션이 붙은 형태. 번호 대신 VFX_NONE 이면 아무것도 나오지 않는다. */
export type VfxRef =
  | string
  | { s: string; tint?: boolean; scale?: number; tpf?: number };

interface VfxMap {
  types: Record<string, Partial<Record<VfxRole, VfxRef>>>;
  moves: Record<string, Partial<Record<VfxRole, VfxRef>>>;
  /** 역할 이름 또는 상태이상 이름 -> 이펙트 */
  common: Record<string, VfxRef>;
}

/** melee = 달려들어 때린다, ranged = 투사체를 쏜다 */
export type MoveRange = 'melee' | 'ranged';

/**
 * 원거리 공격의 세부 유형.
 * projectile = 직선으로 날아가는 투사체 (기본), laser = 발동 순간 직선 빔이 바로 닿는다,
 * homing = 날아가면서 상대 쪽으로 방향을 튼다, radial = 몸에서 사방으로 원을 그리며 퍼져 나간다,
 * drop = 상대가 있는 자리의 동그란 범위에 위에서 떨어진다 (바닥에서 솟게 할 수도 있다),
 * bind = 투사체형처럼 날아가고, 맞은 상대는 한동안 이동하지 못한다,
 * fan = 쓴 자리를 꼭짓점으로 하는 부채꼴이 잠깐 남는다 (그 안에 있으면 맞는다)
 */
export type RangedStyle = 'projectile' | 'laser' | 'homing' | 'radial' | 'drop' | 'bind' | 'fan';
/**
 * 근거리 공격의 세부 유형.
 * approach = 달려들어 때린다 (기본), teleport = 발동 순간 상대 앞에 나타나 때린다,
 * uturn = 달려들어 때린 뒤 기술을 시작한 자리로 돌아간다,
 * radial = 달려들지 않고 제자리에서 몸 주변으로 짧게 퍼져 나간다,
 * bind = 접근형처럼 달려들어 때리고, 맞은 상대는 한동안 이동하지 못한다,
 * fan = 달려들어 부채꼴을 날린다 (원거리 부채꼴형보다 짧고 넓다),
 * vanish = 몸을 감춘 채(그동안 무적) 발동하는 순간 상대 앞에 나타나 때린다
 */
export type MeleeStyle = 'approach' | 'teleport' | 'uturn' | 'radial' | 'bind' | 'fan' | 'vanish';
export type MoveStyle = RangedStyle | MeleeStyle;

export const RANGED_STYLES: readonly RangedStyle[] = [
  'projectile',
  'laser',
  'homing',
  'radial',
  'drop',
  'bind',
  'fan',
];
export const MELEE_STYLES: readonly MeleeStyle[] = [
  'approach',
  'teleport',
  'uturn',
  'radial',
  'bind',
  'fan',
  'vanish',
];

/** 낙하형이 나오는 방향: sky = 위에서 떨어진다 (기본), ground = 바닥에서 솟아오른다 */
export type DropFrom = 'sky' | 'ground';

/** 기술별로 따로 정한 수치. 없는 항목은 기본값을 쓴다. */
export interface MoveTuning {
  /**
   * 시전 대기 시간 (틱). 시전 대기 이펙트가 지정된 기술만 해당하고,
   * 없으면 그 이펙트가 한 번 재생되는 길이다.
   */
  charge?: number;
  /** 기준 스피드일 때 시전 대기가 끝나고(없으면 기술 시작부터) 발동까지의 틱 */
  windup?: number;
  /** 기준 스피드일 때 (마지막) 발동부터 모션이 끝날 때까지의 틱 */
  recover?: number;
  /** 투사체 속도 (px/틱) */
  projectileSpeed?: number;
  /** 근거리 기술이 선딜 동안 달려드는 속도 (px/틱) */
  dashSpeed?: number;
  /** 유도형 투사체가 1초에 꺾을 수 있는 각도 (도) */
  turnRate?: number;
  /**
   * 부채꼴형이 벌어지는 한쪽 각도 (도). 부채꼴은 이 각도의 좌우 두 배로 벌어지므로,
   * 30 이면 전체 60도짜리 부채꼴이 된다.
   */
  angle?: number;
  /** 방사형이 퍼져 나가는 최대 반경, 낙하형이 떨어지는 범위의 반경 (px) */
  radius?: number;
  /** 속박형·구속기에 맞은 상대가 이동하지 못하는 시간 (틱) */
  bind?: number;
  /** 이 기술을 쓴 뒤 다시 쓸 수 있을 때까지의 시간 (틱). 없으면 PP 에 따른 기본값 */
  cooldown?: number;
  /** 방어류 기술이 막아 주는 시간 (틱) */
  guard?: number;
}

/** scripts/move-settings.json 의 내용 */
interface MoveSettings extends VfxMap {
  ranges?: Record<string, MoveRange>;
  styles?: Record<string, MoveStyle>;
  tuning?: Record<string, MoveTuning>;
  dropFrom?: Record<string, DropFrom>;
}

export const STRUGGLE_ID = 'struggle';
/** 메가스톤 설명 끝에 붙이는 안내 (2026-10-26) */
export const MEGA_FRIENDSHIP_NOTE = '친밀도 200이상인 포켓몬만 사용할 수 있습니다.';

export const DATA = {
  moves: {} as Record<string, MoveDef>,
  learnsets: {} as Record<string, string[]>,
  /** 레벨업 기술표: dataId -> [[레벨, 기술ID], ...] (레벨순, scripts/fetch-levelup.mjs). 0 은 진화할 때 배우는 기술 */
  levelup: {} as Record<string, Array<[number, string]>>,
  types: {} as Record<string, TypeInfo>,
  typeOrder: [] as string[],
  typechart: {} as Record<string, Record<string, number>>,
  abilities: {} as Record<string, AbilityInfo>,
  /** 지닐 수 있는 도구 (효과는 items.ts) */
  items: {} as Record<string, ItemInfo>,
  /** 몸무게 (kg). data/pokemon.json 의 키(dataId) -> kg. 무게 기술과 무게 특성이 쓴다 */
  weights: {} as Record<string, number>,
  vfx: {
    sheets: {} as Record<string, VfxSheet>,
    map: { types: {}, moves: {}, common: {} } as VfxMap,
  },
  /** 기술별로 따로 정한 사거리. 없는 기술은 분류에 따른 기본값을 쓴다. */
  ranges: {} as Record<string, MoveRange>,
  /** 기술별로 따로 정한 세부 유형. 없는 기술은 투사체형 / 접근형이다. */
  styles: {} as Record<string, MoveStyle>,
  /** 기술별로 따로 정한 발동 시간·투사체 속도·돌진 속도 */
  tuning: {} as Record<string, MoveTuning>,
  /** 낙하형이 바닥에서 솟는 기술 (적혀 있지 않으면 위에서 떨어진다) */
  dropFrom: {} as Record<string, DropFrom>,
};

async function fetchJson<T>(file: string): Promise<T> {
  const response = await fetch(`${ASSET_BASE}data/${file}`);
  if (!response.ok) throw new Error(`${file} 로드 실패 (npm run assets 를 먼저 실행하세요)`);
  return response.json();
}

export async function loadGameData(): Promise<void> {
  const [moves, learnsets, types, typechart, abilities, items, vfx, weights, durations, levelup, megaForms] =
    await Promise.all([
      fetchJson<Record<string, MoveData>>('moves.json'),
      fetchJson<Record<string, string[]>>('learnsets.json'),
      fetchJson<{ types: Record<string, TypeInfo>; order: string[] }>('types.json'),
      fetchJson<Record<string, Record<string, number>>>('typechart.json'),
      fetchJson<Record<string, AbilityInfo>>('abilities.json'),
      fetchJson<Record<string, ItemInfo>>('items.json'),
      fetchJson<{ sheets: Record<string, VfxSheet>; settings: MoveSettings }>('vfx.json'),
      // 몸무게는 나중에 덧붙인 자료라, 아직 만들지 않았으면 없는 채로 돈다 (무게 기술만 50kg 로 본다).
      fetchJson<Record<string, number>>('pokemon_weights.json').catch(() => ({})),
      // 개발자 모드 '지속시간' 탭에서 바꾼 값 (지속시간·피해량) 과 '상태연출' 탭에서 바꾼 값.
      // 아직 저장한 적이 없으면 기본값(STATS / ailmentFx 의 fallback)을 쓴다.
      fetchJson<{ durations?: unknown; damage?: unknown; ailmentFx?: unknown }>('durations.json').catch(
        (): { durations?: unknown; damage?: unknown; ailmentFx?: unknown } => ({}),
      ),
      // 레벨업 기술표 (npm run fetch-levelup → npm run assets). 없으면 첫 파트너는 기본 기술을 쓴다.
      fetchJson<Record<string, Array<[number, string]>>>('levelup.json').catch(() => ({})),
      // 메가스톤 → 메가진화한 모습 (배틀이 쓰는 자료). items.json 에 mega 가 빠져 있어도 여기서 채운다.
      fetchJson<Record<string, { form?: { key?: string } }>>('mega.json').catch((): Record<string, { form?: { key?: string } }> => ({})),
    ]);
  for (const [id, move] of Object.entries(moves)) DATA.moves[id] = parseMove(id, move);
  DATA.learnsets = learnsets;
  DATA.levelup = levelup;
  DATA.types = types.types;
  DATA.typeOrder = types.order;
  DATA.typechart = typechart;
  DATA.abilities = abilities;
  DATA.items = items;
  // 2026-10-26: items.json 을 손으로 바꾼 판에 mega 가 빠져 모든 메가스톤 설명이 '메가진화 모습이 없다'로 나오던 문제.
  // 배틀이 실제로 쓰는 mega.json 을 기준으로 빈 칸을 채운다 (있는 값은 그대로).
  for (const [id, item] of Object.entries(DATA.items)) {
    if (item.kind !== 'megaStone' || item.mega) continue;
    item.mega = megaForms[id]?.form?.key ?? null;
  }
  // 메가스톤은 지닐 수는 있어도 친밀도 200 이상이어야 메가진화한다 (2026-10-26, 판정은 main.ts megaOf)
  for (const item of Object.values(DATA.items)) {
    if (item.kind !== 'megaStone' || (item.koDesc ?? '').includes(MEGA_FRIENDSHIP_NOTE)) continue;
    item.koDesc = `${(item.koDesc ?? '').trim()} ${MEGA_FRIENDSHIP_NOTE}`.trim();
  }
  // 탐험에서 얻는 알. 상점·도구 데이터에는 없고 가방의 '알' 분류에서만 쓴다.
  DATA.items.egg = {
    ko: '포켓몬 알',
    koDesc: '알 부화장 둥지에 올리면 부화한다.',
    kind: 'egg',
    champions: false,
  };
  // 목장 시설 (2026-10-26): 상점 > 시설의 울타리. 가방 '시설' 탭에 들어가고 건축 모드에서 설치한다
  for (const [id, info] of Object.entries(FENCE_ITEM_INFO)) {
    DATA.items[id] = { ko: info.ko, koDesc: info.koDesc, kind: 'facility', champions: false };
  }
  DATA.weights = weights;
  const { types: typeVfx, moves: moveVfx, common, ranges, styles, tuning, dropFrom } = vfx.settings;
  DATA.vfx = { sheets: vfx.sheets, map: { types: typeVfx, moves: moveVfx, common } };
  DATA.ranges = ranges ?? {};
  DATA.styles = styles ?? {};
  DATA.tuning = tuning ?? {};
  DATA.dropFrom = dropFrom ?? {};
  // 저장된 지속시간은 STATS 의 해당 칸을 덮어쓴다. 기술·특성 설명도 STATS 를 그때그때 읽으므로
  // 선택 화면을 만들기 전에(이 함수 안에서) 적용해야 설명의 초도 바뀐 값으로 나온다.
  applyDurations(durations.durations);
  applyDamage(durations.damage);
  applyAilmentFx(durations.ailmentFx);
  // 경험치표도 같은 시점에 읽는다 (첫 파트너·개발 홈 개체를 만들기 전).
  await loadExpData();
}

/**
 * 이 기술의 기본 발동 시간 (기준 스피드일 때의 틱).
 * 변화기는 시전 대기(effects.ts 의 chargeTicksOf)가 길고 발동은 거의 바로다.
 * 공격기 중 원작에서 한 턴 모으는 기술은 길다.
 */
export function defaultWindup(move: MoveDef, weather: Weather | null = weatherNow()): number {
  if (move.guard) return STATS.guardWindup;
  if (move.category === 'Status') return STATS.statusWindup;
  // 솔라빔처럼 특정 날씨에서는 모으지 않고 바로 나가는 기술이 있다.
  const skip = move.env.noChargeIn !== undefined && move.env.noChargeIn === weather;
  return Math.round(STATS.attackWindup * (move.chargeTurn && !skip ? STATS.chargeWindupScale : 1));
}

/** 기준 스피드일 때 기술 시작부터 발동까지의 틱. 실제 값은 쓰는 포켓몬의 스피드에 따라 달라진다. */
export function moveWindup(move: MoveDef, weather: Weather | null = weatherNow()): number {
  return DATA.tuning[move.id]?.windup ?? defaultWindup(move, weather);
}

/** 이 기술이 한 번에 올리는 자신의 랭크 합계 (내려가는 랭크는 세지 않는다) */
export function selfBoostRanks(move: MoveDef): number {
  return move.stages.reduce(
    (sum, stage) => sum + (stage.target === 'self' && stage.amount > 0 ? stage.amount : 0),
    0,
  );
}

/**
 * 변화기의 기본 시전 대기 시간 (틱).
 * 한 번에 2랭크 이상 올리는 기술(칼춤·껍질깨기 등)과 회복기(HP회복 등)는 성공하면 판을 뒤집으므로,
 * 상대가 끊을 틈을 더 주려고 더 길게 잡는다 (effects.ts 의 chargeTicksOf).
 */
export function defaultStatusCharge(move: MoveDef): number {
  // 회복기는 따로 정한 값 (2026-10-30, 기본은 큰 변화기와 같다)
  if (move.heal > 0) return STATS.healCharge;
  const base = selfBoostRanks(move) >= STATS.bigBoostRanks ? STATS.statusChargeBig : STATS.statusCharge;
  // 지오컨트롤처럼 원작에서 한 턴 모으는 변화기는 더 길다 (파워풀허브가 있으면 pokemon.ts 의 chargeTicks 가 줄인다).
  return move.chargeTurn ? Math.round(base * STATS.statusChargeTurnScale) : base;
}

/** 이 기술의 기본 후딜 (기준 스피드일 때의 틱). 원작에서 쓴 다음 턴에 못 움직이는 기술은 길다. */
export function defaultRecover(move: MoveDef): number {
  return Math.round(STATS.attackRecover * (move.recharge ? STATS.rechargeRecoverScale : 1));
}

/** 기준 스피드일 때 발동부터 모션이 끝날 때까지의 틱. 실제 값은 쓰는 포켓몬의 스피드에 따라 달라진다. */
export function moveRecover(move: MoveDef): number {
  return DATA.tuning[move.id]?.recover ?? defaultRecover(move);
}

/** 구속기가 상대를 묶어 두는 시간 (틱). 속박형과 같은 칸(tuning.bind)으로 바꾼다 */
export function moveTrapTicks(move: MoveDef): number {
  return DATA.tuning[move.id]?.bind ?? STATS.trapTicks;
}

/** 방어류 기술이 막아 주는 시간 (틱) */
export function moveGuardTicks(move: MoveDef): number {
  return DATA.tuning[move.id]?.guard ?? STATS.guardTicks;
}

/** 투사체 속도 (px/틱) */
export function moveProjectileSpeed(move: MoveDef): number {
  return DATA.tuning[move.id]?.projectileSpeed ?? STATS.projectileSpeed;
}

/** 근거리 기술이 선딜 동안 달려드는 속도 (px/틱) */
export function moveDashSpeed(move: MoveDef): number {
  return DATA.tuning[move.id]?.dashSpeed ?? STATS.meleeDashSpeed;
}

/** 유도형 투사체가 1초에 꺾을 수 있는 각도 (도) */
export function moveTurnRate(move: MoveDef): number {
  return DATA.tuning[move.id]?.turnRate ?? STATS.homingTurnRate;
}

/**
 * 범위형 기술의 반경 (px): 방사형이 퍼져 나가는 최대 반경(근거리 방사형은 기본값이 더 짧다),
 * 낙하형이 떨어지는 범위의 반경, 부채꼴형이 꼭짓점에서 뻗는 길이.
 */
export function moveRadius(move: MoveDef): number {
  const own = DATA.tuning[move.id]?.radius;
  if (own !== undefined) return own;
  if (isMelee(move)) {
    return meleeStyle(move) === 'fan' ? STATS.meleeFanRange : STATS.meleeRadialRange;
  }
  const style = rangedStyle(move);
  if (style === 'drop') return STATS.dropRadius;
  return style === 'fan' ? STATS.fanRange : STATS.radialRange;
}

/**
 * 부채꼴형이 벌어지는 한쪽 각도 (라디안). 근거리 부채꼴형은 더 넓다.
 * (판정과 그래픽이 같은 값을 쓰므로, 보이는 것과 맞는 것이 어긋나지 않는다.)
 */
export function moveFanAngle(move: MoveDef): number {
  const own = DATA.tuning[move.id]?.angle;
  if (own !== undefined) return (own * Math.PI) / 180;
  return ((isMelee(move) ? STATS.meleeFanHalfAngle : STATS.fanHalfAngle) * Math.PI) / 180;
}

/**
 * 접촉 여부에 따른 기본 사거리: 접촉기 = 근거리, 비접촉기 = 원거리.
 * (피해 계산에 쓰는 능력치는 사거리와 상관없이 분류를 따른다: 물리 = 공격, 특수 = 특수공격.)
 */
export function defaultRange(move: MoveDef): MoveRange {
  return move.contact === 'contact' ? 'melee' : 'ranged';
}

/** 공격기의 사거리. 따로 정한 값이 있으면 그것을 쓴다. */
export function moveRange(move: MoveDef): MoveRange {
  return DATA.ranges[move.id] ?? defaultRange(move);
}

/** 달려들어 때리는 공격기인지 (변화기는 해당 없음) */
export function isMelee(move: MoveDef): boolean {
  return move.category !== 'Status' && moveRange(move) === 'melee';
}

/** 투사체를 쏘는 공격기인지 (변화기는 해당 없음) */
export function isRangedAttack(move: MoveDef): boolean {
  return move.category !== 'Status' && moveRange(move) === 'ranged';
}

/** 원거리 공격기의 세부 유형. 따로 정하지 않았거나 근거리용 값이 남아 있으면 투사체형. */
export function rangedStyle(move: MoveDef): RangedStyle {
  const style = DATA.styles[move.id] as RangedStyle;
  return RANGED_STYLES.includes(style) ? style : 'projectile';
}

/** 근거리 공격기의 세부 유형. 따로 정하지 않았거나 원거리용 값이 남아 있으면 접근형. */
export function meleeStyle(move: MoveDef): MeleeStyle {
  const style = DATA.styles[move.id] as MeleeStyle;
  return MELEE_STYLES.includes(style) ? style : 'approach';
}

/** 공격기의 지금 세부 유형 (사거리에 따라 근거리용 또는 원거리용) */
export function moveStyle(move: MoveDef): MoveStyle {
  return isMelee(move) ? meleeStyle(move) : rangedStyle(move);
}

/** 낙하형이 나오는 방향. 따로 정하지 않았으면 위에서 떨어진다. */
export function moveDropFrom(move: MoveDef): DropFrom {
  return DATA.dropFrom[move.id] ?? 'sky';
}

/** 속박형에 맞은 상대가 이동하지 못하는 시간 (틱) */
export function moveBindTicks(move: MoveDef): number {
  return DATA.tuning[move.id]?.bind ?? STATS.bindTicks;
}

/** 타입 상성 배율. 방어 쪽 타입이 둘이면 곱한다. */
export function typeMultiplier(moveType: string, defenderTypes: readonly string[]): number {
  const row = DATA.typechart[moveType];
  if (!row) return 1;
  return defenderTypes.reduce((mult, type) => mult * (row[type] ?? 1), 1);
}

/** 발버둥은 타입 상성과 자속 보정을 받지 않는다. */
export function effectiveness(move: MoveDef, defenderTypes: readonly string[]): number {
  return move.id === STRUGGLE_ID ? 1 : typeMultiplier(move.type, defenderTypes);
}

/** 지금 이 포켓몬이 썼을 때의 위력 */
export function movePower(
  move: MoveDef,
  user: {
    hp: number;
    maxHp: number;
    stat(key: 'spe'): number;
    /** 친밀도 (은혜갚기·화풀이) */
    friendship?: number;
    /** 비축하기 횟수 (토해내기) */
    stockpile?: number;
    /** 지금까지 맞은 횟수 (분노의주먹) */
    timesHit?: number;
  },
  target: { hp: number; maxHp: number; stat(key: 'spe'): number },
): number {
  // 남은 HP 가 적을수록 세진다 (기사회생·바둥바둥). 원작의 위력표를 그대로 옮겼다.
  if (move.powerKind === 'lowHp') {
    const ratio = user.hp / user.maxHp;
    if (ratio >= 0.6875) return 20;
    if (ratio >= 0.3542) return 40;
    if (ratio >= 0.2083) return 80;
    if (ratio >= 0.1042) return 100;
    if (ratio >= 0.0417) return 150;
    return 200;
  }
  // 내가 상대보다 빠를수록 세진다 (일렉트릭볼).
  if (move.powerKind === 'speedRatio') {
    const ratio = user.stat('spe') / Math.max(1, target.stat('spe'));
    return ratio >= 4 ? 150 : ratio >= 3 ? 120 : ratio >= 2 ? 80 : ratio > 1 ? 60 : 40;
  }
  // 내가 상대보다 느릴수록 세진다 (자이로볼): 25 × 상대 스피드 / 내 스피드, 최대 150.
  if (move.powerKind === 'slowRatio') {
    return Math.min(150, Math.max(1, Math.floor((25 * target.stat('spe')) / Math.max(1, user.stat('spe')))));
  }
  // 상대의 남은 HP 가 많을수록 세진다 (묵사발·쥐어짜기 120, 하드프레스 100).
  if (move.powerKind === 'targetHp120' || move.powerKind === 'targetHp100') {
    const max = move.powerKind === 'targetHp120' ? 120 : 100;
    return Math.max(1, Math.floor((max * target.hp) / Math.max(1, target.maxHp)));
  }
  // 은혜갚기·화풀이: 친밀도에 따라 1~102. (원작과 같은 102 상한)
  if (move.powerKind === 'friendship' || move.powerKind === 'antiFriendship') {
    const friendship = Math.max(0, Math.min(255, user.friendship ?? 255));
    const value = move.powerKind === 'friendship' ? friendship : 255 - friendship;
    return Math.max(1, Math.min(102, Math.floor(value / 2.5)));
  }
  // 토해내기: 비축한 횟수 × 100
  if (move.powerKind === 'stockpile') return Math.max(1, (user.stockpile ?? 0) * 100);
  // 프레젠트: 40·80·120 중 하나 (AI 의 예상은 평균 80)
  if (move.powerKind === 'present') return [40, 80, 80, 120][Math.floor(Math.random() * 4)];
  // 분노의주먹: 맞은 횟수마다 +50 (최대 6회, 350). 교체해 나가면 횟수는 0 이 된다.
  if (move.id === 'ragefist') return Math.min(350, 50 + 50 * Math.min(6, user.timesHit ?? 0));
  // 남은 HP 가 적을수록 약해지는 기술 (해수스파우팅 등)
  return move.hpScaledPower ? Math.max(1, Math.floor((move.power * user.hp) / user.maxHp)) : move.power;
}

/**
 * 위력 대신 HP 로 정해지는 기술이 한 번에 주는 피해.
 * @param roll 사이코웨이브의 0.5~1.5배 난수를 굴릴지. AI 의 예상은 평균(1배)으로 본다.
 */
export function damageKindOf(
  move: MoveDef,
  user: { hp: number; level: number },
  target: { hp: number },
  roll = true,
): number {
  switch (move.damageKind) {
    case 'halfTargetHp':
      return Math.max(1, Math.floor(target.hp / 2));
    // 죽기살기: 상대의 HP 를 내 HP 까지 낮춘다. 이미 내 HP 이하이면 줄 것이 없다.
    case 'endeavor':
      return Math.max(0, target.hp - user.hp);
    case 'userHp':
      return Math.max(1, user.hp);
    case 'psywave': {
      const level = user.level * (roll ? 0.5 + Math.random() : 1);
      return Math.max(1, Math.round(level * STATS.damageScale));
    }
    default:
      return 0;
  }
}

/** 고정 피해 기술이 한 번에 주는 피해 (다른 피해와 같은 배율로 줄인다) */
export function fixedDamageOf(move: MoveDef, user: { level: number }): number {
  const raw = move.fixedDamage === 'level' ? user.level : (move.fixedDamage ?? 0);
  return Math.max(1, Math.round(raw * STATS.damageScale));
}

/** 기술별 쿨타임의 기본값 (틱). 최솟값에서 시작해 PP 가 적을수록 길다. */
export function defaultCooldown(move: MoveDef): number {
  // 발버둥은 다른 기술이 없을 때만 쓰므로 가장 짧게 둔다.
  if (move.id === STRUGGLE_ID) return STATS.moveCooldownMin;
  // 최대 HP 절반을 채우는 회복기(HP회복·날개쉬기 등)는 PP 와 상관없이 따로 정한 값 (2026-10-30).
  // 1/4 만 채우는 생명의물방울은 PP 대로 둔다.
  if (move.heal >= 0.5) return STATS.healMoveCooldown;
  const pp = Math.min(20, Math.max(5, move.pp));
  return STATS.moveCooldownMin + STATS.moveCooldownPerPp * (20 - pp);
}

/** 기술별 쿨타임 (틱). 기술별로 따로 정한 값이 있으면 그것을 쓴다. */
export function moveCooldown(move: MoveDef): number {
  return DATA.tuning[move.id]?.cooldown ?? defaultCooldown(move);
}

/** 포켓몬이 배울 수 있는 기술 전부 (미구현 포함). 타입 순, 그 안에서 위력 순. */
export function learnableMoves(entry: RosterEntry): MoveDef[] {
  const ids = (entry.dataId && DATA.learnsets[entry.dataId]) || [];
  const typeIndex = (type: string) => DATA.typeOrder.indexOf(type);
  return ids
    .map((id) => DATA.moves[id])
    .filter((move): move is MoveDef => move !== undefined)
    .sort(
      (a, b) =>
        typeIndex(a.type) - typeIndex(b.type) || b.power - a.power || a.ko.localeCompare(b.ko, 'ko'),
    );
}

/** 기술 ID 목록을 실제로 쓸 수 있는 기술로 바꾼다. 하나도 없으면 발버둥을 쓴다. */
export function resolveMoves(ids: readonly string[]): MoveDef[] {
  const moves = ids
    .map((id) => DATA.moves[id])
    .filter((move): move is MoveDef => move !== undefined && move.usable)
    .slice(0, 4);
  return moves.length > 0 ? moves : [DATA.moves[STRUGGLE_ID]].filter(Boolean);
}

/**
 * 포켓몬을 골랐을 때 자동으로 채우는 기술 4개.
 * 자속 공격기(타입마다 하나) → 다른 타입 공격기 → 변화기 하나 순으로 고른다.
 */
export function defaultMoves(entry: RosterEntry, atk: number, spa: number): string[] {
  const usable = learnableMoves(entry).filter((move) => move.usable && move.id !== STRUGGLE_ID);
  const physicalBetter = atk >= spa;

  const attackScore = (move: MoveDef): number => {
    // 일격기는 위력 0 이지만 맞히면 한 마리가 쓰러지므로, 30% 확률을 감안한 값으로 견준다.
    if (move.ohko) return 30;
    // 무게 기술은 위력표(몸무게)로, HP·스피드로 정해지는 기술은 평균값으로 견준다.
    const power =
      move.powerKind !== null
        ? 80
        : move.counter !== null
          ? 60
          : move.damageKind !== null
            ? 60
            : move.weightPower !== null
              ? 60
              : move.fixedDamage !== null
                ? 50
                : move.power * ((move.hits[0] + move.hits[1]) / 2);
    let score = power * ((move.accuracy ?? 100) / 100);
    // 카운터 계열은 맞은 뒤에만 쓸 수 있어 주력기로 삼기 어렵다.
    if (move.counter) score *= 0.4;
    // 쿨타임이 긴 기술은 자주 못 쓰므로 주력기로는 가치가 떨어진다.
    const cycle = STATS.cooldown + STATS.attackWindup + STATS.attackRecover;
    score *= cycle / (cycle + moveCooldown(move));
    if (entry.types.includes(move.type)) score *= 1.5;
    if ((move.category === 'Physical') !== physicalBetter) score *= 0.6;
    if (move.chargeTurn || move.recharge) score *= 0.6;
    if (move.selfDamage > 0) score *= move.selfDamage >= 1 ? 0.1 : 0.6;
    if (move.hpScaledPower) score *= 0.7;
    if (move.recoil > 0) score *= 0.9;
    for (const stage of move.stages) {
      if (stage.target !== 'self' || stage.amount >= 0) continue;
      // 자신의 공격 능력치를 깎는 기술(오버히트 등)은 주력기로 쓰기 어렵다.
      const ownAttack = stage.stat === (move.category === 'Physical' ? 'atk' : 'spa');
      score *= ownAttack ? (stage.amount <= -2 ? 0.5 : 0.75) : 0.92;
    }
    return score;
  };
  const attacks = usable
    .filter((move) => move.category !== 'Status')
    .sort((a, b) => attackScore(b) - attackScore(a));

  const statusScore = (move: MoveDef): number => {
    let score = 0;
    for (const stage of move.stages) {
      if (stage.target === 'self' && stage.amount > 0) {
        // 쓰지 않는 쪽 공격 능력치를 올리는 것은 가치가 없다.
        const unused = stage.stat === (physicalBetter ? 'spa' : 'atk');
        const wanted = unused ? 0 : stage.stat === 'atk' || stage.stat === 'spa' ? 2 : 1;
        score += Math.min(2, stage.amount) * wanted * stage.chance;
      } else if (stage.target === 'foe' && stage.amount < 0) {
        score += -stage.amount * 0.7 * stage.chance;
      } else {
        score -= Math.abs(stage.amount) * 0.5;
      }
    }
    for (const { ailment, chance } of move.ailments) {
      score += (ailment === 'confusion' ? 1 : 1.6) * chance;
    }
    if (move.heal > 0) score += 2;
    // 이번에 구현한 변화기도 기본 기술로 고를 수 있게 값을 매긴다.
    if (move.rest) score += 1.6;
    if (move.substitute) score += 1.4;
    if (move.sideField) score += 2;
    if (move.trickRoom) score += 1;
    if (move.taunt) score += 1;
    if (move.encore) score += 0.8;
    if (move.haze) score += 0.6;
    if (move.sleepTalk) score += 0.2;
    // 상태이상을 고치는 기술과 랭크를 다루는 기술
    if (move.cureStatus) score += 1.2;
    if (move.copyStages) score += 1;
    if (move.invertStages) score += 0.8;
    if (move.painSplit) score += 1;
    // 록온은 확정 명중으로 바꿀 값어치가 있는 공격기(일격기·저명중 기술)가 있을 때만 고른다.
    if (
      move.lockOn &&
      usable.some(
        (other) =>
          other.category !== 'Status' &&
          (other.ohko || (other.accuracy !== null && other.accuracy < 90)),
      )
    ) {
      score += 1.2;
    }
    score -= move.selfDamage * 4;
    return score * ((move.accuracy ?? 100) / 100);
  };
  const statuses = usable
    .filter((move) => move.category === 'Status')
    .sort((a, b) => statusScore(b) - statusScore(a));

  const picked: MoveDef[] = [];
  const pickedTypes = new Set<string>();
  const take = (move: MoveDef | undefined): void => {
    if (!move || picked.includes(move) || picked.length >= 4) return;
    picked.push(move);
    pickedTypes.add(move.type);
  };

  for (const type of entry.types) take(attacks.find((move) => move.type === type));
  take(attacks.find((move) => !pickedTypes.has(move.type)));
  take(statuses[0]);
  for (const move of attacks) if (!pickedTypes.has(move.type)) take(move);
  for (const move of attacks) take(move);
  for (const move of statuses) take(move);

  return picked.length > 0 ? picked.map((move) => move.id) : [STRUGGLE_ID];
}

/**
 * 그 레벨까지 레벨업으로 배우는 기술 (배운 순서대로, 같은 기술은 한 번). 진화할 때 배우는 기술(레벨 0)은 뺀다.
 * 표가 없으면 빈 배열.
 */
export function levelUpMovesAt(dataId: string | null, level: number): string[] {
  const list = dataId ? DATA.levelup[dataId] : undefined;
  if (!list) return [];
  const out: string[] = [];
  for (const [at, move] of list) {
    if (at < 1 || at > level || !DATA.moves[move]) continue;
    const i = out.indexOf(move);
    if (i >= 0) out.splice(i, 1);
    out.push(move);
  }
  return out;
}

/**
 * 레벨이 fromLevel → toLevel 로 오를 때 새로 배우는 레벨업 기술.
 * 이 게임에서 쓸 수 있는 기술만, 배운 순서대로, 같은 기술은 한 번. 진화할 때 배우는 기술(레벨 0)은 뺀다.
 */
export function levelUpMovesBetween(
  dataId: string | null,
  fromLevel: number,
  toLevel: number,
): string[] {
  const list = dataId ? DATA.levelup[dataId] : undefined;
  if (!list || toLevel <= fromLevel) return [];
  const out: string[] = [];
  for (const [at, move] of list) {
    if (at <= fromLevel || at > toLevel) continue;
    if (!DATA.moves[move]?.usable) continue;
    if (!out.includes(move)) out.push(move);
  }
  return out;
}
