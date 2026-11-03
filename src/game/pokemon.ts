import {
  HURT_TICKS,
  INVULN_TICKS,
  KNOCKBACK_DECAY,
  KNOCKBACK_SPEED,
  SPRITE_SCALE,
} from '../config';
import type { RosterEntry } from '../assets/roster';
import type { Anim, AnimName, SpriteSet } from '../assets/spriteSet';
import {
  attackTimingOf,
  baseDamage,
  baseStatsOf,
  calcStats,
  moveSpeedOf,
  speedRatioOf,
  stageMultiplier,
  type Build,
  type StatBlock,
  type StatKey,
} from './build';
import {
  DATA,
  STRUGGLE_ID,
  isMelee,
  isRangedAttack,
  meleeStyle,
  moveCooldown,
  moveDashSpeed,
  moveGuardTicks,
  moveRadius,
  moveRecover,
  moveWindup,
  resolveMoves,
} from './data';
import { effectOf, markUse, type AbilityEffect } from './abilities';
import { terrainNow, weatherNow, type Weather } from './climate';
import { chargeTicksOf } from './effects';
import { safeguardNow, tailwindNow, trickRoomNow } from './field';
import type { Gender } from './gender';
import { fieldBox } from './maps';
import { hasCat, type Ailment, type GuardDef, type Hazard, type MoveDef, type StageKey } from './moveParser';
import { STATS } from './stats';
import type { SwapKind } from './swapFx';
import type { Tactics } from './tactics';

/**
 * stun = 잠듦·얼음으로 움직일 수 없는 상태.
 * dash = 대쉬로 정해진 방향·거리만큼 빠르게 지나가는 중 (기술이 아니라서 끊을 수 없다).
 */
export type State = 'idle' | 'move' | 'attack' | 'hurt' | 'stun' | 'faint' | 'dash';
export type Mode = 'chase' | 'retreat';
/** 0 = 왼쪽, 1 = 오른쪽 */
export type Side = 0 | 1;

/** 그리는 쪽에서 스프라이트에 얹는 흔들기: 스프라이트 픽셀 단위 이동량과 도 단위 회전 */
export interface Pose {
  dx: number;
  dy: number;
  rotate: number;
}
/** 흔들기가 없는 모션 */
const NO_POSE: Pose = { dx: 0, dy: 0, rotate: 0 };
/** 혼란은 다른 상태이상과 겹칠 수 있어서 따로 센다. */
export type MajorAilment = Exclude<Ailment, 'confusion'>;
export type BattleStat = 'atk' | 'def' | 'spa' | 'spd' | 'spe';

/** 메가진화했을 때의 모습: 갈아 끼울 목록 항목과 그 모습의 스프라이트 */
export interface MegaLook {
  entry: RosterEntry;
  sprites: SpriteSet;
}

/** 대쉬 지시: 어느 쪽으로 달릴지 (단위 벡터). AI 가 정한다 */
export interface DashPlan {
  dx: number;
  dy: number;
}

export interface Intent {
  moveX: number;
  moveY: number;
  /** 이동 속도 배율 */
  speedScale: number;
  /** 쓰려는 기술 (moves 의 인덱스). 없으면 null */
  useMove: number | null;
  /** 대쉬할 방향. 대쉬하지 않으면 null */
  dash: DashPlan | null;
}

/** update() 한 번 동안 일어난 일. Game 이 읽어서 판정·표시한다. */
export type PokemonEvent =
  /** 대쉬를 시작한 순간. 이펙트를 포켓몬에게 붙여 재생한다. */
  | { kind: 'dash' }
  /** 기술을 쓰기 시작한 순간. 시전 대기 이펙트가 있으면 여기서부터 재생된다. */
  | { kind: 'start'; move: MoveDef }
  /** 시전 대기가 끝나고(없으면 시작하자마자) 기술 동작을 시작한 순간. 근거리 기술은 돌진 시작. */
  | { kind: 'act'; move: MoveDef }
  /** 몸이 감춰지거나 나타난 순간. fromX/fromY 는 그 자리 (그 자리에 '쓰는 순간' 이펙트를 남긴다) */
  | { kind: 'blink'; move: MoveDef; fromX: number; fromY: number }
  /** 기술이 발동한 순간. 연속 공격은 때릴 때마다 한 번씩 나오고 index 가 0, 1, 2… 로 늘어난다. */
  | { kind: 'strike'; move: MoveDef; index: number }
  | { kind: 'failed'; reason: 'par' | 'confusion' | 'attract'; damage: number }
  | { kind: 'dot'; ailment: MajorAilment; damage: number }
  /** 지닌 도구가 발동했다 (파워풀허브처럼 기술을 시작하는 순간에 쓰이는 것). consume 이면 써서 없앤다 */
  | { kind: 'item'; consume: boolean }
  /** 걸려 있는 지속 효과가 한 번 돌았다: 구속 피해, 씨뿌리기, 소금절이, 지속 회복. 양은 Game 이 정한다. */
  | { kind: 'linger'; effect: 'trap' | 'leech' | 'salt' | 'regen' | 'curse' | 'wish' | 'syrup' }
  /** 특성 때문에 지속 피해 대신 회복했다 (포이즌힐) */
  | { kind: 'regen'; amount: number }
  | { kind: 'cured'; ailment: MajorAilment }
  /** 스스로 혼란에 빠졌다 (역린류의 마지막) */
  | { kind: 'confused' }
  | { kind: 'stageExpired'; stat: StageKey }
  /** 록온·마음의눈의 조준이 시간이 다 되어 풀렸다 */
  | { kind: 'lockOnEnd' }
  /** 원작의 한 턴(STATS.turnTicks)이 지났다. 매 턴 발동하는 특성이 여기에 반응한다. */
  | { kind: 'turn' }
  /** 특성으로 자신의 타입이 바뀌었다 (변환자재) */
  | { kind: 'typeChange'; type: string };

const STAGE_KEYS: StageKey[] = ['atk', 'def', 'spa', 'spd', 'spe', 'accuracy', 'evasion'];


const D = Math.SQRT1_2;
/** 시트 행 순서: 아래, 오른쪽 아래, 오른쪽, 오른쪽 위, 위, 왼쪽 위, 왼쪽, 왼쪽 아래 */
export const DIR_VECTORS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [D, D],
  [1, 0],
  [D, -D],
  [0, -1],
  [-D, -D],
  [-1, 0],
  [-D, D],
];
const DIR_RIGHT = 2;

/** 타입 때문에 걸리지 않는 상태이상 */
const AILMENT_IMMUNE_TYPES: Record<MajorAilment, string[]> = {
  brn: ['Fire'],
  par: ['Electric'],
  psn: ['Poison', 'Steel'],
  tox: ['Poison', 'Steel'],
  frz: ['Ice'],
  slp: [],
};

function randomBetween(range: readonly number[]): number {
  return Math.round(range[0] + Math.random() * (range[1] - range[0]));
}

export function dirFromVector(dx: number, dy: number): number {
  const step = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return (((DIR_RIGHT - step) % 8) + 8) % 8;
}

/**
 * 스피드 배율에 따른 대쉬 쿨타임 (틱). 배율 1 에서 기준값(7초)이고, 가장 빠른 배율에서 최소(5초),
 * 가장 느린 배율에서 최대(9초)가 된다. 기준에서 양 끝까지의 간격이 달라서(1.5-1 = 0.5, 1-0.6 = 0.4)
 * 배율 1 을 꺾은 점으로 두고 두 구간을 각각 이어 붙인다 (그래야 셋 다 정확히 맞는다).
 */
function dashCooldownFor(ratio: number): number {
  if (ratio >= 1) {
    const span = STATS.speedRatioMax - 1;
    const t = Math.min(1, (ratio - 1) / Math.max(1e-6, span));
    return Math.round(STATS.dashCooldown + (STATS.dashCooldownFast - STATS.dashCooldown) * t);
  }
  const span = 1 - STATS.speedRatioMin;
  const t = Math.min(1, (1 - ratio) / Math.max(1e-6, span));
  return Math.round(STATS.dashCooldown + (STATS.dashCooldownSlow - STATS.dashCooldown) * t);
}

/** 한쪽에 깔린 설치기. 그쪽 포켓몬이 필드에 나올 때마다 발동하고, 시간이 지나면 사라진다 */
export interface SideHazards {
  spikes: number;
  toxicspikes: number;
  stealthrock: boolean;
  stickyweb: boolean;
  /** 종류별로 사라질 때까지 남은 틱 (깔려 있지 않으면 0) */
  ticks: Record<Hazard, number>;
}
export const noHazards = (): SideHazards => ({
  spikes: 0,
  toxicspikes: 0,
  stealthrock: false,
  stickyweb: false,
  ticks: { spikes: 0, toxicspikes: 0, stealthrock: 0, stickyweb: 0 },
});

/**
 * 설치기가 깔린 쪽에 포켓몬이 나올 때 잃는 HP 의 대략적인 비율 (AI 가 교체의 값으로 친다).
 * 누가 나오는지에 따라 달라지는 것(상성, 떠 있는지)은 빼고, 독압정·네트는 어림한 값으로 친다.
 */
export function entryCostOf(set: SideHazards): number {
  const spikes = set.spikes > 0 ? STATS.spikesDamage[set.spikes - 1] : 0;
  const rock = set.stealthrock ? STATS.stealthRockDamage : 0;
  return (spikes + rock) * STATS.hazardScale + (set.toxicspikes > 0 ? 0.05 : 0) + (set.stickyweb ? 0.03 : 0);
}

/** 같은 팀의 포켓몬들이 함께 쓰는 값 (Game 이 만들어 이어 준다) */
export interface Squad {
  members: Pokemon[];
  /** 이 팀 쪽에 깔린 설치기 */
  hazards: SideHazards;
  /** 이 팀에서 포켓몬이 쓰러진 횟수 (성묘·총대장) */
  faints: number;
  /** 동료가 쓰러진 직후인지: 남은 틱 (보복) */
  avenge: number;
}

export class Pokemon {
  /** 메가진화로 바뀌므로 readonly 가 아니다 */
  name: string;
  /** 타입. 변환자재·변색 같은 특성으로 배틀 중에 바뀔 수 있다. */
  types: readonly string[];
  /** 처음의 타입. 특성으로 타입이 바뀌었다가 돌아올 때 쓴다 (기분파·의태)·메가진화하면 바뀐다 */
  baseTypes: readonly string[];
  /** 설정(레벨·성격·종족값·노력치)으로 계산한 능력치. 랭크·상태이상은 stat() 에서 반영한다. */
  stats: StatBlock;
  maxHp: number;
  /** 부상으로 인한 랭크 -2. 전투 중에는 계속 유지된다 (2026-10-23) */
  injuryStages: Partial<Record<StatKey, number>> = {};
  /** 허리 부상: 전투 최대 HP 배율 */
  injuryHpScale = 1;
  /** 세이브 개체 id (개발용 픽·대여는 없음) */
  ownedId: string | null = null;
  /** 이 판에서 맞힌 급소 수 (교체·메가진화해도 판이 끝날 때까지 쌓인다, 2026-10-29 급소 진화) */
  critsLanded = 0;
  /** 특성 ID (효과는 abilities.ts). 미라·트레이스 같은 특성으로 배틀 중에 바뀔 수 있다. */
  ability: string | null;
  /** 화학변화가스 때문에 특성이 꺼져 있는지 (Game 이 매 틱 정한다) */
  abilityOff = false;
  /** 위액: 특성이 봉인되어 있는지 (교체해 나가면 풀린다) */
  abilitySuppressed = false;
  /** 특성이 기억해 두는 값 (탈이 벗겨졌는지, 타오르는불꽃이 켜졌는지 등). 특성이 바뀌면 비운다. */
  abilityState: Record<string, number> = {};
  /** 지닌 도구 ID (효과는 items.ts). 없거나 써 버렸으면 null */
  item: string | null;
  /** 마지막으로 써서 없앤 도구 (리사이클·수확·픽업이 되살린다) */
  usedItem: string | null = null;
  /** 매직룸·금제 때문에 도구의 효과가 꺼져 있는지 (Game 이 매 틱 정한다) */
  itemOff = false;
  /** 금제에 걸려 도구를 쓰지 못하는 남은 틱 */
  embargoTicks = 0;
  /** 도구가 발동하거나 통찰로 들켜서 상대가 알게 됐는지. AI 는 드러난 상대 도구만 계산에 넣는다 */
  itemShown = false;
  /** AI 가 판단하는 동안, 아직 드러나지 않은 이 포켓몬의 도구를 없는 것으로 친다 */
  itemMasked = false;
  /** 도구가 기억해 두는 값 (메트로놈의 연속 횟수 등) */
  itemState: Record<string, number> = {};
  /** 이번 배틀에서 나무열매를 먹은 적이 있는지 (트림을 쓸 수 있다) */
  ateBerry = false;
  /** 되새김질: 다시 먹을 나무열매와 그때까지 남은 틱 */
  cudBerry: string | null = null;
  cudTicks = 0;
  /** 상대 포켓몬 (Game 이 배틀을 시작할 때 이어 준다) */
  foe: Pokemon | null = null;
  /** 다음에 쓰는 기술의 발동 시간이 절반이 된다 (애슈열매) */
  quickNext = false;
  /** 다음에 쓰는 기술의 명중률 배율 (미클열매). 한 번 쓰면 1 로 돌아간다 */
  accuracyNext = 1;
  /** 지금까지 발동한 기술의 수. 기술 한 번에 한 번만 일어나야 하는 일(생명의구슬의 반동)을 가린다 */
  useSerial = 0;
  /** effectOf 가 합쳐 둔 특성 + 도구의 효과 (특성이나 도구가 바뀌면 다시 만든다) */
  readonly fxCache: { ability: string | null; item: string | null; effect: AbilityEffect | null } = {
    ability: null,
    item: null,
    effect: null,
  };
  /** 교체해 들어온 직후의 경직이 풀릴 때까지 남은 틱. 그동안 움직이지도 기술을 쓰지도 못한다 */
  entryTicks = 0;
  /**
   * (그동안 Game 이 update 를 부르지 않는다).
   */
  standby = false;
  /** 벤치로 물러난 시점 (배틀 틱). 다시 나올 때 그동안 흐른 만큼 기술 쿨타임을 줄인다 */
  benchedAt = 0;
  /** 지금까지 발동한 기술의 ID. 상대 AI 는 이렇게 실제로 본 기술만 안다 */
  readonly seenMoves = new Set<string>();
  /** 같은 팀과 함께 쓰는 값. 혼자 만들어졌을 때(기술시연 등)는 자신뿐인 팀이다 */
  squad: Squad = { members: [this], hazards: noHazards(), faints: 0, avenge: 0 };
  /** 스스로 교체하지 못하게 건 상대 (검은눈빛 등). 그 상대가 필드를 떠나면 풀린다 */
  blockedBy: Pokemon | null = null;
  /** 자신에게 건 교체 봉쇄 (배수의진·뿌리박기) */
  selfBlock = false;
  /** 뿌리박기: 강제 교체도 당하지 않는다 */
  ingrained = false;
  /** 멸망의노래: 쓰러질 때까지 남은 틱 (0 이면 걸리지 않음). 교체해 나가면 풀린다 */
  perishTicks = 0;
  /** 하품: 잠들 때까지 남은 틱 (0 이면 걸리지 않음). 교체해 나가면 풀린다 */
  yawnTicks = 0;
    // 도발: 그동안 변화기를 쓸 수 없다.
  tauntTicks = 0;
  /** 앙코르: 이 기술을 남은 틱 동안 되풀이한다 (encoreMove 가 null 이면 걸리지 않았다) */
  encoreMove: MoveDef | null = null;
  encoreTicks = 0;
  /** 대타출동: 대신 맞아 주는 HP. 0 이면 대타가 없다 */
  subHp = 0;
  /** 마지막으로 발동한 기술 (앙코르가 되풀이할 기술). 교체해 나가면 지운다 */
  lastUsedMove: MoveDef | null = null;
  /** 마지막으로 기술을 쓴 배틀 틱 (코어퍼니셔가 '상대가 먼저 움직였는지' 본다) */
  lastMoveTick = -1;
  /** 회복 봉인(사이코노이즈): 남은 틱. heal() 이 회복을 거절한다 */
  healBlockTicks = 0;
  /** 소리 봉인(지옥찌르기): 남은 틱. 소리 계열 기술을 고를 수 없다 */
  soundBlockTicks = 0;
  /** 지면에 묶임(사우전드애로): 남은 틱. 비행 타입이어도 땅 기술을 받는다 */
  groundedTicks = 0;
  /** 대검돌격: 남은 틱. 받는 피해가 2배가 되고 상대 공격이 반드시 맞는다 */
  exposedTicks = 0;
  /** 분노: 남은 틱. 맞을 때마다 공격이 1 오른다 */
  rageTicks = 0;
  /** 분노의주먹: 지금까지 맞은 횟수 (최대 6, 교체해 나가면 0) */
  timesHit = 0;
  /** 필드에 나온 뒤 첫 10초인지 (로켓박치기가 본다). 교체해 들어오면 다시 채운다 */
  firstMoveTicks = 0;
  /** 교체해 들어온 직후인지: 남은 틱 (잠복이 노린다). 쓰러진 포켓몬 대신 나왔을 때는 0 */
  freshTicks = 0;
  /** 교체해 나가는 상대를 따라가때리기로 때리는 중 (그 한 방의 위력이 오른다) */
  pursuing = false;
  /** 풍력발전: 바람 계열 기술에 맞아 다음 전기 기술이 세진다. 전기 기술을 맞히거나 교체해 나가면 꺼진다 */
  chargeBoost = false;
  /** 일루전: 이 포켓몬의 모습으로 보인다 (공격기에 맞으면 풀린다) */
  disguise: Pokemon | null = null;
  /** 배틀에 한 번만 일어나는 일을 이미 했는지 (불요의검 등). 교체해도 지워지지 않는다 */
  readonly usedOnce = new Set<string>();
  /** 필드에 나온 뒤 지난 틱 (배틀이 시작됐거나 교체해 들어온 뒤) */
  age = 0;
  /** 방어류로 공격을 막은 때의 age (회복형 운영 AI 가 막은 직후 회복한다, 2026-10-30) */
  lastGuardBlockAge = -Infinity;
  /** 기술 고정(무아지경·구애 시리즈): 이 기술만 쓸 수 있다. 이 기술의 PP 가 떨어지면 발버둥으로 바뀐다 */
  lockedMove: MoveDef | null = null;
  /**
   * 고정된 기술의 PP 가 떨어져서 그 자리를 발버둥으로 바꿔 둔 것 (아니면 null).
   * 교체해 나가면 원래 기술이 (PP 0 인 채로) 되돌아온다.
   */
  private struggleSwap: { index: number; move: MoveDef; maxPp: number } | null = null;
  /** 쓸 수 있는 기술. PP 가 전부 떨어지면 발버둥 하나로 바뀐다. */
  moves: MoveDef[];
  // PP·기술 쿨타임에는 얽히지 않는다.
  moveCooldowns: number[];
  /** 기술별 남은 PP (쓸 수 있는 횟수). 발동할 때마다 1 줄고, 발버둥은 무한이다. */
  pp: number[];
  maxPp: number[];
  /** 가장 최근에 발동한 기술 (moves 의 인덱스, 없으면 -1). 새 기술을 시작하면 지운다. */
  private lastUsedIndex = -1;
  /** 기술별로, 지금 기다리는 시간이 시작됐을 때의 길이 (틱). 쓸 수 있는 상태면 0. 진행도 표시용. */
  private waitTotals: number[] = [];
  /** PP 가 전부 떨어져 발버둥만 남았을 때, 그 전에 갖고 있던 기술들 (화면 표시용). 아니면 null */
  spentMoves: Array<{ move: MoveDef; maxPp: number }> | null = null;

  x: number;
  y: number;
  /** 지난 틱에 걸어서 움직인 양 (투사체 예측 사격용) */
  vx = 0;
  vy = 0;
  dir: number;
  hp: number;
  state: State = 'idle';

  animName: AnimName = 'Idle';
  anim: Anim;
  animTick = 0;
  frame = 0;
  /** 그림을 빌려 쓰는 모션(Idle·Hurt)을 천천히 흘려보내기 위해 남겨 둔 틱 */
  private slowTick = 0;

  // ---- 대쉬 ----
  /**
   * 대쉬를 다시 쓸 수 있을 때까지 남은 틱 (0 이면 쓸 수 있다). 스피드가 빠를수록 짧게 시작한다.
   * 기술이 아니라서 PP·기술 쿨타임과는 아무 상관이 없다.
   */
  dashCooldown = 0;
  /** 대쉬가 끝날 때까지 남은 틱 (0 이면 대쉬 중이 아니다) */
  dashTicks = 0;
  /** 대쉬로 아직 가지 못한 거리 (px). 다 가거나 벽에 막히면 끝난다 */
  dashLeft = 0;
  /** 이번 대쉬의 속도 (px/틱). 시작할 때 스피드 배율로 정한다 */
  dashStep = 0;
  /** 대쉬 방향 (단위 벡터). 대쉬 중에는 이 방향으로만 간다 (도중에 꺾을 수 없다) */
  dashX = 0;
  dashY = 0;
  /** 필드에 나와 있는 동안 대쉬를 쓴 횟수 (디버그 표시·검증용) */
  dashUses = 0;

  /** 공통 쿨타임 */
  cooldown = 0;
  invuln = 0;
  /**
   * 일시무적형 근거리 기술로 몸을 감춘 채 남은 틱 (0 이면 보인다). 감춘 동안 몸은 화면에 그려지지
   * 않고, Game 의 invulnerable() 이 어떤 공격으로도 맞지 않는 것으로 본다. 기술이 끊기거나
   * 끝나면 곧바로 풀린다 (사라진 채로 서 있지 않게).
   */
  vanishTicks = 0;
  /**
   * 교체 연출(볼에서 나오는 중·볼로 들어가는 중)의 진행 상태. null 이면 연출 없이 그대로 그린다.
   * Game 이 교체할 때마다 새로 걸어 주고(방출은 나온 쪽, 회수는 나간 쪽), 매 틱 tick 을 세다가
   * 시간이 다 흐르면 지운다. 그리는 쪽은 이 값으로 몸의 배율·투명도·틴트를 정한다 (game/swapFx.ts).
   *
   * 교체는 **볼로 들어가기(회수) → 볼에서 나오기(방출)** 순서라, 들어오는 쪽은 wait 틱 동안
   * 앞 연출이 끝나기를 기다린다. 기다리는 동안 이 포켓몬은 필드에 없으므로 몸·링·그림자를 그리지 않는다
   */
  swap: { kind: SwapKind; tick: number; wait: number; started: boolean } | null = null;
  hurtTimer = 0;
  /** 지금 쓰고 있는 기술 */
  currentMove: MoveDef | null = null;
  /** 상대의 원거리 공격이 지금 이쪽으로 날아오는 중인지 (Game 이 틱마다 채운다. AI 가 변화기를 쓸 틈을 볼 때 쓴다) */
  underFire = false;
  /**
   * 마지막으로 기술을 발동한 뒤 지난 틱 (아직 한 번도 안 썼으면 Infinity)과, 그 기술이 원거리 공격기였는지.
   * 상대가 눈으로 볼 수 있는 것이라, 상대 AI 는 쿨타임 대신 이것만 보고 "방금 썼으니 잠깐은 못 쓴다"고 짐작한다.
   */
  sinceAttack = Infinity;
  lastAttackRanged = false;
  private currentMoveIndex = -1;
  /** 시전 대기가 끝날 때까지 남은 틱. 0 이 돼야 돌진·발사 동작을 시작한다. */
  private chargeLeft = 0;
  /** 기술 동작을 시작한 뒤 지난 틱 (시전 대기 시간은 세지 않는다) */
  attackTick = 0;
  /** 현재 기술의 선딜 (틱) */
  attackWindup = 0;
  /** 현재 기술의 후딜 (틱). 근접 기술을 맞히면 늘어난다. */
  recoverTicks = 0;
  /** 현재 기술이 이미 발동했는지 (연속 공격은 첫 번째가 나갔는지) */
  hitDone = false;
  /** 현재 기술에서 아직 나가지 않은 타격 수. 연속 공격이 아니면 처음에 1 이다. */
  private hitsLeft = 0;
  /** 지금까지 나간 타격 수 */
  private strikeCount = 0;
  /** 연속 공격에서 다음 타격까지 남은 틱 */
  private comboTimer = 0;
  /** 마지막 타격이 나간 시점 (attackTick 기준). 후딜은 여기서부터 센다. */
  private lastStrikeTick = 0;
  /** 현재 기술이 상대에게 맞은 적이 있는지 */
  private landed = false;
  /** 현재 기술을 시작한 자리. 유턴형 근거리 기술이 때린 뒤 여기로 돌아간다. */
  private startX = 0;
  private startY = 0;
  knockX = 0;
  knockY = 0;

  /** 능력치 랭크 (-6 ~ +6) */
  readonly stages: Record<StageKey, number> = {
    atk: 0,
    def: 0,
    spa: 0,
    spd: 0,
    spe: 0,
    accuracy: 0,
    evasion: 0,
  };
  ailment: MajorAilment | null = null;
  /** 잠듦·얼음이 풀릴 때까지 남은 틱 */
  private ailmentTicks = 0;
  /** 지속 피해까지 센 틱 */
  private dotTimer = 0;
  /** 맹독이 몇 번째 피해인지 */
  private toxCount = 1;
  confusionTicks = 0;
  /**
   * 걸려 있는 상태이상의 연출이 몇 틱째인지. 새로 걸리면 0 이고, 풀리면 0 으로 돌아간다.
   * renderer.ts 가 '일정 시간 동안' 연출(timed)의 경과를 잴 때 쓴다.
   */
  ailmentAge = 0;
  /** 혼란 연출이 몇 틱째인지 (혼란은 major 상태이상과 따로 센다) */
  confusionAge = 0;
  /**
   * 속박형 기술에 맞아 이동하지 못하는 남은 틱. 걷지도 달려들지도 못하지만 기술은 쓸 수 있다.
   * (맞아서 밀려나는 것은 막지 않는다.)
   */
  rootTicks = 0;
  /**
   * 구속기에 묶인 남은 틱 (rootTicks 도 같이 걸려 이동하지 못한다) 과, 그동안 피해도 입는지.
   * 속박형과 달리 일정 간격으로 피해를 입는다.
   */
  trapTicks = 0;
  trapHurts = false;
  /** 묶은 쪽의 도구(조임밴드)에 따른 구속 피해의 배율 */
  trapDamageScale = 1;
  /** 몸무게 배율. 오토마이즈(바디퍼지)로 절반이 된다. 무게 기술·무게 특성이 쓴다 */
  weightScale = 1;
  private trapTimer = 0;
  /** 씨뿌리기를 건 상대 (걸려 있지 않으면 null). 일정 시간마다 HP 를 빼앗긴다 */
  seededBy: Pokemon | null = null;
  private seedTimer = 0;
  /** 소금절이의 피해가 앞으로 몇 번 더 들어오는지. 0 이면 걸려 있지 않다 */
  saltLeft = 0;
  private saltTimer = 0;
  /** 시럽봄: 스피드가 앞으로 몇 번 더 내려가는지. 0 이면 걸려 있지 않다 (2026-11-02) */
  syrupLeft = 0;
  private syrupTimer = 0;
  /** 지속 회복 (아쿠아링·뿌리박기): 일정 시간마다 회복하는 최대 HP 비율. 없으면 0 */
  regen = 0;
  private regenTimer = 0;
  /** 비축하기로 쌓은 횟수 (0~3). 꿀꺽·토해내기가 쓴다. 교체해 나가면 풀린다 */
  stockpile = 0;
  /** 저주에 걸린 상대와 그 피해를 세는 타이머 (매 turnTicks 마다 최대 HP 1/4) */
  cursedBy: Pokemon | null = null;
  private curseTimer = 0;
  /** 껄끄러운상대: 이 포켓몬을 노린 기술을 가로챌 수 있는 남은 틱 (가로채기) */
  snatchTicks = 0;
  /** 매직코트: 상대가 거는 변화기를 되돌려 보내는 남은 틱 */
  magicCoatTicks = 0;
  /** 길동무: 쓰러지면 상대도 함께 쓰러뜨리는 상태 (틱) */
  destinyBondTicks = 0;
  /** 원한: 쓰러질 때 상대가 쓴 기술의 PP 를 전부 지우는 남은 틱 */
  grudgeTicks = 0;
  /** 앵콜과 별개로, 같은 기술을 두 번 연속 고르지 못하게 하는 남은 틱 (트집) */
  tormentTicks = 0;
  /** 이 기술을 쓰지 못하게 하는 남은 틱 (사슬묶기). null 이면 걸리지 않았다 */
  disabledMove: MoveDef | null = null;
  disabledTicks = 0;
  /** 상대가 이 포켓몬의 기술을 베낄 수 없게 하는 남은 틱 (봉인) */
  imprisonTicks = 0;
  /** 정체를 밝혀 고스트의 면역을 무시하게 하는 남은 틱 (꿰뚫어보기·냄새구별) */
  identifiedTicks = 0;
  /** 전자부유: 땅 타입 기술을 받지 않는 남은 틱 */
  magnetRiseTicks = 0;
  /** 텔레키네시스: 떠 있어서 모든 기술이 맞는 남은 틱 */
  telekinesisTicks = 0;
  /** 타르샷: 불꽃 기술에 약해지는 남은 틱 */
  tarTicks = 0;
  /** 충전: 다음 전기 기술이 세지는 남은 틱 */
  electricChargeTicks = 0;
  /** 소란피기: 이 포켓몬이 소란을 피우는 동안 아무도 잠들지 못한다 */
  uproarTicks = 0;
  /** 희망사항: 남은 틱과 회복량 (회복량은 최대 HP 비율) */
  wishTicks = 0;
  wishHeal = 0;
  /** 헤롱헤롱: 남은 틱. 기술을 쓰려 할 때 절반 확률로 못 쓴다 */
  attractTicks = 0;
  /** 전기로 감전됨: 상대의 기술 타입이 전기로 바뀌는 남은 틱 */
  electrifyTicks = 0;
  /** 이번 기술이 실패했는지 (분함의발구르기가 본다) */
  lastMoveFailed = false;
  /** 이번 턴에 랭크가 내려갔는지 (분풀이가 본다) */
  statLoweredTicks = 0;
  /** 이번 턴에 랭크가 올랐는지 (매혹의보이스·질투의불꽃이 본다) */
  statRaisedTicks = 0;
  /** 1턴 안에 기술을 썼는지 (전해엑스·아가미물기가 본다: 0 이면 아직 움직이지 않은 것) */
  recentMoveTicks = 0;
  /** 날개쉬기: 이 동안 비행 타입이 빠진다 (땅에 내려앉는다) */
  roostTicks = 0;
  /** 균사의힘: 변화기를 쓰는 동안만 참 (상대의 특성을 무시한다) */
  statusIgnoresAbility = false;
  /** 자연의은혜를 쓸 때 먹은 나무열매의 [타입, 위력] (열매가 없어진 뒤 투사체가 맞을 때 쓴다) */
  naturalGift: [string, number] | null = null;
  /** 이번 턴에 피해를 입었는지 (눈사태·리벤지·승부굳히기·트랩셸이 본다) */
  damagedTicks = 0;
  damagedPhysical = false;
  /** 상대가 이번 턴에 피해를 입었는지 (승부굳히기가 본다) */
  foeDamagedTicks = 0;
  /** 마지막으로 이 포켓몬을 때린 상대와 그 기술 (길동무·원한이 본다) */
  lastHitBy: Pokemon | null = null;
  lastHitMove: MoveDef | null = null;
  /** 역린류(역린·난동부리기·꽃잎댄스·구르기)의 남은 되풀이 횟수 */
  outrageLeft = 0;
  outrageMoveIndex = -1;
  outrageNextAt = 0;
  outrageConfuse = false;
  outragePendingConfuse = false;
  /** 역린류를 쓰는 중인지. 이 동안에는 맞아도 기술이 끊기지 않는다. */
  outrageActive = false;
  /** 지금 나가는 역린류가 첫 사용이 아니라 되풀이인지 (되풀이에는 PP 를 깎지 않는다) */
  outrageContinuing = false;
  /** 구르기류(repeat.paced): 이번 타격의 기술 쿨타임(구애 고정만큼 줄인 값)이 끝나는 때 — 다음 되풀이는 이것과 공통 쿨타임 중 늦은 쪽 */
  pacedHitReadyAt = 0;
  /** 같은 기술을 연달아 쓴 횟수 (에코보이스·구르기) */
  consecutiveUses = 0;
  /** 참기: 기를 모으는 남은 틱과 그동안 맞은 피해 */
  bideTicks = 0;
  bideDamage = 0;
  biding = false;
  /** 변신 전의 모습으로 돌아갈 값 (교체·기절할 때) */
  private transformSnapshot: {
    stats: StatBlock;
    types: readonly string[];
    baseTypes: readonly string[];
    ability: string | null;
    abilitySuppressed: boolean;
    abilityState: Record<string, number>;
    moves: MoveDef[];
    pp: number[];
    maxPp: number[];
    moveCooldowns: number[];
    entry: RosterEntry;
    ownSprites: SpriteSet;
    sprites: SpriteSet;
    name: string;
    gender: Gender;
    shiny: boolean;
    weightScale: number;
  } | null = null;
  /**
   * 변신했는데 앙코르가 가리키는 기술이 새 기술 목록에 없을 때, 앙코르가 끝날 때까지
   * 발버둥만 쓰게 만든 상태. 새 기술 목록은 여기에 잠시 맡겨 두었다가 앙코르가 끝나면 되돌린다.
   */
  private encoreStruggleSnapshot: {
    moves: MoveDef[];
    pp: number[];
    maxPp: number[];
    moveCooldowns: number[];
    lastUsedIndex: number;
    waitTotals: number[];
  } | null = null;
  /** 방어류 기술로 막고 있는 남은 틱과 그 내용. 0 이면 막고 있지 않다. */
  guardTicks = 0;
  guard: GuardDef | null = null;
  /**
   * 마지막으로 맞은 공격의 피해와 분류. 카운터·미러코트·메탈버스트·앙갚음이 돌려준다.
   * 맞은 뒤 counterTicks 가 지나면 쓸 수 없다 (교체해 나가면 지운다).
   */
  lastTaken: { damage: number; physical: boolean } | null = null;
  /** lastTaken 을 돌려줄 수 있는 남은 틱 */
  counterTicks = 0;
  /** 기충전으로 오른 급소율 단계와 그것이 유지되는 남은 틱 */
  critBoost = 0;
  critBoostTicks = 0;
  /** 예민해지기: 자신의 기술이 반드시 급소에 맞는 남은 틱 */
  sureCritTicks = 0;
  /** 록온·마음의눈: 다음 기술이 반드시 맞는 남은 틱 */
  lockOnTicks = 0;
  /** 록온·마음의눈이 조준한 상대. 그 상대가 교체해 나가면 조준은 풀린다. */
  lockOnTarget: Pokemon | null = null;
  /** 능력치별로 랭크 변화가 풀릴 때까지 남은 틱 */
  readonly stageTimers: Record<StageKey, number> = {
    atk: 0,
    def: 0,
    spa: 0,
    spd: 0,
    spe: 0,
    accuracy: 0,
    evasion: 0,
  };

  /** 이번 update() 에서 일어난 일 */
  readonly events: PokemonEvent[] = [];
  /** 기술시연용: HP 가 1 밑으로 내려가지 않는다. */
  immortal = false;

  // AI 상태
  /** 전투 전에 받은 작전 지시 */
  readonly tactics: Tactics;
  /** 작전의 시작 기술을 아직 쓰지 않았는지 (첫 시전 뒤로는 거짓, ai.ts 의 openerIndex) */
  openerPending = false;
  mode: Mode = 'chase';
  /** 다음에 쓰기로 정한 기술 (moves 의 인덱스) */
  planned: number | null = null;
  strafeSign = 1;
  strafeTimer = 0;
  /** 옆걸음 방향을 뒤집고 나서 이만큼은 유지한다 (틱). 벽 앞에서 매 틱 뒤집히며 떠는 것을 막는다 */
  strafeHold = 0;
  /** 옆걸음 방향이 벽 쪽으로 밀린 채로 지난 틱 수. 잠깐 이어져야 방향을 뒤집는다 */
  wallPushTicks = 0;
  /** 코너에서 벽을 따라 돌아 나가기로 고른 방향 (ai 의 후보 목록 인덱스) 과 그 유지 시간 */
  cornerPick = 0;
  cornerTicks = 0;

  /** HP바를 띄울 높이 (위치 기준 위쪽 px) */
  headOffset: number;
  /** 화면에 그릴 스프라이트. 일루전 중에는 흉내 내는 포켓몬의 것이다 */
  sprites: SpriteSet;
  /** 이 포켓몬의 목록 항목. 메가진화하면 메가진화한 모습의 항목으로 바뀐다 */
  entry: RosterEntry;
  /**
   * 없거나, 이미 메가진화했으면 null). Game 이 팀을 만들 때 채운다.
   */
  mega: MegaLook | null = null;
  /** 이 배틀에서 메가진화했는지. 교체해 나갔다 돌아와도 메가진화한 모습 그대로다 */
  megaed = false;
  /**
   * 메가진화하기 전의 모습. 메가진화한 채로 쓰러지면 이걸로 되돌린다 (기절 모션은 원래 모습의 것을 쓴다).
   * 되돌린 뒤에는 비운다. 한 배틀에 한 번뿐인 메가진화는 Game 이 쪽마다 막고 있어서 다시 하지 못한다.
   */
  private baseLook: {
    entry: RosterEntry;
    sprites: SpriteSet;
    name: string;
    types: readonly string[];
    stats: StatBlock;
    maxHp: number;
    ability: string | null;
  } | null = null;

  constructor(
    entry: RosterEntry,
    public ownSprites: SpriteSet,
    readonly build: Build,
    readonly side: Side,
    x: number,
    y: number,
    dir: number,
    /** 이로치(색이 다른 모습)로 고른 포켓몬인지. 배틀 화면 옆줄의 얼굴과 ★ 에 쓴다. 변신하면 상대 것을 따른다 */
    public shiny = false,
    /**
     * 이 개체의 성별. 그림은 이미 이 성별의 것을 받아 왔고(ownSprites), 이 값은 화면에 ♂·♀ 로 쓴다.
     * 변신하면 상대의 성별로 바뀐다 (헤롱헤롱·매혹의보이스 판정에도 쓴다).
     */
    public gender: Gender = 'none',
  ) {
    this.entry = entry;
    this.sprites = ownSprites;
    this.name = entry.ko;
    this.types = entry.types;
    this.baseTypes = entry.types;
    this.stats = calcStats(entry, build);
    this.maxHp = this.stats.hp;
    this.hp = this.maxHp;
    this.ability = build.ability;
    this.item = build.item;
    this.tactics = build.tactics;
    this.openerPending = Boolean(build.tactics.opener);
    this.moves = [];
    this.moveCooldowns = [];
    this.pp = [];
    this.maxPp = [];
    this.setMoves(resolveMoves(build.moves));
    this.x = x;
    this.y = y;
    this.dir = dir;
    this.anim = this.sprites.anims.Idle;
    this.headOffset = Math.max(60, (this.anim.meta.frameHeight * SPRITE_SCALE * this.anim.meta.scale) / 2 + 6);
  }

  /** 지금 메가진화할 수 있는지 (메가진화할 모습이 있고, 아직 하지 않았다) */
  get canMega(): boolean {
    return this.mega !== null && !this.megaed;
  }

  /**
   * 메가진화: 모습·타입·종족값·특성·이름을 메가진화한 것으로 갈아 끼운다.
   * 원작과 같이 HP 는 그대로 두고 최대 HP 만 늘어나며(비율은 조금 내려간다),
   * 랭크·상태이상·기술·PP·쿨타임·지닌 도구는 그대로 이어진다.
   * 지금 재생 중인 모션은 새 모습의 같은 모션으로 이어서 갈아 끼우므로, 기술을 쓰는 중에 진화해도 끊기지 않는다.
   * (특성이 바뀌므로 그 특성이 등장·날씨에 반응하는 처리는 부르는 쪽이 맡는다.)
   */
  megaEvolve(): boolean {
    const mega = this.mega;
    if (!mega || this.megaed) return false;
    this.megaed = true;
    // 쓰러질 때 되돌릴 수 있게 원래 모습을 기억해 둔다 (HP 는 그대로 두고 최대 HP 만 늘어난다).
    this.baseLook = {
      entry: this.entry,
      sprites: this.ownSprites,
      name: this.name,
      types: this.types,
      stats: this.stats,
      maxHp: this.maxHp,
      ability: this.ability,
    };
    this.entry = mega.entry;
    this.ownSprites = mega.sprites;
    this.sprites = mega.sprites;
    this.name = mega.entry.ko;
    this.types = mega.entry.types;
    this.baseTypes = mega.entry.types;
    // 종족값은 메가진화한 것으로 바뀌고, 레벨·성격·노력치는 그대로 쓴다.
    this.stats = calcStats(mega.entry, { ...this.build, base: baseStatsOf(mega.entry) });
    this.maxHp = this.stats.hp;
    this.applyInjuryHp();
    this.hp = Math.min(this.hp, this.maxHp);
    // 메가진화한 모습의 특성으로 바뀐다 (원작과 같다). 원래 특성이 기억해 둔 값은 지운다.
    this.ability = mega.entry.abilities[0]?.id ?? null;
    this.abilityState = {};
    // 재생 중이던 모션을 그대로 이어서 갈아 끼운다 (시트마다 길이가 다르면 setAnimTick 이 맞춰 준다).
    const tick = this.animTick;
    this.anim = this.sprites.anims[this.animName];
    this.setAnimTick(tick);
    this.headOffset = Math.max(60, (this.sprites.anims.Idle.meta.frameHeight * SPRITE_SCALE * this.sprites.anims.Idle.meta.scale) / 2 + 6);
    return true;
  }

  /**
   * 폼 체인지로 바뀔 수 있는 모습들 (폼 id → 모습). 특성이 배틀 중에 바꾸는 것만 담는다 — 지닌 도구로 정해지는
   * 모습(오리진폼·플레이트 등)은 팀을 만들 때 처음부터 그 모습으로 나온다 (main.ts). Game 이 팀을 만들 때 채운다 (2026-10-28).
   */
  forms: Record<string, MegaLook> = {};
  /** 지금 폼 체인지한 모습의 id (원래 모습이면 null) */
  form: string | null = null;
  /** 폼 체인지하기 전의 모습 (원래 모습으로 돌아갈 때 쓴다) */
  private formBase: {
    entry: RosterEntry;
    sprites: SpriteSet;
    types: readonly string[];
    stats: StatBlock;
    maxHp: number;
  } | null = null;

  /**
   * 폼 체인지 (2026-10-28): 모습·타입·종족값을 id 의 모습으로(null 이면 원래 모습으로) 갈아 끼운다.
   * 메가진화와 같이 레벨·성격·노력치·랭크·상태이상·기술·PP·쿨타임·지닌 도구·**특성**은 그대로다(바꾸는 특성이 그대로 남아야 되돌린다).
   * 최대 HP 가 늘면 그만큼 지금 HP 도 는다(스웜체인지), 줄면 넘치는 만큼만 깎는다.
   * 메가진화했거나 변신 중이면 바꾸지 않는다. 일루전 중이면 그림은 흉내 내는 모습 그대로 둔다.
   * @returns 실제로 바뀌었으면 true
   */
  setForm(id: string | null): boolean {
    if (this.megaed || this.transformSnapshot || id === this.form) return false;
    const look = id === null ? this.formBase : this.forms[id];
    if (!look) return false;
    if (!this.formBase) {
      this.formBase = { entry: this.entry, sprites: this.ownSprites, types: this.baseTypes, stats: this.stats, maxHp: this.maxHp };
    }
    const before = this.maxHp;
    this.entry = look.entry;
    this.ownSprites = look.sprites;
    if (!this.disguise) this.sprites = look.sprites;
    if (id === null) {
      this.types = this.formBase.types;
      this.baseTypes = this.formBase.types;
      this.stats = this.formBase.stats;
    } else {
      this.types = look.entry.types;
      this.baseTypes = look.entry.types;
      this.stats = calcStats(look.entry, { ...this.build, base: baseStatsOf(look.entry) });
    }
    this.maxHp = this.stats.hp;
    this.applyInjuryHp();
    const gain = this.maxHp - before;
    this.hp = Math.max(0, Math.min(this.maxHp, this.hp + Math.max(0, gain)));
    this.form = id;
    // 재생 중이던 모션을 새 모습의 같은 모션으로 이어서 갈아 끼운다 (메가진화와 같다)
    const tick = this.animTick;
    this.anim = this.sprites.anims[this.animName] ?? this.sprites.anims.Idle;
    this.setAnimTick(tick);
    this.headOffset = Math.max(60, (this.sprites.anims.Idle.meta.frameHeight * SPRITE_SCALE * this.sprites.anims.Idle.meta.scale) / 2 + 6);
    if (id === null) this.formBase = null;
    return true;
  }

  /**
   * 메가진화한 채로 쓰러졌을 때 원래 모습으로 돌아간다. 기절 모션은 원래 모습의 것으로 재생된다.
   * 되살아나도 메가진화한 모습으로 돌아오지는 않는다 (한 배틀에 한 번뿐인 메가진화라서다).
   */
  private releaseMega(): void {
    const base = this.baseLook;
    if (!base) return;
    this.baseLook = null;
    this.entry = base.entry;
    this.ownSprites = base.sprites;
    // 일루전 중이면 흉내 내는 모습을 그대로 두고, 아니면 원래 모습으로 돌아간다.
    if (!this.disguise) this.sprites = base.sprites;
    this.name = base.name;
    this.types = base.types;
    this.baseTypes = base.types;
    this.stats = base.stats;
    this.maxHp = base.maxHp;
    this.applyInjuryHp();
    this.ability = base.ability;
    // 원래 특성으로 돌아왔으니 그 특성이 기억해 둔 값은 지운다.
    this.abilityState = {};
    this.animName = 'Idle';
    this.anim = this.sprites.anims.Idle;
    this.setAnimTick(0);
    this.headOffset = Math.max(60, (this.sprites.anims.Idle.meta.frameHeight * SPRITE_SCALE * this.sprites.anims.Idle.meta.scale) / 2 + 6);
  }

  /** 화면에 보이는 이름·레벨·타입. 일루전 중에는 흉내 내는 포켓몬의 것이다 */
  get shownName(): string {
    return this.disguise ? this.disguise.name : this.name;
  }

  get shownLevel(): number {
    return this.disguise ? this.disguise.level : this.level;
  }

  /** 화면에 보이는 성별. 일루전 중에는 흉내 내는 포켓몬의 것이다 */
  get shownGender(): Gender {
    return this.disguise ? this.disguise.gender : this.gender;
  }

  get shownTypes(): readonly string[] {
    return this.disguise ? this.disguise.baseTypes : this.types;
  }

  /** 일루전: other 의 모습으로 보이게 한다. null 이면 원래 모습으로 돌아온다. */
  setDisguise(other: Pokemon | null): void {
    if (this.disguise === other) return;
    this.disguise = other;
    this.sprites = other ? other.ownSprites : this.ownSprites;
    this.anim = this.sprites.anims[this.animName];
    this.setAnimTick(0);
    this.headOffset = Math.max(60, (this.sprites.anims.Idle.meta.frameHeight * SPRITE_SCALE * this.sprites.anims.Idle.meta.scale) / 2 + 6);
  }

  /** 벤치에서 싸울 수 있는 팀원들. 그 수는 팀 줄에 보이는 정보라 상대 AI 도 안다 */
  get bench(): Pokemon[] {
    return this.squad.members.filter((p) => p !== this && p.alive);
  }

  /** 집단구타에 힘을 보태는 팀원: 쓰러지지 않았고 상태이상이 없는 포켓몬 (자신은 늘 낀다) */
  get helpers(): Pokemon[] {
    return this.squad.members.filter((p) => p === this || (p.alive && p.ailment === null));
  }

  /** 쓰러진 포켓몬을 되살린다 (회생의기도). 벤치에 그대로 있고, 상태이상은 없어진다. */
  /** 허리 부상 배율을 현재 최대 HP에 적용 (메가진화·변신 복귀 뒤에도 다시 부른다) */
  applyInjuryHp(): void {
    if (this.injuryHpScale === 1) return;
    this.maxHp = Math.max(1, Math.floor(this.maxHp * this.injuryHpScale));
    this.hp = Math.min(this.hp, this.maxHp);
  }

  revive(hp: number): void {
    if (this.alive) return;
    this.state = 'idle';
    this.hp = Math.max(1, Math.min(this.maxHp, Math.floor(hp)));
    this.cureAilment();
    this.play('Idle');
  }

  /** 이 기술의 PP 를 하나 더 쓴다 (프레셔). */
  restorePp(): void {
    if (!this.spentMoves) this.pp = [...this.maxPp];
  }

  get alive(): boolean {
    return this.state !== 'faint';
  }

  /** 땅에 닿아 있는지: 비행 타입이 아니고 떠 있는 특성(부유)도 아니다. 필드의 효과는 이쪽만 받는다. */
  get grounded(): boolean {
    const effect = effectOf(this);
    // 사우전드애로에 맞아 지면에 묶였으면 비행 타입·부유여도 땅에 닿은 것으로 친다.
    if (this.groundedTicks > 0) return true;
    // 검은철구를 들면 비행 타입이나 부유여도 땅에 닿는다.
    // 날개쉬기 중에는 비행 타입이 빠져 땅에 내려앉는다 (부유는 그대로 떠 있다).
    const flying = this.types.includes('Flying') && this.roostTicks <= 0;
    return Boolean(effect.grounded) || (!flying && !effect.airborne);
  }

  /** 이 랭크를 원래대로 돌린다 (하양허브). */
  resetStage(stat: StageKey): void {
    this.stages[stat] = 0;
    this.stageTimers[stat] = 0;
  }

  /** 타입을 통째로 바꾼다 (물뿌리기·마법가루·반사타입 등). 교체해 나가면 원래대로 돌아간다. */
  setTypes(types: readonly string[]): void {
    const next = types.length > 0 ? [...new Set(types)].slice(0, 2) : ['Normal'];
    if (next.length === this.types.length && next.every((type, i) => this.types[i] === type)) return;
    this.types = next;
    if (next.length === 1) this.events.push({ kind: 'typeChange', type: next[0] });
  }

  /** 타입을 하나 덧붙인다 (저주받은숲·핼러윈). 이미 두 개면 뒤의 것을 바꾼다. */
  addType(type: string): boolean {
    if (this.types.includes(type)) return false;
    this.setTypes(this.types.length >= 2 ? [this.types[0], type] : [...this.types, type]);
    return true;
  }

  /** 특성을 바꾼다 (고민씨·단순빔·트레이스 등). 그 특성이 기억하던 값은 지운다. */
  setAbility(id: string | null): void {
    if (this.ability === id) return;
    this.ability = id;
    this.abilityState = {};
  }

  /** 랭크 변화를 전부 맞바꾼다 (하트스왑). */
  swapStats(a: BattleStat, b: BattleStat): void {
    [this.stats[a], this.stats[b]] = [this.stats[b], this.stats[a]];
  }

  /** 상대와 같은 능력치 실수치를 맞바꾼다 (스피드스왑). */
  swapStat(stat: BattleStat, other: Pokemon): void {
    [this.stats[stat], other.stats[stat]] = [other.stats[stat], this.stats[stat]];
  }

  /** 능력치 실수치 두 개를 평균으로 맞춘다 (가드셰어·파워셰어). */
  averageStats(a: BattleStat, b: BattleStat, other: Pokemon): void {
    const first = Math.floor((this.stats[a] + other.stats[a]) / 2);
    const second = Math.floor((this.stats[b] + other.stats[b]) / 2);
    this.stats[a] = first;
    this.stats[b] = second;
    other.stats[a] = first;
    other.stats[b] = second;
  }

  /** 랭크 변화 두 개를 맞바꾼다 (가드스왑·파워스왑). */
  swapStages(a: StageKey, b: StageKey, other: Pokemon): void {
    [this.stages[a], other.stages[a]] = [other.stages[a], this.stages[a]];
    [this.stages[b], other.stages[b]] = [other.stages[b], this.stages[b]];
    [this.stageTimers[a], other.stageTimers[a]] = [other.stageTimers[a], this.stageTimers[a]];
    [this.stageTimers[b], other.stageTimers[b]] = [other.stageTimers[b], this.stageTimers[b]];
  }

  /** 랭크 변화를 전부 맞바꾼다 (하트스왑). */
  swapAllStages(other: Pokemon): void {
    for (const stat of STAGE_KEYS) {
      [this.stages[stat], other.stages[stat]] = [other.stages[stat], this.stages[stat]];
      [this.stageTimers[stat], other.stageTimers[stat]] = [other.stageTimers[stat], this.stageTimers[stat]];
    }
  }

  /** 급소율을 올린다 (드래곤체어). 이미 올라가 있으면 더 올리지 않는다. */
  boostCrit(stage: number): void {
    if (stage <= this.critBoost) return;
    this.critBoost = stage;
    this.critBoostTicks = STATS.stageTicks;
  }

  /** 변신 중인지 (앙코르·괴짜가 같은 상대를 두 번 베끼지 않게) */
  get transformed(): boolean {
    return this.transformSnapshot !== null;
  }

  /**
   * 변신: 상대의 모습·타입·특성·능력치·기술·랭크·급소 상태·성별·몸무게를 베낀다.
   * HP·레벨·도구·친밀도·상태이상은 그대로 둔다 (자료/data/변신.json).
   */
  transformInto(target: Pokemon): boolean {
    if (this.transformSnapshot) return false;
    this.transformSnapshot = {
      stats: { ...this.stats },
      types: this.types,
      baseTypes: this.baseTypes,
      ability: this.ability,
      abilitySuppressed: this.abilitySuppressed,
      abilityState: { ...this.abilityState },
      moves: [...this.moves],
      pp: [...this.pp],
      maxPp: [...this.maxPp],
      moveCooldowns: [...this.moveCooldowns],
      entry: this.entry,
      ownSprites: this.ownSprites,
      sprites: this.sprites,
      name: this.name,
      gender: this.gender,
      shiny: this.shiny,
      weightScale: this.weightScale,
    };
    // HP 는 메타몽 자신의 현재 HP·최대 HP 를 그대로 둔다.
    this.stats = { ...target.stats, hp: this.stats.hp };
    this.types = target.types;
    this.baseTypes = target.baseTypes;
    this.ability = target.ability;
    // 위액 같은 봉인은 따라가지 않는다 (사용자 결정). 특성이 기억하던 값도 새 특성 것으로 비운다.
    this.abilitySuppressed = false;
    this.abilityState = {};
    // 모습·폼·성별·이로치·몸무게까지 상대의 현재 모습을 따른다.
    this.entry = target.entry;
    this.ownSprites = target.ownSprites;
    this.sprites = target.sprites;
    this.name = target.name;
    this.gender = target.gender;
    this.shiny = target.shiny;
    this.weightScale = target.weightScale;
    this.moves = target.moves.map((move) => move);
    // 기술마다 PP 는 5 로 시작한다 (원래 최대 PP 가 5보다 작으면 그 값). 발버둥은 무한.
    this.maxPp = target.moves.map((_, i) =>
      target.maxPp[i] === Infinity ? Infinity : Math.min(5, target.maxPp[i] ?? 5),
    );
    this.pp = [...this.maxPp];
    this.moveCooldowns = target.moves.map(() => 0);
    this.lastUsedIndex = -1;
    this.waitTotals = target.moves.map(() => 0);
    // 랭크·급소율·피격 횟수까지 복사한다.
    for (const stat of STAGE_KEYS) {
      this.stages[stat] = target.stages[stat];
      this.stageTimers[stat] = target.stageTimers[stat];
    }
    this.critBoost = target.critBoost;
    this.critBoostTicks = target.critBoostTicks;
    this.sureCritTicks = target.sureCritTicks;
    this.timesHit = target.timesHit;
    // 사슬묶기는 변신 직후 풀린다. 앙코르·트집은 이어지고, 앙코르가 가리키는 기술이
    // 새 목록에 없으면 앙코르가 끝날 때까지 발버둥만 쓴다.
    this.disabledMove = null;
    this.disabledTicks = 0;
    if (this.lockedMove && (this.lockedMove.id === 'transform' || !this.moves.includes(this.lockedMove))) {
      this.lockedMove = null;
    }
    if (this.encoreTicks > 0 && this.encoreMove && !this.moves.includes(this.encoreMove)) {
      this.enterEncoreStruggle();
    }
    // 재생 중이던 모션을 새 그림에서 이어서 보여 준다.
    const tick = this.animTick;
    this.anim = this.sprites.anims[this.animName];
    this.setAnimTick(tick);
    this.headOffset = Math.max(60, (this.sprites.anims.Idle.meta.frameHeight * SPRITE_SCALE * this.sprites.anims.Idle.meta.scale) / 2 + 6);
    return true;
  }

  /** 앙코르가 가리키는 기술이 사라졌을 때: 앙코르가 끝날 때까지 발버둥 하나만 남긴다. */
  private enterEncoreStruggle(): void {
    if (this.encoreStruggleSnapshot) return;
    this.encoreStruggleSnapshot = {
      moves: [...this.moves],
      pp: [...this.pp],
      maxPp: [...this.maxPp],
      moveCooldowns: [...this.moveCooldowns],
      lastUsedIndex: this.lastUsedIndex,
      waitTotals: [...this.waitTotals],
    };
    const struggle = resolveMoves([])[0];
    this.moves = [struggle];
    this.pp = [Infinity];
    this.maxPp = [Infinity];
    this.moveCooldowns = [0];
    this.lastUsedIndex = -1;
    this.waitTotals = [0];
    this.lockedMove = null;
  }

  /** 앙코르가 끝났을 때: 잠시 맡겨 둔 복사 기술 목록을 되돌린다. */
  private leaveEncoreStruggle(): void {
    const saved = this.encoreStruggleSnapshot;
    if (!saved) return;
    this.encoreStruggleSnapshot = null;
    this.moves = saved.moves;
    this.pp = saved.pp;
    this.maxPp = saved.maxPp;
    this.moveCooldowns = saved.moveCooldowns;
    this.lastUsedIndex = saved.lastUsedIndex;
    this.waitTotals = saved.waitTotals;
    this.lockedMove = null;
  }

  /** 변신을 풀고 원래 모습으로 돌아간다 (교체·기절할 때). */
  private restoreTransform(): void {
    const saved = this.transformSnapshot;
    if (!saved) return;
    this.transformSnapshot = null;
    // 발버둥으로 잠시 바꿔 둔 목록은 버린다 (원래 메타몽 기술로 돌아가므로).
    this.encoreStruggleSnapshot = null;
    this.stats = saved.stats;
    this.types = saved.types;
    this.baseTypes = saved.baseTypes;
    this.ability = saved.ability;
    this.abilitySuppressed = saved.abilitySuppressed;
    this.abilityState = saved.abilityState;
    this.moves = saved.moves;
    this.pp = saved.pp;
    this.maxPp = saved.maxPp;
    this.moveCooldowns = saved.moveCooldowns;
    this.entry = saved.entry;
    this.ownSprites = saved.ownSprites;
    this.sprites = saved.sprites;
    this.name = saved.name;
    this.gender = saved.gender;
    this.shiny = saved.shiny;
    this.weightScale = saved.weightScale;
    // 교체 공통 규칙: 랭크·급소율·피격 횟수는 초기화한다.
    for (const stat of STAGE_KEYS) {
      this.stages[stat] = 0;
      this.stageTimers[stat] = 0;
    }
    this.critBoost = 0;
    this.critBoostTicks = 0;
    this.sureCritTicks = 0;
    this.timesHit = 0;
    this.lockedMove = null;
    this.lastUsedIndex = -1;
    this.waitTotals = saved.moves.map(() => 0);
    this.anim = this.sprites.anims[this.animName];
    this.setAnimTick(0);
    this.headOffset = Math.max(60, (this.sprites.anims.Idle.meta.frameHeight * SPRITE_SCALE * this.sprites.anims.Idle.meta.scale) / 2 + 6);
  }

  /** 스스로 혼란에 빠진다 (역린·난동부리기·꽃잎댄스의 마지막). */
  selfConfuse(): boolean {
    if (this.confusionTicks > 0) return false;
    this.confusionTicks = randomBetween(STATS.confusionTicks);
    this.confusionAge = 0;
    this.events.push({ kind: 'confused' });
    return true;
  }

  /** 지금 기술을 쓰는 중인지 (기습·기선제압이 본다) */
  get attackingNow(): boolean {
    return this.state === 'attack';
  }

  /** 지금 쓰는 기술의 우선도 (기선제압이 본다) */
  get currentPriority(): number {
    return this.currentMove?.priority ?? 0;
  }

  /** 이 기술을 알고 있는지 (봉인·흉내내기) */
  knows(id: string): boolean {
    return this.moves.some((move) => move.id === id);
  }

  /** 마지막으로 발동한 기술의 칸 번호 (흉내내기·따라하기가 그 칸을 바꾼다). */
  get lastUsedSlot(): number {
    return this.lastUsedIndex;
  }

  /** 시전 대기 중인지 (기술을 시작했지만 아직 돌진·발사 동작에 들어가지 않음) */
  get charging(): boolean {
    return this.state === 'attack' && this.chargeLeft > 0;
  }

  /**
   * 지금 쓸 수 있는 기술이 발버둥뿐인지: PP 를 전부 썼거나(spentMoves), 기술이 전부 PP 0 인 채로
   * 교체해 나왔거나, 고정된 기술(구애 시리즈)의 PP 가 떨어져 그 자리가 발버둥으로 바뀐 상태.
   * 교체해 나가면 고정은 풀리지만, PP 를 전부 쓴 쪽은 그대로다.
   */
  get struggling(): boolean {
    if (this.encoreStruggleSnapshot !== null) return true;
    if (this.spentMoves !== null || this.pp.every((left) => left <= 0)) return true;
    return this.lockedMove?.id === STRUGGLE_ID;
  }

  get level(): number {
    return this.build.level;
  }

  /** 친밀도 0~255 (은혜갚기·화풀이의 위력을 정한다) */
  get friendship(): number {
    return this.build.friendship;
  }

  /** 연속 공격에서 아직 남은 타격 수 (지금 기술을 쓰는 중이 아니면 0) */
  get remainingHits(): number {
    return this.state === 'attack' ? this.hitsLeft : 0;
  }

  /**
   * 연속 공격을 그 자리에서 끝낸다 (타격이 하나 빗나갔을 때).
   * 이미 나간 타격은 그대로 두고, 남은 타격만 취소한다.
   */
  stopHits(): void {
    if (this.hitsLeft <= 0) return;
    this.hitsLeft = 0;
    this.comboTimer = 0;
  }

  /** 원작의 '한 턴'만큼 기다리지 않고 곧바로 다음 기술을 쓸 수 있게 한다 (지휘·당신먼저). */
  hasten(): void {
    this.cooldown = 0;
    for (let i = 0; i < this.moveCooldowns.length; i++) this.moveCooldowns[i] = 0;
  }

  /** 상대의 기술을 맞을 때까지 기다리는 시간을 늘린다 (순서미루기). */
  delay(ticks: number): void {
    this.cooldown = Math.max(this.cooldown, ticks);
  }

  /**
   * 랭크·상태이상·특성을 반영한 현재 능력치.
   * @param ignoreStages 랭크 변화를 빼고 본다 (천진을 상대할 때)
   */
  stat(key: BattleStat, ignoreStages = false): number {
    const effect = effectOf(this);
    const injury = (this.injuryStages as Partial<Record<BattleStat, number>>)[key] ?? 0;
    // 부상 랭크는 이미 음수(-2)로 들어 있으므로 더한다 (2026-10-26: 빼서 오히려 +2 랭크가 되던 버그)
    const stage = Math.max(-6, Math.min(6, this.stages[key] + injury));
    let value = this.stats[key] * (ignoreStages ? 1 : stageMultiplier(stage));
    if (key === 'spe' && this.ailment === 'par' && !effect.ignoreParSpeed) value *= 0.5;
    // 순풍: 이 쪽의 스피드가 2배가 된다 (이동 속도와 기술 발동 시간이 같이 빨라진다).
    if (key === 'spe' && tailwindNow(this.side)) value *= 2;
    if (effect.stat) value *= effect.stat(this, key);
    return Math.max(1, Math.floor(value));
  }

  /** 현재 이동 속도 (px/틱) */
  get speed(): number {
    return moveSpeedOf(this.stat('spe'), this.level);
  }

  /**
   * 지금의 몸무게 (kg). 무게로 위력이 정해지는 기술(풀묶기·안다리걸기·헤비봄버·히트스탬프)과
   */
  get weightKg(): number {
    const id = this.entry.dataId;
    const base = (id ? DATA.weights[id] : undefined) ?? 50;
    const scale = this.weightScale * (effectOf(this).weightScale ?? 1);
    return Math.max(0.1, base * scale);
  }

  /** 대쉬 중인지 (정해진 방향으로 지나가는 중). 다른 상태로 넘어가면 대쉬는 끝난 것으로 본다 */
  get dashing(): boolean {
    return this.state === 'dash' && this.dashTicks > 0;
  }

  /**
   * 지수(dashRatioExponent)만큼만 반영한다. AI 가 어느 쪽으로 뛸지 고를 때 쓴다.
   */
  get dashDistance(): number {
    return STATS.dashSpeed * STATS.dashTicks * this.speedRatio ** STATS.dashRatioExponent;
  }

  /** 내 스피드 배율 (1 = 기준 스피드). 이동 속도·대쉬가 여기서 나온다 */
  private get speedRatio(): number {
    return speedRatioOf(this.stat('spe'), this.level);
  }

  hasMoveCategory(category: MoveDef['category']): boolean {
    return this.moves.some((move) => move.category === category);
  }

  /** 기술 목록을 정하고 쿨타임과 PP 를 처음 상태로 채운다. */
  private setMoves(moves: MoveDef[]): void {
    this.moves = moves;
    this.moveCooldowns = moves.map(() => 0);
    this.pp = moves.map((move) => (move.id === STRUGGLE_ID ? Infinity : move.pp));
    this.maxPp = [...this.pp];
    this.lastUsedIndex = -1;
    this.waitTotals = moves.map(() => 0);
  }

  /** 지금 쓰고 있는 기술 */
  /**
   * 방금 쓴 기술은 공통 쿨타임까지 포함하고, 나머지는 자기 쿨타임만 센다.
   * (공통 쿨타임을 전부에 넣으면 기술 하나 쓸 때마다 네 상자가 한꺼번에 변한다.)
   */
  private waitOf(index: number): number {
    const own = this.moveCooldowns[index];
    return index === this.lastUsedIndex ? Math.max(own, this.cooldown) : own;
  }

  /** 이 기술을 다시 쓸 수 있을 때까지 얼마나 찼는지 (0 = 방금 썼음, 1 = 쓸 수 있음) */
  readyProgress(index: number): number {
    // 방금 발동해서 아직 후딜 중인 기술: 공통 쿨타임은 후딜이 끝나야 걸리므로, 그때까지는 비워 둔다.
    // (여기서부터 채우면 공통 쿨타임이 걸리는 순간 다시 0 으로 돌아가 보인다.)
    if (index === this.lastUsedIndex && this.state === 'attack' && this.currentMoveIndex === index) {
      return 0;
    }
    const wait = this.waitOf(index);
    if (wait <= 0) return 1;
    return 1 - wait / Math.max(this.waitTotals[index], wait);
  }

  /** 스스로 움직일 수 없는 상태 (뿌리박기·대타출동). 제자리에서 방향만 바꾼다. */
  get immobile(): boolean {
    return this.rootTicks > 0 || this.subHp > 0;
  }

  /** 현재 애니메이션 시트에서 쓸 행. 방향이 하나뿐인 시트(Sleep 등)는 첫 행을 쓴다. */
  get row(): number {
    return this.dir < this.anim.rows ? this.dir : 0;
  }

  /** 현재 프레임의 그림자 위치 (프레임 중심 대비, 화면 픽셀) */
  shadowOffset(): [number, number] {
    // 대타 인형은 자기 그림 크기가 따로라 그림자도 발밑 한가운데에 둔다.
    if (this.subHp > 0) return [0, 0];
    const frames = this.anim.meta.durations.length;
    const i = (this.row * frames + this.frame) * 2;
    return [
      this.anim.shadow[i] * SPRITE_SCALE * this.anim.meta.scale,
      this.anim.shadow[i + 1] * SPRITE_SCALE * this.anim.meta.scale,
    ];
  }

  /**
   * 그림을 빌려 쓰는 모션(걷기 그림 하나뿐인 메가진화 모습)에 얹는 흔들기.
   * 이동량은 스프라이트 픽셀, 회전은 도 단위라 그리는 쪽에서 SPRITE_SCALE 을 곱해 쓴다.
   */
  motionPose(): Pose {
    if (this.anim.procedural === null) return NO_POSE;
    // 흔들리는 크기는 그림 크기에 맞춘다 (큰 포켓몬은 크게). 새 그래픽처럼 칸이 커졌으면
    // 화면 배율(meta.scale)로 나눠 예전과 같은 세계 크기의 흔들림이 되게 한다.
    const unit = Math.max(1 / this.anim.meta.scale, this.anim.meta.frameHeight * 0.02);
    switch (this.anim.procedural) {
      case 'idle': {
        // 제자리에서 숨쉬듯 오르내린다 (한 바퀴 도는 동안 두 번).
        const cycle = (this.animTick / Math.max(1, this.anim.meta.totalTicks)) * Math.PI * 4;
        return { dx: 0, dy: -Math.abs(Math.sin(cycle)) * unit, rotate: 0 };
      }
      case 'attack': {
        // 다 갔거나, 벽에 막혀 한 발짝도 못 갔으면 남은 시간을 채우지 않고 끝낸다
        const [vx, vy] = DIR_VECTORS[this.dir];
        const forward = this.hitDone
          ? Math.max(0, 1 - (this.attackTick - this.lastStrikeTick) / Math.max(1, this.recoverTicks))
          : -Math.min(1, this.attackTick / Math.max(1, this.attackWindup)) * 0.6;
        const reach = forward * unit * 3;
        return { dx: vx * reach, dy: vy * reach * 0.4, rotate: forward * 6 * vx };
      }
      default: {
        // 맞은 방향으로 밀린 채 떨린다. 경직이 끝나 갈수록 잦아든다.
        const fade = Math.min(1, this.hurtTimer / 10);
        const shake = Math.sin(this.hurtTimer * 0.9) * unit * fade;
        return { dx: this.knockX * 1.5 + shake, dy: this.knockY * 0.6, rotate: this.knockX * 1.2 };
      }
    }
  }

  /** 근접 타격 판정의 중심: 바라보는 방향으로 돌진한 위치 */
  strikePoint(): [number, number] {
    // 대타 인형은 몸을 내밀지 않는다.
    if (this.subHp > 0) return [this.x, this.y];
    const [vx, vy] = DIR_VECTORS[this.dir];
    return [this.x + vx * STATS.lunge, this.y + vy * STATS.lunge];
  }

  private play(name: AnimName): void {
    if (this.animName === name) return;
    this.animName = name;
    this.anim = this.sprites.anims[name];
    this.setAnimTick(0);
  }

  private setAnimTick(tick: number): void {
    const { totalTicks, frameStarts } = this.anim.meta;
    this.animTick = Math.max(0, Math.min(totalTicks - 1, Math.floor(tick)));
    let frame = frameStarts.length - 1;
    while (frame > 0 && frameStarts[frame] > this.animTick) frame--;
    this.frame = frame;
  }

  /** 애니메이션을 한 틱 진행한다. 반복하지 않는 경우 끝에서 멈춘다. */
  private advance(loop: boolean): void {
    // 그림을 빌려 쓰는 Idle·Hurt 는 세 틱에 한 번만 흘려보낸다 (걸어 다니는 것처럼 보이지 않게).
    const kind = this.anim.procedural;
    if (kind === 'idle' || kind === 'hurt') {
      this.slowTick = (this.slowTick + 1) % 3;
      if (this.slowTick !== 0) return;
    }
    const next = this.animTick + 1;
    this.setAnimTick(loop && next >= this.anim.meta.totalTicks ? 0 : next);
  }

  /**
   * 기술 모션을 이 기술의 선딜/후딜에 맞춰 재생한다.
   * 시트의 HitFrame 이전 구간은 선딜 동안, 이후 구간은 후딜 동안 흐르도록 속도를 조절한다.
   */
  private syncAttackAnim(): void {
    const { hitFrame, frameStarts, totalTicks } = this.anim.meta;
    const hitIndex = Math.min(hitFrame ?? frameStarts.length >> 1, frameStarts.length - 1);
    const hitStart = frameStarts[hitIndex];
    if (!this.hitDone) {
      this.setAnimTick((this.attackTick / this.attackWindup) * hitStart);
    } else if (this.hitsLeft > 0) {
      // 연속 공격: 다음 타격을 위해 자세를 절반쯤 되돌렸다가 다시 내지른다.
      const t = 1 - this.comboTimer / STATS.multiHitInterval;
      this.setAnimTick(hitStart * (0.5 + 0.5 * t));
    } else {
      const t = (this.attackTick - this.lastStrikeTick) / this.recoverTicks;
      this.setAnimTick(hitStart + t * (totalTicks - hitStart));
    }
  }

  /**
   * 이 포켓몬이 기술을 쓸 때의 날씨. 메가솔라는 실제 날씨와 상관없이 쾌청으로 친다 (2026-10-31).
   * 필드 날씨 자체(다른 포켓몬·기술)는 바뀌지 않는다.
   */
  moveWeather(): Weather | null {
    return effectOf(this).sunMoves ? 'sun' : weatherNow();
  }

  /** 현재 기술의 선딜 (틱) */
  windupTicks(move: MoveDef): number {
    // 트릭룸: 느린 쪽이 기술을 먼저 낸다 (상대와의 빠르기를 뒤집어 발동 시간을 정한다).
    const { windup } = attackTimingOf(
      this.stat('spe'),
      this.level,
      trickRoomNow(),
      this.foe?.stat('spe'),
    );
    // 원작에서 우선도를 바꾸는 특성은 발동 시간을 바꾼다.
    // 그래스슬라이더: 그래스필드 위에서는 우선도 +1 → 발동 시간이 절반 (2026-11-02)
    const glide = move.id === 'grassyglide' && terrainNow() === 'grassy' && this.grounded ? 0.5 : 1;
    const scale = (effectOf(this).windup?.(this, move) ?? 1) * glide;
    return Math.max(1, Math.round(((windup * moveWindup(move, this.moveWeather())) / STATS.attackWindup) * scale));
  }

  /**
   * 이 기술의 시전 대기 (틱). 스피드와는 상관없지만, 발동 시간을 바꾸는 특성(짓궂은마음 등)은
   * 여기에도 적용한다. 변화기는 걸리는 시간이 거의 전부 시전 대기라서다.
   */
  chargeTicks(move: MoveDef): number {
    const effect = effectOf(this);
    const scale = effect.windup?.(this, move) ?? 1;
    // 파워풀허브: 한 턴 모으는 변화기(지오컨트롤)를 모으지 않고 쓴다 (허브는 start 에서 소모된다).
    const herb = effect.powerHerb && this.herbSkipsCharge(move) ? 1 / STATS.statusChargeTurnScale : 1;
    return Math.round(chargeTicksOf(move, this.moveWeather()) * scale * herb);
  }

  /** 파워풀허브가 시전 대기를 줄여 주는 변화기인지 (개발자 모드에서 시전 대기를 따로 정했으면 아니다) */
  private herbSkipsCharge(move: MoveDef): boolean {
    return move.category === 'Status' && move.chargeTurn && DATA.tuning[move.id]?.charge === undefined;
  }

  /** 기술을 시작해서 발동할 때까지 걸리는 시간 (틱): 시전 대기 + 발동 시간 */
  castTicks(move: MoveDef): number {
    return this.chargeTicks(move) + this.windupTicks(move);
  }

  /**
   * 근거리 기술을 시작해도 되는 거리. 선딜 동안 달려들어 닿을 수 있는 거리를 넘지 않는다.
   * (돌진이 느리거나 발동이 빠른 기술은 더 가까이 붙어야 한다.)
   */
  meleeEngageRange(move: MoveDef): number {
    // 대타출동 중에는 제자리에서 손이 닿는 거리까지만 쓴다.
    if (this.subHp > 0) return STATS.lunge + STATS.reach - 10;
    // 순간이동형은 달려들지 않으므로 돌진 속도와 상관없다.
    if (meleeStyle(move) === 'teleport') return STATS.teleportRange;
    // 일시무적형도 달려들지 않는다 (사라졌다가 상대 앞에 나타난다). 그동안 맞지도 않는다.
    if (meleeStyle(move) === 'vanish') return STATS.vanishRange;
    // 방사형도 달려들지 않는다. 파동이 닿는 범위의 조금 안쪽에서 쓴다.
    if (meleeStyle(move) === 'radial') {
      return Math.max(STATS.meleeStopDistance, moveRadius(move) - STATS.radialUseMargin);
    }
    // (닿는 반경 reach 보다 멀리까지) 달려든 자리에서 조금 어긋나도 맞는다.
    // 속박당해 달려들 수 없으면, 그 자리에서 손이 닿는 거리에 있을 때만 쓴다.
    if (this.rootTicks > 0) return STATS.lunge + STATS.reach - 10;
    const reachable = moveDashSpeed(move) * this.windupTicks(move) + STATS.meleeStopDistance + 40;
    return Math.min(STATS.meleeRange, reachable);
  }

  /**
   * 타격 한 번을 내보낸다. 순간이동형은 그 직전에 상대 앞으로 옮겨 간다
   * (연속 공격은 맞고 밀려난 상대 앞에 매번 다시 나타난다).
   * 일시무적형은 사라져 있다가 같은 자리로 나타나면서 타격한다 (숨은 것이 이때 풀린다).
   */
  private strike(move: MoveDef, aimX: number, aimY: number): void {
    const style = isMelee(move) ? meleeStyle(move) : null;
    if (style === 'teleport' || style === 'vanish') {
      const dx = aimX - this.x;
      const dy = aimY - this.y;
      const dist = Math.hypot(dx, dy);
      // 속박당했으면 옮겨 가지 못한다.
      if (dist > STATS.meleeStopDistance && !this.immobile) {
        const fromX = this.x;
        const fromY = this.y;
        this.x = aimX - (dx / dist) * STATS.meleeStopDistance;
        this.y = aimY - (dy / dist) * STATS.meleeStopDistance;
        // 순간이동형은 몸이 사라진 자리를 여기에 남긴다 (일시무적형은 감출 때 이미 남겼다).
        if (style === 'teleport' && this.strikeCount === 0) {
          this.events.push({ kind: 'blink', move, fromX, fromY });
        }
      }
      if (style === 'vanish') {
        // 일시무적형: 나타나면서 숨은 것이 풀린다 (연속 공격은 나타난 채로 이어서 때린다).
        // 나타난 자리에도 '쓰는 순간' 이펙트를 남긴다 (사라진 자리에는 감출 때 남겼다).
        this.vanishTicks = 0;
        this.events.push({ kind: 'blink', move, fromX: this.x, fromY: this.y });
      }
      if (dist > 0) this.dir = dirFromVector(dx, dy);
    }
    this.events.push({ kind: 'strike', move, index: this.strikeCount++ });
    this.hitsLeft--;
    this.lastStrikeTick = this.attackTick;
    this.comboTimer = STATS.multiHitInterval;
  }

  /** 기술 한 번 뒤의 공통 쿨타임. 매번 조금씩 달라서 두 포켓몬의 박자가 어긋난다. */
  private rollCooldown(): number {
    const scale = effectOf(this).cooldownScale ?? 1;
    return Math.round(STATS.cooldown * (0.8 + Math.random() * 0.5) * scale);
  }

  /**
   * 이동을 묶는다 (속박형). 이미 묶여 있으면 시간을 늘리지 않는다.
   * 늘어나면 계속 맞혀서 끝까지 못 움직이게 할 수 있다. 새로 묶였으면 true.
   */
  root(ticks: number): boolean {
    if (!this.alive || this.rootTicks > 0) return false;
    this.rootTicks = ticks;
    return true;
  }

  /** 지금 쓸 수 있는 기술인지: 속이기 같은 기술은 배틀이 시작된 직후에만 쓸 수 있다. */
  usableNow(move: MoveDef): boolean {
    // 변신 뒤 앙코르가 가리키던 기술이 사라졌으면 발버둥만 쓸 수 있다.
    if (this.encoreStruggleSnapshot) return move.id === STRUGGLE_ID;
    if (move.firstTurnOnly && this.age > STATS.firstTurnTicks) return false;
    // 트림은 나무열매를 먹은 뒤에만, 돌격조끼를 들면 변화기는 쓸 수 없다.
    if (move.item.needsAteBerry && !this.ateBerry) return false;
    if (move.category === 'Status' && effectOf(this).noStatusMoves) return false;
    // 잠꼬대는 잠들어 있을 때만 쓴다.
    if (move.sleepTalk && this.ailment !== 'slp') return false;
    // 사슬묶기: 지목된 기술을 쓸 수 없다.
    if (this.disabledMove !== null && move.id === this.disabledMove.id) return false;
    // 트집: 같은 기술을 두 번 연속 고를 수 없다.
    if (this.tormentTicks > 0 && this.lastUsedMove !== null && move.id === this.lastUsedMove.id) return false;
    // 봉인: 상대가 봉인한 기술은 쓸 수 없다.
    if (this.foe && this.foe.imprisonTicks > 0 && this.foe.knows(move.id)) return false;
    // 도발: 그동안 변화기를 쓸 수 없다.
    if (this.tauntTicks > 0 && move.category === 'Status') return false;
    // 지옥찌르기: 소리 계열 기술을 쓸 수 없다.
    if (this.soundBlockTicks > 0 && hasCat(move, 'sound')) return false;
    // 앙코르: 마지막에 쓴 기술만 되풀이한다.
    if (this.encoreTicks > 0 && this.encoreMove && move.id !== this.encoreMove.id) return false;
    return true;
  }

  /**
   * 구속기에 묶인다. 이미 묶여 있으면 시간을 늘리지 않는다 (속박형과 같은 이유). 새로 묶였으면 true.
   * @param hurts 묶인 동안 피해도 입는지
   */
  trap(ticks: number, hurts: boolean): boolean {
    if (!this.alive || this.trapTicks > 0) return false;
    this.trapTicks = ticks;
    this.trapHurts = hurts;
    this.trapTimer = 0;
    this.rootTicks = Math.max(this.rootTicks, ticks);
    return true;
  }

  /** 소금절이에 걸린다. 이미 걸려 있으면 달라지지 않는다. 새로 걸렸으면 true. */
  salt(turns: number): boolean {
    if (!this.alive || this.saltLeft > 0) return false;
    this.saltLeft = turns;
    this.saltTimer = 0;
    return true;
  }

  /** 자신에게 걸린 구속·속박·씨뿌리기를 푼다 (고속스핀). 풀린 것이 있으면 true. */
  free(): boolean {
    const held = this.trapTicks > 0 || this.rootTicks > 0 || this.seededBy !== null;
    this.trapTicks = 0;
    this.rootTicks = 0;
    this.seededBy = null;
    return held;
  }

  /** 걸려 있는 지속 효과의 시간을 센다. 돌 때가 되면 이벤트로 알리고, 양과 표시는 Game 이 맡는다. */
  private tickLingering(): void {
    if (this.trapTicks > 0) {
      this.trapTicks--;
      if (this.trapHurts && ++this.trapTimer >= STATS.trapDotTicks) {
        this.trapTimer = 0;
        this.events.push({ kind: 'linger', effect: 'trap' });
      }
    }
    if (this.seededBy && ++this.seedTimer >= STATS.turnTicks) {
      this.seedTimer = 0;
      this.events.push({ kind: 'linger', effect: 'leech' });
    }
    if (this.saltLeft > 0 && ++this.saltTimer >= STATS.turnTicks) {
      this.saltTimer = 0;
      this.saltLeft--;
      this.events.push({ kind: 'linger', effect: 'salt' });
    }
    if (this.syrupLeft > 0 && ++this.syrupTimer >= STATS.turnTicks) {
      this.syrupTimer = 0;
      this.syrupLeft--;
      this.events.push({ kind: 'linger', effect: 'syrup' });
    }
    if (this.regen > 0 && ++this.regenTimer >= STATS.turnTicks) {
      this.regenTimer = 0;
      this.events.push({ kind: 'linger', effect: 'regen' });
    }
    // 저주: 걸린 뒤 turnTicks 마다 최대 HP 의 1/4 을 잃는다.
    if (this.cursedBy && ++this.curseTimer >= STATS.turnTicks) {
      this.curseTimer = 0;
      this.events.push({ kind: 'linger', effect: 'curse' });
    }
    // 희망사항: turnTicks 뒤에 회복한다 (쓴 쪽이 교체해 나가도 남은 자리에서 회복한다).
    if (this.wishTicks > 0 && --this.wishTicks === 0) {
      this.events.push({ kind: 'linger', effect: 'wish' });
    }
  }

  // ---- 교체 ----

  /**
   * 필드에서 물러난다 (교체). 랭크 변화·혼란·씨뿌리기·구속처럼 나가면 풀리는 것을 전부 지운다.
   * HP·PP·상태이상·도구는 그대로 남고, 기술 쿨타임은 벤치에서도 흐른다 (benchedAt 으로 센다).
   */
  leaveField(tick: number): void {
    if (this.state === 'attack') this.endMove();
    // 하던 대쉬는 끝난다 (쿨타임은 벤치에서도 흐른다).
    this.endDash();
    for (const stat of STAGE_KEYS) this.resetStage(stat);
    this.confusionTicks = 0;
    this.seededBy = null;
    this.subHp = 0;
    this.lastTaken = null;
    this.counterTicks = 0;
    this.tauntTicks = 0;
    this.encoreMove = null;
    this.encoreTicks = 0;
    this.lastUsedMove = null;
    this.lastMoveTick = -1;
    this.healBlockTicks = 0;
    this.soundBlockTicks = 0;
    this.groundedTicks = 0;
    this.exposedTicks = 0;
    this.rageTicks = 0;
    this.timesHit = 0;
    this.firstMoveTicks = 0;
    this.saltLeft = 0;
    this.syrupLeft = 0;
    this.statRaisedTicks = 0;
    this.recentMoveTicks = 0;
    this.roostTicks = 0;
    this.trapTicks = 0;
    this.rootTicks = 0;
    this.regen = 0;
    this.endGuard();
    this.critBoost = 0;
    this.critBoostTicks = 0;
    this.sureCritTicks = 0;
    this.lockOnTicks = 0;
    this.lockOnTarget = null;
    this.lockedMove = null;
    // 고정된 기술의 PP 가 떨어져 발버둥으로 바꿔 둔 자리는 되돌린다 (다시 기술을 고를 수 있다).
    this.restoreSwappedMove();
    this.cudBerry = null;
    this.embargoTicks = 0;
    this.quickNext = false;
    this.accuracyNext = 1;
    this.itemState = {};
    this.toxCount = 1;
    this.blockedBy = null;
    this.selfBlock = false;
    this.ingrained = false;
    // 변신은 교체해 나가면 풀린다 (HP 는 그대로).
    this.restoreTransform();
    this.stockpile = 0;
    this.cursedBy = null;
    this.snatchTicks = 0;
    this.magicCoatTicks = 0;
    this.destinyBondTicks = 0;
    this.grudgeTicks = 0;
    this.tormentTicks = 0;
    this.disabledMove = null;
    this.disabledTicks = 0;
    this.imprisonTicks = 0;
    this.identifiedTicks = 0;
    this.magnetRiseTicks = 0;
    this.telekinesisTicks = 0;
    this.tarTicks = 0;
    this.electricChargeTicks = 0;
    this.uproarTicks = 0;
    this.wishTicks = 0;
    this.attractTicks = 0;
    this.electrifyTicks = 0;
    this.damagedTicks = 0;
    this.statLoweredTicks = 0;
    this.foeDamagedTicks = 0;
    this.finishOutrage(false);
    this.outragePendingConfuse = false;
    this.consecutiveUses = 0;
    this.bideTicks = 0;
    this.bideDamage = 0;
    this.biding = false;
    this.lastMoveFailed = false;
    this.perishTicks = 0;
    this.yawnTicks = 0;
    this.freshTicks = 0;
    this.pursuing = false;
    this.chargeBoost = false;
    this.setDisguise(null);
    // 특성으로 바뀐 타입과 특성은 원래대로 돌아간다. 벗겨진 탈·깨진 얼굴은 그대로다.
    this.types = this.baseTypes;
    this.ability = this.build.ability;
    this.abilitySuppressed = false;
    this.abilityState = this.abilityState.broken ? { broken: 1 } : {};
    this.entryTicks = 0;
    this.standby = false;
    this.cooldown = 0;
    this.invuln = 0;
    this.vanishTicks = 0;
    // 벤치로 물러나면 교체 연출은 끝난 것으로 본다 (나갈 때의 연출은 부르는 쪽이 새로 건다).
    this.swap = null;
    this.dashUses = 0;
    this.hurtTimer = 0;
    this.knockX = 0;
    this.knockY = 0;
    this.vx = 0;
    this.vy = 0;
    this.planned = null;
    this.mode = 'chase';
    this.underFire = false;
    this.events.length = 0;
    if (this.alive) this.state = 'idle';
    this.benchedAt = tick;
  }

  /**
   * 필드에 나온다 (교체해 들어오거나, 쓰러진 포켓몬 대신 나온다).
   * 잠듦·얼음, 그리고 교체해 들어온 직후에는 움직이지 못한다.
   * @param fresh 교체해 들어온 것인지 (쓰러진 포켓몬 대신 나온 것이 아니라). 선제공격 판정용
   */
  enterField(x: number, y: number, faceX: number, tick: number, stun: number, fresh: boolean): void {
    this.x = x;
    this.y = y;
    this.face(faceX, y);
  /** 벤치로 물러난 시점 (배틀 틱). 다시 나올 때 그동안 흐른 만큼 기술 쿨타임을 줄인다 */
    const rested = Math.max(0, tick - this.benchedAt);
    this.moveCooldowns = this.moveCooldowns.map((left) => Math.max(0, left - rested));
    // 대쉬 쿨타임도 같은 방식으로 벤치에서 흐른다.
    this.dashCooldown = Math.max(0, this.dashCooldown - rested);
    this.age = 0;
    this.sinceAttack = Infinity;
    this.entryTicks = stun;
    this.freshTicks = fresh ? STATS.stakeoutTicks : 0;
    this.firstMoveTicks = STATS.moveTurnTicks;
    this.lastMoveTick = -1;
    this.state = stun > 0 ? 'stun' : 'idle';
    this.play('Idle');
  }

  /**
   * [대기중] 에 들어간다.
   * @param cancel 쓰던 기술을 그 자리에서 그만둔다 (아직 발동 전이면 PP 와 쿨타임은 그대로다).
   *   상대가 쓰러져서 기다릴 때 그렇다. 상대가 기술·도구로 교체해 나가는 것을 기다릴 때는
   *   하던 것을 그대로 멈춰 두었다가 이어서 한다.
   */
  enterStandby(cancel: boolean): void {
    this.standby = true;
    if (!cancel) return;
    if (this.state === 'attack') this.endMove();
    // 하던 대쉬도 그 자리에서 끝난다 (상대가 쓰러져 기다릴 때는 대쉬할 이유가 없다).
    this.endDash();
    if (this.alive && this.state !== 'stun') this.state = 'idle';
    this.knockX = 0;
    this.knockY = 0;
    this.play('Idle');
  }

  /**
   * 지금 쓰던 기술을 그 자리에서 취소한다 (메가진화를 눌렀을 때).
   * 아직 발동 전이면 PP·기술 쿨타임은 그대로인 채 기술만 사라진다 (끊긴 것과 달리 그 기술을 잠그지도
   * 지금 쓰던 기술을 그 자리에서 취소한다 (메가진화를 눌렀을 때).
   */
  cancelMove(): void {
    if (this.state === 'attack') this.endMove();
    this.endDash();
    // 맞고 있거나 잠들어 있으면 그 모습 그대로 둔다 (자세만 서 있는 모습으로 바꾸지 않는다).
    if (this.alive && this.state !== 'stun' && this.state !== 'hurt') {
      this.state = 'idle';
      this.play('Idle');
    }
  }

  /**
   * 그래픽 연출(메가진화)이 흐르는 동안의 한 틱. 기술·이동·시간은 멈춘 채(Game 이 이 메서드만 부르고
   * update 는 부르지 않는다) 제자리에서 기다린다. 서 있는 모습은 계속 흘려보내서 그림이 멈춘 것처럼
   */
  standStill(): void {
    if (!this.alive || this.state === 'attack' || this.state === 'hurt' || this.state === 'dash') return;
    if (this.ailment === 'slp' || this.ailment === 'frz') {
      this.advance(true);
      return;
    }
    if (this.state === 'move') this.state = 'idle';
    this.play('Idle');
    this.advance(true);
  }

  /** 방어 태세에 들어간다 (방어류 기술이 발동했을 때). */
  startGuard(guard: GuardDef, ticks: number): void {
    this.guard = guard;
    this.guardTicks = ticks;
  }

  /** 방어가 깨진다 (방어를 깨는 기술에 맞았을 때). */
  endGuard(): void {
    this.guard = null;
    this.guardTicks = 0;
  }

  /**
   * 쓰던 기술이 끊긴다 (맞았거나 풀죽었을 때). 아직 기술을 쓰지 않았으면 아무 일도 하지 않는다.
   * - 발동 전에 끊긴 기술: PP 와 그 기술의 쿨타임은 그대로지만, 그 기술만 STATS.interruptLockTicks 동안
   *   잠근다. (경직만 풀리면 곧바로 같은 기술을 다시 지르면 끊는 의미가 없어진다. 다른 기술은 공통
   *   쿨타임만 지나면 쓸 수 있어서, 끊겨도 할 수 있는 일이 남아 있다.)
   * - 이미 발동한 뒤(후딜 중)에 끊긴 기술: 발동한 것이므로 기술을 마친 것과 같은 쿨타임이 돈다.
   */
  private interruptMove(): void {
    // 역린류는 중간에 맞아도 끝까지 나간다.
    if (this.outrageActive) return;
    if (this.state !== 'attack') return;
    const index = this.currentMoveIndex;
    const fired = this.hitDone;
    this.cooldown = fired ? this.rollCooldown() : Math.max(this.cooldown, STATS.interruptCooldown);
    this.endMove();
    // PP 가 전부 떨어져 발버둥으로 갈아 끼워졌을 수 있으므로, 그 뒤에 잠근다.
    if (!fired && index >= 0 && index < this.moveCooldowns.length) {
      this.moveCooldowns[index] = Math.max(this.moveCooldowns[index], STATS.interruptLockTicks);
    }
  }

  /**
   * 풀죽는다: 쓰던 기술이 무조건 끊기고 (아직 발동 전이면 PP 와 쿨타임은 그대로), 한동안 아무것도 못 한다.
   * 잠들었거나 얼어 있으면 달라질 것이 없으므로 걸리지 않는다. 걸렸으면 true.
   */
  flinch(): boolean {
    if (!this.alive || this.ailment === 'slp' || this.ailment === 'frz') return false;
    // 역린류를 쓰는 중에는 풀죽지 않는다.
    if (this.outrageActive) return false;
    if (this.state === 'attack') this.interruptMove();
    this.endDash();
    this.state = 'hurt';
    this.hurtTimer = Math.max(this.hurtTimer, STATS.flinchTicks);
    this.animName = 'Idle';
    this.play('Hurt');
    return true;
  }

  /**
   * 교체 연출(볼에서 나오기·볼로 들어가기)이 흐르는 중인지.
   * 이 동안에는 기술을 시작하지 못한다 — 처음 나올 때 볼에서 나오는 모션 중에 공격을 쓰던 것을 막는다.
   * (교체해 들어온 뒤의 경직 entryTicks 와는 별개다. 연출이 끝나도 경직이 남아 있으면 그만큼 더 기다린다.)
   */
  get swapping(): boolean {
    return this.swap !== null;
  }

  /** 기술을 시작했지만 아직 발동하지 않았는지 (시전 대기·선딜 중). 상대가 눈으로 볼 수 있는 정보다. */
  get windingUp(): boolean {
    return this.state === 'attack' && !this.hitDone;
  }

  /**
   * 지금 쓰는 기술이 발동하기까지 남은 틱 (시전 대기 + 선딜). 시전 중이 아니면 0.
   * 이 시간이 지나면 기술이 나가고, 그 전에 맞으면 끊긴다. 상대가 눈으로 보고 견제할 수 있는 정보다.
   */
  get castLeft(): number {
    if (this.state !== 'attack' || this.hitDone) return 0;
    return this.chargeLeft + Math.max(0, this.attackWindup - this.attackTick);
  }

  /** 지금 바로(동작 없이) 따라가때리기를 쓸 수 있으면 그 기술의 번호, 아니면 -1 */
  get pursuitIndex(): number {
    const busy =
      this.swapping ||
      this.state === 'attack' ||
      this.state === 'dash' ||
      this.state === 'hurt' ||
      this.state === 'stun' ||
      !this.alive;
    if (busy || this.cooldown > 0 || this.entryTicks > 0) return -1;
    return this.moves.findIndex(
      (move, i) =>
        Boolean(move.switch.pursuit) &&
        this.pp[i] > 0 &&
        this.moveCooldowns[i] <= 0 &&
        this.usableNow(move) &&
        (this.lockedMove === null || this.lockedMove === move),
    );
  }

  /** 동작 없이 곧바로 발동한 기술(따라가때리기)의 값을 치른다: PP, 쿨타임. */
  spendMove(index: number): void {
    const move = this.moves[index];
    this.pp[index]--;
    this.sinceAttack = 0;
    this.useSerial++;
    this.seenMoves.add(move.id);
    this.lastUsedMove = move;
    this.moveCooldowns[index] = moveCooldown(move);
    this.cooldown = this.rollCooldown();
    // PP 가 전부 떨어졌으면 발버둥으로 넘어간다.
    this.endMove();
    this.lastUsedIndex = index;
  }

  /** 이 기술의 PP 를 하나 더 쓴다 (프레셔). */
  spendPp(move: MoveDef): void {
    const index = this.moves.indexOf(move);
    if (index >= 0 && this.pp[index] > 0) this.pp[index]--;
  }

  /**
   * 이 기술의 쿨타임을 ticks 만큼 늘린다 (저주받은바디). 걸렸으면 true.
   * 방금 쓴 기술은 이미 자기 쿨타임이 돌고 있으므로, 그 위에 더해야 효과가 있다.
   * 이미 늘어나 있는 동안에는 다시 늘리지 않는다 (연속 공격에 겹쳐 걸리지 않게).
   */
  disableMove(move: MoveDef, ticks: number): boolean {
    const index = this.moves.indexOf(move);
    if (index < 0 || move.id === STRUGGLE_ID) return false;
    if (this.moveCooldowns[index] > moveCooldown(move)) return false;
    this.moveCooldowns[index] += ticks;
    return true;
  }

  /** 지금 맵의 이동 범위(박스) 안으로 자리를 묶는다 — 박스 밖은 벽이라 나가지 못한다. */
  private clampToField(): void {
    const field = fieldBox();
    this.x = Math.min(field.right, Math.max(field.left, this.x));
    this.y = Math.min(field.bottom, Math.max(field.top, this.y));
  }

  // ---- 대쉬 ----

  /**
   * 대쉬를 시작한다: 정해진 방향으로 정해진 거리만큼 빠르게 지나간다. 피해가 없고 기술도 아니라서
   * PP·기술 쿨타임에는 얽히지 않는다.
   * - 쿨타임은 기준 7초에서 스피드 배율에 따라 5~9초로 늘었다 줄었다 한다 (빠른 쪽이 자주 쓴다).
   * - 이동 거리는 배율의 제곱근만큼만 늘어난다 (그대로 곱하면 스피드 차이가 두 번 반영된다).
   * - 무적은 없다. 피하는 것은 순전히 몸을 옮겨 두는 것뿐이라 미리 뛰어야 뜻이 있다.
   */
  startDash(dx: number, dy: number): void {
    if (!this.alive || this.dashCooldown > 0 || this.dashing) return;
    const length = Math.hypot(dx, dy);
    if (length <= 0) return;
    const ratio = this.speedRatio;
    this.dashX = dx / length;
    this.dashY = dy / length;
    this.dashStep = STATS.dashSpeed * ratio ** STATS.dashRatioExponent;
    this.dashLeft = this.dashStep * STATS.dashTicks;
    this.dashTicks = STATS.dashTicks;
    this.dashCooldown = Math.round(dashCooldownFor(ratio));
    this.dashUses++;
    this.state = 'dash';
    this.face(this.x + this.dashX, this.y + this.dashY);
    this.play('Walk');
    this.events.push({ kind: 'dash' });
  }

  /**
   * 대쉬를 끝낸다: 거리를 다 갔거나, 벽에 막혔거나, 맞거나 묶였을 때.
   * (무적이 없어서 도중에 얻어맞으면 그 자리에서 끝난다.)
   */
  private endDash(): void {
    const wasDashing = this.state === 'dash' || this.dashTicks > 0;
    this.dashTicks = 0;
    this.dashLeft = 0;
    this.dashStep = 0;
    if (wasDashing && this.alive && this.state === 'dash') {
      this.state = 'idle';
      this.play('Idle');
    }
  }

  /** 기술을 그만둔다 (끝났거나 끊겼을 때). */
  private endMove(): void {
    // 구르기류: PP 가 떨어졌으면 남은 되풀이 없이 여기서 끝난다.
    const pacedMove = this.outrageActive && this.currentMove?.repeat?.paced ? this.currentMove : null;
    if (pacedMove && this.currentMoveIndex >= 0 && this.pp[this.currentMoveIndex] <= 0) this.outrageLeft = 0;
    // 역린류의 마지막 타격이 끝났으면 혼란에 빠지고 되풀이가 풀린다.
    // (첫 사용에서 뽑은 횟수를 다 채웠거나, 첫 타격이 곧 마지막인 경우까지 포함한다.)
    const endingOutrage = this.outrageActive && (this.outragePendingConfuse || this.outrageLeft <= 0);
    if (endingOutrage) {
      const index = this.currentMoveIndex;
      const move = this.currentMove;
      const confuse = this.outragePendingConfuse && this.outrageConfuse;
      this.outragePendingConfuse = false;
      this.finishOutrage(confuse);
      // 되풀이 중에는 쿨타임을 돌리지 않았으므로, 끝난 뒤에 한 번만 돌린다.
      if (move && index >= 0 && index < this.moveCooldowns.length) {
        const locked = effectOf(this).lockMove ? STATS.lockCooldownScale : 1;
        this.moveCooldowns[index] = Math.round(moveCooldown(move) * locked);
        this.cooldown = Math.round(
          this.rollCooldown() * (isRangedAttack(move) ? STATS.rangedCooldownScale : 1),
        );
      }
    } else if (pacedMove) {
      // 다음 되풀이: 구애스카프를 든 포켓몬이 같은 기술을 다시 쓸 수 있는 때
      // (공통 쿨타임과, 구애 고정으로 절반이 된 기술 쿨타임 중 늦게 끝나는 쪽)
      this.outrageNextAt = Math.max(this.pacedHitReadyAt, this.age + this.rollCooldown());
    }
    this.currentMove = null;
    this.currentMoveIndex = -1;
    this.planned = null;
    this.mode = 'retreat';
    // 일시무적형으로 사라져 있었다면 나타난다 (끊겨도 사라진 채로 남지 않게).
    this.vanishTicks = 0;
    // 역린류가 아직 남아 있으면 PP 가 떨어져도 발버둥으로 바꾸지 않는다 (끝난 뒤에 바꾼다).
    if (this.outrageActive) return;
    // PP 가 전부 떨어졌으면 이제부터 발버둥만 쓴다.
    if (!this.spentMoves && this.pp.every((left) => left <= 0)) {
      this.lockedMove = null;
      this.struggleSwap = null;
      this.spentMoves = this.moves.map((move, i) => ({ move, maxPp: this.maxPp[i] }));
      this.setMoves(resolveMoves([]));
      return;
    }
    // 고정된 기술(무아지경·구애 시리즈)의 PP 가 떨어졌으면 그 자리를 발버둥으로 바꾼다.
    // 고정은 교체해 나가야 풀리므로, 남은 기술이 있어도 발버둥으로 버틴다.
    const lockedIndex = this.lockedMove ? this.moves.indexOf(this.lockedMove) : -1;
    if (lockedIndex >= 0 && this.pp[lockedIndex] <= 0) this.swapInStruggle(lockedIndex);
  }

  /** 역린류의 되풀이를 끝낸다. 마지막이면 혼란에 빠진다. */
  private finishOutrage(confuse: boolean): void {
    this.outrageLeft = 0;
    this.outrageMoveIndex = -1;
    this.outrageNextAt = 0;
    this.outrageConfuse = false;
    this.outrageActive = false;
    this.outrageContinuing = false;
    if (confuse) this.selfConfuse();
  }

  /** 고정된 기술의 PP 가 다 떨어졌다: 그 자리를 발버둥으로 바꾼다 (교체해 나가면 되돌아온다). */
  private swapInStruggle(index: number): void {
    if (this.moves[index].id !== STRUGGLE_ID) {
      this.struggleSwap = { index, move: this.moves[index], maxPp: this.maxPp[index] };
    }
    const struggle = resolveMoves([])[0];
    this.moves[index] = struggle;
    this.pp[index] = Infinity;
    this.maxPp[index] = Infinity;
    // 이제 이 포켓몬이 쓸 수 있는 기술은 발버둥뿐이다 (고정이 이 자리만 통과시킨다).
    this.lockedMove = struggle;
  }

  /** 발버둥으로 바꿔 둔 자리를 원래 기술로 되돌린다 (교체해 나갈 때). PP 는 0 인 채로 돌아온다. */
  private restoreSwappedMove(): void {
    const swap = this.struggleSwap;
    if (!swap) return;
    this.struggleSwap = null;
    this.moves[swap.index] = swap.move;
    this.pp[swap.index] = 0;
    this.maxPp[swap.index] = swap.maxPp;
    // 발버둥을 쓰는 동안 흐른 쿨타임은 원래 기술의 것이 아니므로 지운다 (벤치에서 쉰 것과 같다).
    this.moveCooldowns[swap.index] = 0;
  }

  /**
   * 잠든 채로 쓸 수 있는 기술(잠꼬대)이 지시됐으면 시작한다. 시작했으면 true.
   * 원래는 잠들면 state 가 stun 이라 기술을 하나도 시작하지 못했다 (2026-10-31).
   */
  private startSleepTalk(intent: Intent): boolean {
    const index = intent.useMove;
    if (index === null) return false;
    const move = this.moves[index];
    if (!move?.sleepTalk) return false;
    // 교체해 나오는 중이거나 들어온 직후 딜레이 중에는 다른 기술과 마찬가지로 시작하지 않는다.
    if (this.swapping || this.entryTicks > 0) return false;
    if (this.pp[index] <= 0 || this.cooldown > 0 || this.moveCooldowns[index] > 0) return false;
    if (this.lockedMove && move !== this.lockedMove) return false;
    if (!this.usableNow(move)) return false;
    this.startMove(index);
    return true;
  }

  private startMove(index: number): void {
    const move = this.moves[index];
    // 작전의 시작 기술은 첫 시전에만 쓴다. 상대의 공격을 보고 반응해서 쓰는 방어류는 첫 시전으로 치지 않는다.
    if (!move.guard) this.openerPending = false;
    // 같은 기술을 연달아 쓴 횟수 (에코보이스·구르기)
    const continuing = index === this.lastUsedIndex;
    this.consecutiveUses = continuing ? this.consecutiveUses + 1 : 1;
    // 소란피기: 소란을 피우는 동안 아무도 잠들지 못한다. 원작 3턴 = 30초.
    if (move.id === 'uproar') this.uproarTicks = Math.max(this.uproarTicks, STATS.moveTurnTicks * 3);
    this.lastUsedIndex = -1;

    // 헤롱헤롱: 매번 절반 확률로 기술을 쓰지 못한다.
    if (this.attractTicks > 0 && Math.random() < 0.5) {
      this.events.push({ kind: 'failed', reason: 'attract', damage: 0 });
      this.cooldown = STATS.failCooldown;
      this.endMove();
      return;
    }
    // 마비: 몸이 저려 기술이 나가지 않을 때가 있다.
    if (this.ailment === 'par' && Math.random() < STATS.paralysisFailChance) {
      this.events.push({ kind: 'failed', reason: 'par', damage: 0 });
      this.cooldown = STATS.failCooldown;
      this.endMove();
      return;
    }
    // 혼란: 자신을 공격할 때가 있다 (STATS.confusionSelfPower 위력의 타입 없는 물리 공격).
    if (this.confusionTicks > 0 && Math.random() < STATS.confusionSelfHitChance) {
      const raw = baseDamage(this.level, STATS.confusionSelfPower, this.stat('atk'), this.stat('def'), 1);
      const damage = Math.max(1, Math.floor(raw * (0.85 + Math.random() * 0.15)));
      this.events.push({ kind: 'failed', reason: 'confusion', damage });
      this.cooldown = STATS.failCooldown;
      this.endMove();
      this.loseHp(damage);
      return;
    }

    // 역린류: 처음 쓴 순간 남은 횟수를 정하고, 강제로 다시 나갈 때마다 하나씩 줄인다.
    // 한 번 쓴 PP 로 끝까지 나가므로 되풀이에는 PP 를 다시 깎지 않고, 기술 쿨타임도 보지 않는다.
    const continuingOutrage = this.outrageActive && index === this.outrageMoveIndex;
    if (move.repeat) {
      this.outrageActive = true;
      this.outrageContinuing = continuingOutrage;
      if (!continuingOutrage) {
        const total =
          move.repeat.min + Math.floor(Math.random() * (move.repeat.max - move.repeat.min + 1));
        this.outrageLeft = total - 1;
        this.outrageMoveIndex = index;
        this.outrageConfuse = move.repeat.confuse;
        this.outragePendingConfuse = false;
      } else {
        this.outrageLeft--;
        if (this.outrageLeft <= 0) this.outragePendingConfuse = true;
      }
      // 다음 강제 사용까지 1초 (60틱). 기술 동작 시간이 그 안에 들어간다.
      // 구르기류는 이번 타격이 끝난 뒤(endMove)에 구애스카프 간격으로 정한다 — 그때까지는 다시 나가지 않는다.
      this.outrageNextAt = move.repeat.paced ? Infinity : this.age + STATS.repeatInterval;
    } else {
      this.outrageContinuing = false;
    }

    const timing = attackTimingOf(
      this.stat('spe'),
      this.level,
      trickRoomNow(),
      this.foe?.stat('spe'),
    );
    this.state = 'attack';
    this.currentMove = move;
    this.currentMoveIndex = index;
    this.attackTick = 0;
    this.startX = this.x;
    this.startY = this.y;
    this.hitDone = false;
    this.landed = false;
    this.strikeCount = 0;
    const effect = effectOf(this);
    // 연속 공격은 몇 번 때릴지 여기서 정한다.
    this.hitsLeft = effect.maxHits
      ? move.hits[1]
      : move.hits[0] + Math.floor(Math.random() * (move.hits[1] - move.hits[0] + 1));
    // 집단구타: 건강한 팀원 수만큼 때린다.
    if (move.switch.beatUp) this.hitsLeft = this.helpers.length;
    // 속임수주사위: 2~5번 때리는 기술이 4~5번 때린다.
    if (effect.loadedDice && move.hits[0] === 2 && move.hits[1] === 5) {
      this.hitsLeft = Math.max(this.hitsLeft, 4 + Math.floor(Math.random() * 2));
    }
    // 부자유친: 부모와 자식이 한 번씩, 공격기를 두 번 때린다 (두 번째는 위력이 1/4 이다).
        // 다 갔거나, 벽에 막혀 한 발짝도 못 갔으면 남은 시간을 채우지 않고 끝낸다
    if (
      effect.parentalBond &&
      move.category !== 'Status' &&
      move.hits[0] === 1 &&
      move.hits[1] === 1 &&
      move.id !== STRUGGLE_ID
    ) {
      this.hitsLeft = 2;
    }
    // 변환자재: 처음 쓰는 기술의 타입으로 바뀐다 (한 판에 한 번).
    if (
      effect.typeToMove &&
      !this.abilityState.changed &&
      move.id !== STRUGGLE_ID &&
      !(this.types.length === 1 && this.types[0] === move.type)
    ) {
      this.abilityState.changed = 1;
      this.types = [move.type];
      this.events.push({ kind: 'typeChange', type: move.type });
    }
    this.events.push({ kind: 'start', move });
    this.attackWindup = this.windupTicks(move);
    if ((effect.quickDraw && Math.random() < effect.quickDraw) || this.quickNext) {
      this.attackWindup = Math.max(1, Math.round(this.attackWindup / 2));
      this.quickNext = false;
    }
    // 파워풀허브: 모았다 쓰는 기술을 한 번, 모으지 않고 쓴다.
    const charged = move.chargeTurn && moveWindup(move, this.moveWeather()) > STATS.attackWindup;
    if (effect.powerHerb && charged && DATA.tuning[move.id]?.windup === undefined) {
      this.attackWindup = Math.max(1, Math.round(this.attackWindup / STATS.chargeWindupScale));
      this.events.push({ kind: 'item', consume: true });
    }
    // 시전 대기는 허브가 소모되기 전에 정한다 (지오컨트롤은 허브가 있으면 짧다, chargeTicks).
    const chargeTotal = this.chargeTicks(move);
    if (effect.powerHerb && this.herbSkipsCharge(move)) this.events.push({ kind: 'item', consume: true });
    this.recoverTicks = Math.max(
      1,
      Math.round((timing.recover * moveRecover(move)) / STATS.attackRecover),
    );
    // 방어류는 막고 있는 동안 내내 그 자세로 서 있는다 (스피드와 상관없다).
    if (move.guard) this.recoverTicks = moveGuardTicks(move);
            // (연속 공격은 맞고 밀려난 상대를 계속 따라붙는다.)
    this.chargeLeft = Math.max(0, chargeTotal - 1);
    if (this.chargeLeft > 0) {
      this.play('Charge');
    } else {
      this.beginAction(move);
    }
  }

  /** 시전 대기가 끝나고(없으면 시작하자마자) 기술 동작에 들어간다. */
  private beginAction(move: MoveDef): void {
    this.events.push({ kind: 'act', move });
    // 일시무적형: 동작을 시작하는 순간 몸을 감춘다 (선딜이 끝나 타격할 때 다시 나타난다).
    // 감춘 동안에는 어떤 공격으로도 맞지 않는다 (Game 의 invulnerable() 이 vanishTicks 를 본다).
    // 몸이 감춰지므로 '쓰는 순간' 이펙트는 사라진 자리에 남긴다 (나타날 때는 타격할 때 남긴다).
    if (isMelee(move) && meleeStyle(move) === 'vanish') {
      this.vanishTicks = this.attackWindup;
      this.events.push({ kind: 'blink', move, fromX: this.x, fromY: this.y });
    }
    // 근거리 = 돌진, 자신에게 쓰는 변화기 = 기 모으기, 그 외 = 발사
    this.play(
      isMelee(move)
        ? 'Attack'
        : move.category === 'Status' && move.selfTarget
          ? 'Charge'
          : 'Shoot',
    );
  }

  /** 지속 피해와 상태이상 시간 경과 */
  private tickAilments(): void {
    if (this.confusionTicks > 0) this.confusionTicks--;
    const ailment = this.ailment;
    if (!ailment) return;

    if (ailment === 'slp' || ailment === 'frz') {
      if (--this.ailmentTicks <= 0) this.cureAilment();
      return;
    }
    if (ailment === 'par') return;

    if (++this.dotTimer < STATS.turnTicks) return;
    this.dotTimer = 0;
    // 특성에 따라 지속 피해를 받지 않거나(매직가드), 덜 받거나(내열), 회복한다(포이즌힐).
    const scale = effectOf(this).dot?.(ailment) ?? 1;
    if (scale !== 1) markUse(this);
    if (scale === 0) return;
    if (scale < 0) {
      const amount = this.heal(this.maxHp / 8);
      if (amount > 0) this.events.push({ kind: 'regen', amount });
      return;
    }
    // 화상 1/16, 독 1/8, 맹독은 1/16 씩 늘어난다 (값은 STATS — 개발자 모드 '피해량'에서 바꾼다).
    const fraction =
      ailment === 'psn'
        ? STATS.poisonDamage
        : ailment === 'tox'
          ? this.toxCount++ * STATS.toxicDamage
          : STATS.burnDamage;
    const damage = Math.max(1, Math.floor(this.maxHp * fraction * scale));
    this.events.push({ kind: 'dot', ailment, damage });
    this.loseHp(damage);
  }

  /** 랭크 변화는 일정 시간이 지나면 풀린다. */
  private tickStages(): void {
    for (const stat of STAGE_KEYS) {
      if (this.stages[stat] === 0) continue;
      if (--this.stageTimers[stat] > 0) continue;
      this.stages[stat] = 0;
      this.events.push({ kind: 'stageExpired', stat });
    }
  }

  /**
   * 한 틱 진행. 일어난 일은 events 에 담긴다.
   * @param aimX,aimY 상대의 위치. 근접 기술의 선딜 동안 이쪽으로 달려든다.
   */
  update(intent: Intent, aimX: number, aimY: number): void {
    this.events.length = 0;
    if (this.cooldown > 0) this.cooldown--;
    if (this.invuln > 0) this.invuln--;
    if (this.dashCooldown > 0) this.dashCooldown--;
    if (this.rootTicks > 0) this.rootTicks--;
    if (this.embargoTicks > 0) this.embargoTicks--;
    if (this.entryTicks > 0) this.entryTicks--;
    if (this.freshTicks > 0) this.freshTicks--;
    if (this.guardTicks > 0 && --this.guardTicks === 0) this.guard = null;
    if (this.counterTicks > 0) this.counterTicks--;
    if (this.critBoostTicks > 0) this.critBoostTicks--;
    if (this.sureCritTicks > 0) this.sureCritTicks--;
    if (this.lockOnTicks > 0 && --this.lockOnTicks === 0) {
      this.lockOnTarget = null;
      this.events.push({ kind: 'lockOnEnd' });
    }
    if (this.tauntTicks > 0) this.tauntTicks--;
    if (this.attractTicks > 0) this.attractTicks--;
    if (this.tormentTicks > 0) this.tormentTicks--;
    if (this.imprisonTicks > 0) this.imprisonTicks--;
    if (this.identifiedTicks > 0) this.identifiedTicks--;
    if (this.magnetRiseTicks > 0) this.magnetRiseTicks--;
    if (this.telekinesisTicks > 0) this.telekinesisTicks--;
    if (this.tarTicks > 0) this.tarTicks--;
    if (this.electricChargeTicks > 0) this.electricChargeTicks--;
    if (this.uproarTicks > 0) this.uproarTicks--;
    if (this.snatchTicks > 0) this.snatchTicks--;
    if (this.magicCoatTicks > 0) this.magicCoatTicks--;
    if (this.destinyBondTicks > 0) this.destinyBondTicks--;
    if (this.grudgeTicks > 0) this.grudgeTicks--;
    if (this.electrifyTicks > 0) this.electrifyTicks--;
    if (this.damagedTicks > 0) this.damagedTicks--;
    if (this.statLoweredTicks > 0) this.statLoweredTicks--;
    if (this.statRaisedTicks > 0) this.statRaisedTicks--;
    if (this.recentMoveTicks > 0) this.recentMoveTicks--;
    if (this.roostTicks > 0) this.roostTicks--;
    if (this.foeDamagedTicks > 0) this.foeDamagedTicks--;
    if (this.healBlockTicks > 0) this.healBlockTicks--;
    if (this.soundBlockTicks > 0) this.soundBlockTicks--;
    if (this.groundedTicks > 0) this.groundedTicks--;
    if (this.exposedTicks > 0) this.exposedTicks--;
    if (this.rageTicks > 0) this.rageTicks--;
    if (this.firstMoveTicks > 0) this.firstMoveTicks--;
    if (this.bideTicks > 0) this.bideTicks--;
    if (this.disabledTicks > 0 && --this.disabledTicks === 0) this.disabledMove = null;
    if (this.encoreTicks > 0) {
      this.encoreTicks--;
      // 되풀이할 기술의 PP 가 다 떨어졌으면 앙코르도 끝난다.
      const index = this.encoreMove ? this.moves.indexOf(this.encoreMove) : -1;
      if (this.encoreTicks === 0 || index < 0 || this.pp[index] <= 0) {
        this.encoreTicks = 0;
        this.encoreMove = null;
      }
    }
    // 앙코르가 끝났으면 잠시 발버둥으로 바꿔 둔 기술 목록을 되돌린다.
    if (this.encoreStruggleSnapshot && this.encoreTicks <= 0) this.leaveEncoreStruggle();
    this.sinceAttack++;
      // 속박당했으면 옮겨 가지 못한다.
    const rooted = this.immobile;
    for (let i = 0; i < this.moveCooldowns.length; i++) {
      if (this.moveCooldowns[i] > 0) this.moveCooldowns[i]--;
      // 기다리는 시간이 새로 생겼거나 더 길어졌으면 그 길이를 기억해 둔다 (진행도 표시용).
      const wait = this.waitOf(i);
      this.waitTotals[i] = wait > 0 ? Math.max(this.waitTotals[i], wait) : 0;
    }

    // 대타 인형은 넉백으로도 밀리지 않는다 (강제 교체는 별도 규칙).
    if (this.subHp <= 0) {
      this.x += this.knockX;
      this.y += this.knockY;
    }
    this.knockX *= KNOCKBACK_DECAY;
    this.knockY *= KNOCKBACK_DECAY;
    this.vx = 0;
    this.vy = 0;

    if (this.alive) {
      this.tickAilments();
      // 연출이 몇 틱째인지 (풀리면 0 으로 돌아간다)
      if (this.ailment) this.ailmentAge++;
      else this.ailmentAge = 0;
      if (this.confusionTicks > 0) this.confusionAge++;
      else this.confusionAge = 0;
      this.tickStages();
      this.tickLingering();
      if (++this.age % STATS.turnTicks === 0) this.events.push({ kind: 'turn' });
    }
        // 다 갔거나, 벽에 막혀 한 발짝도 못 갔으면 남은 시간을 채우지 않고 끝낸다
    const stunned = this.ailment === 'slp' || this.ailment === 'frz' || this.entryTicks > 0;
    // 잠들거나 얼어붙은 순간(잠자기처럼 기술을 쓰는 도중에 걸린 경우)에도 다음 틱부터는
    // 제자리에 서 있게 한다. (기술을 마친 틱에는 stunned 가 아직 false 라 idle 로 돌아온다.)
    if (stunned && this.state === 'idle') this.state = 'stun';

    switch (this.state) {
      case 'faint':
        if (this.sprites.faintStyle !== 'lastFrame') {
          this.advance(this.sprites.faintStyle === 'loop');
        }
        break;

      case 'hurt':
        this.advance(false);
        if (--this.hurtTimer <= 0) this.state = stunned ? 'stun' : 'idle';
        break;

      case 'stun':
        if (!stunned) {
          this.state = 'idle';
        } else if (this.ailment === 'slp' && this.startSleepTalk(intent)) {
          // 잠꼬대는 잠든 채로 시작할 수 있다 (2026-10-31). 상태는 startMove 가 attack 으로 바꾼다.
        } else if (this.ailment === 'slp' && this.sprites.faintStyle === 'loop') {
          // 기절 모션을 Sleep 으로 대신하는 포켓몬은 잠든 모습으로 그 모션을 쓴다.
          this.play('Faint');
          this.advance(true);
        } else {
          this.play('Idle');
        }
        break;

      case 'dash': {
        // 대쉬: 정해진 방향으로 정해진 거리만큼만 간다. 도중에 꺾거나 멈출 수 없다
        // (그래야 피하는 것도 거리를 좁히는 것도 상대가 보고 대응할 수 있다).
        if (rooted || stunned) {
          this.endDash();
          this.state = stunned ? 'stun' : 'idle';
          this.play('Idle');
          break;
        }
        const fromX = this.x;
        const fromY = this.y;
        const step = Math.min(this.dashStep, this.dashLeft);
        this.x += this.dashX * step;
        this.y += this.dashY * step;
        this.clampToField();
        // 걸어간 양과 같은 방식으로 채운다 (상대는 이 값으로 투사체를 앞질러 쏜다).
        this.vx = this.x - fromX;
        this.vy = this.y - fromY;
        this.dashLeft -= step;
        this.dashTicks--;
        this.play('Walk');
        this.advance(true);
        // (벽에 붙은 채로 서 있는 것처럼 보이지 않게).
        if (this.dashTicks <= 0 || this.dashLeft < 0.5 || (this.vx === 0 && this.vy === 0)) this.endDash();
        break;
      }

      case 'attack': {
        const move = this.currentMove!;
        // 시전 대기: 이펙트가 끝날 때까지 상대를 바라보며 제자리에 선다. 돌진·발사는 그 뒤에 시작한다.
        if (this.chargeLeft > 0) {
          this.face(aimX, aimY);
          if (--this.chargeLeft === 0) {
            this.beginAction(move);
          } else {
            this.advance(true);
          }
          break;
        }
        this.attackTick++;
        const style = isMelee(move) ? meleeStyle(move) : null;
        if (style !== null && this.hitsLeft > 0) {
          if (style === 'teleport' || style === 'radial' || style === 'vanish') {
            // 순간이동형·방사형·일시무적형: 제자리에서 상대를 바라보며 준비한다.
            // (순간이동형·일시무적형이 옮겨 가는 것은 타격 직전이고, 방사형은 그 자리에서 터뜨린다.)
            this.face(aimX, aimY);
          } else {
            // 접근형·유턴형: 타격이 남아 있는 동안 상대에게 달려들어 타격 거리에서 멈춘다.
            // (연속 공격은 맞고 밀려난 상대를 계속 따라붙는다.)
            const dx = aimX - this.x;
            const dy = aimY - this.y;
            const dist = Math.hypot(dx, dy);
            const step = Math.min(moveDashSpeed(move), dist - STATS.meleeStopDistance);
            if (step > 0 && !rooted) {
              this.x += (dx / dist) * step;
              this.y += (dy / dist) * step;
            }
            if (dist > 0) this.dir = dirFromVector(dx, dy);
          }
        } else if (style === 'uturn' && this.attackTick > this.lastStrikeTick) {
          // 유턴형: 마지막 타격 뒤 후딜 동안 기술을 시작한 자리로 돌아간다. 돌진 속도로 가되,
          // 후딜이 끝나기 전에 도착하도록 멀면 더 빨라진다. (타격한 틱에는 움직이지 않는다.
          // 닿았는지를 그 틱의 위치로 판정하기 때문이다.)
          const dx = this.startX - this.x;
          const dy = this.startY - this.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && !rooted) {
            const ticksLeft = this.lastStrikeTick + this.recoverTicks - this.attackTick;
            const speed = Math.max(moveDashSpeed(move), dist / Math.max(1, ticksLeft));
            const step = Math.min(speed, dist);
            this.x += (dx / dist) * step;
            this.y += (dy / dist) * step;
          }
          this.face(aimX, aimY);
        }
        if (!this.hitDone) {
          if (this.attackTick >= this.attackWindup) {
            this.hitDone = true;
            // 발동해야 PP 가 줄고 쿨타임이 돈다 (그 전에 끊기면 그대로다).
            // 역린류의 되풀이 타격은 첫 사용에서 이미 PP 를 냈으므로 다시 깎지 않고,
            // 기술 쿨타임도 시퀀스가 끝날 때 한 번만 건다.
            // 구르기류는 되풀이 타격마다 PP 를 쓴다 (2026-10-26)
            if (!this.outrageContinuing || move.repeat?.paced) this.pp[this.currentMoveIndex]--;
            if (move.repeat?.paced) {
              this.pacedHitReadyAt = this.age + Math.round(moveCooldown(move) * STATS.lockCooldownScale);
            }
            this.lastUsedIndex = this.currentMoveIndex;
            this.sinceAttack = 0;
            this.lastAttackRanged = isRangedAttack(move);
            this.useSerial++;
            this.seenMoves.add(move.id);
            this.lastUsedMove = move;
            if (effectOf(this).lockMove && !this.lockedMove && move.id !== STRUGGLE_ID) {
              this.lockedMove = move;
            }
            // 기술이 하나로 고정돼 있으면 그 기술을 더 자주 쓸 수 있다.
            const locked = effectOf(this).lockMove ? STATS.lockCooldownScale : 1;
            // 역린류는 시퀀스가 끝난 뒤에 한 번만 쿨타임을 건다 (중간 타격에는 걸지 않는다).
            if (!this.outrageActive) {
              this.moveCooldowns[this.currentMoveIndex] = Math.round(moveCooldown(move) * locked);
            }
            this.strike(move, aimX, aimY);
          }
        } else if (this.hitsLeft > 0 && --this.comboTimer <= 0) {
          this.strike(move, aimX, aimY);
        }
        const done =
          this.hitDone &&
          this.hitsLeft === 0 &&
          this.attackTick >= this.lastStrikeTick + this.recoverTicks;
        if (done) {
          this.state = stunned ? 'stun' : 'idle';
          // 역린류는 마지막 타격이 끝날 때 endMove 가 쿨타임을 건다.
          if (!this.outrageActive) {
            this.cooldown = Math.round(
              this.rollCooldown() * (isRangedAttack(move) ? STATS.rangedCooldownScale : 1),
            );
          }
          this.endMove();
          this.play('Idle');
        } else {
          this.syncAttackAnim();
        }
        break;
      }

      default: {
        const length = Math.hypot(intent.moveX, intent.moveY);
        // 역린류: 되풀이가 남아 있으면 다른 기술을 고를 수 없고, 1초 간격으로 같은 기술이 다시 나간다.
        let forcedIndex = this.outrageLeft > 0 ? this.outrageMoveIndex : null;
        if (
          forcedIndex !== null &&
          (forcedIndex < 0 || forcedIndex >= this.moves.length || !this.moves[forcedIndex].repeat)
        ) {
          this.finishOutrage(false);
          forcedIndex = null;
        }
        const repeatReady = forcedIndex === null || this.age >= this.outrageNextAt;
        const index = forcedIndex !== null ? (repeatReady ? forcedIndex : null) : intent.useMove;
        // 대쉬는 기술보다 먼저 본다 (AI 는 둘 중 하나만 지시한다). 기술과 달리 PP·쿨타임에 얽히지 않는다.
        // 역린류가 진행 중이면 대쉬도 할 수 없다.
        if (
          intent.dash &&
          !this.outrageActive &&
          !rooted &&
          !stunned &&
          this.dashCooldown <= 0 &&
          !this.dashing
        ) {
          this.startDash(intent.dash.dx, intent.dash.dy);
        } else if (
          index !== null &&
          // 교체 연출이 흐르는 동안에는 기술을 시작할 수 없다 (볼에서 나오는 중에 공격하지 않게).
          !this.swapping &&
          this.moves[index] &&
          // 역린류의 되풀이는 첫 사용에서 PP 를 이미 냈으므로 PP·쿨타임을 보지 않고 1초마다 나간다.
          (forcedIndex !== null ||
            (!this.outrageActive &&
              // 방어류는 공통 쿨타임 중에도 쓸 수 있다 (자기 쿨타임만 본다). 보고 바로 막아야 하는 기술이라서다.
              (this.cooldown <= 0 || this.moves[index].guard !== null) &&
              this.pp[index] > 0 &&
              this.moveCooldowns[index] <= 0 &&
              this.usableNow(this.moves[index]) &&
              (!this.lockedMove || this.moves[index] === this.lockedMove)))
        ) {
          this.startMove(index);
        } else if (forcedIndex !== null && !repeatReady) {
          // 되풀이를 기다리는 동안에는 다른 기술을 쓰지 않고 제자리에 선다.
          this.state = 'idle';
          this.face(aimX, aimY);
          this.play('Idle');
          this.advance(true);
        } else if (length > 0.1 && !this.outrageActive && !rooted) {
          this.state = 'move';
          const speed = this.speed * intent.speedScale;
          const fromX = this.x;
          const fromY = this.y;
          this.x += (intent.moveX / length) * speed;
          this.y += (intent.moveY / length) * speed;
          this.clampToField();
          // 투사체를 앞질러 쏘고(projectileLead) 다가오는 속도를 재기 때문에,
          // 벽에 붙어 못 움직이는 동안 0 이 아니면 조준이 벽 밖으로 어긋난다.
          this.vx = this.x - fromX;
          this.vy = this.y - fromY;
          this.dir =
            this.vx !== 0 || this.vy !== 0 ? dirFromVector(this.vx, this.vy) : dirFromVector(intent.moveX, intent.moveY);
          this.play('Walk');
          this.advance(true);
        } else {
          this.state = 'idle';
          // 속박당해 움직이지 못할 때는 상대 쪽을 바라보며 선다.
          if (rooted) this.face(aimX, aimY);
          this.play('Idle');
          this.advance(true);
        }
      }
    }

    this.clampToField();
  }

  /** 이번 근접 기술이 상대에게 맞았을 때 호출된다. 후딜이 길어진다. */
  landedHit(): void {
    // 연속 공격이 여러 번 맞아도 한 번만 늘어난다.
    if (this.state !== 'attack' || this.landed) return;
    this.landed = true;
    this.recoverTicks += STATS.hitRecoverExtra;
  }

  face(x: number, y: number): void {
    if (x !== this.x || y !== this.y) this.dir = dirFromVector(x - this.x, y - this.y);
  }

  private faint(): void {
    this.hp = 0;
    this.finishOutrage(false);
    this.outragePendingConfuse = false;
    // 대쉬 중에 쓰러졌으면 대쉬도 끝난다 (지속 피해로 쓰러진 경우까지 여기서 막는다).
    this.endDash();
    this.state = 'faint';
    this.currentMove = null;
    // 사라져 있던 중에 쓰러졌으면(지속 피해 등) 기절 모션이 보이도록 나타난다.
    this.vanishTicks = 0;
    // 대타가 남아 있어도 쓰러지면 인형은 사라진다.
    this.subHp = 0;
    // 볼에서 나오는 중에 쓰러졌으면(설치기 등) 연출을 끊고 기절 모션부터 보여 준다.
    this.swap = null;
    // 변신 중에 쓰러졌으면 원래 메타몽 모습으로 돌아간다 (기절 모션도 그 모습의 것).
    if (this.transformSnapshot) this.restoreTransform();
    // 메가진화한 모습으로 쓰러졌으면 원래 모습으로 돌아간다. 기절 모션은 그 모습의 것을 쓴다.
    if (this.megaed) this.releaseMega();
    this.animName = 'Idle'; // 잠든 모습(Sleep)을 쓰던 중이어도 기절 모션을 처음부터 재생
    this.play('Faint');
    if (this.sprites.faintStyle === 'lastFrame') {
      this.setAnimTick(this.anim.meta.totalTicks - 1);
    }
  }

  /**
   * 기술에 맞았을 때: 피해, 넉백, 경직. 기술을 쓰던 중이면 끊긴다.
   * @param light 투사체에 맞은 경우. 넉백과 경직이 약하다.
   */
  takeHit(damage: number, fromX: number, fromY: number, light = false): void {
    this.hp = Math.max(this.immortal ? 1 : 0, this.hp - damage);
    this.invuln = INVULN_TICKS;
    // 맞은 사실은 눈사태·리벤지·승부굳히기·트랩셸이 본다 (한 턴 동안 기억한다).
    if (damage > 0) {
      this.damagedTicks = STATS.turnTicks;
      // 참기: 기를 모으는 동안 맞은 피해를 쌓아 둔다.
      if (this.bideTicks > 0) this.bideDamage += damage;
    }

    // 역린류를 쓰는 중에는 맞아도 기술이 끊기지 않고, 넉백·경직도 없다 (쓰러지는 것은 그대로 막지 않는다).
    if (this.outrageActive && this.hp > 0) return;

    // 기술이 끊기지 않는 경우: 발동 직전에 맞았거나, 공격기를 쓰는 중에 투사체에 맞았을 때.
    // (투사체는 견제용이라 달려드는 상대를 멈추지 못한다.) 밀려나면 타격 지점이 어긋나므로 넉백도 없다.
    // 변화기는 제자리에서 기를 모으는 것이라, 발동 전이면 투사체에 맞아도 끊긴다.
    const ticksToStrike = this.attackWindup - this.attackTick;
    const casting = this.currentMove?.category === 'Status' && !this.hitDone;
    const armored =
      this.state === 'attack' &&
      ((light && !casting) ||
        (!this.hitDone && this.chargeLeft === 0 && ticksToStrike <= STATS.attackArmorTicks));
    if (armored && this.hp > 0) return;

    const dx = this.x - fromX;
    const dy = this.y - fromY;
    const dist = Math.hypot(dx, dy) || 1;
    const knockback = KNOCKBACK_SPEED * (light ? STATS.projectileKnockback : 1);
    this.knockX = (dx / dist) * knockback;
    this.knockY = (dy / dist) * knockback;
    this.face(fromX, fromY);

    // 기술을 쓰던 중에 맞으면 끊긴다. 아직 발동 전이면 그 기술이 1초 동안 잠기고,
    // 이미 발동한 뒤(후딜 중)라면 기술을 마친 것과 같은 쿨타임이 돈다.
    // 대쉬 중에 맞았다면 대쉬도 끊긴다 (맞았다는 것은 몸을 빼지 못했다는 뜻이다).
    this.endDash();
    this.interruptMove();

    if (this.hp <= 0) {
      this.faint();
    } else {
      this.state = 'hurt';
      this.hurtTimer = light ? STATS.projectileHurtTicks : HURT_TICKS;
      this.animName = 'Idle'; // 연속 피격 시에도 Hurt 를 처음부터 재생
      this.play('Hurt');
    }
  }

  /** 반동·지속 피해처럼 경직 없이 HP 만 줄어드는 피해 */
  loseHp(amount: number): void {
    if (!this.alive) return;
    this.hp = Math.max(this.immortal ? 1 : 0, this.hp - amount);
    if (this.hp <= 0) this.faint();
  }

  /** 회복한 양을 돌려준다. */
  heal(amount: number): number {
    if (!this.alive || this.healBlockTicks > 0) return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + Math.max(1, Math.floor(amount)));
    return this.hp - before;
  }

  /** 랭크를 바꾸고 실제로 바뀐 양을 돌려준다 (이미 한계면 0). 처음 걸린 뒤 STATS.stageTicks 가 지나면 풀린다. */
  changeStage(stat: StageKey, amount: number): number {
    const before = this.stages[stat];
    this.stages[stat] = Math.max(-6, Math.min(6, before + amount));
    // 지속 시간은 랭크가 0 에서 벗어날 때(또는 오름↔내림이 뒤집힐 때)부터 흐른다.
    // 이미 걸려 있는 쪽으로 더 겹쳐도 시간은 늘지 않는다. 늘어나면 계속 겹쳐 걸어 영영 유지할 수 있다.
    const after = this.stages[stat];
    if (after !== 0 && Math.sign(after) !== Math.sign(before)) {
      this.stageTimers[stat] = STATS.stageTicks;
    }
    // 분풀이·매혹의보이스·질투의불꽃이 '이번 턴에 랭크가 바뀌었는지' 본다 (2026-11-02: 내려간 쪽은 기록이 빠져 있었다)
    if (after < before) this.statLoweredTicks = STATS.turnTicks;
    if (after > before) this.statRaisedTicks = STATS.turnTicks;
    return this.stages[stat] - before;
  }

  /**
   * 이 상태이상에 걸릴 수 있는지. 타입과 특성에 따른 면역을 본다.
   * @param source 걸려는 쪽 (틀깨기·부식 같은 특성을 반영한다). 없으면 null
   */
  canGetAilment(ailment: Ailment, source: Pokemon | null = null): boolean {
    if (!this.alive) return false;
    if (effectOf(this, source).ailmentImmune?.(this, ailment, source)) return false;
    // 신비의부적: 이 쪽에 걸려 있으면 상대가 거는 상태이상을 받지 않는다.
    // (스스로 거는 잠자기는 rest() 로 들어와 이 판정을 지나지 않는다.)
    if ((source === null || source.side !== this.side) && safeguardNow(this.side)) return false;
    // 필드: 미스트필드에서는 상태이상·혼란에 걸리지 않고, 일렉트릭필드에서는 잠들지 않는다 (땅에 닿아 있을 때).
    const terrain = terrainNow();
    if (this.grounded && (terrain === 'misty' || (terrain === 'electric' && ailment === 'slp'))) {
      return false;
    }
    // 쾌청에서는 얼지 않는다.
    if (ailment === 'frz' && weatherNow() === 'sun') return false;
    // 소란피기: 소란을 피우는 쪽이 있으면 아무도 잠들지 못한다.
    if (ailment === 'slp' && (this.uproarTicks > 0 || (this.foe?.uproarTicks ?? 0) > 0)) return false;
    if (ailment === 'confusion') return this.confusionTicks <= 0;
    if (this.ailment) return false;
    // 부식: 독·강철 타입에게도 독을 건다.
    const corrosive =
      (ailment === 'psn' || ailment === 'tox') && source && effectOf(source).ignoreTypeImmunity;
    if (corrosive) return true;
    return !AILMENT_IMMUNE_TYPES[ailment].some((type) => this.types.includes(type));
  }

  /**
   * 잠자기: HP 를 가득 채우고 정해진 시간 동안 잔다. 원작과 같이 상태이상은 전부 낫고,
   * 신비의부적·필드의 면역도 무시한다 (스스로 거는 잠이라서).
   */
  rest(ticks: number): void {
    if (!this.alive) return;
    this.hp = this.maxHp;
    this.ailment = 'slp';
    this.ailmentTicks = ticks;
    this.ailmentAge = 0;
    this.dotTimer = 0;
    this.toxCount = 1;
    this.confusionTicks = 0;
    this.confusionAge = 0;
  }

  /** 상태이상을 건다. 걸렸으면 true. */
  applyAilment(ailment: Ailment, source: Pokemon | null = null): boolean {
    if (!this.canGetAilment(ailment, source)) return false;
    if (ailment === 'confusion') {
      this.confusionTicks = randomBetween(STATS.confusionTicks);
      this.confusionAge = 0;
      return true;
    }
    this.ailment = ailment;
    this.ailmentAge = 0;
    this.dotTimer = 0;
    this.toxCount = 1;
    if (ailment === 'slp' || ailment === 'frz') {
      this.ailmentTicks = randomBetween(ailment === 'slp' ? STATS.sleepTicks : STATS.freezeTicks);
      if (ailment === 'slp') {
        this.ailmentTicks = Math.round(this.ailmentTicks * (effectOf(this).sleepScale ?? 1));
      }
      if (this.state === 'attack') {
        this.cooldown = Math.max(this.cooldown, 25);
        this.endMove();
      }
      this.endDash();
      if (this.state !== 'hurt') this.state = 'stun';
    }
    return true;
  }

  cureAilment(): void {
    if (!this.ailment) return;
    this.events.push({ kind: 'cured', ailment: this.ailment });
    this.ailment = null;
    this.ailmentAge = 0;
  }
}

