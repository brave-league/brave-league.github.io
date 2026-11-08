import { BANNER_TICKS, VIEW_W } from '../config';
import type { RosterEntry } from '../assets/roster';
import type { SpriteSet } from '../assets/spriteSet';
import {
  ABILITIES,
  dampActive,
  effectOf,
  itemEffectOf,
  markUse,
  replaceable,
  type AbilityEffect,
  type Battle,
  type TakenHit,
} from './abilities';
import { decide } from './ai';
import { STAT_LABELS, accuracyMultiplier, calcDamage, type Build } from './build';
import {
  DATA,
  STRUGGLE_ID,
  damageKindOf,
  fixedDamageOf,
  isMelee,
  meleeStyle,
  moveBindTicks,
  moveDropFrom,
  moveFanAngle,
  moveGuardTicks,
  moveTrapTicks,
  moveProjectileSpeed,
  moveRadius,
  moveStyle,
  moveTurnRate,
  rangedStyle,
  resolveMoves,
  typeMultiplier,
} from './data';
import {
  AILMENT_INFO,
  BIND_COLOR,
  FLOATER_TICKS,
  GUARD_COLOR,
  commonLook,
  insideFan,
  moveLook,
  vfxLife,
  type Beam,
  type Drop,
  type Fan,
  type Floater,
  type Projectile,
  type VfxInstance,
  type VfxLook,
  type Wave,
} from './effects';
import {
  CLIMATE,
  STRONG_WEATHER,
  SAND_IMMUNE_TYPES,
  TERRAIN_INFO,
  WEATHER_INFO,
  resetClimate,
  terrainNow,
  weatherNow,
  type Terrain,
  type Weather,
} from './climate';
import { FIELD, SIDE_FIELD_KO, resetField } from './field';
import { chooseMega, chooseReplacement, chooseSwitch } from './teamAi';
import { currentMap } from './maps';
import { MEGA_FX_TICKS, MEGA_SWAP_TICKS, megaBoxOf, megaPlacement, type MegaFxState } from './megaFx';
import { isPermanentTicks } from './durations';
import { duringText } from './durationText';
import { NATURAL_GIFT, critChance, hitInfo, ohkoAccuracy, traitBlocked, traitCtx, vanishHitPower } from './hit';
import type { Gender } from './gender';
import { STICKY_FORMS } from './forms';
import { FLING_AILMENT, GEMS, ITEMS } from './items';
import { hasCat, type Ailment, type Hazard, type MoveDef, type StageKey } from './moveParser';
import { Pokemon, entryCostOf, noHazards, type Intent, type MegaLook, type SideHazards } from './pokemon';
import { STATS } from './stats';
import { swapTicks } from './swapFx';
// 배틀 연출(fx: 기술 이름표·데미지 숫자·랭크 화살표·기절 임팩트). main.ts 가 붙여 주고,
// 없으면 아래 fx* 헬퍼들이 예전처럼 캔버스 글자로 대신한다 (기술시연 창처럼 fx 가 없는 배틀).
import type { BattleFX, FxStatusKey, FxTarget } from '../ui/battleFx';

/** 출전하는 포켓몬 한 마리: 목록 항목, 불러온 스프라이트, 능력치·기술 설정 */
export interface Fighter {
  entry: RosterEntry;
  sprites: SpriteSet;
  /** 이로치(색 다른 모습)로 고른 포켓몬인지. sprites 도 이로치 것이고, 얼굴에 ★ 가 붙는다 */
  shiny: boolean;
  /**
   * 이 개체의 성별. sprites 는 이미 이 성별의 것을 받아 온 것이고, 배틀 화면에 ♂·♀ 로 보인다
   */
  gender: Gender;
  build: Build;
  /**
   * 이 포켓몬이 지닌 메가스톤으로 메가진화했을 때의 모습 (메가진화할 수 없으면 null).
   * 어떤 스톤을 지녔는지(build.item)와 이 포켓몬이 맞는지는 팀을 만들 때(main.ts) 정한다.
   */
  mega: MegaLook | null;
  /** 특성이 배틀 중에 바꿀 수 있는 모습들 (폼 체인지, 2026-10-28 src/game/forms.ts). 없으면 빈 값 */
  forms?: Record<string, MegaLook>;
  /** 부상으로 인한 전투 시작 랭크 -2 (전투 중 유지) */
  injuryStages?: Partial<Record<import('./build').StatKey, number>>;
  /** 허리 부상: 전투 최대 HP 배율 */
  injuryHpScale?: number;
  /** 세이브 개체 id (배틀 뒤 기록용, 2026-10-29 급소 진화) */
  ownedId?: string;
}

/** 교체를 누가 정하는지: manual = 사람이 버튼으로, ai = AI 가 상성을 보고 */
export type Control = 'manual' | 'ai';

/**
 * 메가진화를 누가 정하는지.
 * - select = 사람이 배틀 화면 아이콘으로 (원할 때 누른다)
 * - auto = AI 가 정한다. 포켓몬이 나오면 곧바로 메가진화하고, 메가진화한 모습이 그 상대에게
 *   더 아프게 맞으면서 되받을 이점도 없을 때만 아낀다 (상대가 바뀌면 곧바로 메가진화한다)
 */
export type MegaMode = 'select' | 'auto';

/** 팀 구성: 포켓몬 1~6마리(첫 번째가 먼저 나온 순서, 교체 방식) */
export interface TeamSetup {
  members: Fighter[];
  control: Control;
  /** 직접 조작할 때, 다음 포켓몬을 고르지 않고 상성이 가장 좋은 포켓몬을 바로 내보낸다 (자동 선출) */
  autoSend: boolean;
  /** 메가진화를 사람이 정하는지(선택), AI 가 정하는지(자동) */
  mega: MegaMode;
  /** AI 가 스스로 교체하지 않는다 (프리배틀 야생, 2026-10-21). 쓰러진 뒤 내보내기·기술로 인한 교체는 그대로 */
  noSwitch?: boolean;
}

/** 한쪽의 출전 설정. 포켓몬 한 마리만 넘기면 한 마리짜리 팀으로 친다 */
export type SideSetup = Fighter | TeamSetup;

function toTeam(side: SideSetup): TeamSetup {
  return 'members' in side ? side : { members: [side], control: 'ai', autoSend: true, mega: 'auto' };
}

type Side = 0 | 1;
const SIDES: readonly Side[] = [0, 1];
/** 배틀 화면의 메가진화 아이콘이 보여 줄 상태 (Game.megaState) */
export type MegaState = 'none' | 'ready' | 'waiting' | 'used';
/** AI 가 교체할지를 다시 따져 보는 간격 (틱) */
const AI_SWITCH_INTERVAL = 30;

const BODY_RADIUS = 26;
/**
 * 시작할 때 두 포켓몬 사이의 거리. 안전 460px 의 2배다 (요청: 처음 시작할 때 서로의 등장 거리를 2배로).
 * 너무 멀면 원거리 기술을 가진 쪽이 일방적으로 때리므로, 상대를 바라보고 시작하게 하려고
 * 맵의 이동 범위가 좁으면 mapPanel 미리보기와 첫 장면의 clampToField 가 벌려 안쪽으로 당긴다.
 * (개발자 모드의 맵 미리보기가 시작 자리를 그릴 때도 이 값을 쓴다.)
 */
export const START_GAP = 920;
const DIR_RIGHT = 2;
const DIR_LEFT = 6;
const STOP: Intent = { moveX: 0, moveY: 0, speedScale: 1, useMove: null, dash: null };

/** 기술시연: 한 번 쓰고 처음으로 돌아가기까지의 틱 (기술이 더 오래 걸리면 끝날 때까지 기다린다) */
const DEMO_CYCLE = 210;
/** 기술시연: 기술이 끝난 뒤 다시 시작하기 전에 결과를 보여 주는 틱 */
const DEMO_REST = 80;
/** 기술시연: 한 바퀴 안에서 기술을 쓰기 시작하는 틱 */
const DEMO_START = 30;

/** 떠오르는 글자가 시작하는 높이 (HP바 기준 위쪽 px). renderer 의 이름표보다 위여야 한다. */
const FLOATER_LIFT = 80;

export const STAGE_LABELS: Record<StageKey, string> = {
  ...STAT_LABELS,
  accuracy: '명중',
  evasion: '회피',
};
/** 날씨가 시작될 때와 끝날 때 알리는 말 */
const WEATHER_TEXT: Record<Weather, [string, string]> = {
  sun: ['햇살이 강해졌다', '햇살이 원래대로 돌아왔다'],
  rain: ['비가 내리기 시작했다', '비가 그쳤다'],
  sand: ['모래바람이 불기 시작했다', '모래바람이 가라앉았다'],
  snow: ['눈이 내리기 시작했다', '눈이 그쳤다'],
  wind: ['수수께끼의 난기류가 비행 포켓몬을 지킨다', '수수께끼의 난기류가 멎었다'],
};
/** 날씨·필드 알림을 띄우는 높이 */
const NOTICE_Y = 150;

/** 떨어뜨리기에 맞은 상대가 땅에 묶이는 시간: 교체해 나갈 때까지 (교체하면 groundedTicks 가 0 으로 돌아간다) */
const SMACKED_DOWN = 1e9;

const COLOR = {
  damage: '#ffffff',
  heal: '#7dff8a',
  miss: '#cfd8ea',
  note: '#ffe27a',
  up: '#ff9d94',
  down: '#8fc3ff',
  ability: '#d9c8ff',
  item: '#ffd9a0',
  bind: BIND_COLOR,
  crit: '#ffb347',
  ohko: '#ff4b3e',
  flinch: '#c9b8a0',
  guard: GUARD_COLOR,
  /** 대쉬 잔상. 0244 는 색을 입히지 않고(tint 없음) 쓰므로 지금은 쓰이지 않지만, 색을 입히게 되면 이 색이 된다 */
  dash: '#9fe8ff',
};

/** 방사형 파동이 처음 나타나는 반경 (px). 몸 바로 바깥에서 시작한다. */
const WAVE_START_RADIUS = 24;
/** 습기가 막는 자폭 기술 */
const EXPLOSION_MOVES = new Set(['explosion', 'selfdestruct', 'mindblown', 'mistyexplosion']);
/** 싱크로가 되돌리는 상태이상 */
const SYNCHRONIZED: Ailment[] = ['brn', 'psn', 'tox', 'par'];

/** 겹쳐 깔 수 있는 설치기의 최대 겹 수 */
const HAZARD_LAYERS = { spikes: 3, toxicspikes: 2 };
const HAZARD_KO: Record<Hazard, string> = {
  spikes: '압정이 깔렸다',
  toxicspikes: '독압정이 깔렸다',
  stealthrock: '스텔스록이 깔렸다',
  stickyweb: '끈적끈적네트가 깔렸다',
};
/** 설치기가 사라질 때 알리는 말 */
const HAZARD_GONE: Record<Hazard, string> = {
  spikes: '압정이 사라졌다',
  toxicspikes: '독압정이 사라졌다',
  stealthrock: '스텔스록이 사라졌다',
  stickyweb: '끈적끈적네트가 사라졌다',
};
const HAZARD_KINDS: Hazard[] = ['stealthrock', 'spikes', 'toxicspikes', 'stickyweb'];
const SIDE_KO = ['왼쪽', '오른쪽'];

/** 연출(fx)에서 쓰는 자리 이름. 글자는 이 이름별로 쌓이므로 쪽마다 하나씩이면 된다 */
const FX_ID: [string, string] = ['L', 'R'];
/** 이 게임의 상태이상 키 → 연출(fx)의 키. 킷의 혼란은 'cnf' 다 */
const FX_STATUS: Record<Ailment, FxStatusKey> = {
  par: 'par',
  brn: 'brn',
  psn: 'psn',
  tox: 'tox',
  slp: 'slp',
  frz: 'frz',
  confusion: 'cnf',
};

/** 기술·도구·특성으로 나가는 교체 (그 틱의 판정이 끝난 뒤에 실행한다) */
interface Leave {
  who: Pokemon;
  /** 랭크 변화를 넘겨준다 (배턴터치) */
  pass: boolean;
  /** 강제 교체: 벤치의 무작위 포켓몬이 경직된 채 나온다 */
  forced: boolean;
}

export class Game implements Battle {
  fighters: Pokemon[] = [];
  projectiles: Projectile[] = [];
  /** 레이저·기술의 빔 (표시용) */
  beams: Beam[] = [];
  /** 방사형 기술의 파동 */
  waves: Wave[] = [];
  /** 낙하형 기술이 떨어지는 중인 것들 */
  drops: Drop[] = [];
  /** 부채꼴형 기술의 부채꼴 (판정이 남아 있는 동안 화면에도 보인다) */
  fans: Fan[] = [];
  effects: VfxInstance[] = [];
  floaters: Floater[] = [];
  /** 지난 틱 */
  tick = 0;
  /** 승패가 났는지. winnerSide 가 null 이면 무승부 */
  over = false;
  winnerSide: Side | null = null;
  /** 양쪽 팀의 포켓몬 전부 (나와 있는 것과 벤치). fighters 는 그중 지금 나와 있는 두 마리다 */
  teams: [Pokemon[], Pokemon[]] = [[], []];
  /** 쪽별로 다시 교체할 수 있을 때까지 남은 틱 (자기 교체 20초, 상대의 응수 지연 10초가 더해진다) */
  switchCooldown: [number, number] = [0, 0];
  /** 쪽별로 스스로 교체를 잠근다 (스토리 배틀: 교체 지시가 나오기 전, 2026-11-04). 쓰러져 들여보내는 교체는 막지 않는다 */
  switchLocked: [boolean, boolean] = [false, false];
  /** 이 배틀에서 이미 메가진화한 쪽. 한 배틀에 한 마리만 메가진화할 수 있다 */
  megaUsed: [boolean, boolean] = [false, false];
  /**
   * 메가진화 연출의 진행 상태 (쪽마다 하나). 양쪽이 함께 메가진화할 수 있으므로 쪽별로 따로 센다 —
   * 연출이 하나라도 흐르는 동안에는 판정·시간·시계가 전부 멈추고 양쪽 다 제자리에서 기다린다
   * (phase 'replace' 와 같은 얼림이다). 그리는 쪽은 이 값으로 그림을 그린다 — game/megaFx.ts 참고.
   */
  megaFx: [MegaFxState | null, MegaFxState | null] = [null, null];
  /**
   * fight = 싸우는 중, replace = 쓰러진 포켓몬 대신 나올 포켓몬을 기다리는 중.
   * replace 동안에는 쓰러지는 모션만 흐르고 나머지(쿨타임, 날씨, 배틀 시간)는 전부 멈춘다.
   */
  phase: 'fight' | 'replace' = 'fight';
  /** replace 단계에서, 쪽별로 새 포켓몬을 내보내야 하는지 */
  pending: [boolean, boolean] = [false, false];
  /** replace 단계에 들어온 뒤 지난 틱 */
  replaceTicks = 0;
  /** replace 단계에서 직접 고른 포켓몬 (팀 안 번호) */
  private choice: [number | null, number | null] = [null, null];
  /**
   * replace 단계에 들어온 이유: faint = 포켓몬이 쓰러졌다, move = 기술·도구·특성으로 나간다 (유턴 등).
   * 어느 쪽이든 사람이 내보낼 포켓몬을 고를 때까지 기다린다 (시간 제한도 자동 선출도 없다). 그동안 상대가
   * 하던 것(쓰던 기술, 날아가던 공격)은 그대로 멈춰 있다가 이어진다.
   */
  replaceReason: 'faint' | 'move' = 'faint';
  /** 이번 차례에 정해진 기술·도구·특성으로 하는 교체 */
  private leaving: [Leave | null, Leave | null] = [null, null];
  /** replace 단계(move)에서 나가는 포켓몬이 랭크 변화를 넘겨주는지 (배턴터치) */
  private passing: [boolean, boolean] = [false, false];
  /** 쪽별로 깔린 설치기. 그쪽 포켓몬이 필드에 나올 때마다 발동한다 */
  hazards: [SideHazards, SideHazards] = [noHazards(), noHazards()];
  /** 치유소원·초승달춤이 걸려 있는 쪽: 다음에 나오는 다친 포켓몬이 회복한다 */
  private healWish: ['heal' | 'full' | null, 'heal' | 'full' | null] = [null, null];
  /** 마지막으로 배틀에서 나간 기술 (흉내쟁이·따라하기). */
  private lastMoveUsed: MoveDef | null = null;
  /** 꼬리자르기로 다음 포켓몬에게 넘겨줄 대타 HP. */
  private pendingSub: [number, number] = [0, 0];
  /** 페어리록: 아무도 스스로 교체하지 못하는 남은 틱 */
  fairyLock = 0;
  /**
   * 자폭기(자폭·대폭발·미스트버스트·깜짝헤드)처럼 기술을 쓴 대가로 자신이 잃는 HP 를
   * 이미 냈는지. 투사체·파동·부채꼴·낙하가 사라질 때 한 번만 내기 위해 effect 객체로 기억한다.
   */
  private readonly selfDamageSettled = new WeakSet<object>();
  /** 시간 제한 (틱) */
  timeLimit = 0;
  private readonly setups: [TeamSetup, TeamSetup];
  /** 쪽별 시작 위치. 쓰러진 포켓몬 대신 나오는 포켓몬은 여기에 선다 */
  private startPos: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  /** 시간이 다 돼서 끝났는지 */
  timeUp = false;
  overTicks = 0;
  debug = false;
  private finished = false;
  /**
   * 배틀 연출(fx). main.ts 가 배틀을 만들 때 붙여 준다. 없으면(기술시연 창) 아래 fx* 헬퍼들이
   * 예전처럼 캔버스 글자로 대신하므로 연출을 건너뛰어도 화면에 아무것도 빠지지 않는다.
   */
  fx: BattleFX | null = null;
  private demoUsed = false;
  /** 기술시연: 기술을 다 쓴 뒤 지난 틱 */
  private demoRest = 0;
  /** 매직룸이 이어지는 남은 틱. 그동안 모든 도구의 효과가 없다 */
  magicRoom = 0;
  /**
   * @param onFinish 승패 배너를 다 보여 준 뒤 한 번 호출된다.
   * @param demo true 면 기술시연: 왼쪽이 첫 번째 기술을 가만히 선 오른쪽에게 반복해서 쓴다.
   */
  constructor(
    lineup: [SideSetup, SideSetup],
    private readonly onFinish: () => void,
    readonly demo = false,
    private readonly onEntry?: (pokemon: Pokemon) => void,
    private readonly onMove?: (move: MoveDef) => void,
    private readonly onBall?: (kind: 'release' | 'recall') => void,
  ) {
    this.setups = [toTeam(lineup[0]), toTeam(lineup[1])];
    this.reset();
  }

  /** 다음 포켓몬이 나오기를 기다리는 중인지 (그동안 싸움은 멈춰 있다) */
  get replacing(): boolean {
    return this.phase === 'replace';
  }

  /** 이 쪽의 교체를 사람이 정하는지 */
  isManual(side: Side): boolean {
    return this.setups[side].control === 'manual';
  }

  /** replace 단계에서, 이 쪽이 지금 다음 포켓몬을 직접 고르는 중인지 */
  isChoosing(side: Side): boolean {
    const setup = this.setups[side];
    return this.phase === 'replace' && this.pending[side] && setup.control === 'manual' && !setup.autoSend;
  }

  /** 팀의 설정으로 배틀에 나갈 포켓몬 하나를 만든다 (지닌 메가스톤에 맞는 메가진화 모습도 물려준다). */
  private makePokemon(
    fighter: Fighter,
    side: Side,
    x: number,
    y: number,
    dir: number,
  ): Pokemon {
    const pokemon = new Pokemon(
      fighter.entry,
      fighter.sprites,
      fighter.build,
      side,
      x,
      y,
      dir,
      fighter.shiny,
      fighter.gender,
    );
    pokemon.mega = fighter.mega;
    pokemon.forms = fighter.forms ?? {};
    pokemon.injuryStages = fighter.injuryStages ?? {};
    pokemon.injuryHpScale = fighter.injuryHpScale ?? 1;
    pokemon.ownedId = fighter.ownedId ?? null;
    pokemon.applyInjuryHp();
    return pokemon;
  }

  /** 같은 대진으로 처음부터 다시 시작한다. */
  reset(): void {
    const left = this.setups[0].members[0];
    // 출발 자리는 지금 맵 기준이다. 화면은 카메라가 확대해 비추는 창일 뿐이라 화면 크기를 쓰면 안 되고,
    // 맵 크기보다 '걸어 다닐 수 있는 범위(박스)'의 가운데에 세워야 한다 — 맵마다 박스가 다르고,
    // 박스 밖에서 시작하면 첫 틱에 벽에 밀려 자리가 밀린다.
    const field = currentMap().field;
    const cx = (field.left + field.right) / 2;
    const y = (field.top + field.bottom) / 2;
    let leftX = cx - START_GAP / 2;
    let rightX = cx + START_GAP / 2;
    if (this.demo) {
      // 기술 종류에 맞는 거리에 마주 세운다. (근거리 기술은 아래에서 다시 맞춘다.)
      const first = resolveMoves(left.build.moves)[0];
      const radial = first.category !== 'Status' && !isMelee(first) && rangedStyle(first) === 'radial';
      // 방사형은 좁은 범위 안에 상대를 세운다
      const gap = first.selfTarget ? 240 : radial ? Math.min(300, moveRadius(first) - 40) : 300;
      leftX = cx - gap / 2;
      rightX = cx + gap / 2;
    }
    // 팀 전원을 처음에 만들어 둔다. 벤치의 포켓몬도 HP·PP 같은 상태를 계속 갖고 있다.
    this.teams = [
      this.setups[0].members.map((m) => this.makePokemon(m, 0, leftX, y, DIR_RIGHT)),
      this.setups[1].members.map((m) => this.makePokemon(m, 1, rightX, y, DIR_LEFT)),
    ];
    this.startPos = [
      [leftX, y],
      [rightX, y],
    ];
    // 설치기는 팀이 함께 쓰는 값에도 이어 둔다 (AI 가 포켓몬을 통해 본다).
    this.hazards = [noHazards(), noHazards()];
    this.teams.forEach((team, side) => {
      const squad = { members: team, hazards: this.hazards[side], faints: 0, avenge: 0 };
      for (const member of team) member.squad = squad;
    });
    this.fighters = [this.teams[0][0], this.teams[1][0]];
    this.fighters[0].foe = this.fighters[1];
    this.fighters[1].foe = this.fighters[0];
    // 개전: 양쪽 모두 볼에서 나온다 (연출만 하고 판정은 막지 않는다, 기술시연은 걸지 않는다).
    for (const fighter of this.fighters) this.startSwap(fighter, 'release');
    if (!this.demo) for (const fighter of this.fighters) this.onEntry?.(fighter);
    this.replaceReason = 'faint';
    this.leaving = [null, null];
    this.passing = [false, false];
    this.healWish = [null, null];
    this.fairyLock = 0;
    this.magicRoom = 0;
    resetField();
    // 개전 10초는 양쪽 다 교체하지 못한다 (첫 대면을 그대로 겪는다).
    this.switchCooldown = [STATS.startSwitchCooldown, STATS.startSwitchCooldown];
    this.megaUsed = [false, false];
    this.megaFx = [null, null];
    this.phase = 'fight';
    this.pending = [false, false];
    this.replaceTicks = 0;
    this.choice = [null, null];
    // 시간 제한은 포켓몬이 더 많은 쪽의 수로 센다.
    const size = Math.max(this.teams[0].length, this.teams[1].length);
    this.timeLimit = STATS.secondsPerPokemon * 60 * size;
    if (this.demo) {
      const [user, target] = this.fighters;
      user.immortal = true;
      target.immortal = true;
      // 근거리 기술은 실제로 달려들기 시작하는 거리에 세운다 (돌진 속도·발동 시간에 따라 달라진다).
      const move = user.moves[0];
      if (isMelee(move)) {
        const gap = user.meleeEngageRange(move) - 10;
        user.x = cx - gap / 2;
        target.x = cx + gap / 2;
      }
    }
    this.projectiles = [];
    this.beams = [];
    this.waves = [];
    this.drops = [];
    this.fans = [];
    this.effects = [];
    this.floaters = [];
    this.tick = 0;
    this.over = false;
    this.winnerSide = null;
    this.timeUp = false;
    this.overTicks = 0;
    this.finished = false;
    this.demoUsed = false;
    this.demoRest = 0;
    resetClimate();

    if (this.demo) {
      // 기술시연은 기술의 모션과 이펙트만 보는 자리라 특성과 도구를 끈다.
      for (const fighter of this.fighters) {
        fighter.ability = null;
        fighter.item = null;
      }
    } else {
      this.startAbilities();
      this.notifyClimate();
    }
  }

  private foeOf(pokemon: Pokemon): Pokemon {
    return this.fighters[1 - pokemon.side];
  }

  // ---- 특성 ----

  /** 화학변화가스가 필드에 있으면 그 포켓몬을 뺀 나머지의 특성을 끈다. */
  private updateSuppression(): void {
    const hasGas = (p: Pokemon): boolean =>
      p.alive && p.ability !== null && Boolean(ABILITIES[p.ability]?.neutralize);
    const gas = this.fighters.some(hasGas);
    for (const fighter of this.fighters) {
      // 매직룸·금제 중에는 도구의 효과가 없다.
      fighter.itemOff = this.magicRoom > 0 || fighter.embargoTicks > 0;
      // 특성가드를 든 포켓몬의 특성은 꺼지지 않는다.
      fighter.abilityOff = gas && !hasGas(fighter) && !itemEffectOf(fighter).abilityShield;
    }
  }

  /**
   * 같은 순간에 함께 나온 포켓몬들의 특성 발동 순서. 스피드가 빠른 쪽이 먼저, 느린 쪽이 나중이다.
   * 날씨·필드는 나중에 건 쪽의 것으로 남으므로, 느린 쪽이 그것을 가져간다.
   * 스피드가 같으면 매 배틀 무작위로 정한다 (원작과 같다). 먼저 섞어 두고 스피드로 안정 정렬한다.
   */
  private byEntrySpeed(list: readonly Pokemon[]): Pokemon[] {
    const shuffled = list
      .map((fighter) => ({ fighter, tie: Math.random() }))
      .sort((a, b) => b.tie - a.tie)
      .map((entry) => entry.fighter);
    return shuffled.sort((a, b) => b.stat('spe') - a.stat('spe'));
  }

  /** 함께 나온 진영들을 발동 순서로 돌려준다. 한 쪽만 나왔으면 그대로 하나짜리 목록이다. */
  private entryOrder(sides: readonly Side[]): Side[] {
    return this.byEntrySpeed(sides.map((side) => this.fighters[side])).map((p) => p.side);
  }

  /**
   * 트레이스: 상대의 특성을 베낀다. 배틀이 시작될 때·교체해 들어올 때·메가진화했을 때 발동한다.
   * (베낀 특성도 이어서 발동하므로, 부르는 쪽이 onStart 를 뒤이어 부른다.)
   */
  private copyTrace(who: Pokemon, foe: Pokemon): void {
    const copied = foe.ability;
    if (!effectOf(who).trace || copied === null || !replaceable(copied)) return;
    this.announce(who);
    this.setAbility(who, copied);
  }

  /**
   * 배틀이 시작될 때 발동하는 특성 (자작은 "등장했을 때").
   * 양쪽이 함께 나오는 자리라 스피드가 빠른 쪽부터 발동한다 (느린 쪽이 날씨·필드를 가져간다).
   */
  private startAbilities(): void {
    this.updateSuppression();
    for (const fighter of this.fighters) this.applyIllusion(fighter);
    const order = this.byEntrySpeed(this.fighters);
    // 트레이스가 먼저 상대의 특성을 베끼고, 베낀 특성도 이어서 발동한다.
    for (const fighter of order) this.copyTrace(fighter, this.foeOf(fighter));
    this.updateSuppression();
    for (const fighter of order) {
      effectOf(fighter).onStart?.(fighter, this.foeOf(fighter), this);
    }
  }

  /** 폼 체인지 (2026-10-28, src/game/forms.ts): 모습을 갈아 끼우고 특성 이름이나 text 를 머리 위에 띄운다 */
  setForm(who: Pokemon, id: string | null, text?: string): boolean {
    if (!who.setForm(id)) return false;
    this.announce(who, text);
    return true;
  }

  announce(who: Pokemon, text?: string): void {
    markUse(who);
    const name = who.ability ? (DATA.abilities[who.ability]?.ko ?? who.ability) : '';
    // fx 는 머리 위에 링을 터뜨리고 이름을 띄운다 (킷의 ability). 말이 따로 있으면 그 말을 띄운다.
    const shown = text ?? name;
    if (this.fx && shown) this.fx.ability(this.at(who), shown);
    else this.float(who, text ?? `[${name}]`, COLOR.ability, 17);
  }

  /**
   * 랭크를 바꾸고 화면에 알린다. 특성이 막거나(클리어바디) 뒤집거나(심술꾸러기) 되돌릴 수 있다(미러아머).
   * @param source 바꾸려는 쪽. 자기 기술·특성으로 바뀌는 것이면 who 와 같다.
   * @returns who 의 랭크가 실제로 바뀐 양
   */
  changeStage(who: Pokemon, stat: StageKey, amount: number, source: Pokemon | null): number {
    if (!who.alive || amount === 0) return 0;
    const effect = effectOf(who, source);
    const fromFoe = source !== null && source !== who;

    if (effect.reflectDrop && fromFoe && amount < 0) {
      this.announce(who);
      this.changeStage(source, stat, amount, null);
      return 0;
    }
    const adjusted = effect.stage ? effect.stage(who, stat, amount, source) : amount;
    if (adjusted !== amount) markUse(who);
    if (adjusted === 0) {
      this.credit(who, (fx) => fx.stage !== undefined && fx.stage(who, stat, amount, source) === 0);
      return 0;
    }

    const delta = who.changeStage(stat, adjusted);
    if (delta === 0) return 0;
    this.statFx(who, stat, delta);
    if (delta < 0 && fromFoe) effect.onDrop?.(who, this);
    // 짓궂은마음: 상대가 스스로 올린 랭크를 따라 올린다
    if (delta > 0 && source === who) {
      const foe = this.foeOf(who);
      if (foe.alive) effectOf(foe).onFoeBoost?.(foe, stat, delta, this);
    }
    return delta;
  }

  // ---- 도구 ----

  /** 지닌 도구가 발동했음을 알리고 (이제 상대도 그 도구를 안다), consume 이면 써서 없앤다. */
  useItem(who: Pokemon, consume = false): void {
    const id = who.item;
    if (!id) return;
    who.itemShown = true;
    this.float(who, `[${DATA.items[id]?.ko ?? id}]`, COLOR.item, 17);
    if (consume) this.loseItem(who, true);
  }

  /**
   * 합쳐진 효과 가운데 방금 발동한 것이 도구에서 온 것이면 도구를 (한 번 쓰는 도구면 써서 없애고),
   * 아니면 특성을 알린다
   */
  private credit(who: Pokemon, fromItem: (fx: AbilityEffect) => boolean): void {
    if (who.item && fromItem(itemEffectOf(who))) this.useItem(who, Boolean(ITEMS[who.item]?.single));
    else this.announce(who);
  }

  /** who 의 도구가 없어진다. used 면 써서 없앤 것이라 리사이클 등으로 되살릴 수 있다. 없어진 도구를 돌려준다. */
  private loseItem(who: Pokemon, used: boolean): string | null {
    const id = who.item;
    if (!id) return null;
    who.item = null;
    if (used) who.usedItem = id;
    effectOf(who).onItemLost?.(who, this);
    return id;
  }

  /** 점착 때문에 도구를 쓸 수 없는지. 그렇다면 그 특성을 알린다 */
  private stuck(who: Pokemon): boolean {
    if (!effectOf(who).stickyHold) return false;
    this.announce(who);
    return true;
  }

  /** 한 번 쓰는 도구가 이번 타격에 쓰였으면 없앤다 (반감 열매는 먹은 것으로 친다). */
  private spendSingle(who: Pokemon, used: (fx: AbilityEffect) => boolean): void {
    const id = who.item;
    if (!id || !ITEMS[id]?.single || !used(itemEffectOf(who))) return;
    if (ITEMS[id].berry) this.eatBerry(who);
    else this.useItem(who, true);
  }

  /** 나무열매를 먹는다 (스스로 먹을 조건과 상관없이). id 가 없으면 지닌 것을 먹는다. 먹었으면 true. */
  eatBerry(who: Pokemon, id: string | undefined = who.item ?? undefined): boolean {
    const berry = id ? ITEMS[id]?.berry : undefined;
    if (!id || !berry || !who.alive) return false;
    if (id === who.item) {
      this.useItem(who, true);
    } else {
      this.float(who, `[${DATA.items[id]?.ko ?? id}]`, COLOR.item, 17);
    }
    who.ateBerry = true;
    const effect = effectOf(who);
    berry.eat(who, this, effect.ripen ? 2 : 1);
    effect.onBerry?.(who, id, this);
    return true;
  }

  /** from 의 도구를 to 가 가져간다 (to 가 빈손일 때만, 점착이면 못 가져간다). 가져갔으면 true. */
  stealItem(to: Pokemon, from: Pokemon): boolean {
    if (to.item || !from.item || this.stuck(from)) return false;
    const id = this.loseItem(from, false);
    if (!id) return false;
    to.item = id;
    to.itemShown = true;
    this.float(to, `${DATA.items[id]?.ko ?? id} 획득`, COLOR.item, 17);
    return true;
  }

  /** who 의 도구를 떨어뜨린다 (점착이면 못 떨어뜨린다). 떨어뜨렸으면 true. */
  private dropItem(who: Pokemon): boolean {
    if (!who.item || this.stuck(who)) return false;
    const id = this.loseItem(who, false);
    this.float(who, `${DATA.items[id ?? '']?.ko ?? id} 잃음`, COLOR.miss, 17);
    return true;
  }

  /** 도구를 쓰는 공격기: 맞은 상대의 도구, 떨어뜨리기, 훔치기, 되돌리기, 던지기 */
  private itemMoveEffects(user: Pokemon, target: Pokemon, move: MoveDef): void {
    const what = move.item;
    if (what.fling && user.item) {
      // 던진 도구는 없어지고, 도구에 따라 맞은 상대에게 효과가 있다 (나무열매면 상대가 먹는다).
      const id = this.loseItem(user, true)!;
      if (target.alive) {
        if (FLING_AILMENT[id]) this.tryAilment(target, FLING_AILMENT[id], user);
        if (ITEMS[id]?.effect.flinchChance && target.flinch()) {
          this.statusFx(target, 'flinch', '풀죽음!', COLOR.flinch);
        }
        if (ITEMS[id]?.berry) this.eatBerry(target, id);
      }
    }
    const held = target.item;
    if (!target.alive || !held) return;
    const isBerry = DATA.items[held]?.kind === 'berry';
    if (what.eatsBerry && isBerry) {
      if (this.stuck(target)) return;
      this.loseItem(target, false);
      this.eatBerry(user, held);
    } else if (what.steals && !user.item) {
      this.stealItem(user, target);
    } else if (what.removes || (what.burnsBerry && (isBerry || GEMS.has(held)))) {
      this.dropItem(target);
    }
  }

  /** 기술로 직접 때린 것이 아닌 피해 (접촉 반응, 유폭 등). 매직가드는 받지 않는다. */
  hurt(who: Pokemon, amount: number): void {
    if (!who.alive) return;
    if (effectOf(who).noIndirect) {
      markUse(who);
      return;
    }
    who.loseHp(amount);
    this.damageFx(who, amount);
  }

  heal(who: Pokemon, amount: number): void {
    const healed = who.heal(amount);
    if (healed > 0) this.healFx(who, healed);
  }

  setAbility(who: Pokemon, id: string): void {
    who.ability = id;
    who.abilityState = {};
    this.float(who, `특성 → ${DATA.abilities[id]?.ko ?? id}`, COLOR.ability, 17);
    this.updateSuppression();
  }

  /** 타입 흡수 특성이 그 타입의 기술을 받아냈을 때 */
  private absorbMove(target: Pokemon, absorb: NonNullable<AbilityEffect['absorb']>): void {
    this.announce(target);
    if (absorb.heal) this.heal(target, target.maxHp * absorb.heal);
    if (absorb.stage) this.changeStage(target, absorb.stage[0], absorb.stage[1], target);
    if (absorb.boost) target.abilityState.boost = 1;
  }

  step(): void {
    // 메가진화 연출이 흐르는 동안에는 양쪽 다 서서 기다린다 (판정·시간·시계가 전부 멈춘다).
    // 어느 쪽이 먼저 처리되는지가 결과에 영향을 주지 않도록, 근접 기술이 닿는지는
    if (this.megaFx[0] || this.megaFx[1]) {
      this.stepMegaFx();
      return;
    }
    // 발동이 오래 걸리는 기술(변화기, 시전 대기가 있는 기술)은 다 쓰고 잠깐 지난 뒤에 되돌린다.
    const demoDone = this.demoRest >= DEMO_REST || this.tick >= DEMO_CYCLE * 4;
    if (this.demo && this.tick >= DEMO_CYCLE && demoDone) {
      const effects = this.effects;
      this.reset();
      this.effects = effects; // 남은 이펙트는 끝까지 보여 준다
    }
    // 끝난 배틀은 교체 대기에 머무르지 않는다: 아래 끝 처리(onFinish)까지 가야 한다 (2026-10-26)
    if (this.phase === 'replace' && !this.over) {
      this.stepReplace();
      return;
    }
    if (!this.demo && !this.over) {
      this.stepTeam();
      // 교체해 들어오다 설치기에 쓰러졌거나, 따라가때리기·멸망의노래로 쓰러졌을 수 있다.
      if (this.fighters.some((fighter) => !fighter.alive)) {
        this.checkFaints();
        if (this.replacing) return;
      }
    }
    const [a, b] = this.fighters;
    this.updateSuppression();

    let intents: Intent[];
    if (this.demo) {
      const use = this.tick >= DEMO_START && !this.demoUsed;
      intents = [{ ...STOP, useMove: use ? 0 : null }, STOP];
    } else {
      a.underFire = this.incoming(a);
      b.underFire = this.incoming(b);
      intents = [decide(a, b), decide(b, a)];
    }
    // 둘 다 같은 시점의 상대 위치를 보고 조준한다
    const aims = [
      [b.x, b.y],
      [a.x, a.y],
    ];
    this.fighters.forEach((fighter, i) => fighter.update(intents[i], aims[i][0], aims[i][1]));
    if (a.state === 'attack') this.demoUsed = true;
    this.demoRest = this.demoUsed && a.state !== 'attack' ? this.demoRest + 1 : 0;

    // 어느 쪽이 먼저 처리되는지가 결과에 영향을 주지 않도록, 근접 기술이 닿는지는
    const pending = this.fighters.flatMap((fighter) =>
      fighter.events.map((event) => ({
        fighter,
        event,
        inReach:
          event.kind === 'strike' &&
          isMelee(event.move) &&
          this.meleeReaches(fighter, event.index > 0, event.move),
      })),
    );
    for (const { fighter, event, inReach } of pending) {
      switch (event.kind) {
        case 'dash':
          // 대쉬: 기술이 아니라서 판정·피해가 없고, 포켓몬에게 붙어 잔상이 재생된다.
          this.spawn(commonLook('dash', COLOR.dash), fighter);
          break;
        case 'start':
          // 시전 준비(기를 모으는 동안)에는 시전 대기 이펙트만 띄운다. 기술명은 발동 순간('act')에 낸다.
          this.startCharge(fighter, event.move);
          break;
        case 'act':
          // 시전 준비가 끝나 기술이 발동하는 순간: 머리 위에 기술명을 글자 + 팝업으로 띄운다.
          if (!this.demo) this.onMove?.(event.move);
          this.moveNameFx(fighter, event.move);
          // 근거리 기술은 '닿는 시간' 이펙트를 쓰지 않고 시작하자마자 닿는다.
          // (근거리 기술과 변화기는 발동하는 시간에, 시간이동·순간이동·일시무적형은 몸이 사라지는 시간에 닿는다.)
          if (
            isMelee(event.move) &&
            meleeStyle(event.move) !== 'teleport' &&
            meleeStyle(event.move) !== 'vanish'
          ) {
            this.spawn(moveLook(event.move, 'cast'), fighter);
          }
          break;
        case 'blink':
          // 순간이동형이 사라진 자리, 일시무적형이 사라지거나 나타난 자리에 '쓰는 순간' 이펙트를 남긴다.
          this.spawnAt(moveLook(event.move, 'cast'), event.fromX, event.fromY);
          break;
        case 'strike':
          this.resolveStrike(fighter, event.move, event.index, inReach);
          // 무희: 상대가 춤 계열 기술을 쓰면 곧바로 같은 기술을 따라 쓴다.
          if (event.index === 0) this.danceAlong(fighter, event.move);
          break;
        case 'failed':
          this.float(
            fighter,
            event.reason === 'par'
              ? '몸이 저려 움직일 수 없다'
              : event.reason === 'attract'
                ? '헤롱헤롱해 기술을 못 썼다'
                : `혼란! -${event.damage}`,
            AILMENT_INFO[event.reason === 'attract' ? 'confusion' : event.reason === 'par' ? 'par' : 'confusion'].color,
            18,
          );
          break;
        case 'confused':
          this.float(fighter, '혼란에 빠졌다', AILMENT_INFO.confusion.color, 18);
          break;
        case 'dot':
          this.damageFx(fighter, event.damage);
          this.spawn(commonLook(event.ailment, AILMENT_INFO[event.ailment].color), fighter);
          break;
        case 'cured':
          if (event.ailment === 'slp') this.float(fighter, '잠에서 깼다', COLOR.note, 18);
          if (event.ailment === 'frz') this.float(fighter, '얼음이 녹았다', COLOR.note, 18);
          break;
        case 'stageExpired':
          this.float(fighter, `${STAGE_LABELS[event.stat]} 원래대로`, COLOR.miss, 16);
          break;
        case 'lockOnEnd':
          this.float(fighter, '조준이 풀렸다', COLOR.miss, 16);
          break;
        case 'regen':
          this.healFx(fighter, event.amount);
          break;
        case 'linger':
          if (!this.over) this.lingerTick(fighter, event.effect);
          break;
        case 'item':
          this.useItem(fighter, event.consume);
          break;
        case 'turn':
          if (!this.over) effectOf(fighter).onTurn?.(fighter, this.foeOf(fighter), this);
          break;
        case 'typeChange':
          this.announce(fighter);
          this.float(fighter, `${DATA.types[event.type]?.ko ?? event.type}타입으로`, COLOR.ability, 17);
          break;
      }
    }

    this.stepProjectiles();
    this.stepWaves();
    this.stepFans();
    this.stepDrops();
    this.separate(a, b);
    this.stepClimate();
    this.stepItems();

    this.tickVisuals();

    this.tick++;
    if (this.demo) return;

    if (!this.over) this.processLeaving();
    if (!this.over && this.phase === 'fight') this.checkFaints();
    if (!this.over && this.phase === 'fight' && this.tick >= this.timeLimit) {
      // 시간 종료: 남은 포켓몬이 많은 쪽, 같으면 남은 HP 비율의 합이 큰 쪽이 이긴다.
      const score = (side: Side): number =>
        this.teams[side].reduce((sum, p) => sum + (p.alive ? 1000 + p.hp / p.maxHp : 0), 0);
      const [left, right] = [score(0), score(1)];
      this.over = true;
      this.timeUp = true;
      this.winnerSide = left > right ? 0 : right > left ? 1 : null;
    }
    if (this.over && !this.finished && ++this.overTicks >= BANNER_TICKS) {
      this.finished = true;
      this.onFinish();
    }
  }

  /** 빔·이펙트·떠오르는 글자처럼 보여 주기만 하는 것들을 한 틱 진행한다. */
  private tickVisuals(): void {
    for (const beam of this.beams) beam.tick++;
    this.beams = this.beams.filter((beam) => beam.tick < beam.life);
    for (const effect of this.effects) effect.tick++;
    // 시전 대기 이펙트는 그 포켓몬이 시전 대기 중일 때만 남는다 (동작을 시작하거나 끊기면 사라진다).
    this.effects = this.effects.filter((effect) =>
      effect.chargeOf ? effect.chargeOf.charging : effect.tick < effect.life,
    );
    // 교체 연출(볼에서 나오기·볼로 들어가기)을 건다. 시간표는 game/swapFx.ts 에 있고, 그리는 쪽이
    // 팀 전원을 보는 까닭은, 필드에서 나간 쪽(회수 중)이 teams 에만 남아 있기 때문이다.
    // 들어오는 쪽은 앞 연출(회수)이 끝날 때까지 wait 를 세며 기다리다가 그때부터 방출이 시작된다.
    for (const team of this.teams) {
      for (const member of team) {
        const swap = member.swap;
        if (!swap) continue;
        if (swap.wait > 0) {
          swap.wait--;
          continue;
        }
        if (!swap.started) {
          swap.started = true;
          this.onBall?.(swap.kind);
        }
        if (++swap.tick >= swapTicks(swap.kind)) member.swap = null;
      }
    }
    for (const floater of this.floaters) floater.age++;
    this.floaters = this.floaters.filter((f) => f.age < FLOATER_TICKS);
  }

  // ---- 팀과 교체 ----

  /** 항복: 플레이어(0번) 패배로 즉시 종료한다. 결과는 기존 onFinish 흐름을 탄다. */
  /**
   * 항복: loser 쪽이 진다 (기본 0 = 왼쪽 플레이어). 2026-10-26: 지하 투기장처럼 내 쪽이 오른쪽일 수 있어
   * 늘 오른쪽이 이기던 문제를 고쳤다 — 부르는 쪽이 항복하는 편을 알려 준다.
   */
  surrender(loser: Side = 0): void {
    if (this.over) return;
    this.over = true;
    this.timeUp = false;
    this.winnerSide = loser === 0 ? 1 : 0;
    this.overTicks = 0;
    // 2026-10-26: 기절 직후(교체 고르는 중)에 항복하면 replace 단계에 갇혀 배틀이 끝나지 않던 문제.
    // 교체 대기를 풀어 다음 틱부터 끝 처리로 간다.
    if (this.phase === 'replace') {
      this.phase = 'fight';
      this.pending = [false, false];
      this.passing = [false, false];
      this.choice = [null, null];
      for (const side of SIDES) this.fighters[side].standby = false;
    }
  }

  /** 이 쪽에서 지금 나와 있는 포켓몬 말고 싸울 수 있는 포켓몬이 남았는지 */
  hasBench(side: Side): boolean {
    return this.benchCount(side) > 0;
  }

  /** 이 쪽의 벤치에 살아 있는 포켓몬 수. 팀 줄에 보이는 정보라 상대 AI 도 안다 */
  benchCount(side: Side): number {
    const active = this.fighters[side];
    return this.teams[side].filter((p) => p !== active && p.alive).length;
  }

  /** 팀 줄에서 "나와 있는" 것으로 보일 포켓몬의 번호. 일루전 중에는 흉내 내는 포켓몬이다 */
  shownIndex(side: Side): number {
    const active = this.fighters[side];
    return this.teams[side].indexOf(active.disguise ?? active);
  }

  /**
   * 이 쪽이 스스로 교체하지 못하게 묶여 있는지: 구속·속박, 검은눈빛 같은 기술, 그림자밟기 같은 특성.
 * (개발자 모드의 맵 미리보기가 시작 자리를 그릴 때도 이 값을 쓴다.)
   */
  switchBlocked(side: Side): boolean {
    const active = this.fighters[side];
    const foe = this.fighters[1 - side];
    if (!active.alive || !this.hasBench(side)) return false;
    if (active.types.includes('Ghost') || effectOf(active).freeSwitch) return false;
    return (
      active.rootTicks > 0 ||
      active.selfBlock ||
      this.fairyLock > 0 ||
      (foe.alive && (active.blockedBy === foe || Boolean(effectOf(foe).trapsFoe?.(foe, active))))
    );
  }

  /**
   * 이 쪽이 지금 스스로 교체할 수 있는지. 교체 쿨타임 중이거나(방금 바꿨거나 상대의 응수 지연을
   * 받았거나), 기술을 쓰는 중이거나, 묶여 있거나(switchBlocked), 들여보낼 포켓몬이 없으면 못 한다.
   * 메가진화 연출이 흐르는 동안에도 못 한다 (그동안 둘 다 제자리에서 기다린다).
   * @param allowMidMove 사람이 직접 조작할 때는 true — 기술 시전 중에도 교체를 받는다 (2026-10-22 사용자 지시).
   *   시전 중 기술은 switchOut → leaveField 의 endMove 로 취소되고, 발사된 투사체는 switchOut 이 지운다.
   */
  canSwitch(side: Side, allowMidMove = false): boolean {
    const active = this.fighters[side];
    return (
      !this.over &&
      this.phase === 'fight' &&
      this.megaFx[0] === null &&
      this.megaFx[1] === null &&
      this.switchCooldown[side] <= 0 &&
      !this.switchLocked[side] &&
      active.alive &&
      (allowMidMove || active.state !== 'attack') &&
      this.hasBench(side) &&
      !this.switchBlocked(side)
    );
  }

  /**
   * 교체를 요청한다 (사람이 아이콘을 끌어다 놓았거나 AI 가 정했을 때).
   * 쓰던 기술도 이어지지 않고, 날아가던 공격·쿨타임·상태이상·날씨·배틀 시계도 그대로 서 있다
   * @param allowMidMove 사람의 직접 조작(드래그·단축키)이면 true. AI 는 기본값(false)으로 기술 중 교체를 막는다.
   * @returns 받아들여졌으면 true
   */
  requestSwitch(side: Side, index: number, allowMidMove = false): boolean {
    const target = this.teams[side][index];
    if (this.over || !target || !target.alive || target === this.fighters[side]) return false;
    if (this.phase === 'replace') {
      if (!this.isChoosing(side)) return false;
      this.choice[side] = index;
      return true;
    }
    if (!this.canSwitch(side, allowMidMove)) return false;
    // 따라가때리기: 상대가 바로 쓸 수 있으면, 나가는 포켓몬을 먼저 때린다.
    const out = this.fighters[side];
    const hunter = this.fighters[1 - side];
    const pursuit = this.demo ? -1 : hunter.pursuitIndex;
    if (pursuit >= 0) {
      const move = hunter.moves[pursuit];
      hunter.spendMove(pursuit);
      hunter.face(out.x, out.y);
      // 이 기술은 동작 없이 곧바로 발동하므로, 기술명 팝업도 여기서 낸다.
      this.moveNameFx(hunter, move);
      this.float(hunter, '교체를 노렸다!', COLOR.note, 18);
      hunter.pursuing = true;
      if (this.rollAccuracy(hunter, out, move)) this.applyDamagingHit(hunter, out, move, hunter.x, hunter.y);
      else this.missFx(out);
      hunter.pursuing = false;
      // 그 한 방에 쓰러졌으면 교체는 없던 일이 되고, 쓰러졌을 때의 선출로 넘어간다.
      if (!out.alive) return true;
    }
    this.leaving[side] = null;
    this.place(side, index, { atStart: false, stun: STATS.switchStun, fresh: true, pass: false });
    this.arrive(side);
    this.switchCooldown[side] = STATS.switchCooldown;
    // 방금 바꾼 쪽이 그 대면을 잠깐 가진다: 상대는 남은 대기에 이만큼을 더 기다려야 응수할 수 있다.
    this.switchCooldown[1 - side] += STATS.switchPenaltyTicks;
    return true;
  }

  /** 이 쪽의 메가진화를 누가 정하는지 (AI 가 교체를 맡은 쪽은 메가진화도 AI 가 정한다) */
  megaMode(side: Side): MegaMode {
    return this.setups[side].control === 'ai' ? 'auto' : this.setups[side].mega;
  }

  /**
   * 이 쪽이 지금 메가진화할 수 있는지. 메가스톤을 지닌 포켓몬이 나와 있어야 하고,
   * 이 배틀에서 아직 메가진화하지 않았어야 한다.
   * 기술을 쓰는 중에도 할 수 있다 (누르는 순간 그 기술은 취소되고, 연출이 끝난 뒤 새 모습으로 다시 쓴다).
   * 상대가 연출 중이어도 이 쪽은 할 수 있다 — 양쪽이 함께 메가진화하면 두 연출이 겹쳐 흐른다.
   * (이 쪽이 이미 시작했으면 megaUsed 가 막으므로, 자기 연출 중에 또 누르는 일은 없다.)
   */
  canMega(side: Side): boolean {
    const active = this.fighters[side];
    return (
      !this.over &&
      !this.demo &&
      this.phase === 'fight' &&
      !this.megaUsed[side] &&
      active.alive &&
      active.canMega
    );
  }

  /**
   * 배틀 화면의 메가진화 아이콘에 보여 줄 상태.
   * - none: 이 팀에 메가진화할 수 있는 포켓몬이 없다 (아이콘을 숨긴다)
   * - ready: 지금 누르면 메가진화한다 (기술 쿨타임과는 상관없다)
   * - waiting: 할 수 있지만 지금은 아니다 (메가진화할 포켓몬이 나와 있지 않거나, 교체를 기다리는 중)
   * - used: 이 배틀에서 이미 메가진화했다
   */
  megaState(side: Side): MegaState {
    if (this.demo || this.over) return 'none';
    if (!this.teams[side].some((member) => member.mega !== null)) return 'none';
    if (this.megaUsed[side]) return 'used';
    return this.canMega(side) ? 'ready' : 'waiting';
  }

  /**
   * 메가진화한다 (사람이 아이콘을 눌렀거나 AI 가 정했을 때).
   * 누르는 순간 지금 쓰던 기술은 그 자리에서 취소되고(아직 발동 전이면 PP·쿨타임은 그대로다), 곧바로
   * 모습·타입·종족값·특성이 갈아 끼워진다.
   * HP·랭크·상태이상·기술·지닌 도구는 그대로 이어진다 (원작과 같다).
   * @returns 메가진화 연출이 시작됐으면 true (모습이 바뀌는 것은 연출 중간이다)
   */
  requestMega(side: Side): boolean {
    if (!this.canMega(side)) return false;
    const who = this.fighters[side];
    const form = who.mega;
    if (!form) return false;
    // 지금 쓰던 기술은 즉시 취소된다 (아직 발동 전이면 PP·쿨타임을 물지 않는다 — 스스로 그만둔 것이다).
    who.cancelMove();
    // 한 배틀에 한 번뿐인 메가진화는 누른 순간에 쓴 것으로 친다 (연출이 흐르는 동안 다시 누를 수 없다).
    this.megaUsed[side] = true;
    // 이펙트의 자리와 크기는 지금 값으로 정해 끝까지 그대로 쓴다: 진화 전/후 모습이 실제로 차지하는
    // 사각형(투명 여백을 뺀 alpha > 16 영역)을 같은 자리에 놓고 합쳐 잡으므로, 1680ms 에 모습이
    // 바뀌어도 이펙트가 커지지 않는다 (game/megaFx.ts).
    const place = megaPlacement(megaBoxOf(who.sprites), megaBoxOf(form.sprites), who.x, who.y);
    this.megaFx[side] = { side, tick: 0, committed: false, ...place };
    return true;
  }

  /**
   * 메가진화 연출을 한 틱 진행한다. 연출이 흐르는 동안에는 이 메서드만 불리고 다른 판정은 전부 멈춘다 —
   * (phase 'replace' 와 같은 얼림이다). 두 포켓몬은 제자리에서 기다리고, 보여 주기만 하는 것
   */
  private stepMegaFx(): void {
    // 양쪽이 함께 메가진화하면 두 연출을 같이 센다 (시작한 때가 달라도 끝난 것만 지운다).
    for (const side of SIDES) {
      const fx = this.megaFx[side];
      if (!fx) continue;
      fx.tick++;
      // 1680ms 를 넘으면 숨겨진 채로 메가진화한 모습으로 갈아 끼운다
      if (!fx.committed && fx.tick >= MEGA_SWAP_TICKS) this.commitMega(fx);
      // 2880ms 가 다 흐르면 연출만 지운다 (포켓몬은 메가진화한 모습 그대로 남는다).
      if (fx.tick >= MEGA_FX_TICKS) this.megaFx[side] = null;
    }
    this.tickVisuals();
    for (const fighter of this.fighters) fighter.standStill();
  }

  /**
   * 연출 중간(1680ms): 숨겨진 사이에 모습을 갈아 끼우고, 새 모습의 특성이 등장·날씨에 반응하면
   * (가뭄, 모래바람, 위협, 트레이스 등) 바로 발동시킨다.
   */
  private commitMega(fx: MegaFxState): void {
    fx.committed = true;
    const who = this.fighters[fx.side];
    // 연출 중에 나가거나 쓰러졌으면 모습은 그대로 둔다 (메가스톤이 없는 개체도 여기서 걸러진다).
    if (!who.megaEvolve()) return;
    const foe = this.fighters[1 - fx.side];
    this.announce(who, '메가진화!');
    this.copyTrace(who, foe);
    effectOf(who).onStart?.(who, foe, this);
    effectOf(who).onClimate?.(who, this);
    this.updateSuppression();
  }

  /**
   * who 가 기술·도구·특성으로 교체해 나간다 (유턴, 탈출버튼, 위기회피 등).
   * 그 틱의 판정이 다 끝난 뒤에 실행된다. 나온 포켓몬은 일반 교체와 똑같이 경직되지만,
   * 교체 쿨타임과는 상관없고(쿨타임 중에도 되고, 쿨타임을 돌리지도 않는다) 교체 봉쇄도 무시한다.
   * @param pass 랭크 변화를 다음 포켓몬에게 넘겨준다 (배턴터치)
   * @returns 나가게 됐으면 true. 벤치가 없으면 false
   */
  switchOut(who: Pokemon, pass = false): boolean {
    const side = who.side;
    if (this.demo || this.over || this.fighters[side] !== who || !who.alive) return false;
    if (!this.hasBench(side) || this.leaving[side]) return false;
    this.leaving[side] = { who, pass, forced: false };
    return true;
  }

  /**
   * target 을 벤치의 다른 포켓몬(무작위)으로 강제로 바꾼다 (울부짖기, 드래곤테일, 레드카드).
   * 끌려 나온 포켓몬은 한동안 경직된다.
   * @returns 바뀌게 됐으면 true. 벤치가 없거나 버티면(흡반·뿌리박기) false
   */
  forceSwitch(target: Pokemon): boolean {
    const side = target.side;
    if (this.demo || this.over || this.fighters[side] !== target || !target.alive) return false;
    if (!this.hasBench(side) || this.leaving[side]) return false;
    if (target.ingrained) {
      this.float(target, '뿌리를 박고 버텼다', COLOR.note, 18);
      return false;
    }
    if (effectOf(target).noForcedSwitch) {
      this.announce(target);
      return false;
    }
    this.leaving[side] = { who: target, pass: false, forced: true };
    return true;
  }

  /**
   * 이번 틱에 정해진 "기술·도구·특성으로 나가는 교체"를 실행한다.
   * 직접 고르는 쪽은 싸움을 멈추고 고를 때까지 기다린다 (replace 단계, 이유 move).
   */
  private processLeaving(): void {
    const waiting: Side[] = [];
    const entered: Side[] = [];
    for (const side of SIDES) {
      const leave = this.leaving[side];
      this.leaving[side] = null;
      if (!leave || this.over || this.fighters[side] !== leave.who || !leave.who.alive) continue;
      if (!this.hasBench(side)) continue;
      const team = this.teams[side];
      if (leave.forced) {
        const bench = team.map((_, i) => i).filter((i) => team[i].alive && team[i] !== leave.who);
        const index = bench[Math.floor(Math.random() * bench.length)];
        this.float(leave.who, '강제 교체!', COLOR.miss, 20);
        this.place(side, index, { atStart: false, stun: STATS.forcedSwitchStun, fresh: true, pass: false });
        entered.push(side);
        continue;
      }
      const setup = this.setups[side];
      if (setup.control === 'manual' && !setup.autoSend) {
        this.passing[side] = leave.pass;
        waiting.push(side);
        continue;
      }
      const index = chooseReplacement(team, this.fighters[1 - side], leave.who);
      if (index === null) continue;
      this.place(side, index, { atStart: false, stun: STATS.switchStun, fresh: true, pass: leave.pass });
      entered.push(side);
    }
    // 같은 틱에 양쪽이 나올 수 있으므로, 다 세운 뒤에 스피드가 빠른 쪽부터 등장 특성을 발동한다.
    for (const side of this.entryOrder(entered)) this.arrive(side);
    if (waiting.length === 0 || this.over) return;
    // 하던 것(쓰던 기술, 날아가던 공격)은 그대로 멈춰 있다가 이어진다.
    this.phase = 'replace';
    this.replaceReason = 'move';
    this.replaceTicks = 0;
    this.pending = [waiting.includes(0), waiting.includes(1)];
    this.choice = [null, null];
    for (const side of SIDES) {
      if (!this.pending[side]) this.fighters[side].enterStandby(false);
    }
  }

  /** 교체 쿨타임과 팀에 걸린 시간들을 세고, AI 가 맡은 쪽은 교체할지 따져 본다. */
  private stepTeam(): void {
    if (this.fairyLock > 0) this.fairyLock--;
    this.stepField();
    this.stepHazards();
    for (const side of SIDES) {
      const active = this.fighters[side];
      if (active.squad.avenge > 0) active.squad.avenge--;
      // 멸망의노래·하품: 교체해 나가지 않고 시간이 다 되면 쓰러지고 / 잠든다.
      if (active.alive && active.perishTicks > 0 && --active.perishTicks === 0) {
        this.float(active, '멸망의 노래', COLOR.damage, 22);
        active.loseHp(active.hp);
      }
      if (active.alive && active.yawnTicks > 0 && --active.yawnTicks === 0) {
        this.tryAilment(active, 'slp', null);
      }
      if (this.switchCooldown[side] > 0) this.switchCooldown[side]--;
      // 메가진화를 AI 가 정하는 쪽은 나오자마자 메가진화한다 (상성상 손해인 대면일 때만 아낀다).
      // 작전 '출전 시 자동'(tactics.autoMega)이면 사람이 조작하는 쪽도, 상성과 상관없이 나오자마자 한다 (2026-11-08).
      if (
        this.canMega(side) &&
        (active.tactics.autoMega || (this.megaMode(side) === 'auto' && chooseMega(active, this.fighters[1 - side])))
      ) {
        this.requestMega(side);
      }
      if (this.setups[side].control !== 'ai' || this.setups[side].noSwitch || this.tick % AI_SWITCH_INTERVAL !== 0) continue;
      if (!this.canSwitch(side)) continue;
      const index = chooseSwitch(this.teams[side], active, this.fighters[1 - side], this.entryCost(side));
      if (index !== null) this.requestSwitch(side, index);
    }
  }

  /** 쪽에 걸린 장막·순풍과 트릭룸의 시간을 센다. 다 되면 알린다. */
  private stepField(): void {
    for (const side of SIDES) {
      const field = FIELD.sides[side];
      for (const key of Object.keys(field) as Array<keyof typeof field>) {
        if (field[key] <= 0) continue;
        if (--field[key] > 0) continue;
        this.notice(`${SIDE_KO[side]} 쪽의 ${SIDE_FIELD_KO[key]}이(가) 사라졌다`, COLOR.miss);
      }
    }
    if (FIELD.trickRoom > 0 && --FIELD.trickRoom === 0) {
      this.notice('트릭룸이 사라졌다', COLOR.note);
    }
    if (FIELD.ionDeluge > 0) FIELD.ionDeluge--;
    if (FIELD.fusion && --FIELD.fusion.ticks <= 0) FIELD.fusion = null;
    for (const [key, ko] of [
      ['gravity', '중력'],
      ['wonderRoom', '원더룸'],
      ['watersport', '물놀이'],
      ['mudsport', '흙놀이'],
    ] as const) {
      if (FIELD[key] > 0 && --FIELD[key] === 0) this.notice(`${ko}이(가) 사라졌다`, COLOR.note);
    }
  }

  /**
   * 교체 연출(볼에서 나오기·볼로 들어가기)을 건다. 시간표는 game/swapFx.ts 에 있고, 그리는 쪽이
   * p.swap 을 읽어 몸의 배율·투명도·색을 정한다. 게임 판정은 건드리지 않는다(판정은 경직·쿨타임이 맡는다).
   * 기술시연(demo)은 기술의 모션을 보는 자리라 교체 연출을 걸지 않는다 — 시연은 몇 초마다 처음부터
   *
   * 교체는 **회수 → 방출** 순서다. 들어오는 쪽은 앞 연출이 끝나기를 wait 동안 기다린다.
   * 날씨·필드는 나중에 건 쪽의 것으로 남으므로, 느린 쪽이 그것을 가져간다.
   */
  private startSwap(who: Pokemon, kind: 'release' | 'recall', wait = 0): void {
    who.swap = this.demo ? null : { kind, tick: 0, wait, started: false };
  }

  /**
   * 나와 있는 포켓몬을 팀의 다른 포켓몬으로 바꿔 세운다.
   * @param how.atStart 그쪽의 시작 위치에 나온다 (쓰러진 포켓몬 대신 나올 때). 아니면 나간 포켓몬이 서 있던 자리
   * @param how.stun 나온 뒤 경직되는 시간 (틱)
   * @param how.fresh 교체해 들어온 것인지 (쓰러진 포켓몬 대신 나온 것이 아니라)
   * @param how.pass 나간 포켓몬의 랭크 변화를 넘겨받는다 (배턴터치)
   */
  private place(
    side: Side,
    index: number,
    how: { atStart: boolean; stun: number; fresh: boolean; pass: boolean },
  ): void {
    const out = this.fighters[side];
    const incoming = this.teams[side][index];
    const [x, y] = how.atStart ? this.startPos[side] : [out.x, out.y];
    const passed = how.pass
      ? {
          stages: { ...out.stages },
          timers: { ...out.stageTimers },
          critBoost: out.critBoost,
          critBoostTicks: out.critBoostTicks,
        }
      : null;
    // 재생력·자연회복: 교체해 나갈 때 (쓰러져 나갈 때는 아니다)
    if (out.alive) effectOf(out).onLeave?.(out, this);
    // 폼 체인지한 모습은 교체해 나가면 원래대로 (마이티폼·퍼펙트폼·들킨 모습·나이스페이스는 그대로, src/game/forms.ts)
    if (out.alive && out.form !== null && !STICKY_FORMS.has(out.form)) out.setForm(null);
    out.leaveField(this.tick);
    // 쓰러져서 나가는 것이 아니라 스스로·기술로 물러나는 것이면 볼로 빨려 들어가는 연출을 건다.
    // 이 연출(회수)이 다 끝난 뒤에야 들어오는 쪽이 나오므로, 그만큼 기다리게 한다 (순서대로 보이게).
    const recallTicks = out.alive ? swapTicks('recall') : 0;
    if (recallTicks > 0) this.startSwap(out, 'recall');
    // 나간 포켓몬을 따라다니던 이펙트는 같이 사라진다.
    this.effects = this.effects.filter((effect) => effect.follow !== out && effect.chargeOf !== out);
    // 나간 포켓몬이 쏘아 둔 공격도 같이 사라진다 (벤치에 있는 포켓몬의 공격이 맞는 일이 없게).
    this.projectiles = this.projectiles.filter((shot) => shot.owner !== out);
    this.waves = this.waves.filter((wave) => wave.owner !== out);
    this.drops = this.drops.filter((drop) => drop.owner !== out);
    this.fans = this.fans.filter((fan) => fan.owner !== out);
    this.fighters[side] = incoming;
    const foe = this.fighters[1 - side];
    // 나간 포켓몬이 걸어 둔 교체 봉쇄는 풀린다.
    if (foe.blockedBy === out) foe.blockedBy = null;
    incoming.enterField(x, y, foe.x, this.tick, how.stun, how.fresh);
    // 꼬리자르기: 잘라 둔 대타가 다음 포켓몬에게 넘어간다.
    if (this.pendingSub[side] > 0) {
      incoming.subHp = this.pendingSub[side];
      this.pendingSub[side] = 0;
      this.float(incoming, `대타 ${incoming.subHp}`, COLOR.note, 18);
    }
    // 들어오는 쪽은 볼에서 나오는 연출로 시작한다. 나가는 쪽이 볼로 빨려 들어가는 것을 보고 나서야
    this.startSwap(incoming, 'release', recallTicks);
    if (passed) {
      for (const stat of Object.keys(passed.stages) as StageKey[]) {
        incoming.stages[stat] = passed.stages[stat];
        incoming.stageTimers[stat] = passed.timers[stat];
      }
      incoming.critBoost = passed.critBoost;
      incoming.critBoostTicks = passed.critBoostTicks;
    }
    incoming.foe = foe;
    foe.foe = incoming;
  }

  /** 일루전: 팀에서 순서가 가장 뒤인 (쓰러지지 않은) 포켓몬의 모습으로 나온다. */
  private applyIllusion(who: Pokemon): void {
    if (!effectOf(who).illusion) return;
    const last = [...this.teams[who.side]].reverse().find((p) => p.alive && p !== who);
    if (last) who.setDisguise(last);
  }

  /**
   * 방금 필드에 나온 포켓몬: 나왔음을 알리고, 치유소원 → 설치기 → 등장 특성(위협, 가뭄 등) 순으로 발동한다.
   * 양쪽이 함께 나올 때는 부르는 쪽이 스피드가 빠른 순으로 정한다 (entryOrder). 느린 쪽이 마지막에
   * 발동하므로, 날씨·필드는 느린 쪽의 것으로 남는다.
   */
  private arrive(side: Side): void {
    const incoming = this.fighters[side];
    const foe = this.fighters[1 - side];
    this.updateSuppression();
    if (this.demo) return;
    this.onEntry?.(incoming);
    this.applyIllusion(incoming);
    this.float(incoming, `${incoming.shownName} 등장`, COLOR.note, 20);

    // 괴짜: 등장 즉시, 설치기 피해보다 먼저 변신한다.
    const impostered = this.imposter(incoming, foe);

  /** 치유소원·초승달춤이 걸려 있는 쪽: 다음에 나오는 다친 포켓몬이 회복한다 */
    const wish = this.healWish[side];
    if (wish && (incoming.hp < incoming.maxHp || incoming.ailment !== null)) {
      this.healWish[side] = null;
      this.heal(incoming, incoming.maxHp);
      incoming.cureAilment();
      if (wish === 'full') incoming.restorePp();
      this.spawn(commonLook('heal', COLOR.heal), incoming);
    }
    this.applyHazards(incoming);
    if (!incoming.alive) return;

    // 괴짜로 이미 변신했으면, 베낀 특성의 등장 효과를 다시 발동하지 않는다.
    if (!impostered) {
      this.copyTrace(incoming, foe);
      effectOf(incoming).onStart?.(incoming, foe, this);
      effectOf(incoming).onClimate?.(incoming, this);
    }
  }

  // ---- 설치기 ----

  /** 이 쪽에 깔린 설치기의 이름표: 이름(겹 수)과 사라질 때까지 남은 시간(초). 팀 줄 위에 보인다 */
  hazardLabels(side: Side): string[] {
    const set = this.hazards[side];
    const left = (kind: Hazard): string =>
      isPermanentTicks(set.ticks[kind]) ? '영구' : String(Math.ceil(set.ticks[kind] / 60));
    return [
      ...(set.stealthrock ? [`스텔스록 ${left('stealthrock')}`] : []),
      ...(set.spikes > 0 ? [`압정×${set.spikes} ${left('spikes')}`] : []),
      ...(set.toxicspikes > 0 ? [`독압정×${set.toxicspikes} ${left('toxicspikes')}`] : []),
      ...(set.stickyweb ? [`네트 ${left('stickyweb')}`] : []),
    ];
  }

  /** 이 쪽의 이 설치기를 없앤다 (겹 수와 상관없이 전부). */
  private removeHazard(side: Side, kind: Hazard): void {
    const set = this.hazards[side];
    if (kind === 'spikes' || kind === 'toxicspikes') set[kind] = 0;
    else set[kind] = false;
    set.ticks[kind] = 0;
  }

  /** 이번 틱에 정해진, 기술·도구·특성으로 나가는 교체 */
  private stepHazards(): void {
    for (const side of SIDES) {
      const set = this.hazards[side];
      for (const kind of HAZARD_KINDS) {
        if (set.ticks[kind] <= 0 || --set.ticks[kind] > 0) continue;
        this.removeHazard(side, kind);
        this.notice(`${SIDE_KO[side]} 쪽의 ${HAZARD_GONE[kind]}`, COLOR.miss);
      }
    }
  }

  /**
   * 이 쪽에 설치기를 깐다. 이미 다 깔려 있으면 false.
   * 깔리면 그 설치기의 시간이 가득 찬다 (압정·독압정은 한 겹 더 깔 때마다 다시 찬다).
   */
  addHazard(side: Side, kind: Hazard): boolean {
    const set = this.hazards[side];
    if (kind === 'spikes' || kind === 'toxicspikes') {
      if (set[kind] >= HAZARD_LAYERS[kind]) return false;
      set[kind]++;
    } else if (kind === 'stealthrock' || kind === 'stickyweb') {
      if (set[kind]) return false;
      set[kind] = true;
    }
    set.ticks[kind] = STATS.hazardTicks;
    this.notice(`${SIDE_KO[side]} 쪽에 ${HAZARD_KO[kind]}`, COLOR.note);
    return true;
  }

  /** 이 쪽의 설치기를 전부 치운다. 치운 것이 있으면 true */
  private clearHazards(side: Side): boolean {
    if (this.hazardLabels(side).length === 0) return false;
    Object.assign(this.hazards[side], noHazards());
    this.notice(`${SIDE_KO[side]} 쪽의 설치기가 사라졌다`, COLOR.note);
    return true;
  }

  /**
   * 이 쪽에 지금 포켓몬이 나오면 설치기로 잃을 HP 의 대략적인 비율 (AI 가 교체의 값으로 친다).
   * 누가 나올지에 따라 달라지는 것(상성, 떠 있는지)은 빼고 본 값이다.
   */
  entryCost(side: Side): number {
    return entryCostOf(this.hazards[side]);
  }

  /** 쪽별로 깔린 설치기. 그쪽 포켓몬이 필드에 나올 때마다 발동한다 */
  private applyHazards(who: Pokemon): void {
    const set = this.hazards[who.side];
    if (!who.alive || this.hazardLabels(who.side).length === 0) return;
    // 땅에 닿아 있는 독타입이 밟으면 독압정이 사라진다.
    if (set.toxicspikes > 0 && who.grounded && who.types.includes('Poison')) {
      this.removeHazard(who.side, 'toxicspikes');
      this.float(who, '독압정을 없앴다', COLOR.note, 18);
    }
    if (effectOf(who).hazardImmune) {
      if (this.hazardLabels(who.side).length > 0) this.credit(who, (fx) => Boolean(fx.hazardImmune));
      return;
    }
    const part = (fraction: number): number =>
      Math.max(1, Math.floor(who.maxHp * fraction * STATS.hazardScale));
    if (set.stealthrock) {
      this.hurt(who, part(STATS.stealthRockDamage * typeMultiplier('Rock', who.types)));
    }
    if (set.spikes > 0 && who.grounded) this.hurt(who, part(STATS.spikesDamage[set.spikes - 1]));
    if (!who.alive) return;
    if (set.toxicspikes > 0 && who.grounded) this.tryAilment(who, set.toxicspikes >= 2 ? 'tox' : 'psn', null);
    if (set.stickyweb && who.grounded) this.changeStage(who, 'spe', -1, this.foeOf(who));
  }

  /**
   * 기술의 교체·팀과 얽힌 효과를 적용한다 (설치기, 봉쇄, 강제 교체, 빠지기, 팀 돌보기 등).
   * @returns 무슨 일이든 일어났으면 true
   */
  private switchEffects(user: Pokemon, target: Pokemon, move: MoveDef, subbed = false): boolean {
    const what = move.switch;
    const damaging = move.category !== 'Status';
    let changed = false;

    if (what.hazard && this.addHazard(target.side, what.hazard)) {
      changed = true;
    }
    if (what.clears === 'swap') {
      if (this.hazardLabels(0).length + this.hazardLabels(1).length > 0) {
        // (팀이 같은 객체를 보고 있으므로 내용만 맞바꾼다.)
        const [left, right] = [{ ...this.hazards[0] }, { ...this.hazards[1] }];
        Object.assign(this.hazards[0], right);
        Object.assign(this.hazards[1], left);
        this.notice('양쪽의 설치기가 뒤바뀌었다', COLOR.note);
        changed = true;
      }
    } else if (what.clears === 'both') {
      for (const side of SIDES) if (this.clearHazards(side)) changed = true;
    }

    // 교체 봉쇄: 고스트타입에게는 걸리지 않는다.
    const hold = (who: Pokemon, by: Pokemon): void => {
      if (!who.alive || who.blockedBy === by || who.types.includes('Ghost')) return;
      who.blockedBy = by;
      this.float(who, '교체 봉쇄', COLOR.bind, 18);
      changed = true;
    };
    if ((what.block === 'target' || what.block === 'both') && !subbed) hold(target, user);
    if (what.block === 'both' && !subbed) hold(user, target);
    if (what.block === 'self' && !user.selfBlock) {
      user.selfBlock = true;
      if (what.ingrain) user.ingrained = true;
      changed = true;
    }
    if (what.block === 'all' && this.fairyLock === 0) {
      this.fairyLock = STATS.fairyLockTicks;
      this.notice(`${duringText(STATS.fairyLockTicks)} 아무도 교체할 수 없다`, COLOR.bind);
      changed = true;
    }

    if (!damaging) {
      const team = this.teams[user.side];
      if (what.cureTeam) {
        for (const member of team) {
          if (!member.alive || member.ailment === null) continue;
          member.cureAilment();
          changed = true;
        }
        if (changed) this.float(user, '팀의 상태이상이 나았다', COLOR.heal, 18);
      }
      if (what.revive) {
        const fallen = team.find((member) => !member.alive);
        if (fallen) {
          fallen.revive(fallen.maxHp / 2);
          this.float(user, `${fallen.name} 부활!`, COLOR.heal, 20);
          changed = true;
        }
      }
      if (what.healWish) {
        this.healWish[user.side] = what.healWish;
        changed = true;
      }
      if (what.perish) {
        for (const fighter of this.fighters) {
          if (!fighter.alive || fighter.perishTicks > 0) continue;
          fighter.perishTicks = STATS.perishTicks;
          changed = true;
        }
        if (changed) this.notice('멸망의 노래가 울려 퍼졌다', COLOR.damage);
      }
      if (what.yawn && !subbed && target.alive && target.ailment === null && target.yawnTicks === 0) {
        target.yawnTicks = STATS.yawnTicks;
        this.float(target, '하품', AILMENT_INFO.slp.color, 20);
        changed = true;
      }
    }

    if (what.force && !subbed && target.alive && this.forceSwitch(target)) changed = true;
    if (what.self && user.alive && this.switchOut(user, what.self === 'pass')) changed = true;
    return changed;
  }

  /**
   * 나와 있는 포켓몬이 쓰러졌는지 본다. 그쪽에 남은 포켓몬이 없으면 승패가 나고,
   * fight = 싸우는 중, replace = 쓰러진 포켓몬 대신 나올 포켓몬을 기다리는 중.
   */
  private checkFaints(): void {
    const firstDown = SIDES.filter((side) => !this.fighters[side].alive);
    if (firstDown.length === 0) return;
    // 상대가 다른 이유로 먼저 쓰러지면 날아가던 자폭 기술이 아래에서 지워진다. 그 전에 대가를 내고,
    // 그 대가로 자신도 쓰러졌을 수 있으니 down 을 다시 센다.
    this.settlePendingSelfDamage();
    const down = SIDES.filter((side) => !this.fighters[side].alive);
    if (down.length === 0) return;
    for (const side of down) {
      // 쓰러진 횟수(성묘·총대장)와 보복의 시간. 살아남은 상대의 특성(소울하트)도 여기서 발동한다.
      const squad = this.fighters[side].squad;
      squad.faints++;
      squad.avenge = STATS.retaliateTicks;
      const foe = this.fighters[1 - side];
      if (foe.alive) effectOf(foe).onFoeFaint?.(foe, this);
      // 기절 연출: 암전 + 집중선이 번쩍이고 그 위에 '쓰러졌다'가 뜬다 (킷의 faint).
      // fx 가 숫자를 지우고 '쓰러졌다'를 띄우므로, 캔버스 글자를 여기서 따로 지울 필요는 없다.
      const downed = this.fighters[side];
      void this.fx?.faint(this.at(downed), downed.shownName);
    }
    this.leaving = [null, null];
    const lost = down.filter((side) => !this.hasBench(side));
    if (lost.length > 0) {
      this.over = true;
      this.winnerSide = lost.length === 2 ? null : lost[0] === 0 ? 1 : 0;
      return;
    }
    this.phase = 'replace';
    this.replaceReason = 'faint';
    this.replaceTicks = 0;
    this.pending = [down.includes(0), down.includes(1)];
    this.choice = [null, null];
    // 날아가던 공격은 사라지고, 살아남은 쪽은 하던 것을 멈추고 기다린다.
    this.projectiles = [];
    this.waves = [];
    this.drops = [];
    this.fans = [];
    this.beams = [];
    for (const side of SIDES) {
      if (!this.pending[side]) this.fighters[side].enterStandby(true);
    }
  }

  /** replace 단계에서 이 쪽이 내보낼 포켓몬. 아직 고르는 중이면 null */
  private replacementFor(side: Side): number | null {
    const setup = this.setups[side];
    const team = this.teams[side];
    const active = this.fighters[side];
    // AI 가 맡거나 자동 선출이면, 상대에게 가장 좋은 상성을 골라 내보낸다.
    if (setup.control === 'ai' || setup.autoSend) {
      return chooseReplacement(team, this.fighters[1 - side], active);
    }
    const chosen = this.choice[side];
    if (chosen !== null && team[chosen]?.alive && team[chosen] !== active) return chosen;
    // 어느 쪽이든 사람이 내보낼 포켓몬을 고를 때까지 기다린다 (시간 제한도 자동 선출도 없다). 그동안 상대가
    return null;
  }

  /**
   * replace 단계에서는 화면 효과만 남기고 (나가려는 쪽의 나가는 모션만), 새 포켓몬이 정해지면
   * 다음 틱에 내보낸다.
   * 나가려던 쪽의 쿨타임은 건드리지 않는다 (나가지 않은 쪽의 대체 투입은 스스로 한 교체가 아니다).
   */
  private stepReplace(): void {
    this.replaceTicks++;
    const fainted = this.replaceReason === 'faint';
    if (fainted) {
      for (const side of SIDES) {
        if (this.pending[side]) this.fighters[side].update(STOP, 0, 0);
      }
    }
    this.tickVisuals();
    if (fainted && this.replaceTicks < STATS.faintDelayTicks) return;

    const picks: Array<number | null> = [null, null];
    for (const side of SIDES) {
      if (!this.pending[side]) continue;
      picks[side] = this.replacementFor(side);
      if (picks[side] === null) return;
    }
    // 같은 틱에 여러 줄이 뜨면 겹치지 않게 위로 쌓는다.
    // 같은 순간에 함께 나온 포켓몬들의 특성 발동 순서. 스피드가 빠른 쪽이 먼저, 느린 쪽이 나중이다.
    const sides = SIDES.filter((side) => this.pending[side]);
    for (const side of sides) {
      if (fainted) {
        this.place(side, picks[side]!, { atStart: true, stun: 0, fresh: false, pass: false });
        this.switchCooldown[side] = 0;
      } else {
        this.place(side, picks[side]!, { atStart: false, stun: STATS.switchStun, fresh: true, pass: this.passing[side] });
      }
    }
    for (const side of SIDES) this.fighters[side].standby = false;
    this.phase = 'fight';
    this.pending = [false, false];
    this.passing = [false, false];
    for (const side of this.entryOrder(sides)) this.arrive(side);
  }

  /** 매직룸의 시간을 세고, 도구와 특성의 매 틱 효과(나무열매를 먹을 조건 확인 등)를 돌린다. */
  private stepItems(): void {
    if (this.over || this.demo) return;
    if (this.magicRoom > 0 && --this.magicRoom === 0) this.notice('매직룸이 사라졌다', COLOR.miss);
    for (const fighter of this.fighters) {
      if (fighter.alive) effectOf(fighter).onTick?.(fighter, this.foeOf(fighter), this);
    }
  }

  // ---- 날씨 · 필드 ----

  /** 날씨를 바꾼다. 이미 그 날씨면 아무 일도 없고 false 를 돌려준다. (누가 바꿨는지는 아직 쓰지 않는다.) */
  setWeather(weather: Weather, by: Pokemon): boolean {
    // 끝의대지·시작의바다 (원시회귀): 아주 강한 날씨는 그 특성만 부를 수 있고, 다른 날씨로 덮어쓸 수 없다
    const strong = Boolean(by.ability && STRONG_WEATHER[by.ability] === weather);
    if (CLIMATE.strong && !strong) return false;
    if (CLIMATE.weather === weather && (CLIMATE.strong || !strong)) return false;
    CLIMATE.weather = weather;
    CLIMATE.strong = strong;
    // 그 날씨의 바위를 든 포켓몬이 부르면 더 오래 간다. 아주 강한 날씨는 그 포켓몬이 필드를 떠날 때까지 (stepClimate)
    const extended = effectOf(by).extendWeather === weather;
    CLIMATE.weatherTicks = strong ? Number.MAX_SAFE_INTEGER : Math.round(STATS.weatherTicks * (extended ? STATS.climateExtend : 1));
    this.notice(WEATHER_TEXT[weather][0], WEATHER_INFO[weather].color);
    this.notifyClimate();
    return true;
  }

  /** 필드를 깐다. 이미 그 필드면 아무 일도 없고 false 를 돌려준다. */
  setTerrain(terrain: Terrain, by: Pokemon): boolean {
    if (CLIMATE.terrain === terrain) return false;
    CLIMATE.terrain = terrain;
    const extended = Boolean(effectOf(by).extendTerrain);
    CLIMATE.terrainTicks = Math.round(STATS.terrainTicks * (extended ? STATS.climateExtend : 1));
    this.notice(`${TERRAIN_INFO[terrain].ko}가 펼쳐졌다`, TERRAIN_INFO[terrain].color);
    this.notifyClimate();
    return true;
  }

  /** 필드를 없앤다. 없앴으면 true. */
  private clearTerrain(): boolean {
    const terrain = CLIMATE.terrain;
    if (!terrain) return false;
    CLIMATE.terrain = null;
    CLIMATE.terrainTicks = 0;
    this.notice(`${TERRAIN_INFO[terrain].ko}가 사라졌다`, COLOR.miss);
    this.notifyClimate();
    return true;
  }

  /** 날씨·필드가 바뀌었음을 특성에 알린다 (기분파·의태가 타입을 바꾼다). */
  private notifyClimate(): void {
    for (const fighter of this.fighters) {
      if (fighter.alive) effectOf(fighter).onClimate?.(fighter, this);
    }
  }

  /** 날씨·필드의 시간을 세고, 일정 시간마다 드는 효과(모래바람의 피해, 그래스필드의 회복)를 적용한다. */
  private stepClimate(): void {
    if (this.over) return;
    // 에어록·날씨부정이 필드에 있으면 날씨의 효과가 꺼진다 (날씨 자체와 남은 시간은 그대로 흐른다).
    const off = this.fighters.some((f) => f.alive && Boolean(effectOf(f).airLock));
    if (off !== CLIMATE.weatherOff) {
      CLIMATE.weatherOff = off;
      this.notifyClimate();
    }
    // 아주 강한 날씨는 그 특성의 포켓몬이 필드에 없으면(교체·기절) 바로 끝난다
    if (CLIMATE.strong && !this.fighters.some((f) => f.alive && f.ability !== null && STRONG_WEATHER[f.ability] === CLIMATE.weather)) {
      CLIMATE.strong = false;
      CLIMATE.weatherTicks = 1;
    }
    const weather = CLIMATE.weather;
    if (weather && --CLIMATE.weatherTicks <= 0) {
      CLIMATE.weather = null;
      this.notice(WEATHER_TEXT[weather][1], COLOR.miss);
      this.notifyClimate();
    }
    if (CLIMATE.terrain && --CLIMATE.terrainTicks <= 0) this.clearTerrain();

    if (this.tick === 0 || this.tick % STATS.turnTicks !== 0) return;
    if (weatherNow() === 'sand') {
      for (const fighter of this.fighters) {
        if (!fighter.alive || effectOf(fighter).weatherProof) continue;
        if (fighter.types.some((type) => SAND_IMMUNE_TYPES.includes(type))) continue;
        this.hurt(fighter, Math.max(1, Math.floor(fighter.maxHp * STATS.sandDamage)));
      }
    }
    if (terrainNow() === 'grassy') {
      for (const fighter of this.fighters) {
        if (!fighter.alive || !fighter.grounded || fighter.hp >= fighter.maxHp) continue;
        this.heal(fighter, fighter.maxHp * STATS.grassyHeal * STATS.regenScale);
      }
    }
  }

  // ---- 표시 ----

  /**
   * 배틀장 전체에 일어난 일(날씨·필드)을 화면 위쪽 가운데에 알린다.
   * 카메라를 따라가지 않는 화면 고정 글자(screen)라, 자리도 화면 좌표로 넣는다.
   * 개발용 토글(F3)의 안내도 이 줄을 빌려 쓴다.
   */
  notice(text: string, color: string): void {
    const stacked = this.floaters.filter((f) => f.age === 0 && f.x === VIEW_W / 2).length;
    this.floaters.push({
      x: VIEW_W / 2,
      y: NOTICE_Y + stacked * 30,
      text,
      age: 0,
      color,
      size: 26,
      screen: true,
    });
  }

  private float(target: Pokemon, text: string, color: string, size = 26): void {
    // 같은 틱에 여러 줄이 뜨면 겹치지 않게 위로 쌓는다.
    const stacked = this.floaters.filter((f) => f.age === 0 && Math.abs(f.x - target.x) < 1).length;
    this.floaters.push({
      x: target.x,
    // 일격기는 급소 판정 없이 상대의 남은 HP 를 전부 깎는다.
      y: target.y - target.headOffset - FLOATER_LIFT - stacked * (size + 2),
      text,
      age: 0,
      color,
      size,
    });
  }

  /**
   * 배틀 연출(fx)에 넘길 자리: 몸 가로 중앙 · 머리 꼭대기.
   * 글자는 이 점 위로 쌓이고, 필드 칸의 CSS px 로 옮기는 일은 BattleFX 가 카메라를 되짚어 한다.
   */
  private at(who: Pokemon): FxTarget {
    return { id: FX_ID[who.side], x: who.x, y: who.y - who.headOffset };
  }

  /**
          // 시전 준비가 끝나 기술이 발동하는 순간: 머리 위에 기술명을 글자 + 팝업으로 띄운다.
   * 쓰러졌다 나타나면 섬광처럼 나타나며 등장척처럼 사라진다.
   * 시전 준비('start')가 아니라 동작이 시작되는 'act' 에서 부르므로, 기술을 모으는 동안에는 뜨지 않는다.
   */
  private moveNameFx(who: Pokemon, move: MoveDef): void {
    if (!this.fx) {
      // 연출이 없는 화면(기술시연 창)에서는 예전처럼 캔버스 글자로 대신한다.
      this.float(who, move.ko, COLOR.note, 20);
      return;
    }
    // 팝업 색이 타입별이라 타입 이름은 소문자로 넘긴다 (킷의 TYPE_COLORS).
    void this.fx.moveCast(this.at(who), { name: move.ko, type: move.type.toLowerCase() });
  }

  /** 피해 숫자 (킷의 damage). 접촉 반응 · 지속 피해 · 반동처럼 잇따라 깎이는 피해에 쓴다 */
  private damageFx(target: Pokemon, amount: number): void {
    if (this.fx) this.fx.damage(this.at(target), amount);
    else this.float(target, `-${amount}`, COLOR.damage, 20);
  }

  /** 회복 숫자 (킷의 heal) */
  private healFx(target: Pokemon, amount: number): void {
    if (this.fx) this.fx.heal(this.at(target), amount);
    else this.float(target, `+${amount}`, COLOR.heal, 20);
  }

  /**
   * 기술이 맞은 순간: 피해 숫자와 급소·효과 문구를 한꺼번에 띄운다 (킷의 hit).
   * 효과가 없을 때(effectiveness 0)는 '효과가 없다'만 뜬다.
   */
  private hitFx(target: Pokemon, damage: number, crit: boolean, effectiveness: number): void {
    if (this.fx) {
      void this.fx.hit(this.at(target), { damage, crit, effectiveness });
      return;
    }
    if (effectiveness === 0) this.float(target, '효과가 없다', COLOR.miss, 20);
    else {
      this.float(target, `-${damage}`, COLOR.damage, 20);
      if (crit) this.float(target, '급소에 맞았다!', COLOR.crit, 20);
      if (effectiveness > 1) this.float(target, '효과가 굉장했다!', COLOR.note, 18);
      else if (effectiveness < 1) this.float(target, '효과가 별로였다', COLOR.miss, 18);
    }
  }

  /**
   * 빗나감을 띄운다 (킷의 FX_GUIDE 의 '기술 한 번의 시작→끝 흐름' 참고).
   * 맞았을 때처럼 피해 숫자·효과 문구를 띄우지 않고 '빗나갔다' 한 줄만 띄운다.
   */
  private missFx(target: Pokemon): void {
    if (this.fx) this.fx.message(this.at(target), 'miss');
    else this.float(target, '빗나감', COLOR.miss, 20);
  }

    // 자기과신 등: 자신의 공격기로 쓰러뜨렸을 때
  private ohkoFx(target: Pokemon): void {
    if (this.fx) this.fx.message(this.at(target), 'ohko');
    else this.float(target, '일격필살', COLOR.ohko, 26);
  }

  /** 랭크가 바뀌었음을 알린다 (킷의 stat): 화살표가 솟고 '공격이 올랐다'가 뜬다 */
  private statFx(who: Pokemon, stat: StageKey, amount: number): void {
    if (this.fx) {
      // fx 는 -3..3 만 그린다 (킷과 같은 범위). 2 이상 오른 것도 '크게 올랐다'로 충분하다.
      this.fx.stat(this.at(who), Math.max(-3, Math.min(3, amount)), { name: STAGE_LABELS[stat] });
      return;
    }
    const arrow = (amount > 0 ? '↑' : '↓').repeat(Math.min(3, Math.abs(amount)));
    this.float(who, `${STAGE_LABELS[stat]} ${arrow}`, amount > 0 ? COLOR.up : COLOR.down, 20);
  }

  /** 상태이상 문구를 알린다 (킷의 status). fx 가 없으면 예전 글자를 그대로 띄운다 */
  private statusFx(target: Pokemon, key: FxStatusKey, text: string, color: string, size = 20): void {
    if (this.fx) this.fx.status(this.at(target), key);
    else this.float(target, text, color, size);
  }

  /** 포켓몬을 따라다니는 이펙트를 띄운다. */
  private spawn(look: VfxLook, follow: Pokemon): void {
    if (look.hidden) return;
    this.effects.push({
      look,
      x: follow.x,
      y: follow.y,
      follow,
      tick: 0,
      life: vfxLife(look),
      rise: 0,
      chargeOf: null,
    });
  }

  /**
   * 한 자리에 머무는 이펙트를 띄운다.
   * @param riseHeight 주면, 재생되는 동안 그 높이만큼 위로 올라간다 (바닥에서 솟는 낙하형)
   */
  private spawnAt(look: VfxLook, x: number, y: number, riseHeight = 0): void {
    if (look.hidden) return;
    const life = vfxLife(look);
    this.effects.push({
      look,
      x,
      y,
      follow: null,
      tick: 0,
      life,
      rise: riseHeight / life,
      chargeOf: null,
    });
  }

  /**
   * 시전 대기 이펙트를 띄운다. 포켓몬이 시전 대기를 마칠 때까지 남는다.
   * (대기 시간은 기본 이펙트의 두 배 길이로 두 번 재생하고, 더 길게 정했으면 반복한다.)
   */
  private startCharge(user: Pokemon, move: MoveDef): void {
    const look = moveLook(move, 'charge');
    if (look.hidden || !user.charging) return;
    this.effects.push({
      look,
      x: user.x,
      y: user.y,
      follow: user,
      tick: 0,
      life: Infinity,
      rise: 0,
      chargeOf: user,
    });
  }

  // ---- 기술 판정 ----

  /**
   * who 가 지금 무적이라 맞지 않는지. 맞은 직후(깜빡이는 동안)뿐이다.
   * (대쉬로 몸을 빼는 것은 무적이 아니라 "맞을 자리에 없는 것"이라 여기서 세지 않는다.)
   * @param ignore 연속 공격의 두 번째 타격부터는 앞 타격으로 생긴 무적 시간을 무시한다.
   */
  private invulnerable(who: Pokemon, ignore: boolean, move?: MoveDef): boolean {
    // 일시무적형: 몸을 감추고 있는 동안에는 어떤 공격으로도 맞지 않는다
    // (지진→구멍파기, 파도타기→다이빙, 바람일으키기→공중날기처럼 원작에서 닿는 기술은 맞는다)
    if (who.vanishTicks > 0) return vanishHitPower(who, move) <= 0;
    return who.invuln > 0 && !ignore;
  }

  /**
   * @param ignoreInvuln 연속 공격의 두 번째 타격부터는 앞 타격으로 생긴 무적 시간을 무시한다.
   */
  private meleeReaches(user: Pokemon, ignoreInvuln: boolean, move?: MoveDef): boolean {
    const target = this.foeOf(user);
    if (!target.alive || this.invulnerable(target, ignoreInvuln, move)) return false;
    const [px, py] = user.strikePoint();
    return Math.hypot(target.x - px, target.y - py) <= STATS.reach;
  }

  private rollAccuracy(user: Pokemon, target: Pokemon, move: MoveDef): boolean {
    const mine = effectOf(user);
    const theirs = effectOf(target, user);
    // 록온·마음의눈: 이번 기술 하나를 반드시 맞게 하고 조준을 소모한다.
    // (명중률이 없는 기술이라도 "다음 기술"을 쓴 것이므로 여기서 소모한다.)
    // 조준한 상대가 교체해 나갔으면 새 상대에게는 효력이 없다.
    if (user.lockOnTicks > 0 && user.lockOnTarget !== target) {
      user.lockOnTicks = 0;
      user.lockOnTarget = null;
    }
    const locked = user.lockOnTicks > 0;
    if (locked) {
      user.lockOnTicks = 0;
      user.lockOnTarget = null;
    }
    // 일격기는 레벨·타입 제한은 명중 판정보다 먼저 본다 (록온이나 노가드로도 뚫리지 않는다).
    if (move.ohko && ohkoAccuracy(user, target, move) <= 0) return false;
    if (mine.alwaysHit || theirs.alwaysHit) return true;
    // 맹독: 독 타입이 쓰면 반드시 맞는다 (2026-11-02)
    if (move.id === 'toxic' && user.types.includes('Poison')) return true;
    // 대검돌격: 자세가 무너진 동안에는 상대 공격이 반드시 맞는다.
    if (target.exposedTicks > 0) return true;
    // 텔레키네시스: 떠 있는 상대에게는 모든 기술이 맞는다.
    if (target.telekinesisTicks > 0) return true;
    if (locked) return true;
    // 일격기는 명중·회피 랭크와 특성·도구의 명중 보정을 받지 않는다.
    if (move.ohko) return Math.random() * 100 < ohkoAccuracy(user, target, move);
    if (move.accuracy === null) return true;
    // 번개·폭풍은 비, 눈보라는 눈에서 반드시 맞는다.
    if (move.env.sureHitIn !== undefined && move.env.sureHitIn === (mine.sunMoves ? 'sun' : weatherNow())) return true;
    const ignoreEvasion = mine.ignoreEvasion || target.identifiedTicks > 0;
    const stage = user.stages.accuracy - (ignoreEvasion ? 0 : target.stages.evasion);
    // 미클열매: 다음 기술 하나의 명중률이 오른다. 중력은 모든 기술의 명중률을 1.67배로 만든다.
    const scale =
      (mine.accuracy?.(user, move) ?? 1) *
      (theirs.evasion?.(target, move) ?? 1) *
      user.accuracyNext *
      (FIELD.gravity > 0 ? STATS.gravityAccuracy : 1);
    user.accuracyNext = 1;
    const hit = Math.random() * 100 < move.accuracy * accuracyMultiplier(stage) * scale;
    if (!hit) mine.onMiss?.(user, this);
    return hit;
  }

  /**
   * 명중 판정. 찍찍베기·인구폭발처럼 '타격마다 빗나갈 수 있는' 기술은
   * 한 번이라도 빗나가면 남은 타격을 그 자리에서 취소한다.
   */
  private accurate(user: Pokemon, target: Pokemon, move: MoveDef): boolean {
    const hit = this.rollAccuracy(user, target, move);
    if (!hit && move.eachHitMiss) user.stopHits();
    if (!hit) this.crash(user, move);
    return hit;
  }

  /** 무릎차기·점프킥·내려찍기·슈퍼셀슬램: 빗나가거나 통하지 않으면 최대 HP 의 절반을 잃는다 (2026-11-02) */
  private crash(user: Pokemon, move: MoveDef): void {
    if (move.crash <= 0 || !user.alive || effectOf(user).noIndirect) return;
    const damage = Math.max(1, Math.floor(user.maxHp * move.crash));
    this.float(user, '기세가 넘쳐 부딪혔다', COLOR.down, 18);
    this.hurt(user, damage);
  }

  /**
   * 무희: 상대가 춤 계열 기술을 쓰면 곧바로 같은 기술을 따라 쓴다.
   * 따라 쓴 기술은 PP·쿨타임을 쓰지 않고, 사건 목록을 거치지 않으므로 무희를 다시 부르지 않는다
   */
  private danceAlong(user: Pokemon, move: MoveDef): void {
    if (this.over || !hasCat(move, 'dance')) return;
    const dancer = this.foeOf(user);
    if (!dancer.alive || !user.alive || !effectOf(dancer).dancer) return;
    this.announce(dancer);
    this.resolveStrike(dancer, move, 0, isMelee(move) && this.meleeReaches(dancer, false));
  }

  /**
   * 조건부 기술이 지금 성공할 수 있는지.
   * (원작에서 '실패한다'로 적힌 조건을 그대로 옮겼다.)
   */
  private conditionMet(user: Pokemon, target: Pokemon, move: MoveDef): boolean {
    switch (move.condition) {
      case 'targetAsleep':
        return target.ailment === 'slp';
      case 'selfAsleep':
        return user.ailment === 'slp';
      case 'targetAttacking':
        // 상대가 지금 기술을 쓰고 있어야 한다 (기습·질풍신뢰).
        return target.attackingNow;
      case 'targetPriority':
        // 상대가 우선도 기술을 쓰고 있어야 한다 (기선제압).
        return target.attackingNow && target.currentPriority > 0;
      case 'allMovesUsed':
        // 마지막의비수: 배운 기술을 전부 한 번씩 써야 한다.
        return user.moves.every(
          (known) => known.id === 'lastresort' || known.id === STRUGGLE_ID || user.seenMoves.has(known.id),
        );
      case 'tookPhysicalDamage':
        // 트랩셸: 물리 공격을 맞은 직후에만 터진다.
        return user.damagedPhysical && user.damagedTicks > 0;
      default:
        return true;
    }
  }

  /**
   * 기술이 발동하는 순간. 연속 공격은 타격마다 한 번씩 불린다.
   * @param index 이 기술의 몇 번째 타격인지 (0 부터)
   */
  private resolveStrike(user: Pokemon, move: MoveDef, index: number, inReach: boolean): void {
    const target = this.foeOf(user);
    if (this.over) return;
    if (index === 0) {
      // 코어퍼니셔가 '상대가 먼저 움직였는지' 볼 수 있게 기술을 쓴 시각을 남긴다.
      user.lastMoveTick = this.tick;
      // 전해엑스·아가미물기가 '상대가 아직 움직이지 않았는지' 본다.
      user.recentMoveTicks = STATS.moveTurnTicks;
      // 퓨전플레어·퓨전볼트: 짝 기술이 1턴 안에 나오면 그 기술의 위력이 2배가 된다.
      if (move.id === 'fusionflare' || move.id === 'fusionbolt') FIELD.fusion = { id: move.id, ticks: STATS.moveTurnTicks };
      // 날개쉬기: 1턴 동안 비행 타입이 빠진다.
      if (move.id === 'roost' && user.types.includes('Flying')) user.roostTicks = STATS.turnTicks;
      // 거대해머·블러드문: 다음 턴(10초) 동안 다시 고를 수 없다.
      if (move.id === 'gigatonhammer' || move.id === 'bloodmoon') {
        const slot = user.moves.indexOf(move);
        if (slot >= 0) user.moveCooldowns[slot] = Math.max(user.moveCooldowns[slot], STATS.moveTurnTicks);
      }
      // 로켓박치기: 필드에 나온 뒤 첫 10초 안에 썼으면 방어 +1. 메테오빔: 모으는 동안 특수공격 +1.
      if (move.id === 'skullbash' && user.firstMoveTicks > 0) {
        this.changeStage(user, 'def', 1, user);
        this.float(user, '방어 +1', COLOR.up, 18);
      }
      if (move.id === 'meteorbeam') {
        this.changeStage(user, 'spa', 1, user);
        this.float(user, '특수공격 +1', COLOR.up, 18);
      }
      // 대검돌격: 명중 여부와 무관하게 다음 턴(10초)까지 받는 피해 2배·확정 명중.
      if (move.id === 'glaiverush' && user.alive) {
        user.exposedTicks = Math.max(user.exposedTicks, STATS.moveTurnTicks);
        this.float(user, '자세가 무너졌다', COLOR.down, 18);
      }
      // 분노: 10초 동안 맞을 때마다 공격 +1.
      if (move.id === 'rage' && user.alive) {
        user.rageTicks = Math.max(user.rageTicks, STATS.moveTurnTicks);
      }
    }
    const theirs = effectOf(target, user);
    const selfOnly = move.category === 'Status' && move.selfTarget;

    // 프레셔: 자신을 노린 기술이 PP 를 하나 더 쓴다.
    if (index === 0 && !selfOnly && theirs.pressure) {
      user.spendPp(move);
      markUse(target);
    }
    // 습기: 필드에 있으면 자폭 기술이 불발한다.
    if (EXPLOSION_MOVES.has(move.id) && dampActive(user, target)) {
      if (index === 0) {
        this.announce(effectOf(user).noExplosion ? user : target);
        this.float(user, '불발', COLOR.miss, 20);
      }
      return;
    }

    // 아이언롤러는 필드가 없으면, 폴터가이스트는 상대가 빈손이면, 내던지기는 자신이 빈손이면 실패한다.
    // 교체해 나가는 변화기·치유소원은 벤치가 없으면, 강제 교체 변화기는 상대의 벤치가 없으면,
    // 회생의기도는 쓰러진 팀원이 없으면 실패한다. (기술시연은 한 마리씩이라 이 판정을 건너뛴다.)
    const what = move.switch;
    const status = move.category === 'Status';
    // (막말내뱉기·썰렁개그처럼 다른 효과가 있는 기술은 벤치가 없어도 그 효과는 낸다.)
    const onlyLeaves = Boolean(what.self) && status && move.stages.length === 0 && !move.env.setWeather;
    const noSwitch =
      !this.demo &&
      ((onlyLeaves || Boolean(what.healWish)) && !this.hasBench(user.side) ||
        (Boolean(what.force) && status && !this.hasBench(target.side)) ||
        (Boolean(what.revive) && this.teams[user.side].every((member) => member.alive)));
    // 불사르기·전광쌍격은 자신이 불꽃/전기 타입이어야, 다크홀은 다크라이가 써야 한다 (2026-11-02).
    const wrongUser =
      (move.id === 'burnup' && !user.types.includes('Fire')) ||
      (move.id === 'doubleshock' && !user.types.includes('Electric')) ||
      (move.id === 'darkvoid' && user.entry.dataId !== 'darkrai') ||
      // 자연의은혜: 나무열매를 지니고 있어야 한다 (쓰면 먹은 것처럼 없어진다)
      (move.id === 'naturalgift' && (!user.item || !NATURAL_GIFT[user.item] || effectOf(user).noItem === true));
    const failed =
      wrongUser ||
      noSwitch ||
      (move.env.needsTerrain && !CLIMATE.terrain) ||
      (move.item.needsTargetItem && !target.item) ||
      (move.item.fling && !user.item);
    if (failed) {
      if (index === 0) this.float(user, '실패', COLOR.miss, 20);
      user.lastMoveFailed = true;
      return;
    }
    // 조건이 맞아야 성공하는 기술 (기습·기선제압·꿈먹기·잠꼬기·비장의무기·트랩셸)
    if (move.condition && !this.conditionMet(user, target, move)) {
      if (index === 0) this.float(user, '실패', COLOR.miss, 20);
      user.lastMoveFailed = true;
      return;
    }
    user.lastMoveFailed = false;
    // 일격기는 레벨이 높은 상대나 통하지 않는 타입(절대영도←얼음)에게는 애초에 성립하지 않는다.
    // 명중 판정을 굴리기 전에 알려 주어, 얼음타입에게 '빗나감' 이 뜨지 않게 한다.
    if (move.ohko && ohkoAccuracy(user, target, move) <= 0) {
      if (index === 0) {
        user.lockOnTicks = 0;
        user.lockOnTarget = null;
        this.float(target, '효과가 없었다', COLOR.miss, 20);
      }
      return;
    }
    if (index === 0) effectOf(user).onUse?.(user, move, this);
    // 자연의은혜: 지닌 나무열매의 타입·위력을 기억해 두고 열매를 써 버린다 (투사체가 맞을 때 그 값으로 계산한다)
    if (index === 0 && move.id === 'naturalgift' && user.item) {
      user.naturalGift = NATURAL_GIFT[user.item] ?? null;
      this.useItem(user, true);
    }
    // 메로엣타가 옛노래를 부르면 보이스폼 ↔ 스텝폼 (폼 체인지, 2026-10-28)
    if (index === 0 && move.id === 'relicsong' && (user.form !== null || user.forms.meloettapirouette)) {
      this.setForm(user, user.form === null ? 'meloettapirouette' : null, user.form === null ? '스텝폼' : '보이스폼');
    }

    // 잠꼬대: 잠들어 있으면 아무 기술이나 하나 골라 그 효과를 그대로 낸다 (그 기술의 PP 는 쓰지 않는다).
    if (move.sleepTalk) {
      this.sleepTalk(user, index);
      return;
    }
    // 프레젠트: 10% 확률로 상대를 회복시킨다 (피해 없음).
    if (move.special === 'present' && index === 0 && Math.random() < 0.1) {
      const healed = this.heal(target, target.maxHp / 4);
      this.float(target, `+${healed}`, COLOR.heal, 22);
      return;
    }

    // 참기: 1초 동안 기를 모아 맞은 피해를 두 배로 돌려준다 (강제로 두 번째 사용이 나간다).
    if (move.special === 'bide') {
      if (!user.biding) {
        user.biding = true;
        user.bideTicks = STATS.repeatInterval;
        user.bideDamage = 0;
        this.float(user, '기를 모은다', COLOR.note, 18);
        return;
      }
      const damage = user.bideDamage * 2;
      user.biding = false;
      user.bideTicks = 0;
      user.bideDamage = 0;
      if (damage > 0 && target.alive) this.hurt(target, damage);
      else this.float(target, '효과가 없었다', COLOR.miss, 18);
      return;
    }

    user.statusIgnoresAbility = move.category === 'Status' && Boolean(effectOf(user).myceliumMight);
    if (move.category === 'Status') {
      if (move.env.setWeather || move.env.setTerrain) {
        // 날씨·필드를 바꾸는 변화기
        this.spawn(moveLook(move, 'buff'), user);
        const changed = move.env.setWeather
          ? this.setWeather(move.env.setWeather, user)
          : this.setTerrain(move.env.setTerrain!, user);
        if (!changed) this.float(user, '효과가 없었다', COLOR.miss, 20);
        // 썰렁개그: 눈을 내리게 한 뒤 교체해 나간다.
        if (move.switch.self) this.switchOut(user);
      } else if (move.guard) {
        // 방어류: 지금부터 한동안 막는다.
        user.startGuard(move.guard, moveGuardTicks(move));
        this.spawn(moveLook(move, 'buff'), user);
        this.float(user, move.guard.kind === 'endure' ? '버틸 태세' : '방어 태세', COLOR.guard, 18);
      } else if (move.critBoost > 0 || move.sureCrit) {
        this.spawn(moveLook(move, 'buff'), user);
        if (move.sureCrit) {
          user.sureCritTicks = STATS.sureCritTicks;
          this.float(user, '급소를 노린다', COLOR.crit, 18);
        } else if (user.critBoostTicks > 0) {
          this.float(user, '효과가 없었다', COLOR.miss, 20);
        } else {
          user.critBoost = move.critBoost;
          user.critBoostTicks = STATS.stageTicks;
          this.float(user, `급소율 +${move.critBoost}`, COLOR.crit, 18);
        }
      } else if (move.lockOn) {
        this.spawn(moveLook(move, 'buff'), user);
        if (user.lockOnTicks > 0 && user.lockOnTarget === target) {
          this.float(user, '이미 조준 중', COLOR.miss, 18);
        } else if (!target.alive) {
          this.float(user, '실패', COLOR.miss, 20);
        } else {
          user.lockOnTicks = STATS.lockOnTicks;
          user.lockOnTarget = target;
          this.float(user, '조준 완료', COLOR.note, 18);
        }
      } else if (move.selfTarget && move.switch.hazard && target.alive && theirs.blockStatus === 'bounce') {
        // 매직미러: 상대 쪽에 까는 설치기(스텔스록·압정·독압정·끈적끈적네트)도 건 쪽 발밑으로 되돌린다 (2026-11-05 사용자 지시).
        // 스톤액스·비검천중파처럼 공격하며 까는 것은 공격기라 되돌리지 않는다 (여기는 변화기 길).
        this.spawn(moveLook(move, 'buff'), user);
        this.announce(target);
        if (!this.addHazard(user.side, move.switch.hazard)) this.float(user, '실패', COLOR.miss, 20);
      } else if (move.selfTarget) {
        this.spawn(moveLook(move, 'buff'), user);
        this.applyEffects(user, target, move, true);
      } else {
        this.spawn(moveLook(move, 'cast'), user);
        const inRange =
          Math.hypot(target.x - user.x, target.y - user.y) <= STATS.rangedRange * 1.3;
        const absorb = theirs.absorb;
        if (!target.alive || !inRange || !this.rollAccuracy(user, target, move)) {
          this.missFx(target);
        } else if (this.blockedByGuard(user, target, move, false)) {
          // 방어·판별: 상대가 거는 변화기도 막는다.
        } else if (traitBlocked(user, target, move)) {
          // 방음·방탄 같은 특성이 막거나, 가루·포자 기술이 통하지 않는 경우.
          this.credit(target, (fx) => Boolean(fx.immune?.(traitCtx(user, target, move))));
          this.float(target, '효과가 없다', COLOR.miss, 20);
        } else if (theirs.blockStatus === 'bounce') {
          // 매직미러: 건 쪽이 대신 받는다.
          this.announce(target);
          this.spawn(moveLook(move, 'debuff'), user);
          this.applyEffects(target, user, move, true);
        } else if (target.magicCoatTicks > 0 || target.snatchTicks > 0) {
          // 매직코트·가로채기: 상대가 건 변화기를 되돌려 보낸다 (한 번 쓰면 풀린다).
          const coat = target.magicCoatTicks > 0;
          target.magicCoatTicks = 0;
          target.snatchTicks = 0;
          this.announce(target);
          this.float(target, coat ? '매직코트!' : '가로챘다!', COLOR.ability, 18);
          this.spawn(moveLook(move, 'debuff'), user);
          this.applyEffects(target, user, move, true);
        } else if (theirs.blockStatus === 'immune') {
          this.announce(target);
          this.float(target, '효과가 없다', COLOR.miss, 20);
        } else if (absorb && absorb.type === move.type && (absorb.heal || absorb.stage || absorb.boost)) {
          this.absorbMove(target, absorb);
        } else {
          this.spawn(moveLook(move, 'debuff'), target);
          this.applyEffects(user, target, move, true);
        }
      }
    } else if (move.damageKind === 'userHp') {
      // 목숨걸기: 자신의 남은 HP 만큼 주고 자신은 쓰러진다.
      // 투사체가 날아가는 사이에 자신이 쓰러지면 쏘아 둔 공격이 지워지므로(기절하면 지운다),
      // 그 자리에서 바로 판정한 뒤 아래에서 자신을 쓰러뜨린다.
      const inRange = Math.hypot(target.x - user.x, target.y - user.y) <= STATS.rangedRange * 1.3;
      if (target.alive && inRange && this.accurate(user, target, move)) {
        this.applyDamagingHit(user, target, move, user.x, user.y, false, index);
      } else {
        this.missFx(target);
      }
    } else if (isMelee(move)) {
      if (meleeStyle(move) === 'radial') {
        // 근거리 방사형: 닿았는지 바로 보지 않고, 제자리에서 퍼져 나가는 파동이 판정한다.
        this.fireWave(user, target, move, index, true);
      } else if (meleeStyle(move) === 'fan') {
        // 근거리 부채꼴형: 닿았는지 바로 보지 않고, 달려든 자리에서 날린 부채꼴이 판정한다.
        this.fireFan(user, target, move, index, true);
      } else if (inReach) {
        if (this.accurate(user, target, move)) {
          this.applyDamagingHit(user, target, move, user.x, user.y, false, index);
          user.landedHit();
        } else {
          this.missFx(target);
        }
      } else if (index === 0) {
        // 닿지 못하고 헛친 것도 빗나간 것으로 친다 (무릎차기류의 반동)
        this.crash(user, move);
      }
    } else if (rangedStyle(move) === 'laser') {
      this.fireLaser(user, target, move, index);
    } else if (rangedStyle(move) === 'radial') {
      this.fireWave(user, target, move, index);
    } else if (rangedStyle(move) === 'fan') {
      this.fireFan(user, target, move, index);
    } else if (rangedStyle(move) === 'drop') {
      this.fireDrop(user, target, move, index);
    } else {
      this.fireProjectile(user, target, move, index);
    }

    user.statusIgnoresAbility = false;
    // 투사체·파동·부채꼴·낙하로 나가는 기술은 그 효과가 끝날 때(맞거나 사라질 때) 대가를 낸다.
    // 바로 내면 자폭기처럼 자신이 먼저 쓰러져 checkFaints 가 날아가던 효과를 지워 버린다.
    const delayedSelfDamage =
      move.category !== 'Status' &&
      move.damageKind !== 'userHp' &&
      (isMelee(move)
        ? meleeStyle(move) === 'radial' || meleeStyle(move) === 'fan'
        : rangedStyle(move) !== 'laser');
    if (move.selfDamage > 0 && index === 0 && !delayedSelfDamage) {
      this.paySelfDamage(user, move);
    }
    // 흉내쟁이·따라하기가 읽을 '배틀에서 마지막으로 나간 기술'.
    if (index === 0) this.lastMoveUsed = move;
  }

  /**
   * 잠꼬대: 잠들어 있으면 아무 기술이나 하나 골라 그 효과를 그대로 낸다.
   * 고른 기술의 PP·쿨타임은 쓰지 않는다 (원작과 같다. 잠꼬대 자신은 다시 고르지 않는다).
   * 기술 동작(돌진·투사체) 없이 효과만 바로 내므로, 거리와 상관없이 나간다.
   */
  private sleepTalk(user: Pokemon, index: number): void {
    if (user.ailment !== 'slp') {
      if (index === 0) this.float(user, '실패', COLOR.miss, 20);
      return;
    }
    const options = user.moves.filter(
      (candidate, i) => !candidate.sleepTalk && user.pp[i] > 0 && candidate.id !== STRUGGLE_ID,
    );
    if (options.length === 0) {
      if (index === 0) this.float(user, '실패', COLOR.miss, 20);
      return;
    }
    const chosen = options[Math.floor(Math.random() * options.length)];
    this.float(user, chosen.ko, COLOR.note, 18);
    this.spawn(moveLook(chosen, 'cast'), user);
    this.resolveStrike(user, chosen, 0, true);
  }

    // 연속 공격은 발마다 그때의 상대 위치를 다시 겨눈다.
  private fireProjectile(user: Pokemon, target: Pokemon, move: MoveDef, index: number): void {
    if (index === 0) this.spawn(moveLook(move, 'cast'), user);
    const speed = moveProjectileSpeed(move);
    // 상대가 걷던 방향으로 조금 앞을 겨눈다.
    const dist = Math.hypot(target.x - user.x, target.y - user.y);
    const lead = (dist / speed) * STATS.projectileLead;
    let angle = Math.atan2(target.y + target.vy * lead - user.y, target.x + target.vx * lead - user.x);
    // 들어오는 쪽은 볼에서 나오는 연출로 시작한다. 나가는 쪽이 볼로 빨려 들어가는 것을 보고 나서야
    const accurate = this.accurate(user, target, move);
    if (!accurate && move.eachHitMiss) {
      this.missFx(target);
      return;
    }
    if (!accurate) angle += this.missAngle();
    const homing = rangedStyle(move) === 'homing' && accurate;
    this.projectiles.push({
      owner: user,
      move,
      look: moveLook(move, 'projectile'),
      x: user.x + Math.cos(angle) * 30,
      y: user.y + Math.sin(angle) * 30,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      speed,
      traveled: 0,
      tick: 0,
      ignoreInvuln: index > 0,
      index,
      // 설정은 1초에 몇 도인지로 적는다.
      turnRate: homing ? (moveTurnRate(move) * Math.PI) / 180 / 60 : 0,
    });
  }

  /** 명중 판정에 실패했을 때 조준이 어긋나는 각도 (라디안, 좌우 어느 한쪽) */
  private missAngle(): number {
    return (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.3);
  }

  /** 기술을 쓴 대가로 자신이 잃는 HP (자폭기면 기절까지). */
  private paySelfDamage(user: Pokemon, move: MoveDef): void {
    if (move.selfDamage <= 0 || !user.alive) return;
    const damage = Math.ceil(user.maxHp * move.selfDamage);
    user.loseHp(damage);
    this.float(user, `-${damage}`, COLOR.damage, 20);
  }

  /**
   * 투사체·파동·부채꼴·낙하가 끝났을 때(맞았거나 사라졌을 때) 자폭기의 자기 피해를 낸다.
   * 쏘는 순간에 내면 자신이 먼저 쓰러져 checkFaints 가 날아가던 효과를 지워 버린다.
   */
  private settleSelfDamage(effect: { owner: Pokemon; move: MoveDef; index: number }): void {
    if (effect.index !== 0 || effect.move.selfDamage <= 0) return;
    if (this.selfDamageSettled.has(effect)) return;
    this.selfDamageSettled.add(effect);
    this.paySelfDamage(effect.owner, effect.move);
  }

  /** 아직 남아 있는 자폭 기술의 대가를 지금 낸다 (다른 이유로 판정이 끝나 효과를 지울 때). */
  private settlePendingSelfDamage(): void {
    for (const effect of [...this.projectiles, ...this.waves, ...this.fans, ...this.drops]) {
      this.settleSelfDamage(effect);
    }
  }

  /**
   * 레이저형: 상대 쪽으로 직선 빔을 쏜다. 날아가는 시간이 없어서 발동하는 순간 선 위에 있으면 바로 맞는다.
   * 연속 공격은 발마다 그때의 상대 위치를 다시 겨눈다.
   */
  private fireLaser(user: Pokemon, target: Pokemon, move: MoveDef, index: number): void {
    if (index === 0) this.spawn(moveLook(move, 'cast'), user);
    let angle = Math.atan2(target.y - user.y, target.x - user.x);
    const accurate = this.accurate(user, target, move);
    if (!accurate && move.eachHitMiss) {
      this.missFx(target);
      return;
    }
    if (!accurate) angle += this.missAngle();
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = user.x + cos * 30;
    const y = user.y + sin * 30;
    this.beams.push({
      look: moveLook(move, 'projectile'),
      x,
      y,
      angle,
      length: STATS.laserLength,
      tick: 0,
      life: STATS.laserTicks,
    });

    if (!target.alive || (target.invuln > 0 && index === 0)) return;
    // 가까이에서는 어긋난 빔도 스칠 수 있으므로, 명중 판정에 실패했으면 맞지 않은 것으로 한다.
    if (!accurate) {
      this.missFx(target);
      return;
    }
    // 빔(선분)에서 상대까지의 거리
    const along = Math.min(
      STATS.laserLength,
      Math.max(0, (target.x - x) * cos + (target.y - y) * sin),
    );
    const off = Math.hypot(target.x - (x + cos * along), target.y - (y + sin * along));
    if (off <= STATS.projectileHitRadius) {
      this.applyDamagingHit(user, target, move, user.x, user.y, true, index);
    }
  }

  /**
   * 방사형: 쓴 자리에서 사방으로 퍼져 나가는 파동을 만든다. 범위 안에 있으면 방향과 상관없이 맞는다.
   * 연속 공격은 타격마다 파동을 하나씩 낸다.
   */
  private fireWave(
    user: Pokemon,
    target: Pokemon,
    move: MoveDef,
    index: number,
    melee = false,
  ): void {
    // 근거리 기술의 '쓰는 순간' 이펙트는 동작을 시작할 때 이미 나왔다.
    if (index === 0 && !melee) this.spawn(moveLook(move, 'cast'), user);
    const wave: Wave = {
      owner: user,
      move,
      look: moveLook(move, 'projectile'),
      x: user.x,
      y: user.y,
      radius: WAVE_START_RADIUS,
      maxRadius: moveRadius(move),
      speed: moveProjectileSpeed(move),
      tick: 0,
      // 방향을 어긋나게 할 수 없으므로, 명중 판정에 실패하면 닿아도 맞지 않는 것으로 한다.
      accurate: this.accurate(user, target, move),
      ignoreInvuln: index > 0,
      index,
      done: false,
      melee,
    };
    this.waves.push(wave);
    // 자폭기(자폭·대폭발·미스트버스트): 터지는 순간 상대가 폭발 범위 안이면 바로 맞히고 그다음 기절한다 (2026-10-29 사용자).
    // 파동이 상대까지 퍼지는 몇 틱 사이에 (HP 가 얼마 안 남아 자폭한) 자신이 상대 공격에 먼저 쓰러지면
    // checkFaints 가 파동을 지워, 자폭하고도 상대 체력을 하나도 못 깎은 채 기절했다.
    // 범위 밖이거나 무적 시간(회피 중)이면 예전처럼 파동이 퍼지며 닿을 때 맞는다.
    if (move.selfDamage >= 1 && index === 0) this.detonate(wave);
  }

  /** 자폭기 파동을 터지는 순간 판정한다: 폭발 범위(파동 최대 반경) 안이고 무적이 아니면 바로 맞히고 대가(기절)를 낸다. */
  private detonate(wave: Wave): void {
    const target = this.foeOf(wave.owner);
    if (wave.done || !target.alive || this.over) return;
    const dist = Math.hypot(target.x - wave.x, target.y - wave.y);
    if (dist > wave.maxRadius + STATS.projectileHitRadius) return;
    if (this.invulnerable(target, wave.ignoreInvuln, wave.move)) return;
    wave.done = true;
    if (wave.accurate) {
      this.applyDamagingHit(wave.owner, target, wave.move, wave.x, wave.y, !wave.melee, wave.index);
    } else {
      this.missFx(target);
    }
    this.settleSelfDamage(wave);
  }

  /**
   * 상대의 원거리 공격이 지금 who 쪽으로 오고 있는지. 투사체는 다가오고 있고 지금 서 있는 자리를
   * 낙하형은 서 있는 자리가 범위 안일 때만 센다. 아직 맞지 않은 부채꼴도 위협으로 센다
   * (무적 시간 때문에 남아 있는 부채꼴이 상대를 계속 노린다).
   */
  private incoming(who: Pokemon): boolean {
    const near = STATS.projectileHitRadius + 30;
    return (
      this.projectiles.some((shot) => {
        if (shot.owner === who) return false;
        const dx = who.x - shot.x;
        const dy = who.y - shot.y;
        if (dx * shot.vx + dy * shot.vy <= 0) return false;
        return shot.turnRate > 0 || Math.abs(dx * shot.vy - dy * shot.vx) / shot.speed <= near;
      }) ||
      this.waves.some((wave) => wave.owner !== who && !wave.done) ||
      this.fans.some((fan) => fan.owner !== who && !fan.done) ||
      this.drops.some(
        (drop) => drop.owner !== who && Math.hypot(who.x - drop.x, who.y - drop.y) <= drop.radius,
      )
    );
  }

  private stepWaves(): void {
    this.waves = this.waves.filter((wave) => {
      wave.radius = Math.min(wave.maxRadius, wave.radius + wave.speed);
      wave.tick++;

      const target = this.foeOf(wave.owner);
      if (!wave.done && target.alive && !this.over) {
        // 파동의 앞이 상대에 닿았는지. 무적 시간 중이면 끝날 때까지(파동이 남아 있는 동안) 기다린다.
        const dist = Math.hypot(target.x - wave.x, target.y - wave.y);
        const reached = dist <= wave.radius + STATS.projectileHitRadius;
        if (reached && !this.invulnerable(target, wave.ignoreInvuln, wave.move)) {
          wave.done = true;
          if (wave.accurate) {
    // 어느 쪽이 먼저 처리되는지가 결과에 영향을 주지 않도록, 근접 기술이 닿는지는
            this.applyDamagingHit(wave.owner, target, wave.move, wave.x, wave.y, !wave.melee, wave.index);
            if (wave.melee) wave.owner.landedHit();
          } else {
            this.missFx(target);
          }
          this.settleSelfDamage(wave);
        }
      }
      if (wave.radius >= wave.maxRadius) this.settleSelfDamage(wave);
      return wave.radius < wave.maxRadius;
    });
  }

  /**
   * 부채꼴형: 꼭짓점에서 상대 쪽으로 뻗는 부채꼴을 만들어 남긴다. 날아가는 시간이 없어서 만드는 순간
   * 부채꼴 안에 있으면 바로 맞고, 부채꼴이 사라지기 전(STATS.fanTicks)에 들어와도 맞는다.
   * 연속 공격은 타격마다 부채꼴을 하나씩 만든다.
   * 근거리 부채꼴형은 달려든 자리(타격 지점)를 꼭짓점으로 삼아 짧고 넓게 날린다.
   */
  private fireFan(
    user: Pokemon,
    target: Pokemon,
    move: MoveDef,
    index: number,
    melee = false,
  ): void {
    // 근거리 기술의 '쓰는 순간' 이펙트는 동작을 시작할 때 이미 나왔다.
    if (index === 0 && !melee) this.spawn(moveLook(move, 'cast'), user);
    const [px, py] = melee ? user.strikePoint() : [user.x, user.y];
    let angle = Math.atan2(target.y - py, target.x - px);
    // 방향을 어긋나게 할 수 있으므로, 명중 판정에 실패하면 부채꼴째로 빗나간다.
    const accurate = this.accurate(user, target, move);
    if (!accurate && move.eachHitMiss) {
      this.missFx(target);
      return;
    }
    if (!accurate) angle += this.missAngle();
    this.fans.push({
      owner: user,
      move,
      look: moveLook(move, 'projectile'),
      x: px,
      y: py,
      angle,
      range: moveRadius(move),
      halfAngle: moveFanAngle(move),
      tick: 0,
      life: STATS.fanTicks,
      accurate,
      ignoreInvuln: index > 0,
      index,
      done: false,
      melee,
    });
  }

  private stepFans(): void {
    this.fans = this.fans.filter((fan) => {
      fan.tick++;
      const target = this.foeOf(fan.owner);
      // 부채꼴이 남아 있는 동안 매 틱 안을 본다. 무적 시간 중이면 부채꼴이 사라질 때까지 기다린다.
      if (!fan.done && target.alive && !this.over) {
        const inside = insideFan(fan, target.x, target.y, STATS.projectileHitRadius);
        if (inside && !this.invulnerable(target, fan.ignoreInvuln, fan.move)) {
          fan.done = true;
          if (fan.accurate) {
    // 어느 쪽이 먼저 처리되는지가 결과에 영향을 주지 않도록, 근접 기술이 닿는지는
            this.applyDamagingHit(fan.owner, target, fan.move, fan.x, fan.y, !fan.melee, fan.index);
            if (fan.melee) fan.owner.landedHit();
          } else {
            this.missFx(target);
          }
          this.settleSelfDamage(fan);
        }
      }
      if (fan.tick >= fan.life) this.settleSelfDamage(fan);
      return fan.tick < fan.life;
    });
  }

  /**
    // 상대가 걷던 방향으로 조금 앞을 겨눈다.
   * 떨어지는 동안 범위 밖으로 나가면 피할 수 있다. 연속 공격은 타격마다 그때의 자리를 다시 겨눈다.
   */
  private fireDrop(user: Pokemon, target: Pokemon, move: MoveDef, index: number): void {
    if (index === 0) this.spawn(moveLook(move, 'cast'), user);
    const radius = moveRadius(move);
    const fall = Math.max(1, Math.round(STATS.dropHeight / moveProjectileSpeed(move)));
    const lead = fall * STATS.projectileLead;
    let x = target.x + target.vx * lead;
    let y = target.y + target.vy * lead;
    // 명중 판정에 실패하면 범위가 상대를 벗어난 자리에 떨어진다.
    if (!this.accurate(user, target, move)) {
      if (move.eachHitMiss) {
        this.missFx(target);
        return;
      }
      const angle = Math.random() * Math.PI * 2;
      const off = radius * (1.4 + Math.random() * 0.6);
      x += Math.cos(angle) * off;
      y += Math.sin(angle) * off;
    }
    this.drops.push({
      owner: user,
      move,
      look: moveLook(move, 'projectile'),
      x,
      y,
      radius,
      left: fall,
      total: fall,
      tick: 0,
      fromGround: moveDropFrom(move) === 'ground',
      ignoreInvuln: index > 0,
      index,
    });
  }

  private stepDrops(): void {
    this.drops = this.drops.filter((drop) => {
      drop.tick++;
      if (--drop.left > 0) return true;

      // 바닥에서 솟는 경우: 때가 된 지금 그 자리에서 이펙트가 솟아오른다.
      if (drop.fromGround) this.spawnAt(drop.look, drop.x, drop.y, STATS.dropRiseHeight);

      // 떨어진(솟은) 순간, 범위 안에 있으면 맞는다.
      const target = this.foeOf(drop.owner);
      const inside = Math.hypot(target.x - drop.x, target.y - drop.y) <= drop.radius;
      const hit =
        !this.over && target.alive && inside && !this.invulnerable(target, drop.ignoreInvuln, drop.move);
      if (hit) {
        this.applyDamagingHit(drop.owner, target, drop.move, drop.x, drop.y, true, drop.index);
      } else {
        // 빈 자리에 떨어진 것도 보이도록 그 자리에 타격 이펙트를 남긴다.
        this.spawnAt(moveLook(drop.move, 'impact'), drop.x, drop.y);
      }
      this.settleSelfDamage(drop);
      return false;
    });
  }

  private stepProjectiles(): void {
    // 맵 밖으로 나간 투사체를 지우는 기준 (맵마다 크기가 다르다).
    const map = currentMap();
    this.projectiles = this.projectiles.filter((shot) => {
      const target = this.foeOf(shot.owner);
      // 유도형: 상대 쪽으로 조금씩 방향을 튼다.
      if (shot.turnRate > 0 && target.alive) {
        const heading = Math.atan2(shot.vy, shot.vx);
        let diff = Math.atan2(target.y - shot.y, target.x - shot.x) - heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // -π ~ π 로
        const turned = heading + Math.max(-shot.turnRate, Math.min(shot.turnRate, diff));
        shot.vx = Math.cos(turned) * shot.speed;
        shot.vy = Math.sin(turned) * shot.speed;
      }
      shot.x += shot.vx;
      shot.y += shot.vy;
      shot.traveled += shot.speed;
      shot.tick++;

      const hit =
        target.alive &&
        !this.invulnerable(target, shot.ignoreInvuln, shot.move) &&
        Math.hypot(target.x - shot.x, target.y - shot.y) <= STATS.projectileHitRadius;
      if (hit) {
        if (!this.over) {
          const fromX = shot.x - shot.vx * 4;
          const fromY = shot.y - shot.vy * 4;
          this.applyDamagingHit(shot.owner, target, shot.move, fromX, fromY, true, shot.index);
        }
        this.settleSelfDamage(shot);
        return false;
      }
      const margin = 60;
      const inPlay =
        shot.traveled < STATS.projectileMaxDistance &&
        shot.x > -margin &&
        shot.x < map.width + margin &&
        shot.y > -margin &&
        shot.y < map.height + margin;
      if (!inPlay) this.settleSelfDamage(shot);
      return inPlay;
    });
  }

  /** 카운터·미러코트·메탈버스트·앙갚음이 돌려줄 피해. 최근에 맞은 공격이 없거나 분류가 다르면 null. */
  private counterDamage(user: Pokemon, move: MoveDef): number | null {
    const rule = move.counter;
    const taken = user.lastTaken;
    if (!rule || !taken || user.counterTicks <= 0) return null;
    if (rule.kind === 'physical' && !taken.physical) return null;
    if (rule.kind === 'special' && taken.physical) return null;
    return Math.max(1, Math.round(taken.damage * rule.multiplier));
  }

  /** 변신이 통하는 상대인지 (자료/data/변신.json 의 실패 조건). */
  private canTransform(self: Pokemon, foe: Pokemon): boolean {
    if (!self.alive || !foe.alive) return false;
    if (self.transformed || foe.transformed) return false;
    // 일루전으로 변장 중이면 서로 베끼지 않는다.
    if (self.disguise || foe.disguise) return false;
    // 대타 뒤·화면에서 사라진 상대·황금몸.
    if (foe.subHp > 0) return false;
    if (this.invulnerable(foe, false)) return false;
    // 트릭가드(변화기를 막는 방어)에 가려져 있으면 베낄 수 없다.
    if (foe.guard && (foe.guard.kind === 'all' || foe.guard.kind === 'status')) return false;
    if (effectOf(foe).blockStatus === 'immune') return false;
    return true;
  }

  /** 변신 기술·괴짜가 함께 쓰는 변신 처리. 성공하면 '변신!' 연출까지 낸다. */
  private transformInto(self: Pokemon, foe: Pokemon): boolean {
    if (!this.canTransform(self, foe)) return false;
    if (!self.transformInto(foe)) return false;
    this.float(self, '변신!', COLOR.ability, 18);
    this.spawn(commonLook('buff', COLOR.ability), self);
    // 베낀 특성이 화학변화가스처럼 판정에 영향을 주면 바로 다시 계산한다.
    this.updateSuppression();
    return true;
  }

  /**
   * 괴짜: 등장하자마자 앞의 상대에게 변신한다. 설치기 피해보다 먼저 발동한다.
   * (등장 특성 onStart 와 arrive 의 특례가 모두 이 함수를 쓴다.)
   */
  imposter(self: Pokemon, foe: Pokemon): boolean {
    if (self.ability !== 'imposter' || self.abilityOff || self.abilitySuppressed) return false;
    if (!this.canTransform(self, foe)) return false;
    this.announce(self, '괴짜');
    if (!this.transformInto(self, foe)) return false;
    // 베낀 특성이 화학변화가스처럼 판정에 영향을 주면 바로 다시 계산한다.
    this.updateSuppression();
    return true;
  }

  /**
   * 깨뜨리다·사이코팽·레이징불: 공격 전에 상대 쪽의 리플렉터·빛의장막을 부순다.
   * (타입 상성이나 특성으로 통하지 않는 상대에게는 부수지 않는다 — 부르는 쪽에서 면역을 먼저 본다.)
   */
  private breakScreens(target: Pokemon): void {
    const side = FIELD.sides[target.side];
    if (side.reflect <= 0 && side.lightscreen <= 0) return;
    side.reflect = 0;
    side.lightscreen = 0;
    this.float(target, '장막이 깨졌다', COLOR.note, 18);
    this.spawn(commonLook('debuff', COLOR.note), target);
  }

  /**
   * 섀도스틸: 공격 전에 상대가 올린 랭크만 훔친다. 상대의 그 랭크는 0 으로 돌아가고,
   * 사용자는 같은 만큼 오른다 (최대 ±6).
   */
  private stealStages(user: Pokemon, target: Pokemon): void {
    let stolen = false;
    for (const stat of ['atk', 'def', 'spa', 'spd', 'spe', 'accuracy', 'evasion'] as const) {
      const gain = Math.max(0, target.stages[stat]);
      if (gain <= 0) continue;
      this.changeStage(target, stat, -gain, user);
      this.changeStage(user, stat, gain, user);
      stolen = true;
    }
    if (stolen) {
      this.float(user, '능력치를 훔쳤다', COLOR.up, 18);
      this.spawn(commonLook('buff', COLOR.up), user);
    }
  }

  /** 공격기가 한 번 맞았을 때: 피해, 상성, 반동·흡수, 부가효과. 연속 공격은 맞을 때마다 불린다. */
  private applyDamagingHit(
    user: Pokemon,
    target: Pokemon,
    move: MoveDef,
    fromX: number,
    fromY: number,
    byProjectile = false,
    /** 이 기술의 몇 번째 타격인지 (0 부터). 부자유친의 두 번째 타격에 쓰인다 */
    index = 0,
  ): void {
    // 섀도스틸: 공격 전에 상대가 올린 랭크를 훔친다 (대타·타입 면역이면 훔치지 않는다).
    if (move.id === 'spectralthief' && target.subHp <= 0) {
      const check = hitInfo(user, target, move, false, index, 1);
      if (!check.immune) this.stealStages(user, target);
    }
    // 급소에 맞았는지 먼저 굴린다 (급소면 랭크를 보는 방식과 배율이 달라진다).
    // 일격기는 급소 판정 없이 상대의 남은 HP 를 전부 깎는다.
    const crit = !move.ohko && Math.random() < critChance(user, target, move);
    // 변덕레이저: 30% 확률로 이번 타격의 위력이 2배가 된다.
    const fickle = move.id === 'ficklebeam' && index === 0 && Math.random() < 0.3;
    const info = hitInfo(user, target, move, crit, index, fickle ? 2 : 1);
    const mine = effectOf(user);
    const theirs = effectOf(target, user);
    let { eff } = info;

    // 카운터 계열: 최근에 맞은 공격의 피해를 그대로 돌려준다. 타입 상성·급소·장막은 따지지 않는다.
    // (맞은 공격이 없거나 분류가 다르면 실패한다.)
    const countered = move.counter ? this.counterDamage(user, move) : null;
    if (move.counter && countered === null) {
      this.float(user, '실패', COLOR.miss, 20);
      return;
    }
    if (countered !== null) {
      info.immune = false;
      info.eff = 1;
      eff = 1;
    }

    if (info.immune) {
      // 타입 상성이 아니라 특성·도구로 막았으면 그것을 알린다 (저수는 회복, 피뢰침은 랭크업까지).
      if (eff !== 0 && theirs.absorb?.type === info.type) this.absorbMove(target, theirs.absorb);
      else if (eff !== 0) this.credit(target, (fx) => Boolean(fx.immune?.(info)));
      // 효과가 없다: 피해 숫자 없이 문구만 뜬다 (킷의 hit 에 effectiveness 0 을 넘긴 것과 같다).
      this.hitFx(target, 0, false, 0);
      this.crash(user, move);
      return;
    }
    // 방어류 기술로 막고 있으면 이 한 방은 아무 일도 일으키지 않는다.
    // (관통드릴은 이 판정을 뚫고 지나가므로, 막고 있었는지를 기억해 두고 위력을 깎는다.)
    const guarded = target.guardTicks > 0 && target.guard !== null && target.guard.kind !== 'endure';
    if (this.blockedByGuard(user, target, move, info.contact)) {
      this.crash(user, move);
      return;
    }
    // 탈·아이스페이스: 이 한 방을 통째로 막는다.
    if (theirs.blockHit?.(info, this)) return;
    // 깨뜨리다·사이코팽·레이징불: 피해를 주기 전에 상대 쪽 장막을 부순다.
    if (move.id === 'brickbreak' || move.id === 'psychicfangs' || move.id === 'ragingbull') {
      this.breakScreens(target);
    }

    let damage =
      move.ohko
        ? target.maxHp
        : move.counter
          ? countered!
          : move.damageKind !== null
            ? damageKindOf(move, user, target)
            : move.fixedDamage !== null
              ? fixedDamageOf(move, user)
              : calcDamage(user.level, info.power, info.attack, info.defense, info.modifier);
    // 죽기살기는 상대의 HP 가 이미 내 HP 이하이면 줄 것이 없다.
    if (damage <= 0) {
      this.float(target, '효과가 없었다', COLOR.miss, 20);
      return;
    }
    // 부자유친: 두 번째 타격은 위력이 1/4 이 된다 (고정 피해인 기술도 같이 줄어든다).
    if (index > 0 && mine.parentalBond) {
      damage = Math.max(1, Math.floor(damage * STATS.parentalBondSecond));
    }
    // 관통드릴: 방어를 뚫고 들어간 한 방은 위력이 1/4 이 된다 (막고 있지 않았을 때는 그대로다).
    if (guarded && mine.piercingDrill && info.contact) {
      damage = Math.max(1, Math.floor(damage * STATS.piercingDrillPower));
    }
    // 대타출동: 대신 맞는다. 부가효과·넉백·상태이상은 없다 (소리 계열 기술은 그대로 맞는다).
    if (target.subHp > 0 && !hasCat(move, 'sound') && !mine.infiltrator) {
      const absorbed = Math.min(target.subHp, damage);
      target.subHp -= absorbed;
      this.float(target, `대타 -${absorbed}`, COLOR.note, 18);
      if (target.subHp <= 0) {
        target.subHp = 0;
        this.float(target, '대타가 깨졌다', COLOR.miss, 18);
      }
      this.spawn(moveLook(move, 'impact'), target);
      // 흡수 기술은 대타에 준 피해만큼 회복한다 (원작과 같다).
      if (move.drain > 0 && absorbed > 0 && !theirs.liquidOoze) {
        this.heal(user, absorbed * move.drain * (mine.drainScale ?? 1));
      }
      return;
    }
    // 옹골참·기합의띠·기합의머리띠: 쓰러질 피해를 HP 1 로 버틴다.
    if (move.leavesOneHp && damage >= target.hp) damage = Math.max(1, target.hp - 1);
    if (damage >= target.hp && theirs.endure?.(info)) {
      damage = target.hp - 1;
      // (옹골참은 특성, 기합의띠·기합의머리띠는 도구다.)
      this.credit(target, (fx) => fx.endure !== undefined);
    }
    // 버티기: 쓰러질 피해를 HP 1 로 버틴다.
    if (damage >= target.hp && target.guardTicks > 0 && target.guard?.kind === 'endure') {
      damage = target.hp - 1;
      this.float(target, '버텼다!', COLOR.note, 20);
    }
    // 피해 배율을 바꾸는 특성은 따로 알리지 않고, 적용됐다는 것만 세어 둔다.
    const offense = info.physical ? 'atk' : 'spa';
    if ((mine.power?.(info) ?? 1) !== 1 || (mine.stat?.(user, offense) ?? 1) !== 1) markUse(user);
    const defenseKey = info.physical ? 'def' : 'spd';
    if ((theirs.damage?.(info) ?? 1) !== 1 || (theirs.stat?.(target, defenseKey) ?? 1) !== 1) {
      markUse(target);
    }

    const before = target.hp;
    // 길동무·원한·눈치태·약점굳히기와 보도로 마지막으로 맞은 상대와 기술을 기억한다.
    target.lastHitBy = user;
    target.lastHitMove = move;
    target.damagedPhysical = info.physical;
    user.foeDamagedTicks = STATS.turnTicks;
    // 카운터는 맞은 피해를 한 번만 돌려준다 (같은 기록으로 두 번 쓰지 못하게 지운다).
    if (move.counter) {
      user.lastTaken = null;
      user.counterTicks = 0;
    }
    target.takeHit(damage, fromX, fromY, byProjectile);
    const dealt = before - target.hp;
    // 분노의주먹: 맞은 횟수를 센다 (이번 타격의 위력은 이미 옛 횟수로 계산됐다).
    if (dealt > 0) {
      target.timesHit = Math.min(6, target.timesHit + 1);
      // 분노: 기술을 쓴 뒤 10초 동안 맞을 때마다 공격이 1 오른다.
      if (target.rageTicks > 0) {
        this.changeStage(target, 'atk', 1, target);
        this.float(target, '분노!', COLOR.up, 18);
      }
    }
    // 카운터 계열이 돌려줄 수 있도록 마지막으로 맞은 공격을 기억한다.
    // (카운터로 받은 피해는 다시 돌려주지 않는다 — 서로 되돌려 주는 되풀이를 막는다.)
    if (dealt > 0 && !move.counter) {
      target.lastTaken = { damage: dealt, physical: info.physical };
      target.counterTicks = STATS.counterTicks;
    }
    // 한 번 쓰는 도구: 반감 열매는 피해를 줄였을 때, 노말주얼은 위력을 올렸을 때 쓰인다.
    this.spendSingle(target, (fx) => (fx.damage?.(info) ?? 1) !== 1);
    this.spendSingle(user, (fx) => (fx.power?.(info) ?? 1) !== 1);
    this.spawn(moveLook(move, 'impact'), target);
    // 피해 숫자와 급소·효과 문구는 연출(fx)이 한자리에서 차례로 띄운다 (킷의 hit).
    this.hitFx(target, damage, crit, eff);
    if (fickle) this.float(user, '위력 2배!', COLOR.up, 18);
    // 잠깨움뺨치기·정신차리기: 두 배로 때린 뒤 상대의 잠/마비를 낫게 한다.
    if (move.id === 'wakeupslap' && target.ailment === 'slp') {
      target.cureAilment();
      this.float(target, '잠이 깼다', COLOR.note, 18);
    }
    if (move.id === 'smellingsalts' && target.ailment === 'par') {
      target.cureAilment();
      this.float(target, '마비가 풀렸다', COLOR.note, 18);
    }
    // 물거품아리아는 상대의 화상을, 휘적휘적포는 얼음을 낫게 한다.
    if (move.id === 'sparklingaria' && target.ailment === 'brn') {
      target.cureAilment();
      this.float(target, '화상이 나았다', COLOR.note, 18);
    }
    if (move.id === 'matchagotcha' && target.ailment === 'frz') {
      target.cureAilment();
      this.float(target, '얼음이 녹았다', COLOR.note, 18);
    }
    // 사이코노이즈·지옥찌르기: 원작 2턴 = 20초 동안 회복/소리 기술을 막는다.
    if (target.alive) {
      if (move.id === 'psychicnoise') {
        target.healBlockTicks = Math.max(target.healBlockTicks, STATS.moveTurnTicks * 2);
        this.float(target, '회복 봉인', COLOR.miss, 18);
      }
      if (move.id === 'throatchop') {
        target.soundBlockTicks = Math.max(target.soundBlockTicks, STATS.moveTurnTicks * 2);
        this.float(target, '소리 봉인', COLOR.miss, 18);
      }
      // 사우전드애로: 맞은 상대를 1턴(10초) 동안 지면에 묶는다.
      if (move.id === 'thousandarrows') {
        target.groundedTicks = Math.max(target.groundedTicks, STATS.moveTurnTicks);
        this.float(target, '지면에 묶였다', COLOR.down, 18);
      }
      // 떨어뜨리기: 교체해 나갈 때까지 땅에 떨어뜨린다 (비행 타입·부유도 땅 기술을 맞는다).
      if (move.id === 'smackdown' && !target.grounded) {
        target.groundedTicks = SMACKED_DOWN;
        target.vanishTicks = 0;
        this.float(target, '땅에 떨어졌다', COLOR.down, 18);
      }
      // 부리캐논: 달구는 동안 접촉해 온 상대를 화상 상태로 만든다.
      if (info.contact && user.alive && target.attackingNow && target.currentMove?.id === 'beakblast') {
        this.tryAilment(user, 'brn', target);
      }
    }
    // 섬뜩한주문: 상대가 마지막으로 쓴 기술의 PP 를 3 깎는다.
    if (move.id === 'eeriespell' && target.lastUsedMove) {
      const slot = target.moves.indexOf(target.lastUsedMove);
      if (slot >= 0 && Number.isFinite(target.pp[slot])) {
        const beforePp = target.pp[slot];
        target.pp[slot] = Math.max(0, target.pp[slot] - 3);
        if (target.pp[slot] !== beforePp) {
          this.float(target, `${target.lastUsedMove.ko} PP -${beforePp - target.pp[slot]}`, COLOR.down, 17);
        }
      }
    }
    // 코어퍼니셔: 상대가 최근 10초 안에 먼저 기술을 썼다면 특성을 봉인한다 (교체해 나가면 풀린다).
    if (
      target.alive &&
      move.id === 'coreenforcer' &&
      target.lastMoveTick >= 0 &&
      this.tick - target.lastMoveTick <= STATS.moveTurnTicks
    ) {
      target.abilitySuppressed = true;
      this.float(target, '특성이 봉인됐다', COLOR.ability, 18);
    }
    // 스케일샷: 마지막 타격 뒤에 방어 -1, 스피드 +1.
    if (move.id === 'scaleshot' && index > 0 && user.remainingHits === 0 && user.alive) {
      this.changeStage(user, 'def', -1, user);
      this.changeStage(user, 'spe', 1, user);
    }
    // 일격기로 실제로 쓰러졌을 때만 '일격필살' 을 띄운다 (옹골참·대타·버티기로 버티면 뜨지 않는다).
    if (move.ohko && target.hp <= 0) this.ohkoFx(target);
    // 마지막일침: 이 기술로 상대를 쓰러뜨렸으면 사용자의 공격이 오른다.
    if (move.koBoost && target.hp <= 0) {
      this.changeStage(user, move.koBoost.stat, move.koBoost.amount, user);
    }

    // 불꽃 기술에 맞으면 얼음이 녹는다.
    if (info.type === 'Fire' && target.ailment === 'frz') {
      target.cureAilment();
      this.float(target, '얼음이 녹았다', COLOR.note, 18);
    }
    if (move.drain > 0 && dealt > 0) {
      if (theirs.liquidOoze) {
        // 해감액: 빨아들인 쪽이 회복하는 대신 그만큼 피해를 입는다.
        this.announce(target);
        this.hurt(user, Math.max(1, Math.round(dealt * move.drain)));
      } else {
        this.heal(user, dealt * move.drain * (mine.drainScale ?? 1));
      }
    }
    if (move.recoil > 0 && dealt > 0) {
      if (mine.noRecoil) {
        markUse(user);
      } else {
        const recoil = Math.max(1, Math.round(dealt * move.recoil));
        user.loseHp(recoil);
        this.damageFx(user, recoil);
      }
    }
    this.applyEffects(user, target, move, false);
    // 교체·팀과 얽힌 효과 (유턴, 드래곤테일, 스톤액스, 섀도스티치 등)
    this.switchEffects(user, target, move);
    // 속박형: 맞은 상대가 한동안 이동하지 못한다 (기술은 쓸 수 있다).
    // (구속기는 아래에서 묶으므로, 속박형으로 지정돼 있어도 여기서 따로 묶지 않는다.)
    if (
      moveStyle(move) === 'bind' &&
      !move.trap &&
      target.alive &&
      target.root(moveBindTicks(move))
    ) {
      this.float(target, '속박!', COLOR.bind, 20);
    }
    // 구속기: 묶어 두고 그동안 피해도 준다.
    const trapTicks = Math.round(moveTrapTicks(move) * (mine.trapScale ?? 1));
    if (move.trap && target.alive && target.trap(trapTicks, move.trap === 'damage')) {
      target.trapDamageScale = mine.trapDamage ?? 1;
      this.float(target, '구속!', COLOR.bind, 20);
    }
    // 도구를 던지고, 빼앗고, 떨어뜨리는 기술
    this.itemMoveEffects(user, target, move);
    // 소금절이: 한동안 일정 시간마다 피해를 입는다.
    if (move.salt && target.salt(STATS.saltTurns)) this.float(target, '소금절이', COLOR.note, 18);
    // 아이스스피너 등: 필드를 없앤다.
    if (move.env.endsTerrain) this.clearTerrain();
    // 고속스핀: 자신에게 걸린 구속·속박·씨뿌리기를 풀고, 자기 쪽의 설치기를 치운다.
    if (move.frees && user.alive) {
      if (user.free()) this.float(user, '풀려났다', COLOR.note, 18);
      this.clearHazards(user.side);
    }

    this.tryFlinch(user, target, move);

    const taken: TakenHit = { ...info, damage, hpBefore: before };
    mine.onDealt?.(taken, this);
    theirs.onHit?.(taken, this);
    if (crit) theirs.onCrit?.(taken, this);
    // 이 판에서 맞힌 급소 수 (가라르파오리 급소 진화, 2026-10-29). 상대가 쓰러져도 판이 끝날 때까지 쌓인다
    if (crit) user.critsLanded++;
    // 위기회피·도망태세: 이 한 방으로 HP 가 절반 아래로 내려갔으면 교체해 나간다.
    const half = target.maxHp / 2;
    if (theirs.exitAtHalf && target.alive && before > half && target.hp <= half && this.switchOut(target)) {
      this.announce(target);
    }
    if (!target.alive && user.alive) mine.onKO?.(user, this);
  }

  /** 걸려 있는 지속 효과가 한 번 돌았다: 구속 피해, 씨뿌리기, 소금절이, 지속 회복. */
  private lingerTick(who: Pokemon, effect: 'trap' | 'leech' | 'salt' | 'regen' | 'curse' | 'wish' | 'syrup'): void {
    const part = (fraction: number): number => Math.max(1, Math.floor(who.maxHp * fraction));
    switch (effect) {
      case 'curse':
        // 저주: 최대 HP 의 1/4 씩 잃는다 (고스트가 건 저주).
        this.hurt(who, part(1 / 4));
        break;
      case 'wish':
        // 희망사항: 최대 HP 의 절반을 회복한다.
        this.heal(who, Math.max(1, Math.floor(who.maxHp * who.wishHeal)));
        who.wishHeal = 0;
        break;
      case 'trap':
        this.hurt(who, part(STATS.trapDamage * who.trapDamageScale));
        break;
      case 'syrup': {
        // 시럽봄: 스피드가 1 내려간다 (건 쪽이 랭크를 내린 것으로 친다).
        this.changeStage(who, 'spe', -1, this.foeOf(who));
        break;
      }
      case 'salt': {
        // 강철·물 타입은 두 배로 아프다.
        const weak = who.types.includes('Steel') || who.types.includes('Water');
        this.hurt(who, part(STATS.saltDamage * (weak ? 2 : 1)));
        break;
      }
      case 'leech': {
        // 씨앗을 심은 포켓몬이 교체해 나갔어도, 그쪽에 지금 나와 있는 포켓몬이 HP 를 받는다.
        const seeder = who.seededBy ? this.fighters[who.seededBy.side] : null;
        if (!seeder || !seeder.alive) return;
        const before = who.hp;
        this.hurt(who, part(STATS.leechDamage));
        const taken = before - who.hp;
        if (taken <= 0) return;
        if (effectOf(who).liquidOoze) {
          // 해감액: 빼앗아 간 쪽이 회복하는 대신 그만큼 피해를 입는다.
          this.announce(who);
          this.hurt(seeder, taken);
        } else {
          this.heal(seeder, taken * STATS.healScale * (effectOf(seeder).drainScale ?? 1));
        }
        break;
      }
      case 'regen':
        this.heal(who, who.maxHp * who.regen * STATS.regenScale * (effectOf(who).drainScale ?? 1));
        break;
    }
  }

  /**
   * target 이 방어류 기술로 이 기술을 막는지. 막았으면 알리고, 접촉해 온 상대에게 그 방어의 효과를 준다.
   * @param contact 접촉하는 공격기인지 (변화기는 false)
   */
  private blockedByGuard(user: Pokemon, target: Pokemon, move: MoveDef, contact: boolean): boolean {
    const guard = target.guardTicks > 0 ? target.guard : null;
    if (!guard || guard.kind === 'endure') return false;
    const blocks =
      guard.kind === 'all' ||
      (guard.kind === 'damage' && move.category !== 'Status') ||
      (guard.kind === 'status' && move.category === 'Status') ||
      (guard.kind === 'priority' && move.priority > 0) ||
      (guard.kind === 'wide' && move.hits[1] > 1);
    if (!blocks) return false;
    // 방어를 뚫는 기술과 특성: 깨는 기술이면 방어도 풀린다.
    if (move.pierce || (contact && effectOf(user).bypassGuard)) {
      if (move.pierce === 'break') {
        target.endGuard();
        this.float(target, '방어가 깨졌다', COLOR.miss, 18);
      }
      return false;
    }
    this.float(target, '방어!', COLOR.guard, 22);
    target.lastGuardBlockAge = target.age;
    this.spawn(commonLook('guard', COLOR.guard), target);
    if (contact && user.alive) {
      if (guard.contactStage) {
        const { stat, amount } = guard.contactStage;
        if (this.changeStage(user, stat, amount, target) !== 0) {
          this.spawn(commonLook('debuff', COLOR.down), user);
        }
      }
      if (guard.contactAilment) this.tryAilment(user, guard.contactAilment, target);
      // 니들가드: 접촉해 온 상대가 HP 를 잃는다 (양은 울퉁불퉁멧·까칠한피부와 같다).
      if (guard.contactDamage) {
        this.hurt(user, Math.max(1, Math.floor(user.maxHp * STATS.contactChip)));
      }
    }
    return true;
  }

  /** 공격기가 맞은 뒤의 풀죽음 판정. 다른 부가효과와 같은 규칙(우격다짐·인분·하늘의은총)을 따른다. */
  private tryFlinch(user: Pokemon, target: Pokemon, move: MoveDef): void {
    if (!target.alive) return;
    const mine = effectOf(user);
    const theirs = effectOf(target, user);
    let chance = mine.sheerForce ? 0 : move.flinch * (mine.secondaryChance ?? 1);
    // 악취: 풀죽음이 없는 기술에만 붙는다.
    if (move.flinch === 0 && mine.flinchChance) chance = mine.flinchChance;
    if (chance <= 0) return;
    if (theirs.noSecondaryTaken) {
      markUse(target);
      return;
    }
    if (Math.random() >= chance) return;
    if (theirs.noFlinch) {
      this.announce(target);
      return;
    }
    if (!target.flinch()) return;
    this.statusFx(target, 'flinch', '풀죽음!', COLOR.flinch);
    theirs.onFlinch?.(target, this);
  }

  /**
   * 기술이 맞은 뒤의 부가효과·랭크·상태이상을 적용한다.
   * @param announceFailure 변화기처럼 효과가 없으면, 피해 없이 '효과가 없었다'를 띄운다.
   */
  /**
   * 설명 대신 기술 ID 로 정한 특수 효과 (moveParser 의 SPECIAL_MOVES).
   * 변화기·조건부 기술 가운데 원작의 효과를 그대로 옮긴 것들을 한곳에서 처리한다.
   * @returns 효과가 있었으면 true (applyEffects 가 '효과가 없었다'를 띄우지 않게)
   */
  private specialMove(user: Pokemon, target: Pokemon, move: MoveDef, subbed: boolean): boolean {
    const special = move.special;
    if (!special) return false;
    const foe = target;
    const self = user;
    const fail = (text = '효과가 없었다', who: Pokemon = self): boolean => {
      this.float(who, text, COLOR.miss, 18);
      return true;
    };

    switch (special) {
      // ---- 능력치 실수치·랭크를 다루는 기술 ----
      case 'guardsplit':
        if (subbed) return fail();
        self.averageStats('def', 'spd', foe);
        this.float(foe, '방어·특수방어를 나눴다', COLOR.note, 18);
        return true;
      case 'powersplit':
        if (subbed) return fail();
        self.averageStats('atk', 'spa', foe);
        this.float(foe, '공격·특수공격을 나눴다', COLOR.note, 18);
        return true;
      case 'guardswap':
        if (subbed) return fail();
        self.swapStages('def', 'spd', foe);
        this.float(foe, '방어·특수방어 랭크를 맞바꿨다', COLOR.note, 18);
        return true;
      case 'powershift':
        // 파워시프트: 자신의 공격과 방어 실수치를 맞바꾼다 (교체해 나가면 원래대로).
        [self.stats.atk, self.stats.def] = [self.stats.def, self.stats.atk];
        this.float(self, '공격·방어를 맞바꿨다', COLOR.note, 18);
        return true;
      case 'powerswap':
        if (subbed) return fail();
        self.swapStages('atk', 'spa', foe);
        this.float(foe, '공격·특수공격 랭크를 맞바꿨다', COLOR.note, 18);
        return true;
      case 'speedswap':
        if (subbed) return fail();
        self.swapStat('spe', foe);
        this.float(foe, '스피드를 맞바꿨다', COLOR.note, 18);
        return true;
      case 'heartswap':
        if (subbed) return fail();
        self.swapAllStages(foe);
        this.float(foe, '모든 랭크 변화를 맞바꿨다', COLOR.note, 18);
        return true;
      case 'strengthsap': {
        // 힘흡수: 상대의 실효 공격만큼 회복하고, 상대의 공격을 1 내린다.
        if (subbed || !foe.alive) return fail();
        const amount = Math.max(1, Math.floor(foe.stat('atk')));
        const healed = self.heal(amount);
        this.changeStage(foe, 'atk', -1, self);
        if (healed > 0) {
          this.float(self, `+${healed}`, COLOR.heal, 22);
          this.spawn(commonLook('heal', COLOR.heal), self);
        } else if (self.healBlockTicks > 0) {
          this.float(self, '회복 봉인', COLOR.miss, 18);
        }
        return true;
      }
      case 'powertrick':
        self.swapStats('atk', 'def');
        this.float(self, '공격과 방어를 맞바꿨다', COLOR.note, 18);
        return true;
      case 'acupressure': {
        const stats = (['atk', 'def', 'spa', 'spd', 'spe', 'accuracy', 'evasion'] as const).filter(
          (stat) => self.stages[stat] < 6,
        );
        if (stats.length === 0) return fail();
        const stat = stats[Math.floor(Math.random() * stats.length)];
        this.changeStage(self, stat, 2, self);
        this.float(self, `${STAGE_LABELS[stat]} +2`, COLOR.up, 18);
        return true;
      }

      // ---- 특성 ----
      case 'worryseed':
        if (subbed || !foe.alive) return fail();
        foe.setAbility('insomnia');
        this.float(foe, '특성이 불면이 되었다', COLOR.ability, 18);
        return true;
      case 'simplebeam':
        if (subbed || !foe.alive) return fail();
        foe.setAbility('simple');
        this.float(foe, '특성이 단순해졌다', COLOR.ability, 18);
        return true;
      case 'entrainment':
        if (subbed || !foe.alive) return fail();
        foe.setAbility(self.ability);
        this.float(foe, '특성을 물려주었다', COLOR.ability, 18);
        return true;
      case 'roleplay':
        self.setAbility(foe.ability);
        this.float(self, `${DATA.abilities[foe.ability ?? '']?.ko ?? '상대'} 특성을 베꼈다`, COLOR.ability, 18);
        return true;
      case 'skillswap': {
        if (subbed || !foe.alive) return fail();
        const mine = self.ability;
        self.setAbility(foe.ability);
        foe.setAbility(mine);
        this.float(foe, '특성을 맞바꿨다', COLOR.ability, 18);
        return true;
      }
      case 'doodle':
        self.setAbility(foe.ability);
        this.float(self, '상대의 특성을 베꼈다', COLOR.ability, 18);
        return true;
      case 'gastroacid':
        if (subbed || !foe.alive) return fail();
        foe.abilitySuppressed = true;
        this.float(foe, '특성이 봉인되었다', COLOR.ability, 18);
        return true;

      // ---- 랭크 ----
      case 'shiftgear':
        this.changeStage(self, 'spe', 2, self);
        this.changeStage(self, 'atk', 1, self);
        return true;
      case 'dragoncheer':
        self.boostCrit(self.types.includes('Dragon') ? 2 : 1);
        this.float(self, `급소율 +${self.types.includes('Dragon') ? 2 : 1}`, COLOR.crit, 18);
        return true;
      case 'clangoroussoul':
        self.loseHp(Math.ceil(self.maxHp / 3));
        for (const stat of ['atk', 'def', 'spa', 'spd', 'spe'] as const) this.changeStage(self, stat, 1, self);
        return true;
      case 'filletaway':
        if (self.hp <= self.maxHp / 2) return fail();
        self.loseHp(Math.ceil(self.maxHp / 2));
        for (const stat of ['atk', 'spa', 'spe'] as const) this.changeStage(self, stat, 2, self);
        return true;
      case 'spicyextract':
        if (subbed) return fail();
        this.changeStage(foe, 'atk', 2, self);
        this.changeStage(foe, 'def', -2, self);
        return true;
      case 'venomdrench':
        if (subbed || !foe.alive) return fail();
        if (foe.ailment !== 'psn' && foe.ailment !== 'tox') return fail();
        for (const stat of ['atk', 'spa', 'spe'] as const) this.changeStage(foe, stat, -1, self);
        return true;
      case 'captivate':
        if (subbed || !foe.alive) return fail();
        if (
          (self.gender !== 'male' && self.gender !== 'female') ||
          (foe.gender !== 'male' && foe.gender !== 'female') ||
          self.gender === foe.gender
        ) {
          return fail();
        }
        this.changeStage(foe, 'spa', -2, self);
        return true;

      default:
        break;
    }
    return this.specialMove2(user, target, move, subbed);
  }

  private specialMove2(user: Pokemon, target: Pokemon, move: MoveDef, subbed: boolean): boolean {
    const special = move.special;
    if (!special) return false;
    const foe = target;
    const self = user;
    const fail = (text = '효과가 없었다', who: Pokemon = self): boolean => {
      this.float(who, text, COLOR.miss, 18);
      return true;
    };
    switch (special) {
      // ---- 지속 효과 ----
      case 'destinybond':
        self.destinyBondTicks = STATS.effectTicks;
        this.float(self, '길동무', COLOR.note, 18);
        return true;
      case 'grudge':
        self.grudgeTicks = STATS.effectTicks;
        this.float(self, '원한', COLOR.note, 18);
        return true;
      case 'magiccoat':
        self.magicCoatTicks = STATS.effectTicks;
        this.float(self, '매직코트', COLOR.note, 18);
        return true;
      case 'snatch':
        self.snatchTicks = STATS.effectTicks;
        this.float(self, '가로채기', COLOR.note, 18);
        return true;
      case 'imprison':
        self.imprisonTicks = STATS.effectTicks;
        this.float(self, '봉인', COLOR.note, 18);
        return true;
      case 'torment':
        if (subbed || !foe.alive) return fail();
        foe.tormentTicks = STATS.effectTicks;
        this.float(foe, '같은 기술을 연달아 쓸 수 없다', COLOR.down, 18);
        return true;
      case 'magnetrise':
        self.magnetRiseTicks = STATS.effectTicks;
        this.float(self, '전자부유', COLOR.note, 18);
        return true;
      case 'telekinesis':
        if (subbed || !foe.alive) return fail();
        foe.telekinesisTicks = STATS.effectTicks;
        this.float(foe, '떠올랐다 (모든 기술이 맞는다)', COLOR.note, 18);
        return true;
      case 'charge':
        self.electricChargeTicks = STATS.effectTicks;
        this.changeStage(self, 'spd', 1, self);
        this.float(self, '충전', COLOR.note, 18);
        return true;
      case 'tarshot':
        if (subbed || !foe.alive) return fail();
        this.changeStage(foe, 'spe', -1, self);
        foe.tarTicks = STATS.effectTicks;
        this.float(foe, '헤롱헤롱', COLOR.down, 18);
        return true;
      case 'electrify':
        if (subbed || !foe.alive) return fail();
        foe.electrifyTicks = STATS.turnTicks;
        this.float(foe, '기술이 전기 타입이 되었다', COLOR.note, 18);
        return true;
      case 'attract':
        if (subbed || !foe.alive) return fail();
        if (
          (self.gender !== 'male' && self.gender !== 'female') ||
          (foe.gender !== 'male' && foe.gender !== 'female') ||
          self.gender === foe.gender
        ) {
          return fail();
        }
        foe.attractTicks = STATS.infatuationTicks;
        this.float(foe, '헤롱헤롱', COLOR.down, 18);
        return true;
      case 'wish':
        self.wishTicks = STATS.turnTicks;
        self.wishHeal = 0.5;
        this.float(self, '소원을 빌었다', COLOR.note, 18);
        return true;
      case 'mist':
        FIELD.sides[self.side].mist = STATS.screenTicks;
        this.notice(`${SIDE_KO[self.side]} 쪽에 흰안개`, COLOR.note);
        return true;
      case 'auroraveil':
        if (CLIMATE.weather !== 'snow') return fail();
        FIELD.sides[self.side].reflect = STATS.screenTicks;
        FIELD.sides[self.side].lightscreen = STATS.screenTicks;
        this.notice(`${SIDE_KO[self.side]} 쪽에 오로라베일`, COLOR.note);
        return true;

      // ---- 필드 ----
      case 'watersport':
        FIELD.watersport = STATS.effectTicks;
        this.notice('물놀이: 불꽃 기술이 약해졌다', COLOR.note);
        return true;
      case 'mudsport':
        FIELD.mudsport = STATS.effectTicks;
        this.notice('흙놀이: 전기 기술이 약해졌다', COLOR.note);
        return true;
      case 'gravity':
        FIELD.gravity = STATS.effectTicks;
        this.notice('중력: 땅에 끌려 내려왔다', COLOR.note);
        return true;
      case 'wonderroom':
        FIELD.wonderRoom = STATS.effectTicks;
        this.notice('원더룸: 방어와 특수방어가 뒤바뀐다', COLOR.note);
        return true;
      case 'flowershield':
        for (const fighter of this.fighters) {
          if (fighter.alive && fighter.types.includes('Grass')) this.changeStage(fighter, 'def', 1, self);
        }
        return true;
      case 'rototiller':
        for (const fighter of this.fighters) {
          if (fighter.grounded && fighter.types.includes('Grass')) {
            this.changeStage(fighter, 'atk', 1, self);
            this.changeStage(fighter, 'spa', 1, self);
          }
        }
        return true;
      default:
        break;
    }
    return this.specialMove3(user, target, move, subbed);
  }

  private specialMove3(user: Pokemon, target: Pokemon, move: MoveDef, subbed: boolean): boolean {
    const special = move.special;
    if (!special) return false;
    const foe = target;
    const self = user;
    const fail = (text = '효과가 없었다', who: Pokemon = self): boolean => {
      this.float(who, text, COLOR.miss, 18);
      return true;
    };
    switch (special) {
      // ---- 타입 ----
      case 'magicpowder':
        if (subbed || !foe.alive) return fail();
        foe.setTypes(['Psychic']);
        this.float(foe, '초능력 타입이 되었다', COLOR.note, 18);
        return true;
      case 'soak':
        if (subbed || !foe.alive) return fail();
        foe.setTypes(['Water']);
        this.float(foe, '물 타입이 되었다', COLOR.note, 18);
        return true;
      case 'reflecttype':
        self.setTypes(foe.types);
        this.float(self, '상대와 같은 타입이 되었다', COLOR.note, 18);
        return true;
      case 'camouflage': {
        const map: Record<string, string> = { electric: 'Electric', grassy: 'Grass', psychic: 'Psychic', misty: 'Fairy' };
        self.setTypes([CLIMATE.terrain ? map[CLIMATE.terrain] : 'Normal']);
        return true;
      }
      case 'forestscurse':
        if (subbed || !foe.alive) return fail();
        if (!foe.addType('Grass')) return fail();
        this.float(foe, '풀 타입이 더해졌다', COLOR.note, 18);
        return true;
      case 'trickortreat':
        if (subbed || !foe.alive) return fail();
        if (!foe.addType('Ghost')) return fail();
        this.float(foe, '고스트 타입이 더해졌다', COLOR.note, 18);
        return true;
      case 'conversion':
        self.setTypes([self.moves[0]?.type ?? 'Normal']);
        this.float(self, `${DATA.types[self.types[0]]?.ko ?? self.types[0]} 타입이 되었다`, COLOR.note, 18);
        return true;
      case 'conversion2': {
        const lastType = foe.lastUsedMove?.type;
        if (!lastType) return fail();
        const resist = DATA.typeOrder.find((type) => typeMultiplier(type, [lastType]) < 1);
        if (!resist) return fail();
        self.setTypes([resist]);
        return true;
      }

      // ---- 회복·상태 ----
      case 'healpulse':
        if (!foe.alive) return fail();
        this.heal(foe, foe.maxHp * 0.5);
        this.float(foe, '치유파동', COLOR.heal, 18);
        return true;
      case 'floralhealing':
        if (!foe.alive) return fail();
        this.heal(foe, foe.maxHp * (CLIMATE.terrain === 'grassy' ? 2 / 3 : 0.5));
        this.float(foe, '플라워힐', COLOR.heal, 18);
        return true;
      case 'junglehealing':
      case 'lunarblessing':
        self.heal(self.maxHp / 4);
        self.cureAilment();
        this.float(self, '회복', COLOR.heal, 18);
        return true;
      case 'purify':
        if (subbed || !foe.alive || foe.ailment === null) return fail();
        foe.cureAilment();
        self.heal(self.maxHp / 2);
        this.float(foe, '상태이상이 나았다', COLOR.heal, 18);
        return true;
      case 'psychoshift':
        if (subbed || !foe.alive || self.ailment === null) return fail();
        if (!foe.applyAilment(self.ailment, self)) return fail();
        self.cureAilment();
        this.float(foe, '헤롱헤롱', COLOR.down, 18);
        return true;
      case 'swallow': {
        if (self.stockpile === 0) return fail();
        const part = [0, 1 / 4, 1 / 2, 1][Math.min(3, self.stockpile)];
        self.heal(self.maxHp * part);
        self.stockpile = 0;
        this.float(self, '꿀꺽', COLOR.heal, 18);
        return true;
      }
      case 'disable': {
        if (subbed || !foe.alive || !foe.lastUsedMove) return fail();
        foe.disabledMove = foe.lastUsedMove;
        foe.disabledTicks = STATS.effectTicks;
        this.float(foe, `${foe.lastUsedMove.ko} 사용 불가`, COLOR.down, 18);
        return true;
      }
      case 'spite': {
        if (subbed || !foe.alive || !foe.lastUsedMove) return fail();
        const index = foe.moves.indexOf(foe.lastUsedMove);
        if (index < 0) return fail();
        foe.pp[index] = Math.max(0, foe.pp[index] - 4);
        this.float(foe, 'PP 가 줄었다', COLOR.down, 18);
        return true;
      }
      default:
        break;
    }
    return this.specialMove4(user, target, move, subbed);
  }

  private specialMove4(user: Pokemon, target: Pokemon, move: MoveDef, subbed: boolean): boolean {
    const special = move.special;
    if (!special) return false;
    const foe = target;
    const self = user;
    const fail = (text = '효과가 없었다', who: Pokemon = self): boolean => {
      this.float(who, text, COLOR.miss, 18);
      return true;
    };
    switch (special) {
      // ---- 복사·변신 ----
      case 'transform':
        if (!this.transformInto(self, foe)) return fail();
        return true;
      case 'mimic':
        if (subbed || !foe.alive || !foe.lastUsedMove) return fail();
        return this.copyMoveIntoSlot(self, foe.lastUsedMove);
      case 'sketch':
        if (subbed || !foe.alive || !foe.lastUsedMove) return fail();
        return this.copyMoveIntoSlot(self, foe.lastUsedMove);
      case 'mirrormove': {
        if (!foe.lastUsedMove) return fail();
        const copied = foe.lastUsedMove;
        if (copied.special === 'mirrormove' || copied.special === 'copycat') return fail();
        this.float(self, `${copied.ko}!`, COLOR.note, 18);
        this.resolveStrike(self, copied, 0, true);
        return true;
      }
      case 'copycat': {
        const copied = this.lastMoveUsed;
        if (!copied || copied.special === 'copycat' || copied.special === 'mirrormove') return fail();
        this.float(self, `${copied.ko}!`, COLOR.note, 18);
        this.resolveStrike(self, copied, 0, true);
        return true;
      }
      case 'assist': {
        const options = self.squad.members.flatMap((member) =>
          member.moves.filter(
            (known) =>
              known.id !== STRUGGLE_ID &&
              known.special !== 'assist' &&
              known.special !== 'metronome' &&
              known.special !== 'copycat' &&
              known.special !== 'mirrormove' &&
              known.special !== 'sketch',
          ),
        );
        if (options.length === 0) return fail();
        const chosen = options[Math.floor(Math.random() * options.length)];
        this.float(self, `${chosen.ko}!`, COLOR.note, 18);
        this.resolveStrike(self, chosen, 0, true);
        return true;
      }
      case 'metronome': {
        const options = Object.values(DATA.moves).filter(
          (known) => known.id !== STRUGGLE_ID && known.id !== 'metronome' && known.id !== 'assist',
        );
        const chosen = options[Math.floor(Math.random() * options.length)];
        this.float(self, `${chosen.ko}!`, COLOR.note, 18);
        this.resolveStrike(self, chosen, 0, true);
        return true;
      }
      case 'naturepower': {
        const map: Record<string, string> = {
          electric: 'thunderbolt',
          grassy: 'energyball',
          psychic: 'psychic',
          misty: 'moonblast',
        };
        const chosen = DATA.moves[CLIMATE.terrain ? map[CLIMATE.terrain] : 'triattack'];
        if (!chosen) return fail();
        this.resolveStrike(self, chosen, 0, true);
        return true;
      }
      case 'instruct': {
        if (!foe.lastUsedMove) return fail();
        const copied = foe.lastUsedMove;
        this.float(foe, `${copied.ko}!`, COLOR.note, 18);
        this.resolveStrike(foe, copied, 0, true);
        return true;
      }
      default:
        break;
    }
    return this.specialMove5(user, target, move, subbed);
  }

  private specialMove5(user: Pokemon, target: Pokemon, move: MoveDef, subbed: boolean): boolean {
    const special = move.special;
    if (!special) return false;
    const foe = target;
    const self = user;
    const fail = (text = '효과가 없었다', who: Pokemon = self): boolean => {
      this.float(who, text, COLOR.miss, 18);
      return true;
    };
    switch (special) {
      case 'curse':
        if (self.types.includes('Ghost')) {
          if (subbed || !foe.alive) return fail();
          self.loseHp(Math.ceil(self.maxHp / 2));
          foe.cursedBy = self;
          this.float(foe, '저주에 걸렸다', COLOR.down, 18);
        } else {
          this.changeStage(self, 'atk', 1, self);
          this.changeStage(self, 'def', 1, self);
          this.changeStage(self, 'spe', -1, self);
        }
        return true;
      case 'shedtail': {
        const cost = Math.ceil(self.maxHp / 2);
        if (self.hp <= cost || !this.hasBench(self.side)) return fail();
        self.loseHp(cost);
        this.pendingSub[self.side] = cost;
        this.float(self, '꼬리를 잘랐다', COLOR.note, 18);
        this.switchOut(self);
        return true;
      }
      case 'afteryou':
        if (!foe.alive) return fail();
        foe.hasten();
        this.float(foe, '바로 움직인다', COLOR.note, 18);
        return true;
      case 'quash':
        if (!foe.alive) return fail();
        foe.delay(STATS.turnTicks);
        this.float(foe, '헤롱헤롱', COLOR.down, 18);
        return true;
      case 'followme':
      case 'ragepowder':
      case 'spotlight':
        // 1대1 배틀이라 시선을 끌 대상이 없다. 쓴 사실만 알린다.
        this.float(self, '상대의 시선을 끌었다', COLOR.note, 18);
        return true;
      case 'helpinghand':
      case 'aromaticmist':
      case 'gearup':
      case 'magneticflux':
      case 'coaching':
      case 'allyswitch':
        // 동료가 없는 1대1에서는 실패한다 (원작의 싱글 배틀과 같다).
        return fail('동료가 없었다');
      case 'celebrate':
        this.float(self, '축하한다!', COLOR.note, 18);
        return true;
      case 'wideguard':
      case 'quickguard':
      case 'craftyshield': {
        const kind: 'wide' | 'priority' | 'status' =
          special === 'wideguard' ? 'wide' : special === 'quickguard' ? 'priority' : 'status';
        self.startGuard({ kind }, STATS.guardTicks);
        this.float(self, special === 'wideguard' ? '와이드가드!' : special === 'quickguard' ? '패스트가드!' : '트릭가드!', COLOR.guard, 18);
        return true;
      }
      case 'spitup':
        self.stockpile = 0;
        return true;
      case 'stockpile':
        if (self.stockpile >= 3) return fail('더 쌓을 수 없다');
        self.stockpile++;
        this.changeStage(self, 'def', 1, self);
        this.changeStage(self, 'spd', 1, self);
        this.float(self, `비축 ${self.stockpile}`, COLOR.up, 18);
        return true;
      default:
        return false;
    }
  }

  /** 흉내내기·따라하기: 지금 쓴 기술 칸을 상대의 마지막 기술로 바꾼다. */
  private copyMoveIntoSlot(who: Pokemon, copied: MoveDef): boolean {
    const index = who.lastUsedSlot;
    if (index < 0 || index >= who.moves.length) return false;
    who.moves[index] = copied;
    who.pp[index] = copied.pp;
    who.maxPp[index] = copied.pp;
    this.float(who, `${copied.ko} 를 베꼈다`, COLOR.note, 18);
    return true;
  }

  private applyEffects(user: Pokemon, target: Pokemon, move: MoveDef, announceFailure: boolean): void {
    let changed = false;
    // 설명 대신 기술 ID 로 정한 특수 효과 (능력치 교환·타입 변경·복사·저주 등).
    if (move.special) {
      const subbed =
        !move.selfTarget && target !== user && target.subHp > 0 && !hasCat(move, 'sound') && !effectOf(user).infiltrator;
      changed = this.specialMove(user, target, move, subbed) || changed;
    }

    // 공격기에 딸린 부가효과는 특성에 따라 사라지거나(우격다짐), 막히거나(인분), 확률이 달라진다(하늘의은총).
    const damaging = move.category !== 'Status';
    const mine = effectOf(user);
    const theirs = effectOf(target, user);
    const sheer = damaging && Boolean(mine.sheerForce);
    const shielded = damaging && Boolean(theirs.noSecondaryTaken);
    // 메가솔라: 이 포켓몬이 쓰는 기술의 날씨 판정(성장 2랭크·광합성 회복량 등)은 쾌청으로 친다.
    const weather = mine.sunMoves ? 'sun' : weatherNow();
    const chanceScale = damaging ? (mine.secondaryChance ?? 1) : 1;
    // 대타출동: 대타가 서 있으면 상대에게 거는 효과(랭크·상태이상·도발 등)는 대타가 막는다.
    // 소리 계열 기술은 대타를 뚫는다 (원작과 같다).
    const subbed = target !== user && target.subHp > 0 && !hasCat(move, 'sound') && !mine.infiltrator;

    for (const { target: owner, stat, amount, chance } of move.stages) {
      if (subbed && owner === 'foe') continue;
      const who = owner === 'self' ? user : target;
      if (sheer && (owner === 'foe' || amount > 0)) continue;
      if (shielded && owner === 'foe') {
        markUse(target);
        continue;
      }
      if (!who.alive || Math.random() >= chance * chanceScale) continue;
      // 성장: 쾌청에서는 두 배로 오른다.
      const doubled =
        owner === 'self' && amount > 0 && move.env.boostIn !== undefined && move.env.boostIn === weather;
      const delta = this.changeStage(who, stat, doubled ? amount * 2 : amount, user);
      if (delta === 0) continue;
      changed = true;
      if (!announceFailure) {
        // 공격기의 부가효과로 바뀐 랭크는 따로 이펙트를 보여 준다.
        this.spawn(commonLook(delta > 0 ? 'buff' : 'debuff', delta > 0 ? COLOR.up : COLOR.down), who);
      }
    }

    for (const { ailment, chance } of move.ailments) {
      if (subbed) break;
      if (sheer) continue;
      if (shielded) {
        markUse(target);
        continue;
      }
      if (Math.random() >= chance * chanceScale) continue;
      if (this.tryAilment(target, ailment, user)) changed = true;
    }

    // 클리어스모그: 맞은 상대의 랭크 변화를 전부 되돌린다.
    if (move.clearStages && !subbed && target.alive) {
      let reset = false;
      for (const stat of Object.keys(target.stages) as StageKey[]) {
        if (target.stages[stat] === 0) continue;
        target.resetStage(stat);
        reset = true;
      }
      if (reset) {
        changed = true;
        this.float(target, '랭크 변화가 사라졌다', COLOR.note, 18);
      }
    }

    // 씨뿌리기: 풀 타입에게는 심을 수 없고, 이미 심겨 있으면 다시 심지 못한다.
    if (move.leech && !subbed && target.alive && !target.types.includes('Grass') && !target.seededBy) {
      target.seededBy = user;
      changed = true;
      this.float(target, '씨앗이 심겼다', COLOR.heal, 20);
    }
    // 변화기로 거는 구속 (문어굳히기)
    if (!damaging && !subbed && move.trap && target.alive && target.trap(moveTrapTicks(move), move.trap === 'damage')) {
      changed = true;
      this.float(target, '구속!', COLOR.bind, 20);
    }
    // 지속 회복 (아쿠아링·뿌리박기): 더 센 것이 이미 걸려 있으면 달라질 것이 없다.
    if (move.regen > user.regen) {
      user.regen = move.regen;
      changed = true;
      this.float(user, '지속 회복', COLOR.heal, 20);
    }
    // 바디퍼지: 몸무게가 절반이 된다 (무게 기술의 위력이 달라진다).
    if (move.weightLoss && user.alive) {
      user.weightScale = Math.max(0.01, user.weightScale * 0.5);
      changed = true;
      this.float(user, `가벼워졌다 (${Math.round(user.weightKg * 10) / 10}kg)`, COLOR.up, 17);
    }

    // ---- 이번에 구현한 변화기 ----
    if (!damaging) {
      // 잠자기: HP 를 가득 채우고 2턴 잔다. 이미 HP 가 가득이고 상태이상도 없으면 실패한다.
      if (move.rest && user.alive) {
        if (user.hp < user.maxHp || user.ailment !== null) {
          user.rest(STATS.restTicks);
          this.float(user, '잠들었다', AILMENT_INFO.slp.color, 20);
          this.spawn(commonLook('heal', COLOR.heal), user);
          changed = true;
        }
      }
      // 대타출동: HP 1/4 을 깎아 대신 맞아 줄 대타를 세운다.
      if (move.substitute && user.alive) {
        const cost = Math.max(1, Math.floor(user.maxHp * STATS.substituteCost));
        if (user.subHp === 0 && user.hp > cost) {
          user.loseHp(cost);
          user.subHp = cost;
          this.float(user, `대타출동 ${cost}`, COLOR.note, 20);
          changed = true;
        }
      }
      // 도발: 상대가 한동안 변화기를 쓰지 못한다.
      if (move.taunt && target.alive && !subbed && target.tauntTicks <= 0) {
        target.tauntTicks = STATS.tauntTicks;
        this.float(target, '도발', COLOR.down, 20);
        changed = true;
      }
      // 앙코르: 상대가 마지막에 쓴 기술을 한동안 되풀이한다.
      if (move.encore && target.alive && !subbed && target.encoreTicks <= 0) {
        const last = target.lastUsedMove;
        const index = last ? target.moves.indexOf(last) : -1;
        if (last && index >= 0 && target.pp[index] > 0) {
          target.encoreMove = last;
          target.encoreTicks = STATS.encoreTicks;
          // 앙코르에 걸린 기술은 이미 돌고 있던 쿨타임도 스카프처럼 줄여 바로 쓸 수 있게 한다.
          target.moveCooldowns[index] = Math.max(
            0,
            Math.round(target.moveCooldowns[index] * STATS.lockCooldownScale),
          );
          this.float(target, `앙코르: ${last.ko}`, COLOR.down, 20);
          changed = true;
        }
      }
      // 장막·순풍·신비의부적: 이 쪽에 건다 (이미 걸려 있으면 시간을 새로 채운다).
      if (move.sideField) {
        const key = move.sideField;
        FIELD.sides[user.side][key] = key === 'tailwind' ? STATS.tailwindTicks : STATS.screenTicks;
        this.notice(`${SIDE_KO[user.side]} 쪽에 ${SIDE_FIELD_KO[key]}`, COLOR.note);
        changed = true;
      }
      // 트릭룸: 이미 켜져 있으면 실패한다 (끄는 기술이 아니다).
      if (move.trickRoom && FIELD.trickRoom <= 0) {
        FIELD.trickRoom = STATS.trickRoomTicks;
        this.notice('트릭룸: 느린 쪽이 먼저 움직인다', COLOR.note);
        changed = true;
      }
      // 흑안개: 양쪽의 랭크 변화를 전부 되돌린다.
      if (move.haze) {
        let reset = false;
        for (const fighter of this.fighters) {
          for (const stat of Object.keys(fighter.stages) as StageKey[]) {
            if (fighter.stages[stat] === 0) continue;
            fighter.resetStage(stat);
            reset = true;
          }
        }
        if (reset) {
          this.notice('흑안개: 모든 랭크 변화가 사라졌다', COLOR.note);
          this.spawn(commonLook('debuff', COLOR.miss), user);
          changed = true;
        }
      }
      // 리프레시·브레이브차지: 자신의 상태이상을 고친다. (맹독은 독으로 친다.)
      if (move.cureStatus && user.ailment) {
        const cures =
          move.cureStatus === 'all' ||
          move.cureStatus.includes(user.ailment) ||
          (user.ailment === 'tox' && move.cureStatus.includes('psn'));
        if (cures) {
          user.cureAilment();
          this.float(user, '상태이상이 나았다', COLOR.heal, 18);
          changed = true;
        }
      }
      // 자기암시: 상대의 랭크 변화를 그대로 복사한다.
      if (move.copyStages && target.alive && !subbed) {
        let copied = false;
        for (const stat of Object.keys(target.stages) as StageKey[]) {
          if (target.stages[stat] === 0) continue;
          user.stages[stat] = target.stages[stat];
          user.stageTimers[stat] = target.stageTimers[stat];
          copied = true;
        }
        if (copied) {
          this.float(user, '능력치를 복사했다', COLOR.up, 18);
          this.spawn(commonLook('buff', COLOR.up), user);
          changed = true;
        }
      }
      // 뒤집어엎기: 상대의 랭크 변화를 뒤집는다 (+2 는 -2 가 된다).
      if (move.invertStages && target.alive && !subbed) {
        let inverted = false;
        for (const stat of Object.keys(target.stages) as StageKey[]) {
          if (target.stages[stat] === 0) continue;
          const before = target.stages[stat];
          target.stages[stat] = -before;
          target.stageTimers[stat] = STATS.stageTicks;
          inverted = true;
        }
        if (inverted) {
          this.float(target, '능력치가 뒤집혔다', COLOR.down, 18);
          this.spawn(commonLook('debuff', COLOR.down), target);
          changed = true;
        }
      }
      // 아픔나누기: 둘의 남은 HP 를 평균으로 맞춘다.
      if (move.painSplit && target.alive && user.alive && !subbed) {
        const half = Math.floor((user.hp + target.hp) / 2);
        const gain = Math.min(user.maxHp, half) - user.hp;
        const loss = Math.min(target.maxHp, half) - target.hp;
        if (gain > 0) this.heal(user, gain);
        else if (gain < 0) {
          user.loseHp(-gain);
          this.damageFx(user, -gain);
        }
        if (loss > 0) this.heal(target, loss);
        else if (loss < 0) {
          target.loseHp(-loss);
          this.damageFx(target, -loss);
        }
        if (gain !== 0 || loss !== 0) changed = true;
      }
    }

    // 도구를 다루는 변화기
    const what = move.item;
    if (what.magicRoom) {
      // 이미 걸려 있으면 푼다.
      this.magicRoom = this.magicRoom > 0 ? 0 : STATS.magicRoomTicks;
      this.notice(this.magicRoom > 0 ? '매직룸: 모든 도구의 효과가 사라졌다' : '매직룸이 사라졌다', COLOR.note);
      changed = true;
    }
    if (what.recycle && !user.item && user.usedItem) {
      user.item = user.usedItem;
      user.usedItem = null;
      this.float(user, `${DATA.items[user.item]?.ko ?? user.item} 되살림`, COLOR.item, 17);
      changed = true;
    }
    if (what.stuffCheeks && user.item && this.eatBerry(user)) {
      this.changeStage(user, 'def', 2, user);
      changed = true;
    }
    if (what.teatime) {
      for (const fighter of this.fighters) if (fighter.item && this.eatBerry(fighter)) changed = true;
    }
    if (!damaging && target.alive && !subbed) {
      if (what.swaps && (user.item || target.item) && !this.stuck(target) && !this.stuck(user)) {
        [user.item, target.item] = [target.item, user.item];
        for (const who of [user, target]) {
          who.itemShown = true;
          who.itemState = {};
          if (!who.item) effectOf(who).onItemLost?.(who, this);
        }
        this.float(target, '도구를 맞바꿨다', COLOR.item, 18);
        changed = true;
      }
      if (what.embargo) {
        target.embargoTicks = STATS.magicRoomTicks;
        this.float(target, '도구를 쓸 수 없다', COLOR.down, 18);
        changed = true;
      }
      if (what.removes && this.dropItem(target)) changed = true;
    }
    // 변화기로 필드를 없앤다 (안개제거)
    if (!damaging && move.env.endsTerrain && this.clearTerrain()) changed = true;
    // 교체·팀과 얽힌 변화기 (설치기, 울부짖기, 검은눈빛, 순간이동, 치유소원 등)
    // (대타가 서 있으면 그 상대에게 거는 효과는 통하지 않는다.)
    if (!damaging && this.switchEffects(user, target, move, subbed)) changed = true;

    if (move.heal > 0) {
      // 광합성 등은 날씨에 따라 회복량이 달라지고, 모래모으기는 모래바람에서 더 회복한다.
      let part = move.heal;
      if (move.env.weatherHeal) part = weather === 'sun' ? 2 / 3 : weather ? 1 / 4 : 1 / 2;
      if (move.env.healIn !== undefined && move.env.healIn === weather) part = 2 / 3;
      const healed = user.heal(user.maxHp * part * STATS.healScale);
      if (healed > 0) {
        changed = true;
        this.float(user, `+${healed}`, COLOR.heal, 22);
        this.spawn(commonLook('heal', COLOR.heal), user);
      }
    }

    // 새로 구현한 기술별 효과 (2026-10-18). 확률 효과는 우격다짐·인분·하늘의은총을 그대로 따른다.
    if (damaging) {
      const secondaryChance = (chance: number): boolean =>
        !sheer && !shielded && Math.random() < chance * chanceScale;
      // G의힘: 100% 방어 -1. 불도저: 100% 스피드 -1.
      if (move.id === 'gravapple' && target.alive && !subbed) {
        this.changeStage(target, 'def', -1, user);
        changed = true;
      }
      if (move.id === 'bulldoze' && target.alive && !subbed) {
        this.changeStage(target, 'spe', -1, user);
        changed = true;
      }
      // 3연화살: 50% 방어 -1, 30% 풀죽음.
      if (move.id === 'triplearrows' && target.alive && !subbed) {
        if (secondaryChance(0.5)) {
          this.changeStage(target, 'def', -1, user);
          changed = true;
        }
        if (secondaryChance(0.3) && target.flinch()) {
          this.statusFx(target, 'flinch', '풀죽음!', COLOR.flinch);
        }
      }
      // 트라이어택: 20% 확률로 마비·화상·얼음 중 하나. 페이탈클로: 50% 확률로 잠·독·마비 중 하나.
      if (move.id === 'triattack' && target.alive && !subbed && secondaryChance(0.2)) {
        const ailment = (['par', 'brn', 'frz'] as const)[Math.floor(Math.random() * 3)];
        if (this.tryAilment(target, ailment, user)) changed = true;
      }
      if (move.id === 'direclaw' && target.alive && !subbed && secondaryChance(0.5)) {
        const ailment = (['slp', 'psn', 'par'] as const)[Math.floor(Math.random() * 3)];
        if (this.tryAilment(target, ailment, user)) changed = true;
      }
      // ---- 2026-11-02 ----
      // 매혹의보이스·질투의불꽃: 이번 턴에 랭크가 오른 상대를 혼란/화상 상태로 만든다.
      if (move.id === 'alluringvoice' && target.alive && !subbed && target.statRaisedTicks > 0 && secondaryChance(1)) {
        if (this.tryAilment(target, 'confusion', user)) changed = true;
      }
      if (move.id === 'burningjealousy' && target.alive && !subbed && target.statRaisedTicks > 0 && secondaryChance(1)) {
        if (this.tryAilment(target, 'brn', user)) changed = true;
      }
      // 비밀의힘: 30% 확률로 필드에 따라 마비(없음·일렉트릭) · 잠듦(그래스) · 특공 -1(미스트) · 스피드 -1(사이코)
      if (move.id === 'secretpower' && target.alive && !subbed && secondaryChance(0.3)) {
        const terrain = terrainNow();
        if (terrain === 'misty' || terrain === 'psychic') {
          if (this.changeStage(target, terrain === 'misty' ? 'spa' : 'spe', -1, user) !== 0) changed = true;
        } else if (this.tryAilment(target, terrain === 'grassy' ? 'slp' : 'par', user)) {
          changed = true;
        }
      }
      // 시럽봄: 3턴 동안 턴마다 스피드가 1 내려간다.
      if (move.id === 'syrupbomb' && target.alive && !subbed && target.syrupLeft <= 0) {
        target.syrupLeft = 3;
        this.float(target, '시럽 범벅', COLOR.down, 18);
        changed = true;
      }
      // 플라스마피스트: 이번 턴에 나오는 노말 기술이 전기 타입이 된다.
      if (move.id === 'plasmafists') {
        FIELD.ionDeluge = STATS.turnTicks;
        this.notice('전기 입자가 쏟아졌다', COLOR.note);
      }
      // 불사르기·전광쌍격: 쓴 뒤 자신의 불꽃/전기 타입이 없어진다.
      if ((move.id === 'burnup' || move.id === 'doubleshock') && user.alive) {
        const lost = move.id === 'burnup' ? 'Fire' : 'Electric';
        if (user.types.includes(lost)) {
          const rest = user.types.filter((type) => type !== lost);
          // 타입이 하나도 남지 않으면 상성이 없는 상태가 된다.
          user.types = rest;
          this.float(user, move.id === 'burnup' ? '불꽃이 다 탔다' : '전기가 다 떨어졌다', COLOR.down, 18);
        }
      }
      // 대검돌격과 분노의 지속 상태는 명중 판정과 무관하게 기술을 쓰는 순간 시작된다
      // (resolveStrike 의 index 0 에서 건다).
    }

    if (announceFailure && !changed) {
      this.float(move.selfTarget ? user : target, '효과가 없었다', COLOR.miss, 20);
    }
  }

  /**
   * 상태이상을 걸고 화면에 알린다.
   * @param source 건 쪽. 특성 면역을 뚫는지(틀깨기·부식)와 싱크로의 대상을 정한다.
   */
  tryAilment(target: Pokemon, ailment: Ailment, source: Pokemon | null): boolean {
    if (!target.applyAilment(ailment, source)) return false;
    const info = AILMENT_INFO[ailment];
    this.statusFx(target, FX_STATUS[ailment], info.ko, info.color, 22);
    this.spawn(commonLook(ailment, info.color), target);
    // 싱크로: 건 상대도 같은 상태가 된다. (되돌린 것이 다시 돌아오지 않게 source 는 비운다.)
    if (
      source !== null &&
      source !== target &&
      SYNCHRONIZED.includes(ailment) &&
      effectOf(target).synchronize &&
      this.tryAilment(source, ailment, null)
    ) {
      this.announce(target);
    }
    // 독조종: 자신이 독·맹독에 걸리게 한 상대는 혼란에도 빠진다 (2026-11-02)
    if (
      source !== null &&
      source !== target &&
      (ailment === 'psn' || ailment === 'tox') &&
      effectOf(source).poisonPuppeteer &&
      this.tryAilment(target, 'confusion', source)
    ) {
      this.announce(source);
    }
    return true;
  }

  /** 두 포켓몬이 겹치지 않게 서로 밀어낸다. */
  private separate(a: Pokemon, b: Pokemon): void {
    if (!a.alive || !b.alive) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const overlap = BODY_RADIUS * 2 - dist;
    if (overlap <= 0) return;
    const nx = dist > 0 ? dx / dist : 1;
    const ny = dist > 0 ? dy / dist : 0;
    a.x -= (nx * overlap) / 2;
    a.y -= (ny * overlap) / 2;
    b.x += (nx * overlap) / 2;
    b.y += (ny * overlap) / 2;
  }
}

