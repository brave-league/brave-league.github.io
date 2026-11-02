// 공격기 한 번의 피해에 들어가는 값들을 한 곳에서 구한다.
// 실제 판정(game.ts)과 AI 의 예상(ai.ts)이 같은 계산을 쓰도록 여기에 모았다.
import { effectOf, itemEffectOf, type AbilityEffect, type HitCtx } from './abilities';
import { TERRAIN_INFO, WEATHER_INFO, strongWeatherBlocks, strongWindsEff, terrainNow, weatherNow } from './climate';
import { DATA, STRUGGLE_ID, movePower, typeMultiplier } from './data';
import { FIELD, screenReduction } from './field';
import { dealsFullDamage } from './fullDamage';
import { itemMoveType } from './forms';
import { flingPower } from './items';
import { hasCat, type MoveDef } from './moveParser';
import type { Pokemon } from './pokemon';
import { STATS } from './stats';

export interface HitInfo extends HitCtx {
  /** 타입 상성이나 상대의 특성 때문에 통하지 않는다 */
  immune: boolean;
  /** 특성을 반영한 위력 */
  power: number;
  attack: number;
  defense: number;
  /** 자속·상성·화상·받는 쪽 특성을 곱한 배율 (급소면 그 배율까지) */
  modifier: number;
  /** 급소에 맞은 것으로 계산했는지 */
  crit: boolean;
}

/** 급소율 단계별 확률 (원작과 같다) */
const CRIT_CHANCES = [1 / 24, 1 / 8, 1 / 2, 1];

/**
 * 일격기의 명중률 (0~100). 명중·회피 랭크와 특성·도구의 명중 보정을 받지 않는다.
 * 자신보다 레벨이 높은 상대나, 그 일격기가 통하지 않는 타입(절대영도는 얼음)에게는 0 이다.
 * @returns 0 이면 판정 자체가 성립하지 않는다 (챔피언스의 "효과가 없다")
 */
export function ohkoAccuracy(user: Pokemon, target: Pokemon, move: MoveDef): number {
  if (!move.ohko) return 0;
  if (user.level < target.level) return 0;
  if (move.ohkoImmuneType && target.types.includes(move.ohkoImmuneType)) return 0;
  // 챔피언스처럼 레벨 차이로 확률을 가산하지 않고 고정한다 (레벨이 높은 상대에게는 위에서 걸러진다).
  return move.id === 'sheercold' && !user.types.includes('Ice')
    ? STATS.ohkoAccuracyNonIce
    : STATS.ohkoAccuracy;
}

/** user 가 target 에게 move 를 맞혔을 때 급소에 맞을 확률 (0~1) */
export function critChance(user: Pokemon, target: Pokemon, move: MoveDef): number {
  if (move.category === 'Status' || move.fixedDamage !== null || move.damageKind !== null || move.counter !== null) return 0;
  const mine = effectOf(user);
  if (effectOf(target, user).noCrit) return 0;
  if (user.sureCritTicks > 0 || move.critStage >= 3 || mine.alwaysCrit?.(user, target)) return 1;
  const stage = move.critStage + (mine.critStage ?? 0) + (user.critBoostTicks > 0 ? user.critBoost : 0);
  return CRIT_CHANCES[Math.min(CRIT_CHANCES.length - 1, Math.max(0, stage))];
}

const AURA_BOOST = 1.33;
const AURA_BROKEN = 0.75;

/**
 * user 가 target 에게 move 를 맞혔을 때의 피해 계산 재료. 특성의 배율과 무효가 반영돼 있다.
 * @param crit 급소에 맞은 것으로 계산한다: 피해가 늘고, 때리는 쪽의 내려간 공격 랭크와
 *   맞는 쪽의 올라간 방어 랭크를 무시한다.
 * @param index 이 기술의 몇 번째 타격인지 (0 부터). 부자유친의 두 번째 타격은 위력이 1/4 이 된다.
 * @param extraPower 이번 타격에만 곱하는 위력 배율 (변덕레이저의 2배 난수 등). 기본 1.
 */
export function hitInfo(user: Pokemon, target: Pokemon, move: MoveDef, crit = false, index = 0, extraPower = 1): HitInfo {
  const mine = effectOf(user);
  // 상대의 특성을 무시하는 기술 (메테오드라이브·섀도레이·포톤가이저)
  const theirs = move.ignoreAbility ? itemEffectOf(target) : effectOf(target, user);
  const typeless = move.id === STRUGGLE_ID;

  // 메가솔라: 이 포켓몬이 쓰는 기술은 실제 날씨와 상관없이 쾌청으로 친다 (2026-10-31)
  const weather = mine.sunMoves ? 'sun' : weatherNow();
  const terrain = terrainNow();
  // 지닌 도구로 타입이 바뀌는 기술: 심판의뭉치·멀티어택(플레이트) · 테크노버스터(카세트) · 덩굴방망이(가면) (src/game/forms.ts)
  let type = (!typeless && (itemMoveType(user.item, move) ?? mine.moveType?.(move))) || move.type;
  // 감전: 이번 턴에 쓰는 기술이 전기 타입이 된다.
  if (user.electrifyTicks > 0 && move.category !== 'Status') type = 'Electric';
  // 웨더볼·대지의파동: 날씨·필드가 있으면 그 타입이 되고 위력이 두 배다.
  let climatePower = 1;
  if (move.env.weatherBall && weather) {
    type = WEATHER_INFO[weather].type;
    climatePower = 2;
  } else if (move.env.terrainPulse && terrain && user.grounded) {
    type = TERRAIN_INFO[terrain].type;
    climatePower = 2;
  }
  // 배짱: 노말·격투 기술이 고스트 타입을 무시하고 맞는다.
  let defenderTypes =
    mine.hitsGhost && (type === 'Normal' || type === 'Fighting')
      ? target.types.filter((t) => t !== 'Ghost')
      : target.types;
  // 검은철구: 땅에 끌려 내려와서, 비행 타입이어도 땅 기술을 보통으로 받는다.
  // 사우전드애로에 맞아 지면에 묶인 상대도 같은 방식으로 비행 타입을 빼고 계산한다.
  if (type === 'Ground' && (theirs.grounded || target.groundedTicks > 0)) {
    defenderTypes = defenderTypes.filter((t) => t !== 'Flying');
  }
  // 사우전드애로: 비행 타입의 면역을 무시하고 첫 타격부터 맞는다.
  if (type === 'Ground' && move.id === 'thousandarrows') {
    defenderTypes = defenderTypes.filter((t) => t !== 'Flying');
  }
  // 중력: 떠 있는 포켓몬도 땅에 끌려 내려온다 (비행 타입도 땅 기술을 보통으로 받는다).
  if (FIELD.gravity > 0 && type === 'Ground') defenderTypes = defenderTypes.filter((t) => t !== 'Flying');
  // 꿰뚫어보기·냄새구별: 노말·격투 기술이 고스트의 면역을 무시한다.
  if (target.identifiedTicks > 0 && (type === 'Normal' || type === 'Fighting')) {
    defenderTypes = defenderTypes.filter((t) => t !== 'Ghost');
  }
  let eff = typeless ? 1 : typeMultiplier(type, defenderTypes);
  // 프리즈드라이: 얼음 타입인데도 물 타입에 효과가 굉장하다 (원작은 물에 2배).
  if (move.superEffectiveWater && type === 'Ice' && target.types.includes('Water')) {
    eff = typeMultiplier(type, defenderTypes.filter((t) => t !== 'Water')) * 2;
  }
  // 전자부유·텔레키네시스: 땅에서 떠 있어 땅 타입 기술을 받지 않는다 (중력 중에는 내려온다).
  if (type === 'Ground' && FIELD.gravity <= 0 && (target.magnetRiseTicks > 0 || target.telekinesisTicks > 0)) {
    eff = 0;
  }
  // 겨냥표적: 타입 상성으로 효과가 없던 것을, 그 타입만 빼고 계산한 배율로 받는다.
  if (eff === 0 && theirs.ringTarget) {
    eff = typeMultiplier(type, defenderTypes.filter((t) => typeMultiplier(type, [t]) !== 0));
  }
  // 델타스트림의 난기류: 비행 타입의 약점이 없어진다 (2026-11-02 메가레쿠쟈)
  if (!typeless) eff = strongWindsEff(type, defenderTypes, eff, typeMultiplier);
  const physical = move.category === 'Physical';
  const hit: HitCtx = {
    user,
    target,
    move,
    index,
    type,
    physical,
    contact: move.contact === 'contact' && !noContact(mine, move),
    eff,
  };

  // 사우전드애로는 비행 타입뿐 아니라 부유(리비테이트)·전자부유·텔레키네시스로 떠 있는 상대도 맞는다.
  // 이미 지면에 묶인 상대(사우전드애로·검은철구·중력)에게는 부유가 풀린 것으로 본다.
  const bypassAirborne =
    type === 'Ground' && Boolean(theirs.airborne) && (move.id === 'thousandarrows' || target.grounded);
  const immune =
    eff === 0 ||
    (move.ohkoImmuneType !== null && target.types.includes(move.ohkoImmuneType)) ||
    (theirs.absorb?.type === type && !(bypassAirborne || (FIELD.gravity > 0 && type === 'Ground'))) ||
    (Boolean(theirs.immune?.(hit)) && !bypassAirborne) ||
    powderBlocked(target, move) ||
    // 끝의대지(쾌청)는 물, 시작의바다(비)는 불꽃 공격기를 막는다 (원시회귀, 2026-10-28)
    (move.category !== 'Status' && strongWeatherBlocks(type));

  // 내던지기의 위력은 던지는 도구가, 무게 기술의 위력은 두 포켓몬의 몸무게가 정한다.
  const base = move.weightPower
    ? weightPowerOf(user, target, move)
    : move.item.fling
      ? flingPower(user.item, DATA.items[user.item ?? '']?.kind === 'berry')
      : movePower(move, user, target);
  let power = (base + teamPower(user, move)) * (mine.power?.(hit) ?? 1) * climatePower;
  // 보복: 동료가 쓰러진 직후면 두 배. 따라가때리기: 교체해 나가는 상대를 때릴 때 세진다.
  if (move.switch.retaliate && user.squad.avenge > 0) power *= 2;
  if (move.switch.pursuit && user.pursuing) power *= STATS.pursuitPower;
  power *= climateMultiplier(user, target, move, type);
  // 이번 타격에만 붙는 난수 배율 (변덕레이저).
  power *= extraPower;
  // 잠깨움뺨치기·정신차리기: 잠든/마비된 상대에게 두 배.
  if (move.id === 'wakeupslap' && target.ailment === 'slp') power *= 2;
  if (move.id === 'smellingsalts' && target.ailment === 'par') power *= 2;
  // G의힘: 중력 중에는 1.5배.
  if (move.id === 'gravapple' && FIELD.gravity > 0) power *= 1.5;
  // 물놀이·흙놀이: 불꽃·전기 기술의 위력이 1/3 이 된다.
  if (FIELD.watersport > 0 && type === 'Fire') power /= 3;
  if (FIELD.mudsport > 0 && type === 'Electric') power /= 3;
  // 타격마다 위력이 오르는 연속 공격 (트리플악셀·트리플킥)
  if (move.powerPerHit) power += move.powerPerHit * index;
  // 타격마다 위력이 배로 늘어나는 연속 공격 (구르기·아이스볼)
  if (move.powerPerHitDouble) power *= 2 ** index;
  // 사용자의 랭크가 오른 만큼 세지는 기술 (기어오르기·어시스트파워)
  if (move.powerPerBoost) {
    const boosts = (['atk', 'def', 'spa', 'spd', 'spe'] as const).reduce(
      (sum, stat) => sum + Math.max(0, user.stages[stat]),
      0,
    );
    power += move.powerPerBoost * boosts;
  }
  // 조건에 따라 위력이 달라지는 기술
  if (move.powerIfTargetStatus && target.ailment !== null) power *= move.powerIfTargetStatus;
  if (move.powerIfUserStatus && user.ailment !== null) power *= move.powerIfUserStatus;
  if (move.powerIfTargetLow && target.hp <= target.maxHp / 2) power *= move.powerIfTargetLow;
  if (move.powerIfTargetDamaged && target.damagedTicks > 0) power *= move.powerIfTargetDamaged;
  if (move.powerIfUserDamaged && user.damagedTicks > 0) power *= move.powerIfUserDamaged;
  if (move.powerIfStatLowered && user.statLoweredTicks > 0) power *= move.powerIfStatLowered;
  if (move.powerIfLastFailed && user.lastMoveFailed) power *= move.powerIfLastFailed;
  // 같은 기술을 되풀이할수록 세진다 (에코보이스·구르기)
  if (move.powerConsecutive > 1) {
    power *= move.powerConsecutive ** Math.max(0, Math.min(5, user.consecutiveUses - 1));
  }
  // 타르샷: 불꽃 기술에 약해진다.
  if (move.type === 'Fire' && target.tarTicks > 0) power *= 2;
  // 충전: 다음 전기 기술이 세진다.
  if (type === 'Electric' && user.electricChargeTicks > 0) power *= 2;
  // 탁쳐서떨구기: 상대가 도구를 들고 있으면 세진다 (AI 는 아직 드러나지 않은 도구는 모른다).
  if (move.item.bonusIfItem && target.item && !target.itemMasked) power *= move.item.bonusIfItem;
  // 애크러뱃: 빈손이면 세진다.
  if (move.item.noItemBoost && !user.item) power *= move.item.noItemBoost;
  if (mine.sheerForce && hasSecondary(move)) power *= 1.3;
  // 오라: 필드의 누구든 가지고 있으면 그 타입 기술이 전부 세진다.
  const both = [mine, effectOf(target)];
  if (both.some((effect) => effect.aura === type)) {
    power *= both.some((effect) => effect.auraBreak) ? AURA_BROKEN : AURA_BOOST;
  }

  const attackKey = move.usesUserDef ? 'def' : physical ? 'atk' : 'spa';
  // 원더룸: 방어와 특수방어가 뒤바뀐다.
  const defenseKey =
    move.defenseNotSpDef || FIELD.wonderRoom > 0 ? (physical ? 'spd' : 'def') : physical ? 'def' : 'spd';
  const attackStat = move.usesTargetAtk ? target : user;
  const attack = attackStat.stat(
    attackKey,
    move.ignoreStages || Boolean(theirs.ignoreStages) || (crit && attackStat.stages[attackKey] < 0),
  );
  // 모래바람에서는 바위 타입의 특수방어가, 눈에서는 얼음 타입의 방어가 오른다.
  const sheltered =
    (weather === 'sand' && !physical && target.types.includes('Rock')) ||
    (weather === 'snow' && physical && target.types.includes('Ice'));
  const defense =
    target.stat(defenseKey, move.ignoreStages || Boolean(mine.ignoreStages) || (crit && target.stages[defenseKey] > 0)) *
    (target.ability !== user.ability ? (mine.foeDefense?.(physical) ?? 1) : 1) *
    (sheltered ? STATS.weatherDefense : 1);

  const stab = !typeless && user.types.includes(type) ? (mine.stab ?? 1.5) : 1;
  const burn = physical && user.ailment === 'brn' && !mine.ignoreBurnDrop ? 0.5 : 1;
  const critical = crit ? STATS.critMultiplier * (mine.critDamage ?? 1) : 1;
  // 리플렉터·빛의장막: 맞는 쪽에 걸려 있으면 그 분류의 피해가 절반이 된다.
  const screen = screenReduction(target.side, physical);
  // 대검돌격: 기술을 쓴 쪽이 다음 턴까지 받는 피해가 2배가 된다.
  const exposed = target.exposedTicks > 0 ? 2 : 1;
  // 원작 그대로의 피해를 주는 기술은 baseDamage 가 마지막에 곱하는 피해 배율을 되돌린다.
  const fullDamage = dealsFullDamage(move.id) ? 1 / STATS.damageScale : 1;
  const modifier = stab * eff * burn * critical * screen * exposed * fullDamage * (theirs.damage?.(hit) ?? 1);

  return { ...hit, immune, power, attack, defense, modifier, crit };
}

/** 자신의 기술을 접촉으로 치지 않는지 (원격은 모든 기술, 펀치글러브는 펀치 계열만) */
function noContact(effect: AbilityEffect, move: MoveDef): boolean {
  const rule = effect.noContact;
  return typeof rule === 'function' ? rule(move) : Boolean(rule);
}

/** 가루·포자 계열 기술이 통하지 않는지 (풀타입·방진·안전고글) */
function powderBlocked(target: Pokemon, move: MoveDef): boolean {
  if (!hasCat(move, 'powder')) return false;
  return effectOf(target).powderImmune || target.types.includes('Grass');
}

/**
 * 피해를 계산하지 않는 기술(변화기)의 특성·도구 판정에 쓰는 정보.
 * 변화기는 위력과 상성을 따지지 않으므로 타입·계열·접촉만 채워서 넘긴다.
 */
export function traitCtx(user: Pokemon, target: Pokemon, move: MoveDef): HitCtx {
  const mine = effectOf(user);
  return {
    user,
    target,
    move,
    index: 0,
    type: itemMoveType(user.item, move) ?? mine.moveType?.(move) ?? move.type,
    physical: move.category === 'Physical',
    contact: move.contact === 'contact' && !noContact(mine, move),
    eff: 1,
  };
}

/**
 * 상대의 특성·도구·타입 때문에 이 기술이 아예 통하지 않는지.
 * 변화기에 쓰려고 만든 것이라 타입 상성은 보지 않는다 (변화기에는 상성이 없다).
 */
export function traitBlocked(user: Pokemon, target: Pokemon, move: MoveDef): boolean {
  if (powderBlocked(target, move)) return true;
  return Boolean(effectOf(target, user).immune?.(traitCtx(user, target, move)));
}

/** 몸무게로 위력이 정해지는 기술의 위력 (풀묶기·안다리걸기·헤비봄버·히트스탬프) */
function weightPowerOf(user: Pokemon, target: Pokemon, move: MoveDef): number {
  // 상대가 무거울수록 세진다: 10kg 미만 20 / 25kg 미만 40 / 50kg 미만 60 / 100kg 미만 80 /
  // 200kg 미만 100 / 그 이상 120.
  if (move.weightPower === 'target') {
    const kg = target.weightKg;
    return kg < 10 ? 20 : kg < 25 ? 40 : kg < 50 ? 60 : kg < 100 ? 80 : kg < 200 ? 100 : 120;
  }
  // 내가 상대보다 무거울수록 세진다: 무게비 2 미만 40 / 3 미만 60 / 4 미만 80 / 5 미만 100 / 그 이상 120.
  const ratio = user.weightKg / Math.max(0.1, target.weightKg);
  return ratio >= 5 ? 120 : ratio >= 4 ? 100 : ratio >= 3 ? 80 : ratio >= 2 ? 60 : 40;
}

/** 성묘는 쓰러진 동료 수만큼 위력이 붙고(최대 100번까지), 집단구타는 힘을 보태는 팀원들의 공격으로 위력이 정해진다. */
function teamPower(user: Pokemon, move: MoveDef): number {
  const what = move.switch;
  if (what.faintPower) return what.faintPower * Math.min(100, user.squad.faints);
  if (what.beatUp) {
    // 원작은 한 방마다 그 팀원의 공격 종족값으로 정한다 (5 + 종족값/10). 여기서는 그 평균으로 매 타를 친다.
    const helpers = user.helpers;
    return helpers.reduce((sum, p) => sum + 5 + p.build.base.atk / 10, 0) / helpers.length;
  }
  return 0;
}

/** 그래스필드에서 땅에 닿아 있는 상대에게 절반이 되는 기술 */
const QUAKE_MOVES = new Set(['earthquake', 'bulldoze', 'magnitude']);

/** 날씨와 필드가 이 기술의 위력에 곱하는 값 (type 은 특성·웨더볼로 바뀐 뒤의 타입) */
function climateMultiplier(user: Pokemon, target: Pokemon, move: MoveDef, type: string): number {
  // 메가솔라: 이 포켓몬의 기술은 쾌청으로 계산한다 (웨더볼 타입도 hitInfo 에서 이미 정해졌다).
  const weather = effectOf(user).sunMoves ? 'sun' : weatherNow();
  const terrain = terrainNow();
  let mult = 1;
  // 만능우산을 든 상대에게는 쾌청·비가 불꽃·물 기술의 위력을 바꾸지 못한다.
  if (effectOf(target, user).ignoreSunRain) {
    // (필드의 효과는 그대로 받는다.)
  } else if (weather === 'sun') {
    if (type === 'Fire') mult *= STATS.weatherBoost;
    if (type === 'Water') mult *= move.env.sunWater ? STATS.weatherBoost : STATS.weatherWeaken;
  } else if (weather === 'rain') {
    if (type === 'Water') mult *= STATS.weatherBoost;
    if (type === 'Fire') mult *= STATS.weatherWeaken;
  }
  if (terrain) {
    // 필드의 힘은 땅에 닿아 있는 쪽만 받는다.
    if (type === TERRAIN_INFO[terrain].type && terrain !== 'misty' && user.grounded) {
      mult *= STATS.terrainBoost;
    }
    if (terrain === 'misty' && type === 'Dragon' && target.grounded) mult *= 0.5;
    if (terrain === 'grassy' && target.grounded && QUAKE_MOVES.has(move.id)) mult *= 0.5;
    const boost = move.env.terrainPower;
    if (boost && boost.terrain === terrain) {
      const who = boost.who === 'user' ? user : boost.who === 'target' ? target : null;
      if (!who || who.grounded) mult *= boost.mult;
    }
  }
  return mult;
}

/**
 * 우격다짐이 지우는 부가효과가 있는 공격기인지: 상대에게 거는 상태이상·랭크 변화,
 * 자신의 랭크가 오르는 효과. (오버히트처럼 자신의 랭크가 내려가는 것은 부가효과가 아니다.)
 */
export function hasSecondary(move: MoveDef): boolean {
  return (
    move.ailments.length > 0 ||
    move.flinch > 0 ||
    move.stages.some((s) => s.target === 'foe' || s.amount > 0)
  );
}

