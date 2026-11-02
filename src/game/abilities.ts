// 특성 효과. 효과는 데이터(자료/data/abilities.json)에 없어서 특성마다 여기에 적는다.
// 지금 게임으로 표현되는 것만 구현했고, 나머지는 UNIMPLEMENTED 에 이유와 함께 적어 둔다.
//
// 원작 개념을 옮긴 방식:
// - 등장했을 때 → 필드에 나올 때마다: 배틀이 시작될 때, 교체해 들어올 때 (onStart)
// - 매 턴 → STATS.turnTicks 마다 (onTurn)
// - 우선도 +1 → 그 기술의 발동 시간이 절반 (windup)
// - 접촉 → move.contact === 'contact'
import {
  SAND_IMMUNE_TYPES,
  TERRAIN_INFO,
  WEATHER_INFO,
  terrainNow,
  weatherNow,
  type Terrain,
  type Weather,
} from './climate';
import { DATA, STRUGGLE_ID, typeMultiplier } from './data';
import { FIELD } from './field';
import { ITEMS, PLATE_TYPES } from './items';
import { hasCat, type Ailment, type Hazard, type MoveDef, type StageKey } from './moveParser';
import type { BattleStat, MajorAilment, Pokemon } from './pokemon';
import { STATS } from './stats';

/** 공격기 한 번에 대한 정보 */
export interface HitCtx {
  user: Pokemon;
  target: Pokemon;
  move: MoveDef;
  /** 이 기술의 몇 번째 타격인지 (0 부터). 연속 공격과 부자유친에서 1 이상이 된다 */
  index: number;
  /** 특성으로 바뀐 뒤의 기술 타입 */
  type: string;
  physical: boolean;
  /** 상대에게 닿는 기술인지 (원격 특성이면 false) */
  contact: boolean;
  /** 타입 상성 배율 */
  eff: number;
}

/** 실제로 맞은 뒤의 정보 */
export interface TakenHit extends HitCtx {
  damage: number;
  /** 급소에 맞았는지 */
  crit: boolean;
  /** 맞기 전 target 의 HP */
  hpBefore: number;
}

/** 특성이 배틀에 영향을 줄 때 쓰는 창구. Game 이 구현한다. */
export interface Battle {
  /** 특성이 발동했음을 화면에 알린다. */
  announce(who: Pokemon, text?: string): void;
  /** 랭크를 바꾼다 (특성의 가로채기 포함). 실제로 바뀐 양을 돌려준다. source 는 바꾼 쪽. */
  changeStage(who: Pokemon, stat: StageKey, amount: number, source: Pokemon | null): number;
  tryAilment(target: Pokemon, ailment: Ailment, source: Pokemon | null): boolean;
  /** 기술로 직접 때린 것이 아닌 피해 (매직가드는 받지 않는다) */
  hurt(who: Pokemon, amount: number): void;
  heal(who: Pokemon, amount: number): void;
  setAbility(who: Pokemon, id: string): void;
  /**
   * 폼 체인지 (2026-10-28): who 의 모습을 id 의 모습(null = 원래 모습)으로 갈아 끼우고 머리 위에 알린다.
   * 그 모습의 그림이 없거나(미리 불러 두지 않음) 이미 그 모습이면 false.
   */
  setForm(who: Pokemon, id: string | null, text?: string): boolean;
  /** 날씨를 바꾼다. 이미 그 날씨면 아무 일도 없고 false 를 돌려준다. */
  setWeather(weather: Weather, by: Pokemon): boolean;
  /** 필드를 깐다. 이미 그 필드면 아무 일도 없고 false 를 돌려준다. */
  setTerrain(terrain: Terrain, by: Pokemon): boolean;
  /** 지닌 도구가 발동했음을 화면에 알린다. consume 이면 써서 없앤다. */
  useItem(who: Pokemon, consume?: boolean): void;
  /** 나무열매를 먹는다 (스스로 먹을 조건과 상관없이). id 가 없으면 지닌 것을 먹는다. 먹었으면 true */
  eatBerry(who: Pokemon, id?: string): boolean;
  /** from 의 도구를 to 가 가져간다 (to 가 빈손일 때만). 가져갔으면 true */
  stealItem(to: Pokemon, from: Pokemon): boolean;
  /** who 가 기술·도구·특성으로 교체해 나간다 (교체 쿨타임·봉쇄와 상관없이). 벤치가 없으면 false */
  switchOut(who: Pokemon): boolean;
  /** target 을 벤치의 다른 포켓몬으로 강제로 바꾼다. 벤치가 없거나 버티면(흡반·뿌리박기) false */
  forceSwitch(target: Pokemon): boolean;
  /** 괴짜: 등장하자마자 상대에게 변신한다. 성공하면 true */
  imposter(self: Pokemon, foe: Pokemon): boolean;
  /** 이 쪽(side)에 설치기를 깐다. 이미 다 깔려 있으면 false (독치장) */
  addHazard(side: 0 | 1, kind: Hazard): boolean;
}

/** 특성(과 도구)의 효과. 선택 화면에 보여 주는 설명은 abilityText.ts 에 따로 적는다 */
export interface AbilityEffect {
  // ---- 특성끼리의 관계 ----
  /** 자신의 기술이 상대의 특성을 무시한다 (틀깨기) */
  moldBreaker?: boolean;
  /** 필드에 있는 동안 다른 포켓몬의 특성이 전부 꺼진다 (화학변화가스) */
  neutralize?: boolean;
  /** 배틀이 시작될 때 상대의 특성을 베낀다 (트레이스) */
  trace?: boolean;

  // ---- 능력치 ----
  stat?: (self: Pokemon, key: BattleStat) => number;
  /** 화상으로 물리 피해가 절반이 되지 않는다 */
  ignoreBurnDrop?: boolean;
  /** 마비로 스피드가 절반이 되지 않는다 */
  ignoreParSpeed?: boolean;
  /** 피해를 주고받을 때 상대의 랭크 변화를 무시한다 (천진) */
  ignoreStages?: boolean;
  /** 이 특성이 없는 상대의 방어 쪽 능력치에 곱한다 (재앙의구슬·재앙의검) */
  foeDefense?: (physical: boolean) => number;
  /** 이 특성이 없는 상대가 나를 때릴 때 그 공격 쪽 능력치에 곱한다 (재앙의목간·재앙의그릇) */
  foeAttack?: (physical: boolean) => number;

  // ---- 공격할 때 ----
  /** 기술의 타입을 바꾼다. 안 바꾸면 null */
  moveType?: (move: MoveDef) => string | null;
  /** 위력 배율 */
  power?: (hit: HitCtx) => number;
  /** 자속 보정 (기본 1.5) */
  stab?: number;
  /** 노말·격투 기술이 고스트 타입에게도 맞는다 */
  hitsGhost?: boolean;
  /** 자신의 기술은 접촉으로 치지 않는다 (원격은 모든 기술, 펀치글러브는 펀치 계열만) */
  noContact?: boolean | ((move: MoveDef) => boolean);
  /** 상대가 춤 계열 기술을 쓰면 곧바로 같은 기술을 따라 쓴다 (무희) */
  dancer?: boolean;
  /** 이 타입의 기술은 누가 쓰든 1.33배 (오라) */
  aura?: string;
  /** 오라의 효과를 0.75배로 뒤집는다 */
  auraBreak?: boolean;
  /** 공격기를 맞힌 뒤 */
  onDealt?: (hit: TakenHit, battle: Battle) => void;
  /** 부가효과가 있는 기술의 위력이 1.3배가 되는 대신 부가효과가 사라진다 */
  sheerForce?: boolean;
  /** 자신의 기술의 부가효과 확률에 곱한다 */
  secondaryChance?: number;
  /** 연속 공격이 항상 최대 횟수로 나간다 */
  maxHits?: boolean;
  /** 한 번만 때리는 공격기를 두 번 때린다. 두 번째 타격은 위력이 1/4 이다 (부자유친) */
  parentalBond?: boolean;
  /** 독·강철 타입에게도 독을 걸 수 있다 */
  ignoreTypeImmunity?: boolean;
  /** 반동 피해를 받지 않는다 */
  noRecoil?: boolean;
  /** 자신의 기술의 급소율 단계에 더한다 (대운) */
  critStage?: number;
  /** 급소 피해에 한 번 더 곱한다 (스나이퍼) */
  critDamage?: number;
  /** 이 상대에게는 반드시 급소에 맞는다 (무도한행동) */
  alwaysCrit?: (self: Pokemon, target: Pokemon) => boolean;
  /** 풀죽음이 없는 공격기에 이 확률의 풀죽음이 붙는다 (악취) */
  flinchChance?: number;
  /** 접촉하는 기술이 상대의 방어를 무시하고 맞는다 (보이지않는주먹·관통드릴) */
  bypassGuard?: boolean;
  /** 방어를 뚫고 들어간 그 한 방의 위력이 1/4 이 된다 (관통드릴) */
  piercingDrill?: boolean;
  /** 상대의 리플렉터·빛의장막·대타출동을 무시한다 (틈새포착) */
  infiltrator?: boolean;
  /** 변화기를 쓸 때 상대의 특성을 무시한다 (균사의힘) */
  myceliumMight?: boolean;
  /** 자신의 기술로 상대를 독·맹독에 걸리게 하면 혼란도 건다 (독조종) */
  poisonPuppeteer?: boolean;

  // ---- 공격받을 때 ----
  /** 받는 피해 배율 */
  damage?: (hit: HitCtx) => number;
  /** 이 기술이 통하지 않는다 */
  immune?: (hit: HitCtx) => boolean;
  /** 무효로 한 뒤 (바람타기처럼 무효로 하면서 효과를 얻는 특성이 쓴다) */
  onImmune?: (hit: HitCtx, battle: Battle) => void;
  /** 이 타입의 기술을 무효로 하고 대신 효과를 얻는다 */
  absorb?: {
    type: string;
    /** 최대 HP 대비 회복 */
    heal?: number;
    stage?: [StageKey, number];
    /** 이후 자신의 같은 타입 기술이 1.5배 (타오르는불꽃) */
    boost?: boolean;
  };
  /** 한 방에 쓰러질 피해를 받아도 HP 1 로 버틴다 */
  endure?: (hit: HitCtx) => boolean;
  /** 이 한 방을 통째로 막는다. 막았으면 true */
  blockHit?: (hit: HitCtx, battle: Battle) => boolean;
  /** 공격기에 맞은 뒤 (쓰러졌을 때도 불린다) */
  onHit?: (hit: TakenHit, battle: Battle) => void;
  /** 상대가 거는 변화기: immune = 통하지 않음, bounce = 쓴 쪽에게 되돌림 */
  blockStatus?: 'immune' | 'bounce';
  /** 상대 공격기의 부가효과를 받지 않는다 */
  noSecondaryTaken?: boolean;
  /** 기술로 직접 맞은 것 외의 피해를 받지 않는다 */
  noIndirect?: boolean;
  /** 상대의 기술이 PP 를 하나 더 쓴다 */
  pressure?: boolean;
  /** HP 를 빨아들인 상대가 회복하는 대신 그만큼 피해를 입는다 */
  liquidOoze?: boolean;
  /** 가루·포자 계열 기술과 포자(효과프레스)의 효과를 받지 않는다 (방진·안전고글) */
  powderImmune?: boolean;
  /** 급소에 맞지 않는다 */
  noCrit?: boolean;
  /** 급소에 맞은 뒤 */
  onCrit?: (hit: TakenHit, battle: Battle) => void;
  /** 풀죽지 않는다 */
  noFlinch?: boolean;
  /** 풀죽은 뒤 */
  onFlinch?: (self: Pokemon, battle: Battle) => void;

  // ---- 명중 ----
  /** 자신이 쓰는 기술과 자신을 노리는 기술이 반드시 맞는다 */
  alwaysHit?: boolean;
  /** 상대의 회피 랭크를 무시한다 */
  ignoreEvasion?: boolean;
  /** 자신이 쓰는 기술의 명중률 배율 */
  accuracy?: (self: Pokemon, move: MoveDef) => number;
  /** 자신을 노리는 기술의 명중률 배율 */
  evasion?: (self: Pokemon, move: MoveDef) => number;

  // ---- 랭크 ----
  /** 랭크가 바뀌려 할 때 그 양을 바꾼다 (0 이면 막음). source 는 바꾸려는 쪽 */
  stage?: (self: Pokemon, stat: StageKey, amount: number, source: Pokemon | null) => number;
  /** 상대가 내리려 한 랭크를 상대에게 되돌린다 */
  reflectDrop?: boolean;
  /** 상대 때문에 랭크가 내려갔을 때 */
  onDrop?: (self: Pokemon, battle: Battle) => void;
  /** 위협이 통하지 않는다 */
  intimidateImmune?: boolean;
  /** 위협을 받으면 공격이 내려가는 대신 오른다 (파수견) */
  intimidateBoost?: boolean;

  // ---- 상태이상 ----
  /** 걸리지 않는 상태이상. source 는 걸려는 쪽 (없으면 null) */
  ailmentImmune?: (self: Pokemon, ailment: Ailment, source: Pokemon | null) => boolean;
  /** 화상·독·마비에 걸리면 건 상대도 같은 상태가 된다 */
  synchronize?: boolean;
  /** 잠드는 시간 배율 */
  sleepScale?: number;
  /** 화상·독의 지속 피해 배율. 0 이면 받지 않고, 음수면 그만큼 회복한다 */
  dot?: (ailment: MajorAilment) => number;

  // ---- 시간 ----
  /** 등장했을 때. 양쪽이 함께 나오면 스피드가 빠른 쪽이 먼저 발동한다 (느린 쪽이 날씨·필드를 가져간다) */
  onStart?: (self: Pokemon, foe: Pokemon, battle: Battle) => void;
  onTurn?: (self: Pokemon, foe: Pokemon, battle: Battle) => void;
  /** 발동 시간 배율 */
  windup?: (self: Pokemon, move: MoveDef) => number;
  /** 이 확률로 발동 시간이 절반이 된다 */
  quickDraw?: number;
  /** 기술을 쓴 뒤의 공통 쿨타임 배율 */
  cooldownScale?: number;

  // ---- 그 밖 ----
  /** 기술을 쓸 때 자신의 타입이 그 기술의 타입으로 바뀐다 (한 판에 한 번) */
  typeToMove?: boolean;
  /** 처음 쓴 기술만 계속 쓴다 */
  lockMove?: boolean;
  /** 필드에 있는 동안 자폭 기술과 유폭이 불발한다 */
  noExplosion?: boolean;

  // ---- 날씨 · 필드 ----
  /** 필드에 있는 동안 날씨의 효과가 전부 꺼진다 (에어록·날씨부정) */
  airLock?: boolean;
  /** 떠 있어서 땅에 닿지 않는다. 필드의 효과를 받지 않는다 (부유) */
  airborne?: boolean;
  /** 모래바람의 피해를 받지 않는다 */
  weatherProof?: boolean;
  /** 날씨나 필드가 바뀌었을 때 (배틀이 시작될 때도 한 번 불린다) */
  onClimate?: (self: Pokemon, battle: Battle) => void;
  /** 자신이 부른 이 날씨가 더 오래 간다 (뜨거운바위 등) */
  extendWeather?: Weather;
  /** 자신이 깐 필드가 더 오래 간다 (그라운드코트) */
  extendTerrain?: boolean;
  /** 비행 타입이나 부유여도 땅에 닿아 있는 것으로 친다 (검은철구) */
  grounded?: boolean;
  /** 쾌청·비로 달라진 불꽃·물 기술을 보통 위력으로 받는다 (만능우산) */
  ignoreSunRain?: boolean;
  /** 자신이 쓰는 기술은 실제 날씨와 상관없이 쾌청일 때처럼 쓴다 (메가솔라) */
  sunMoves?: boolean;

  // ---- 도구 (도구의 효과와, 도구와 얽힌 특성) ----
  /** 매 틱 (나무열매를 먹을 조건이 됐는지 등을 본다) */
  onTick?: (self: Pokemon, foe: Pokemon, battle: Battle) => void;
  /** 기술을 발동했을 때 (연속 공격은 첫 타에 한 번) */
  onUse?: (self: Pokemon, move: MoveDef, battle: Battle) => void;
  /** 자신의 기술이 빗나갔을 때 */
  onMiss?: (self: Pokemon, battle: Battle) => void;
  /** 위협을 받았을 때 */
  onIntimidated?: (self: Pokemon, battle: Battle) => void;
  /** 상대가 스스로 랭크를 올렸을 때 */
  onFoeBoost?: (self: Pokemon, stat: StageKey, amount: number, battle: Battle) => void;
  /** 나무열매를 먹은 뒤 */
  onBerry?: (self: Pokemon, id: string, battle: Battle) => void;
  /** 지닌 도구가 없어졌을 때 */
  onItemLost?: (self: Pokemon, battle: Battle) => void;
  /** HP 를 빨아들이는 기술·씨뿌리기·지속 회복의 회복량 배율 (큰뿌리) */
  drainScale?: number;
  /** 변화기를 쓸 수 없다 (돌격조끼) */
  noStatusMoves?: boolean;
  /** 틀깨기와 화학변화가스가 자신의 특성을 무시하거나 끄지 못한다 (특성가드) */
  abilityShield?: boolean;
  /** 타입 상성으로 효과가 없던 기술을 보통 배율로 받는다 (겨냥표적) */
  ringTarget?: boolean;
  /** 2~5번 때리는 기술이 4~5번 때린다 (속임수주사위) */
  loadedDice?: boolean;
  /** 모았다 쓰는 기술을 한 번, 모으지 않고 쓴다 (파워풀허브) */
  powerHerb?: boolean;
  /** 자신의 구속기가 묶어 두는 시간 배율 / 주는 피해 배율 */
  trapScale?: number;
  trapDamage?: number;
  /** 자신의 몸무게에 곱하는 값 (헤비메탈 2, 라이트메탈 0.5). 무게 기술의 위력을 정한다 */
  weightScale?: number;
  /** 지닌 도구의 효과가 없다 (서투름) */
  noItem?: boolean;
  /** 지닌 도구를 빼앗기거나 떨어뜨리지 않는다 (점착) */
  stickyHold?: boolean;
  /** 상대가 나무열매를 먹지 못한다 (긴장감) */
  unnerve?: boolean;
  /** HP 가 1/4 이하일 때 먹는 나무열매를 1/2 이하일 때 먹는다 (먹보) */
  gluttony?: boolean;
  /** 나무열매의 효과가 두 배 (숙성) */
  ripen?: boolean;

  // ---- 교체 · 팀 ----
  /** 교체해 필드에서 물러날 때 (쓰러졌을 때는 아니다) */
  onLeave?: (self: Pokemon, battle: Battle) => void;
  /** 자신의 공격기로 상대를 쓰러뜨렸을 때 */
  onKO?: (self: Pokemon, battle: Battle) => void;
  /** 필드의 상대가 쓰러졌을 때 (어떻게 쓰러졌든) */
  onFoeFaint?: (self: Pokemon, battle: Battle) => void;
  /** 필드에 있는 동안 상대가 스스로 교체하지 못한다 */
  trapsFoe?: (self: Pokemon, foe: Pokemon) => boolean;
  /** 강제 교체를 당하지 않는다 (흡반) */
  noForcedSwitch?: boolean;
  /** 설치기의 효과를 받지 않는다 (통굽부츠) */
  hazardImmune?: boolean;
  /** 교체 봉쇄를 무시하고 교체할 수 있다 (아름다운허물) */
  freeSwitch?: boolean;
  /** 공격기에 맞아 HP 가 절반 아래로 내려가면 교체해 나간다 (위기회피·도망태세) */
  exitAtHalf?: boolean;
  /** 팀의 마지막 포켓몬의 모습으로 나온다 (일루전) */
  illusion?: boolean;
}

const NONE: AbilityEffect = {};

// ---- 같은 꼴을 만드는 함수들 ----

const lowHp = (p: Pokemon): boolean => p.hp * 3 <= p.maxHp;
const fraction = (p: Pokemon, f: number): number => Math.max(1, Math.floor(p.maxHp * f));
const isPoisoned = (p: Pokemon): boolean => p.ailment === 'psn' || p.ailment === 'tox';

// ---- 날씨 · 필드 ----

/** 필드에 나올 때마다 날씨를 바꾼다 */
const startWeather = (weather: Weather): AbilityEffect => ({
  onStart: (self, _foe, battle) => {
    if (battle.setWeather(weather, self)) battle.announce(self);
  },
});

/** 필드에 나올 때마다 필드를 깐다 */
const startTerrain = (terrain: Terrain): AbilityEffect => ({
  onStart: (self, _foe, battle) => {
    if (battle.setTerrain(terrain, self)) battle.announce(self);
  },
});

/** 이 날씨일 때 스피드가 두 배 */
const weatherSpeed = (weather: Weather): AbilityEffect => ({
  stat: (_self, key) => (key === 'spe' && weatherNow() === weather ? 2 : 1),
});

/** 이 날씨일 때 turnTicks 마다 최대 HP 의 일부를 회복한다 */
const weatherHeal = (weather: Weather, part: number): AbilityEffect => ({
  onTurn: (self, _foe, battle) => {
    if (weatherNow() !== weather || self.hp >= self.maxHp) return;
    markUse(self);
    battle.heal(self, self.maxHp * part);
  },
});

const HIGHEST_KEYS: BattleStat[] = ['atk', 'def', 'spa', 'spd', 'spe'];
/** 조건이 맞는 동안 (또는 부스트에너지를 썼으면 끝까지) 가장 높은 능력치가 1.3배 (스피드면 1.5배) */
const boostHighest = (active: () => boolean): AbilityEffect => ({
  stat: (self, key) => {
    if (!active() && !self.abilityState.booster) return 1;
    const best = HIGHEST_KEYS.reduce((a, b) => (self.stats[b] > self.stats[a] ? b : a));
    return key !== best ? 1 : key === 'spe' ? 1.5 : 1.3;
  },
});

/** HP 가 1/3 이하일 때 이 타입 기술이 1.5배 */
const pinch = (type: string): AbilityEffect => ({
  power: (hit) => (hit.type === type && lowHp(hit.user) ? 1.5 : 1),
});

const typeBoost = (type: string, mult: number): AbilityEffect => ({
  power: (hit) => (hit.type === type ? mult : 1),
});

/** 노말 타입 기술이 이 타입이 되고 1.2배 */
const skin = (to: string): AbilityEffect => ({
  moveType: (move) => (move.type === 'Normal' ? to : null),
  power: (hit) => (hit.move.type === 'Normal' && hit.type === to ? 1.2 : 1),
});

const statMult = (key: BattleStat, mult: number): AbilityEffect => ({
  stat: (_self, k) => (k === key ? mult : 1),
});

/** 효과가 굉장한 기술의 피해가 3/4 */
const filter = (): AbilityEffect => ({ damage: (hit) => (hit.eff > 1 ? 0.75 : 1) });

/** HP 가 가득일 때 받는 피해가 절반 */
const fullHpGuard = (): AbilityEffect => ({
  damage: (hit) => (hit.target.hp >= hit.target.maxHp ? 0.5 : 1),
});

/** 접촉한 상대가 30% 확률로 상태이상 */
const contactAilment = (ailment: MajorAilment): AbilityEffect => ({
  onHit: (hit, battle) => {
    if (!hit.contact || !hit.user.alive || Math.random() >= 0.3) return;
    if (battle.tryAilment(hit.user, ailment, hit.target)) battle.announce(hit.target);
  },
});

/** 접촉한 상대가 최대 HP 의 일부를 잃는다 (특성마다 양이 다르다) */
const contactDamage = (damage: () => number): AbilityEffect => ({
  onHit: (hit, battle) => {
    if (!hit.contact || !hit.user.alive) return;
    battle.announce(hit.target);
    battle.hurt(hit.user, fraction(hit.user, damage()));
  },
});

/** 접촉한 상대의 스피드가 1랭크 내려간다 */
const contactSlow = (): AbilityEffect => ({
  onHit: (hit, battle) => {
    if (!hit.contact || !hit.user.alive) return;
    if (battle.changeStage(hit.user, 'spe', -1, hit.target) !== 0) battle.announce(hit.target);
  },
});

/** 접촉한 상대의 특성을 이 특성으로 바꾼다 */
const contactInfect = (id: string): AbilityEffect => ({
  onHit: (hit, battle) => {
    if (!hit.contact || !hit.user.alive || !canReplace(hit.user.ability) || hit.user.ability === id) {
      return;
    }
    battle.announce(hit.target);
    battle.setAbility(hit.user, id);
  },
});

/** 조건에 맞는 기술에 맞으면 자신의 랭크가 바뀐다 */
const hitStage = (
  when: (hit: TakenHit) => boolean,
  ...changes: Array<[StageKey, number]>
): AbilityEffect => ({
  onHit: (hit, battle) => {
    if (!hit.target.alive || !when(hit)) return;
    let changed = false;
    for (const [stat, amount] of changes) {
      if (battle.changeStage(hit.target, stat, amount, hit.target) !== 0) changed = true;
    }
    if (changed) battle.announce(hit.target);
  },
});

/** 상대가 거는 랭크 하락을 막는다. stats 를 주면 그 능력치만 */
const noDrop = (...stats: StageKey[]): AbilityEffect => ({
  stage: (self, stat, amount, source) =>
    source !== null && source !== self && amount < 0 && (stats.length === 0 || stats.includes(stat))
      ? 0
      : amount,
});

const immuneTo = (...ailments: Ailment[]): AbilityEffect => ({
  ailmentImmune: (_self, ailment) => ailments.includes(ailment),
});

const POISONS: Ailment[] = ['psn', 'tox'];
const ALL_AILMENTS: Ailment[] = ['brn', 'psn', 'tox', 'par', 'slp', 'frz'];


/** 처음 필드에 나올 때 자신의 랭크가 오른다 (배틀에 한 번. 다시 나와도 또 오르지 않는다) */
const startStage = (stat: StageKey, amount: number): AbilityEffect => ({
  onStart: (self, _foe, battle) => {
    if (self.usedOnce.has('startStage')) return;
    self.usedOnce.add('startStage');
    battle.announce(self);
    battle.changeStage(self, stat, amount, self);
  },
});

/** 자신의 공격기로 상대를 쓰러뜨리면 랭크가 오른다 */
const koStage = (stat: StageKey): AbilityEffect => ({
  onKO: (self, battle) => {
    battle.announce(self);
    battle.changeStage(self, stat, 1, self);
  },
});

/** 자신의 공격기로 상대를 쓰러뜨리면, 자신의 가장 높은 능력치가 1랭크 오른다 (자기과신·메가저리더프) */
const koHighestStat = (): AbilityEffect => ({
  onKO: (self, battle) => {
    const stats: StageKey[] = ['atk', 'def', 'spa', 'spd', 'spe'];
    const best = stats.reduce((a, b) => (self.stats[b as BattleStat] > self.stats[a as BattleStat] ? b : a));
    battle.announce(self);
    battle.changeStage(self, best, 1, self);
  },
});

/** 공격기에 맞아 HP 가 절반 아래로 내려가면 교체해 나간다 */
const exitAtHalf = (): AbilityEffect => ({
  exitAtHalf: true,
});

/** 상대에게 랭크 하락을 당하면 이 능력치가 2랭크 오른다 */
const onDropBoost = (stat: StageKey): AbilityEffect => ({
  onDrop: (self, battle) => {
    battle.announce(self);
    battle.changeStage(self, stat, 2, self);
  },
});

/** 상대가 자신에게 쓰는 우선도 기술(공격기·변화기)이 통하지 않는다 (테일아머·비비드바디·여왕의위엄) */
const priorityGuard = (): AbilityEffect => ({
  immune: (hit) => hit.user !== hit.target && (hit.move.priority ?? 0) > 0,
});

/** 자신의 기술이 상대의 특성을 무시한다 */
const moldBreaker = (): AbilityEffect => ({
  moldBreaker: true,
  onStart: (self, _foe, battle) => battle.announce(self),
});

/** 다른 특성으로 바뀌거나 베껴질 수 없는 특성 */
const FIXED = new Set(['trace', 'wonderguard', 'disguise', 'comatose', 'neutralizinggas', 'iceface']);
function canReplace(id: string | null): boolean {
  return id === null || !FIXED.has(id);
}

// ---- 구현한 특성 ----

export const ABILITIES: Record<string, AbilityEffect> = {
  // 위기 때 타입 강화
  blaze: pinch('Fire'),
  overgrow: pinch('Grass'),
  torrent: pinch('Water'),
  swarm: pinch('Bug'),

  // 능력치
  hugepower: statMult('atk', 2),
  purepower: statMult('atk', 2),
  furcoat: statMult('def', 2),
  hustle: {
    ...statMult('atk', 1.5),
    accuracy: (_self, move) => (move.category === 'Physical' ? 0.8 : 1),
  },
  guts: {
    stat: (self, key) => (key === 'atk' && self.ailment ? 1.5 : 1),
    ignoreBurnDrop: true,
  },
  quickfeet: {
    stat: (self, key) => (key === 'spe' && self.ailment ? 1.5 : 1),
    ignoreParSpeed: true,
  },
  marvelscale: { stat: (self, key) => (key === 'def' && self.ailment ? 1.5 : 1) },
  defeatist: {
    stat: (self, key) => ((key === 'atk' || key === 'spa') && self.hp * 2 <= self.maxHp ? 0.5 : 1),
  },
  flareboost: { power: (hit) => (!hit.physical && hit.user.ailment === 'brn' ? 1.5 : 1) },
  toxicboost: { power: (hit) => (hit.physical && isPoisoned(hit.user) ? 1.5 : 1) },
  slowstart: {
    stat: (self, key) =>
      (key === 'atk' || key === 'spe') && self.age < STATS.turnTicks * 5 ? 0.5 : 1,
  },
  gorillatactics: {
    ...statMult('atk', 1.5),
    lockMove: true,
  },

  // 주는 피해
  adaptability: { stab: 2 },
  technician: { power: (hit) => (hit.move.power > 0 && hit.move.power <= 60 ? 1.5 : 1) },
  tintedlens: { power: (hit) => (hit.eff < 1 ? 2 : 1) },
  toughclaws: { power: (hit) => (hit.contact ? 1.3 : 1) },
  sheerforce: { sheerForce: true },
  reckless: { power: (hit) => (hit.move.id !== STRUGGLE_ID && hasCat(hit.move, 'recoil') ? 1.2 : 1) },
  dragonsmaw: typeBoost('Dragon', 1.5),
  steelworker: typeBoost('Steel', 1.5),
  steelyspirit: typeBoost('Steel', 1.5),
  transistor: typeBoost('Electric', 1.3),
  waterbubble: {
    power: (hit) => (hit.type === 'Water' ? 2 : 1),
    damage: (hit) => (hit.type === 'Fire' ? 0.5 : 1),
    ailmentImmune: (_self, ailment) => ailment === 'brn',
  },
  normalize: {
    moveType: () => 'Normal',
    power: (hit) => (hit.type === 'Normal' ? 1.2 : 1),
  },
  galvanize: skin('Electric'),
  pixilate: skin('Fairy'),
  refrigerate: skin('Ice'),
  darkaura: { aura: 'Dark' },
  fairyaura: { aura: 'Fairy' },
  aurabreak: { auraBreak: true },
  scrappy: { hitsGhost: true, intimidateImmune: true },
  beadsofruin: { foeDefense: (physical) => (physical ? 1 : 0.75) },
  // 재앙의 특성 넷 (2026-11-02): 이 특성이 없는 상대의 능력치 하나를 0.75배로 만든다
  swordofruin: { foeDefense: (physical) => (physical ? 0.75 : 1), onStart: (self, _foe, battle) => battle.announce(self) },
  tabletsofruin: { foeAttack: (physical) => (physical ? 0.75 : 1), onStart: (self, _foe, battle) => battle.announce(self) },
  vesselofruin: { foeAttack: (physical) => (physical ? 1 : 0.75), onStart: (self, _foe, battle) => battle.announce(self) },
  rockypayload: typeBoost('Rock', 1.5),
  // 투쟁심: 같은 성별이면 1.25배, 다른 성별이면 0.75배 (성별이 없으면 그대로)
  rivalry: {
    power: (hit) => {
      const a = hit.user.gender;
      const b = hit.target.gender;
      if ((a !== 'male' && a !== 'female') || (b !== 'male' && b !== 'female')) return 1;
      return a === b ? 1.25 : 0.75;
    },
  },
  // 애널라이즈: 상대가 1턴 안에 이미 기술을 썼으면 (나중에 움직이면) 1.3배
  analytic: { power: (hit) => (hit.target.recentMoveTicks > 0 ? 1.3 : 1) },
  infiltrator: { infiltrator: true },
  // 몸무게: 무게로 위력이 정해지는 기술(풀묶기·안다리걸기·헤비봄버·히트스탬프)이 쓴다.
  heavymetal: { weightScale: 2 },
  lightmetal: { weightScale: 0.5 },

  // 받는 피해
  filter: filter(),
  solidrock: filter(),
  prismarmor: filter(),
  multiscale: fullHpGuard(),
  shadowshield: fullHpGuard(),
  thickfat: { damage: (hit) => (hit.type === 'Fire' || hit.type === 'Ice' ? 0.5 : 1) },
  heatproof: {
    damage: (hit) => (hit.type === 'Fire' ? 0.5 : 1),
    dot: (ailment) => (ailment === 'brn' ? 0.5 : 1),
  },
  dryskin: {
    absorb: { type: 'Water', heal: 0.25 },
    damage: (hit) => (hit.type === 'Fire' ? 1.25 : 1),
    onTurn: (self, _foe, battle) => {
      const weather = weatherNow();
      if (weather === 'rain' && self.hp < self.maxHp) {
        markUse(self);
        battle.heal(self, self.maxHp / 8);
      } else if (weather === 'sun') {
        markUse(self);
        battle.hurt(self, fraction(self, 1 / 8));
      }
    },
  },
  purifyingsalt: {
    damage: (hit) => (hit.type === 'Ghost' ? 0.5 : 1),
    ...immuneTo(...ALL_AILMENTS),
  },
  fluffy: { damage: (hit) => (hit.contact ? 0.5 : 1) * (hit.type === 'Fire' ? 2 : 1) },
  icescales: { damage: (hit) => (hit.physical ? 1 : 0.5) },
  wonderguard: { immune: (hit) => hit.eff <= 1 && hit.move.id !== STRUGGLE_ID },
  sturdy: {
    // 한 배틀에 한 번, HP 와 상관없이 쓰러질 피해를 HP 1 로 버틴다 (교체해도 되살아나지 않는다).
    endure: (hit) => {
      if (hit.target.usedOnce.has('sturdy')) return false;
      hit.target.usedOnce.add('sturdy');
      return true;
    },
  },
  disguise: {
    blockHit: (hit, battle) => {
      if (hit.target.abilityState.broken) return false;
      hit.target.abilityState.broken = 1;
      battle.announce(hit.target);
      // 들킨 모습으로 (폼 체인지, 2026-10-28 — 그림이 없으면 그대로)
      hit.target.setForm('mimikyubusted');
      battle.hurt(hit.target, fraction(hit.target, 1 / 8));
      return true;
    },
  },
  iceface: {
    blockHit: (hit, battle) => {
      if (!hit.physical || hit.target.abilityState.broken) return false;
      hit.target.abilityState.broken = 1;
      battle.announce(hit.target);
      // 나이스페이스로 (방어·특방이 내려가고 스피드가 오른다, 폼 체인지 2026-10-28)
      hit.target.setForm('eiscuenoice');
      return true;
    },
    // 눈이 내리기 시작하면 얼음이 되살아난다.
    onClimate: (self) => {
      if (weatherNow() !== 'snow') return;
      self.abilityState.broken = 0;
      self.setForm(null);
    },
  },
  unaware: { ignoreStages: true },
  levitate: { absorb: { type: 'Ground' }, airborne: true },
  // 메가저리더프: 부유처럼 땅 타입 기술을 받지 않고, 상대를 쓰러뜨리면 가장 높은 능력치가 오른다.
  eelevate: {
    absorb: { type: 'Ground' },
    airborne: true,
    ...koHighestStat(),
  },

  // 무효·흡수
  voltabsorb: { absorb: { type: 'Electric', heal: 0.25 } },
  waterabsorb: { absorb: { type: 'Water', heal: 0.25 } },
  flashfire: {
    absorb: { type: 'Fire', boost: true },
    power: (hit) => (hit.type === 'Fire' && hit.user.abilityState.boost ? 1.5 : 1),
  },
  lightningrod: { absorb: { type: 'Electric', stage: ['spa', 1] } },
  stormdrain: { absorb: { type: 'Water', stage: ['spa', 1] } },
  motordrive: { absorb: { type: 'Electric', stage: ['spe', 1] } },
  sapsipper: { absorb: { type: 'Grass', stage: ['atk', 1] } },
  wellbakedbody: { absorb: { type: 'Fire', stage: ['def', 2] } },
  goodasgold: { blockStatus: 'immune' },
  magicbounce: {
    blockStatus: 'bounce',
  },

  // 맞았을 때
  justified: hitStage((hit) => hit.type === 'Dark', ['atk', 1]),
  rattled: hitStage((hit) => ['Bug', 'Dark', 'Ghost'].includes(hit.type), ['spe', 1]),
  watercompaction: hitStage((hit) => hit.type === 'Water', ['def', 2]),
  stamina: hitStage(() => true, ['def', 1]),
  steamengine: hitStage((hit) => hit.type === 'Fire' || hit.type === 'Water', ['spe', 6]),
  // 분노의껍질: HP 가 절반 아래로 내려가면 공격·특공·스피드 +1, 방어·특방 -1
  angershell: hitStage(
    (hit) => hit.hpBefore * 2 > hit.target.maxHp && hit.target.hp * 2 <= hit.target.maxHp,
    ['atk', 1], ['spa', 1], ['spe', 1], ['def', -1], ['spd', -1],
  ),
  // 전기로바꾸기: 공격기에 맞으면 충전 상태가 된다 (다음 전기 기술 2배)
  electromorphosis: {
    onHit: (hit, battle) => {
      if (!hit.target.alive) return;
      hit.target.electricChargeTicks = STATS.effectTicks;
      battle.announce(hit.target);
    },
  },
  // 독치장: 물리 기술에 맞으면 상대 쪽에 독압정을 깐다
  toxicdebris: {
    onHit: (hit, battle) => {
      if (!hit.physical || !hit.target.alive) return;
      if (battle.addHazard(hit.user.side, 'toxicspikes')) battle.announce(hit.target);
    },
  },
  // 멸망의바디: 접촉한 상대와 자신이 멸망의노래 상태가 된다
  perishbody: {
    onHit: (hit, battle) => {
      if (!hit.contact || !hit.user.alive || hit.user.perishTicks > 0) return;
      hit.user.perishTicks = STATS.perishTicks;
      if (hit.target.alive && hit.target.perishTicks <= 0) hit.target.perishTicks = STATS.perishTicks;
      battle.announce(hit.target);
    },
  },
  // 헤롱헤롱바디: 접촉한 상대가 30% 확률로 헤롱헤롱 (성별이 달라야 한다)
  cutecharm: {
    onHit: (hit, battle) => {
      const a = hit.user.gender;
      const b = hit.target.gender;
      if (!hit.contact || !hit.user.alive || Math.random() >= 0.3) return;
      if ((a !== 'male' && a !== 'female') || (b !== 'male' && b !== 'female') || a === b) return;
      if (hit.user.attractTicks > 0) return;
      hit.user.attractTicks = STATS.infatuationTicks;
      battle.announce(hit.target);
    },
  },
  weakarmor: hitStage((hit) => hit.physical, ['def', -1], ['spe', 2]),
  berserk: hitStage(
    (hit) => hit.hpBefore * 2 > hit.target.maxHp && hit.target.hp * 2 <= hit.target.maxHp,
    ['spa', 1],
  ),
  thermalexchange: {
    ...hitStage((hit) => hit.type === 'Fire', ['atk', 1]),
    ailmentImmune: (_self, ailment) => ailment === 'brn',
  },
  cottondown: {
    onHit: (hit, battle) => {
      if (!hit.user.alive) return;
      if (battle.changeStage(hit.user, 'spe', -1, hit.target) !== 0) battle.announce(hit.target);
    },
  },
  colorchange: {
    onHit: (hit, battle) => {
      const self = hit.target;
      if (!self.alive || self.types.includes(hit.type) || hit.move.id === STRUGGLE_ID) return;
      self.types = [hit.type];
      battle.announce(self);
    },
  },
  cursedbody: {
    onHit: (hit, battle) => {
      if (!hit.user.alive || Math.random() >= 0.3) return;
      if (hit.user.disableMove(hit.move, STATS.turnTicks * 2)) battle.announce(hit.target);
    },
  },
  aftermath: {
    onHit: (hit, battle) => {
      if (hit.target.alive || !hit.contact || !hit.user.alive) return;
      if (dampActive(hit.user, hit.target)) return;
      battle.announce(hit.target);
      battle.hurt(hit.user, fraction(hit.user, 1 / 4));
    },
  },
  innardsout: {
    onHit: (hit, battle) => {
      if (hit.target.alive || !hit.user.alive) return;
      battle.announce(hit.target);
      battle.hurt(hit.user, hit.hpBefore);
    },
  },

  // 접촉
  static: contactAilment('par'),
  flamebody: contactAilment('brn'),
  poisonpoint: contactAilment('psn'),
  effectspore: {
    onHit: (hit, battle) => {
      const user = hit.user;
      if (!hit.contact || !user.alive || Math.random() >= 0.3) return;
      if (user.types.includes('Grass') || effectOf(user).powderImmune) return;
      const ailment = (['psn', 'par', 'slp'] as const)[Math.floor(Math.random() * 3)];
      if (battle.tryAilment(user, ailment, hit.target)) battle.announce(hit.target);
    },
  },
  roughskin: contactDamage(() => STATS.roughSkinDamage),
  ironbarbs: contactDamage(() => STATS.contactChip),
  gooey: contactSlow(),
  tanglinghair: contactSlow(),
  mummy: contactInfect('mummy'),
  lingeringaroma: contactInfect('lingeringaroma'),
  wanderingspirit: {
    onHit: (hit, battle) => {
      const self = hit.target;
      const other = hit.user.ability;
      if (!hit.contact || !hit.user.alive || !self.alive) return;
      if (other === null || !canReplace(other) || other === 'wanderingspirit') return;
      battle.announce(self);
      battle.setAbility(hit.user, 'wanderingspirit');
      battle.setAbility(self, other);
    },
  },
  poisontouch: {
    onDealt: (hit, battle) => {
      if (!hit.contact || !hit.target.alive || Math.random() >= 0.3) return;
      if (battle.tryAilment(hit.target, 'psn', hit.user)) battle.announce(hit.user);
    },
  },
  toxicchain: {
    onDealt: (hit, battle) => {
      if (!hit.target.alive || Math.random() >= 0.3) return;
      if (battle.tryAilment(hit.target, 'tox', hit.user)) battle.announce(hit.user);
    },
  },
  longreach: { noContact: true },
  overcoat: { powderImmune: true, weatherProof: true },

  // 기술 계열 (펀치·소리·물기·베기·파동·탄·가루·춤·바람)
  ironfist: { power: (hit) => (hasCat(hit.move, 'punch') ? 1.2 : 1) },
  strongjaw: { power: (hit) => (hasCat(hit.move, 'bite') ? 1.5 : 1) },
  sharpness: { power: (hit) => (hasCat(hit.move, 'slicing') ? 1.5 : 1) },
  megalauncher: { power: (hit) => (hasCat(hit.move, 'pulse') ? 1.5 : 1) },
  punkrock: {
    power: (hit) => (hasCat(hit.move, 'sound') ? 1.3 : 1),
    damage: (hit) => (hasCat(hit.move, 'sound') ? 0.5 : 1),
  },
  soundproof: {
    // 자기 소리 기술은 막지 않는다 (울부짖기 같은 자기 대상 기술도 그대로 쓴다).
    immune: (hit) => hit.user !== hit.target && hasCat(hit.move, 'sound'),
  },
  bulletproof: { immune: (hit) => hasCat(hit.move, 'bullet') },
  liquidvoice: { moveType: (move) => (hasCat(move, 'sound') ? 'Water' : null) },
  dancer: { dancer: true },
  windrider: {
    immune: (hit) => hit.user !== hit.target && hasCat(hit.move, 'wind'),
    // 바람 계열 기술을 받으면 공격이 1랭크 오른다 (무효로 한 것도 받은 것으로 친다).
    onImmune: (hit, battle) => {
      if (hit.user === hit.target || !hasCat(hit.move, 'wind')) return;
      if (battle.changeStage(hit.target, 'atk', 1, hit.target) !== 0) battle.announce(hit.target);
    },
  },
  windpower: {
    // 바람 계열 기술에 맞으면 다음 전기 기술이 2배가 된다 (쓰고 나서 꺼진다).
    power: (hit) => (hit.type === 'Electric' && hit.user.chargeBoost ? 2 : 1),
    onHit: (hit, battle) => {
      if (!hit.target.alive || hit.target.chargeBoost || !hasCat(hit.move, 'wind')) return;
      hit.target.chargeBoost = true;
      battle.announce(hit.target);
    },
    // 전기 기술을 맞혔으면 이번 한 방에 쓴 것으로 친다.
    onDealt: (hit) => {
      if (hit.type === 'Electric') hit.user.chargeBoost = false;
    },
  },

  // 상태이상
  immunity: immuneTo(...POISONS),
  pastelveil: immuneTo(...POISONS),
  limber: immuneTo('par'),
  insomnia: immuneTo('slp'),
  vitalspirit: immuneTo('slp'),
  sweetveil: immuneTo('slp'),
  waterveil: immuneTo('brn'),
  magmaarmor: immuneTo('frz'),
  owntempo: { ...immuneTo('confusion'), intimidateImmune: true },
  comatose: { ...immuneTo(...ALL_AILMENTS) },
  corrosion: { ignoreTypeImmunity: true },
  synchronize: { synchronize: true },
  shedskin: {
    onTurn: (self, _foe, battle) => {
      if (!self.ailment || Math.random() >= 1 / 3) return;
      battle.announce(self);
      self.cureAilment();
    },
  },
  earlybird: { sleepScale: 0.5 },
  poisonheal: {
    dot: (ailment) => (ailment === 'psn' || ailment === 'tox' ? -1 : 1),
  },
  magicguard: { noIndirect: true, noRecoil: true, dot: () => 0 },
  rockhead: { noRecoil: true },
  baddreams: {
    onTurn: (self, foe, battle) => {
      if (foe.ailment !== 'slp' || !foe.alive) return;
      battle.announce(self);
      battle.hurt(foe, fraction(foe, 1 / 8));
    },
  },
  tangledfeet: { evasion: (self) => (self.confusionTicks > 0 ? 0.5 : 1) },
  liquidooze: { liquidOoze: true },

  // 랭크
  intimidate: {
    onStart: (self, foe, battle) => {
      battle.announce(self);
      if (effectOf(foe, self).intimidateImmune) {
        battle.announce(foe);
        return;
      }
      // 파수견: 공격이 내려가는 대신 오른다
      if (effectOf(foe, self).intimidateBoost) {
        battle.announce(foe);
        battle.changeStage(foe, 'atk', 1, foe);
        return;
      }
      battle.changeStage(foe, 'atk', -1, self);
      effectOf(foe, self).onIntimidated?.(foe, battle);
      // 주눅: 위협을 받으면 스피드가 오른다.
      if (foe.ability === 'rattled' && !foe.abilityOff) battle.changeStage(foe, 'spe', 1, foe);
    },
  },
  download: {
    onStart: (self, foe, battle) => {
      battle.announce(self);
      battle.changeStage(self, foe.stat('def') < foe.stat('spd') ? 'atk' : 'spa', 1, self);
    },
  },
  intrepidsword: startStage('atk', 1),
  dauntlessshield: startStage('def', 1),
  supersweetsyrup: {
    // 배틀에 한 번, 처음 나올 때만 (다시 나와도 또 발동하지 않는다).
    onStart: (self, foe, battle) => {
      if (self.usedOnce.has('syrup')) return;
      self.usedOnce.add('syrup');
      battle.announce(self);
      battle.changeStage(foe, 'evasion', -1, self);
    },
  },
  clearbody: noDrop(),
  whitesmoke: noDrop(),
  fullmetalbody: noDrop(),
  hypercutter: noDrop('atk'),
  bigpecks: noDrop('def'),
  keeneye: { ...noDrop('accuracy'), ignoreEvasion: true },
  illuminate: { ...noDrop('accuracy'), ignoreEvasion: true },
  flowerveil: {
    stage: (self, _stat, amount, source) =>
      self.types.includes('Grass') && source !== null && source !== self && amount < 0 ? 0 : amount,
    ailmentImmune: (self, _ailment, source) =>
      self.types.includes('Grass') && source !== null && source !== self,
  },
  mirrorarmor: { reflectDrop: true },
  defiant: onDropBoost('atk'),
  competitive: onDropBoost('spa'),
  contrary: { stage: (_self, _stat, amount) => -amount },
  simple: { stage: (_self, _stat, amount) => amount * 2 },
  moody: {
    onTurn: (self, _foe, battle) => {
      const stats: StageKey[] = ['atk', 'def', 'spa', 'spd', 'spe'];
      const up = stats.splice(Math.floor(Math.random() * stats.length), 1)[0];
      const down = stats[Math.floor(Math.random() * stats.length)];
      battle.announce(self);
      battle.changeStage(self, up, 2, self);
      battle.changeStage(self, down, -1, self);
    },
  },
  speedboost: {
    onTurn: (self, _foe, battle) => {
      if (battle.changeStage(self, 'spe', 1, self) !== 0) battle.announce(self);
    },
  },
  oblivious: { intimidateImmune: true },
  innerfocus: { intimidateImmune: true, noFlinch: true },

  // 명중·부가효과·횟수·PP
  compoundeyes: { accuracy: () => 1.3 },
  victorystar: { accuracy: () => 1.1 },
  noguard: { alwaysHit: true },
  wonderskin: {
    evasion: (_self, move) =>
      move.category === 'Status' && move.accuracy !== null ? Math.min(1, 50 / move.accuracy) : 1,
  },
  serenegrace: { secondaryChance: 2 },
  shielddust: { noSecondaryTaken: true },
  skilllink: { maxHits: true },
  // 메가캥카: 한 번만 때리는 공격기를 두 번 때린다 (두 번째 타격의 위력은 1/4).
  parentalbond: { parentalBond: true },
  pressure: { pressure: true },

  // 발동 속도·행동
  prankster: {
    windup: (_self, move) => (move.category === 'Status' ? 0.5 : 1),
  },
  galewings: {
    windup: (self, move) => (move.type === 'Flying' && self.hp >= self.maxHp ? 0.5 : 1),
  },
  triage: {
    windup: (_self, move) => (move.heal > 0 || move.drain > 0 ? 0.5 : 1),
  },
  quickdraw: { quickDraw: 0.3 },
  stall: { windup: () => 1.5 },
  // 균사의힘: 변화기가 늦게 나가는 대신 상대의 특성을 무시한다
  myceliummight: { windup: (_self, move) => (move.category === 'Status' ? 1.5 : 1), myceliumMight: true },
  truant: { cooldownScale: 2 },

  // 타입·특성 바꾸기
  protean: { typeToMove: true },
  libero: { typeToMove: true },
  trace: { trace: true },
  imposter: {
    // 등장하자마자 앞의 상대에게 변신한다 (설치기 피해 전 — Game.arrive 특례).
    onStart: (self, foe, battle) => {
      battle.imposter(self, foe);
    },
  },
  moldbreaker: moldBreaker(),
  teravolt: moldBreaker(),
  turboblaze: moldBreaker(),
  neutralizinggas: { neutralize: true, onStart: (self, _foe, battle) => battle.announce(self) },
  damp: { noExplosion: true },

  // ---- 급소 · 풀죽음 · 방어 ----
  battlearmor: { noCrit: true },
  shellarmor: { noCrit: true },
  superluck: { critStage: 1 },
  sniper: { critDamage: 1.5 },
  merciless: { alwaysCrit: (_self, target) => isPoisoned(target) },
  angerpoint: {
    onCrit: (hit, battle) => {
      if (!hit.target.alive) return;
      if (battle.changeStage(hit.target, 'atk', 12, null) > 0) battle.announce(hit.target);
    },
  },
  stench: { flinchChance: 0.1 },
  steadfast: {
    onFlinch: (self, battle) => {
      if (battle.changeStage(self, 'spe', 1, null) > 0) battle.announce(self);
    },
  },
  unseenfist: { bypassGuard: true },
  // 메가몰드류: 접촉 기술이 방어류를 뚫는다. 대신 그렇게 뚫은 한 방은 위력이 1/4 이 된다.
  // (막고 있었는지는 맞는 순간에만 알 수 있어서, AI 의 피해 예상(hit.ts)에는 이 감소가 들어가지 않는다.)
  piercingdrill: { bypassGuard: true, piercingDrill: true },

  // ---- 날씨 ----
  drizzle: startWeather('rain'),
  drought: startWeather('sun'),
  // 원시회귀 (2026-10-28): 아주 강한 비·쾌청 (지속·덮어쓰기 막기·물/불꽃 무효는 game.ts setWeather·stepClimate · hit.ts)
  primordialsea: startWeather('rain'),
  desolateland: startWeather('sun'),
  // 델타스트림 (메가레쿠쟈, 2026-11-02): 난기류. 아주 강한 날씨의 틀(STRONG_WEATHER)을 같이 쓴다
  deltastream: startWeather('wind'),
  sandstream: startWeather('sand'),
  snowwarning: startWeather('snow'),
  // 메가메가니움: 자신이 쓰는 기술만 쾌청으로 친다 (필드 날씨는 그대로, 2026-10-31)
  megasol: { sunMoves: true },
  orichalcumpulse: {
    ...startWeather('sun'),
    stat: (_self, key) => (key === 'atk' && weatherNow() === 'sun' ? 1.33 : 1),
  },
  sandspit: {
    onHit: (hit, battle) => {
      if (battle.setWeather('sand', hit.target)) battle.announce(hit.target);
    },
  },
  airlock: { airLock: true },
  cloudnine: { airLock: true },
  chlorophyll: weatherSpeed('sun'),
  swiftswim: weatherSpeed('rain'),
  sandrush: { ...weatherSpeed('sand'), weatherProof: true },
  slushrush: weatherSpeed('snow'),
  flowergift: {
    stat: (_self, key) => ((key === 'atk' || key === 'spd') && weatherNow() === 'sun' ? 1.5 : 1),
    // 쾌청이면 포지폼, 아니면 원래 모습 (폼 체인지 그림, 2026-10-28)
    onClimate: (self) => {
      self.setForm(weatherNow() === 'sun' ? 'cherrimsunshine' : null);
    },
  },
  solarpower: {
    stat: (_self, key) => (key === 'spa' && weatherNow() === 'sun' ? 1.5 : 1),
    onTurn: (self, _foe, battle) => {
      if (weatherNow() !== 'sun') return;
      markUse(self);
      battle.hurt(self, fraction(self, 1 / 8));
    },
  },
  sandforce: {
    power: (hit) =>
      weatherNow() === 'sand' && SAND_IMMUNE_TYPES.includes(hit.type) ? 1.3 : 1,
    weatherProof: true,
  },
  sandveil: { evasion: () => (weatherNow() === 'sand' ? 0.8 : 1), weatherProof: true },
  snowcloak: { evasion: () => (weatherNow() === 'snow' ? 0.8 : 1) },
  raindish: weatherHeal('rain', 1 / 16),
  icebody: weatherHeal('snow', 1 / 16),
  hydration: {
    onTurn: (self, _foe, battle) => {
      if (weatherNow() !== 'rain' || !self.ailment) return;
      self.cureAilment();
      battle.announce(self);
    },
  },
  leafguard: { ailmentImmune: () => weatherNow() === 'sun' },
  protosynthesis: boostHighest(() => weatherNow() === 'sun'),
  forecast: {
    onClimate: (self, battle) => {
      const weather = weatherNow();
      // 태양·빗방울·설운의 모습 (폼 체인지, 2026-10-28). 모습의 타입이 곧 날씨 타입이다
      const form = weather === 'sun' ? 'castformsunny' : weather === 'rain' ? 'castformrainy' : weather === 'snow' ? 'castformsnowy' : null;
      if (form === null ? self.form !== null : self.forms[form]) {
        if (self.setForm(form)) battle.announce(self);
        return;
      }
      const type = weather && weather !== 'sand' ? WEATHER_INFO[weather].type : null;
      const next = type ? [type] : self.baseTypes;
      if (next.join() === self.types.join()) return;
      self.types = next;
      battle.announce(self);
    },
  },

  // ---- 필드 ----
  electricsurge: startTerrain('electric'),
  grassysurge: startTerrain('grassy'),
  psychicsurge: startTerrain('psychic'),
  mistysurge: startTerrain('misty'),
  hadronengine: {
    ...startTerrain('electric'),
    stat: (_self, key) => (key === 'spa' && terrainNow() === 'electric' ? 1.33 : 1),
  },
  seedsower: {
    onHit: (hit, battle) => {
      if (battle.setTerrain('grassy', hit.target)) battle.announce(hit.target);
    },
  },
  grasspelt: { stat: (_self, key) => (key === 'def' && terrainNow() === 'grassy' ? 1.5 : 1) },
  surgesurfer: { stat: (_self, key) => (key === 'spe' && terrainNow() === 'electric' ? 2 : 1) },
  quarkdrive: boostHighest(() => terrainNow() === 'electric'),
  mimicry: {
    onClimate: (self, battle) => {
      const terrain = terrainNow();
      const next = terrain ? [TERRAIN_INFO[terrain].type] : self.baseTypes;
      if (next.join() === self.types.join()) return;
      self.types = next;
      battle.announce(self);
    },
  },

  // ---- 도구 ----
  klutz: { noItem: true },
  stickyhold: { stickyHold: true },
  unnerve: {
    unnerve: true,
    onStart: (self, _foe, battle) => battle.announce(self),
  },
  gluttony: { gluttony: true },
  ripen: { ripen: true },
  unburden: {
    onItemLost: (self) => {
      self.abilityState.unburden = 1;
    },
    stat: (self, key) => (key === 'spe' && self.abilityState.unburden && !self.item ? 2 : 1),
  },
  // 위험예지: 상대가 효과가 굉장한 공격기나 일격기를 가지고 있으면 알린다
  anticipation: {
    onStart: (self, foe, battle) => {
      const danger = foe.moves.some(
        (move) => move.category !== 'Status' && (move.ohko || typeMultiplier(move.type, self.types) > 1),
      );
      if (danger) battle.announce(self, '[위험예지] 몸이 떨렸다');
    },
  },
  // 예지몽: 상대의 기술 중 위력이 가장 높은 것을 알린다
  forewarn: {
    onStart: (self, foe, battle) => {
      const attacks = foe.moves.filter((move) => move.category !== 'Status');
      if (attacks.length === 0) return;
      const best = attacks.reduce((a, b) => ((b.ohko ? 150 : b.power) > (a.ohko ? 150 : a.power) ? b : a));
      battle.announce(self, '[예지몽] ' + best.ko);
    },
  },
  // 배리어프리: 나올 때 양쪽의 리플렉터·빛의장막을 없앤다
  screencleaner: {
    onStart: (self, _foe, battle) => {
      let cleared = false;
      for (const side of FIELD.sides) {
        if (side.reflect > 0 || side.lightscreen > 0) cleared = true;
        side.reflect = 0;
        side.lightscreen = 0;
      }
      if (cleared) battle.announce(self);
    },
  },
  // 편승: 상대가 스스로 랭크를 올리면 자신도 똑같이 올린다
  opportunist: {
    onFoeBoost: (self, stat, amount, battle) => {
      if (battle.changeStage(self, stat, amount, self) !== 0) battle.announce(self);
    },
  },
  // 흙먹기: 땅 기술을 무효로 하고 최대 HP 의 1/4 을 회복한다
  eartheater: { absorb: { type: 'Ground', heal: 0.25 } },
  guarddog: { intimidateBoost: true, noForcedSwitch: true },
  poisonpuppeteer: { poisonPuppeteer: true },
  // 테일아머·비비드바디·여왕의위엄: 상대의 우선도 기술을 받지 않는다
  armortail: priorityGuard(),
  dazzling: priorityGuard(),
  queenlymajesty: priorityGuard(),
  frisk: {
    onStart: (self, foe, battle) => {
      if (!foe.item) return;
      foe.itemShown = true;
      battle.announce(self, `[통찰] ${DATA.items[foe.item]?.ko ?? foe.item}`);
    },
  },
  cheekpouch: {
    onBerry: (self, _id, battle) => {
      if (!self.alive || self.hp >= self.maxHp) return;
      battle.announce(self);
      battle.heal(self, self.maxHp / 3);
    },
  },
  cudchew: {
    // 먹은 열매를 5초 뒤에 한 번 더 먹는다 (되새긴 것을 또 되새기지는 않는다).
    onBerry: (self, id) => {
      if (self.cudBerry === id && self.cudTicks === 0) {
        self.cudBerry = null;
        return;
      }
      self.cudBerry = id;
      self.cudTicks = STATS.turnTicks;
    },
    onTick: (self, _foe, battle) => {
      if (!self.cudBerry || self.cudTicks <= 0 || --self.cudTicks > 0) return;
      battle.announce(self);
      battle.eatBerry(self, self.cudBerry);
    },
  },
  harvest: {
    onTurn: (self, _foe, battle) => {
      const used = self.usedItem;
      if (self.item || !used || DATA.items[used]?.kind !== 'berry') return;
      if (weatherNow() !== 'sun' && Math.random() >= 0.5) return;
      self.item = used;
      self.usedItem = null;
      battle.announce(self);
    },
  },
  pickup: {
    onTurn: (self, foe, battle) => {
      if (self.item || !foe.usedItem) return;
      self.item = foe.usedItem;
      foe.usedItem = null;
      battle.announce(self);
    },
  },
  magician: {
    onDealt: (hit, battle) => {
      if (hit.user.alive && !hit.user.item && battle.stealItem(hit.user, hit.target)) {
        battle.announce(hit.user);
      }
    },
  },
  pickpocket: {
    onHit: (hit, battle) => {
      if (hit.contact && hit.target.alive && !hit.target.item && battle.stealItem(hit.target, hit.user)) {
        battle.announce(hit.target);
      }
    },
  },
  // 실버디 AR시스템: 메모리 대신 플레이트를 지니면 그 타입 모습으로 나온다 (사용자 결정, 모습은 main.ts withHeldItemForm,
  // 멀티어택 타입은 forms.ts itemMoveType). 등장할 때 알리기만 한다
  rkssystem: {
    onStart: (self, _foe, battle) => {
      if (self.item && PLATE_TYPES[self.item] && (self.entry.dataId ?? '').startsWith('silvally')) battle.announce(self);
    },
  },
  // ---- 폼 체인지 (2026-10-28 사용자, 1단계): 모습은 미리 불러 둔 Pokemon.forms 에서 갈아 끼운다 (src/game/forms.ts) ----
  // 킬가르도 배틀스위치: 공격기를 쓰면 블레이드폼, 킹실드를 쓰면 실드폼. 교체해 나가면 실드폼으로 돌아간다 (game.ts place)
  stancechange: {
    onUse: (self, move, battle) => {
      if (move.id === 'kingsshield') battle.setForm(self, null, '실드폼');
      else if (move.category !== 'Status') battle.setForm(self, 'aegislashblade', '블레이드폼');
    },
  },
  // 불비달마 달마모드: HP 가 절반 이하면 달마모드, 넘으면 원래 모습 (가라르는 그림이 없어 바뀌지 않는다)
  zenmode: {
    onTick: (self, _foe, battle) => {
      battle.setForm(self, self.hp <= self.maxHp / 2 ? 'darmanitanzen' : null, self.hp <= self.maxHp / 2 ? '달마모드' : '노말모드');
    },
  },
  // 약어리 어군: Lv.20 이상이고 HP 가 1/4 를 넘으면 군집의 모습, 그 밖에는 단독의 모습
  schooling: {
    onTick: (self, _foe, battle) => {
      const school = self.level >= 20 && self.hp > self.maxHp / 4;
      battle.setForm(self, school ? 'wishiwashischool' : null, school ? '군집의 모습' : '단독의 모습');
    },
  },
  // 메테노 리밋실드: HP 가 절반을 넘으면 유성의 모습(상태이상에 걸리지 않음), 절반 이하면 코어 (색은 개체마다)
  shieldsdown: {
    onTick: (self, _foe, battle) => {
      const core = Object.keys(self.forms).find((id) => id.startsWith('minior'));
      if (!core) return;
      battle.setForm(self, self.hp <= self.maxHp / 2 ? core : null, self.hp <= self.maxHp / 2 ? '코어' : '유성의 모습');
    },
    ailmentImmune: (self) => self.form === null && self.entry.no === '0774',
  },
  // 지가르데 스웜체인지: HP 가 절반 이하가 되면 퍼펙트폼 (최대 HP 가 는 만큼 HP 도 는다, 배틀 끝까지)
  powerconstruct: {
    onTick: (self, _foe, battle) => {
      if (self.form === null && self.hp > 0 && self.hp <= self.maxHp / 2) battle.setForm(self, 'zygardecomplete', '퍼펙트폼');
    },
  },
  // 돌핀맨 마이티체인지: 한 번 교체해 나갔다가 다시 나오면 마이티폼 (배틀 끝까지)
  zerotohero: {
    onLeave: (self) => {
      if (self.form === null) self.abilityState.hero = 1;
    },
    onStart: (self, _foe, battle) => {
      if (self.abilityState.hero) battle.setForm(self, 'palafinhero', '마이티폼');
    },
  },
  multitype: {
    onStart: (self, _foe, battle) => {
      const type = self.item ? PLATE_TYPES[self.item] : undefined;
      if (!type || !(self.entry.dataId ?? '').startsWith('arceus')) return;
      self.types = [type];
      battle.announce(self);
    },
  },

  // ---- 교체 · 팀 ----
  shadowtag: {
    trapsFoe: (_self, foe) => foe.ability !== 'shadowtag',
  },
  arenatrap: {
    trapsFoe: (_self, foe) => foe.grounded,
  },
  magnetpull: {
    trapsFoe: (_self, foe) => foe.types.includes('Steel'),
  },
  regenerator: {
    onLeave: (self, battle) => {
      if (self.hp >= self.maxHp) return;
      battle.announce(self);
      battle.heal(self, self.maxHp * STATS.regeneratorHeal);
    },
  },
  naturalcure: {
    onLeave: (self, battle) => {
      if (!self.ailment) return;
      battle.announce(self);
      self.cureAilment();
    },
  },
  emergencyexit: exitAtHalf(),
  wimpout: exitAtHalf(),
  stakeout: {
    power: (hit) => (hit.target.freshTicks > 0 ? STATS.stakeoutPower : 1),
  },
  suctioncups: { noForcedSwitch: true },
  supremeoverlord: {
    power: (hit) => 1 + STATS.supremeOverlordStep * Math.min(5, hit.user.squad.faints),
  },
  moxie: koStage('atk'),
  chillingneigh: koStage('atk'),
  grimneigh: koStage('spa'),
  // 혼연일체 (2026-10-29, 합체한 버드렉스): 긴장감(상대 나무열매 막기) + 백의울음/흑의울음(쓰러뜨리면 공격/특공 +1)
  asoneglastrier: { unnerve: true, onStart: (self, _foe, battle) => battle.announce(self), ...koStage('atk') },
  asonespectrier: { unnerve: true, onStart: (self, _foe, battle) => battle.announce(self), ...koStage('spa') },
  beastboost: koHighestStat(),
  soulheart: {
    onFoeFaint: (self, battle) => {
      battle.announce(self);
      battle.changeStage(self, 'spa', 1, self);
    },
  },
  illusion: {
    illusion: true,
    onHit: (hit, battle) => {
      if (!hit.target.disguise) return;
      hit.target.setDisguise(null);
      battle.announce(hit.target, '일루전이 풀렸다');
    },
  },
};

// ---- 구현하지 않은 특성과 그 이유 ----

const REASONS: Record<string, string[]> = {
  '더블배틀이 없음': [
    'aromaveil', 'battery', 'commander', 'curiousmedicine', 'friendguard', 'healer', 'hospitality',
    'minus', 'plus', 'powerofalchemy', 'propellertail', 'receiver', 'stalwart', 'symbiosis', 'telepathy',
    'powerspot', 'costar',
  ],

  // 2026-10-28 폼 체인지: 배틀스위치·달마모드·어군·리밋실드·마이티체인지·스웜체인지·AR시스템은 구현했다
  '배고픈 모양 그림에 공격 모션이 없음': ['hungerswitch'],
  '테라스탈이 없음': ['terashift'],
  // 2026-11-02: 위험예지·예지몽·멸망의바디·헤롱헤롱바디·투쟁심·독치장·전기로바꾸기·애널라이즈·
  // 테일아머·비비드바디·여왕의위엄·배리어프리·틈새포착은 이 게임의 요소로 옮겨 구현했다
  '이 게임에 해당하는 요소가 없음': ['ballfetch', 'honeygather', 'runaway'],
  '삼킨 먹이 그림(그대로 미사일 폼)이 없음': ['gulpmissile'],
};

/** 구현하지 않은 특성 → 이유 */
export const UNIMPLEMENTED: Record<string, string> = {};
for (const [reason, ids] of Object.entries(REASONS)) {
  for (const id of ids) UNIMPLEMENTED[id] = reason;
}

/** 선택 화면에 보여 줄 특성의 구현 상태. 구현하지 않았으면 그 이유를 같이 돌려준다 */
export function abilityStatus(id: string): { implemented: boolean; reason: string | null } {
  if (ABILITIES[id]) return { implemented: true, reason: null };
  return { implemented: false, reason: UNIMPLEMENTED[id] ?? '아직 구현하지 않음' };
}

// ---- 배틀에서 쓰는 조회 ----

/** 특성별로 효과가 실제로 적용된 횟수 (개발 중 점검용) */
export const abilityUse: Record<string, number> = {};
export function markUse(who: Pokemon): void {
  if (who.ability) abilityUse[who.ability] = (abilityUse[who.ability] ?? 0) + 1;
}

// ---- 특성과 도구의 효과를 하나로 합친다 ----

/** 둘 다 배율을 돌려주는 훅: 곱한다 */
const MULTIPLY = new Set(['stat', 'foeDefense', 'power', 'damage', 'accuracy', 'evasion', 'windup', 'dot']);
/** 둘 다 참/거짓을 돌려주는 훅: 하나라도 참이면 참 */
const EITHER = new Set(['immune', 'endure', 'alwaysCrit', 'ailmentImmune', 'blockHit', 'powderImmune']);
/** 무슨 일이 일어났을 때 불리는 훅: 둘 다 부른다 */
const BOTH = new Set([
  'onDealt', 'onHit', 'onCrit', 'onFlinch', 'onDrop', 'onStart', 'onTurn', 'onClimate', 'onTick',
  'onUse', 'onMiss', 'onIntimidated', 'onFoeBoost', 'onBerry', 'onItemLost', 'onLeave', 'onKO',
  'onFoeFaint', 'onImmune',
]);
/** 숫자 값: 곱한다 */
const SCALE = new Set([
  'critDamage', 'secondaryChance', 'sleepScale', 'cooldownScale', 'drainScale', 'trapScale', 'trapDamage',
]);

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * 특성의 효과와 도구의 효과를 합친다. 같은 훅이 양쪽에 있을 때만 위의 규칙으로 합치고,
 * 나머지(흡수 타입, 변화기 반사처럼 하나만 있을 수 있는 것)는 특성 쪽 값을 쓴다.
 */
function combine(ability: AbilityEffect, item: AbilityEffect): AbilityEffect {
  if (item === NONE) return ability;
  if (ability === NONE) return item;
  const a = ability as Loose;
  const b = item as Loose;
  const out: Loose = { ...b, ...a };
  for (const key of Object.keys(b)) {
    const x = a[key];
    const y = b[key];
    if (x === undefined) continue;
    if (MULTIPLY.has(key)) out[key] = (...args: unknown[]) => x(...args) * y(...args);
    else if (EITHER.has(key)) out[key] = (...args: unknown[]) => x(...args) || y(...args);
    else if (BOTH.has(key)) {
      out[key] = (...args: unknown[]) => {
        x(...args);
        y(...args);
      };
    } else if (key === 'stage') {
      out[key] = (self: Pokemon, stat: StageKey, amount: number, source: Pokemon | null) => {
        const first = x(self, stat, amount, source);
        return first === 0 ? 0 : y(self, stat, first, source);
      };
    } else if (key === 'moveType') out[key] = (move: MoveDef) => x(move) ?? y(move);
    else if (SCALE.has(key)) out[key] = x * y;
    else if (key === 'critStage') out[key] = x + y;
    else if (key === 'stab' || key === 'flinchChance') out[key] = Math.max(x, y);
    else if (key === 'quickDraw') out[key] = 1 - (1 - x) * (1 - y);
    else if (typeof x === 'boolean') out[key] = x || y;
  }
  return out as AbilityEffect;
}

/**
 * 지금 효과가 있는 도구의 ID. 도구가 없거나, 꺼져 있거나(매직룸·금제·서투름), 그 포켓몬 전용이 아니거나,
 * 긴장감 때문에 먹지 못하는 나무열매면 null.
 * AI 가 판단하는 동안에는 아직 드러나지 않은 상대의 도구도 없는 것으로 친다 (itemMasked).
 */
function activeItem(who: Pokemon): string | null {
  const id = who.item;
  if (!id || who.itemOff || who.itemMasked) return null;
  const def = ITEMS[id];
  if (!def || (def.only && !def.only(who))) return null;
  if (who.ability && !who.abilityOff && ABILITIES[who.ability]?.noItem) return null;
  if (def.berry) {
    const foe = who.foe;
    if (foe?.alive && foe.ability && !foe.abilityOff && ABILITIES[foe.ability]?.unnerve) return null;
  }
  return id;
}

/** 이 포켓몬이 지닌 도구의 효과만 (특성은 빼고). 효과가 없으면 빈 효과 */
export function itemEffectOf(who: Pokemon): AbilityEffect {
  const id = activeItem(who);
  return id ? ITEMS[id].effect : NONE;
}

/**
 * 이 포켓몬에게 지금 적용되는 효과: 특성의 효과와 지닌 도구의 효과를 합친 것.
 * @param attacker 이 포켓몬을 공격하는 쪽. 틀깨기류면 이 포켓몬의 특성을 무시한다 (도구는 무시하지 못한다).
 */
export function effectOf(who: Pokemon, attacker?: Pokemon | null): AbilityEffect {
  const item = activeItem(who);
  const itemFx = item ? ITEMS[item].effect : NONE;
  const ignored =
    attacker &&
    attacker !== who &&
    !itemFx.abilityShield &&
    (Boolean(effectOf(attacker).moldBreaker) || attacker.statusIgnoresAbility);
  const ability = who.ability && !who.abilityOff && !who.abilitySuppressed && !ignored ? who.ability : null;
  const abilityFx = ability ? (ABILITIES[ability] ?? NONE) : NONE;
  if (itemFx === NONE || abilityFx === NONE) return itemFx === NONE ? abilityFx : itemFx;
  // 합친 결과는 특성이나 도구가 바뀔 때만 다시 만든다 (AI 가 매 틱 여러 번 부른다).
  const cache = who.fxCache;
  if (cache.ability === ability && cache.item === item && cache.effect) return cache.effect;
  cache.ability = ability;
  cache.item = item;
  cache.effect = combine(abilityFx, itemFx);
  return cache.effect;
}

/** 둘 중 하나라도 습기를 가졌는지 */
export function dampActive(a: Pokemon, b: Pokemon): boolean {
  return Boolean(effectOf(a).noExplosion || effectOf(b).noExplosion);
}

/** 다른 특성으로 바뀔 수 있는 특성인지 (트레이스·미라 등이 쓴다) */
export function replaceable(id: string | null): boolean {
  return canReplace(id);
}
