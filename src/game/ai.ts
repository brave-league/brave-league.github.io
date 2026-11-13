import {
  CORNER_TURN_TICKS,
  PRESSED_STRAFE,
  RETREAT_FLOOR,
  RETREAT_ROOM,
  RETREAT_SPEED_SCALE,
  STRAFE_FLIP_MAX,
  STRAFE_FLIP_MIN,
  WALL_FLIP_HOLD,
  WALL_FLIP_SUSTAIN,
  WALL_MARGIN,
  WALL_PIN,
  WALL_PUSH,
} from '../config';
import { effectOf } from './abilities';
import { baseDamage, stageMultiplier } from './build';
import {
  STRUGGLE_ID,
  damageKindOf,
  fixedDamageOf,
  isMelee,
  meleeStyle,
  moveCooldown,
  moveDashSpeed,
  moveProjectileSpeed,
  moveTrapTicks,
  moveRadius,
  rangedStyle,
} from './data';
import { CLIMATE, SAND_IMMUNE_TYPES } from './climate';
import { FIELD } from './field';
import { critChance, hitInfo, ohkoAccuracy } from './hit';
import { ITEMS } from './items';
import { fieldBox } from './maps';
import type { Hazard, MoveDef, StageKey } from './moveParser';
import { entryCostOf, type DashPlan, type Intent, type Pokemon } from './pokemon';
import { STATS } from './stats';
import { matchup } from './teamAi';
import { TACTIC_TUNING } from './tactics';

const STOP: Intent = { moveX: 0, moveY: 0, speedScale: 1, useMove: null, dash: null };

// ---- 대쉬 (기술이 아닌 이동 기믹: 피하거나 거리를 좁히는 데만 쓴다) ----
/**
 * 날아오는 기술이 이만큼 남았을 때부터 대쉬를 볼지 (틱). 무적이 없어서 "맞을 자리에 없어야"
 * 피할 수 있으므로, 남은 시간이 짧으면 늦었다고 보고 뛰지 않는다.
 */
const DASH_THREAT_LEAD = 11;
/**
 * 비켜설 시간이 이만큼은 남아야 뛴다 (틱). 옆으로 명중 반경(46px)을 벗어나야 맞지 않는데
 * 대쉬는 14px/틱이라 4틱이면 56px 를 간다. 늦게 알아챈 판단은 대쉬를 아끼고 그대로 맞는다.
 */
const DASH_DODGE_MIN_LEAD = 4;
/** 위협을 알아채고 뛸 확률 (틱마다). 완벽하게 피하지는 못한다 */
const DASH_DODGE_REACT = 0.22;
/** 신중하게: 더 잘 피한다 (비켜설 자리를 만들며 싸우는 작전) */
const DASH_DODGE_REACT_CAREFUL = 0.4;
/**
 * 달려드는 근접기를 흘리려고 뒤로 뛸 확률 (틱마다). 시전을 보고도 못 알아채는 경우가 있어야 해서
 * 낮게 잡는다: 발동까지 남은 10틱 동안 굴리므로 이 값이면 들어오는 근접기의 절반쯤은 시도한다
 * (0.1 이면 거의 다 뛰어서, 대쉬를 쓸 수 있는 쪽이 근접 대면을 독식했다). 자주 뛰면 대쉬가 말라서
 * 정작 날아오는 기술을 못 피한다는 뜻도 있다.
 * 무적이 없어진 지금은 벌어지는 속도(14-9 = 5px/틱)만으로 손이 닿는 거리(134px)를 넘어야 하므로,
 * 선딜이 짧아 아직 달려들지 못한 근접기만 흘릴 수 있다 (피카츄 미러에서 1858번의 근접 타격 중
 * 151번 뛰어 143번 흘렸고, 이상해꽃·한카리아스처럼 오래 달려드는 쪽은 못 벗어나서 아예 뛰지 않는다).
 */
const DASH_BACK_REACT = 0.04;
const DASH_BACK_REACT_CAREFUL = 0.08;
/** 달려드는 근접기의 발동이 이만큼 남았을 때부터 뒤로 뛸지 본다 (틱). 대쉬가 끝나기 전에 닿는다 */
const DASH_BACK_LEAD = STATS.dashTicks;
/** 걸어서 이 틱보다 오래 걸릴 때만 거리 좁히기에 대쉬를 쓴다 (0.6초) */
const DASH_CLOSE_TICKS = 35;
/** 원거리 기술로 다가갈 때, 지나쳐 붙어 버리지 않도록 남겨 둘 최소 거리 (px) */
const DASH_NEAR_LIMIT = 140;

/** 스피드·명중·회피는 피해로 환산하기 어려워서, 이 랭크까지만 올리거나 내릴 가치가 있다고 본다. */
const STAGE_GOAL = 2;
/** 기술 한 번을 쓰고 다음 기술을 쓸 수 있을 때까지의 대략적인 시간 */
const STAGE_CYCLE_TICKS = STATS.cooldown + STATS.attackWindup + STATS.attackRecover;

/**
 * 앞으로 ticks 동안 이 분류의 공격기를 대략 몇 번 쓸 수 있는지.
 * 공통 쿨타임만 보면 쉬지 않고 쓰는 횟수가 나오지만, 실제로는 기술마다 자기 쿨타임이 있어서 훨씬 적다.
 */
function attacksWithin(attacker: Pokemon, ticks: number, category?: 'Physical' | 'Special'): number {
  let byMoves = 0;
  attacker.moves.forEach((move) => {
    if (move.category === 'Status' || (category && move.category !== category)) return;

    byMoves += Math.ceil(ticks / Math.max(1, moveCooldown(move)));
  });
  return Math.min(ticks / STAGE_CYCLE_TICKS, byMoves);
}
/** 상태이상별 가치 (상대 HP 대비 피해로 환산한 감각적인 값) */
const AILMENT_VALUE: Record<string, number> = {
  // 맞으면 깨므로, 확정 한 방이나 끊기지 않는 변화기 한 번을 버는 정도의 가치다.
  slp: 0.4,
  frz: 0.6,
  par: 0.4,
  tox: 0.4,
  brn: 0.35,
  psn: 0.3,
  confusion: 0.3,
};

/** 도구 하나를 없애거나 빼앗거나 되살리는 것의 가치 (상대 HP 대비 피해로 환산) */
const ITEM_VALUE = 0.08;
/** 상대를 묶어 두는 것 자체의 가치 (상대 HP 대비 피해로 환산). 구속 피해는 따로 더한다 */
const ROOT_VALUE = 0.05;
/** 씨뿌리기처럼 남은 싸움 내내 이어지는 피해의 가치. 몇 번 돌 것으로 보는지 */
const LINGER_TURNS = 3;
/** 지속 회복(아쿠아링·뿌리박기)이 몇 번 돌 것으로 보는지 */
const REGEN_TURNS = 4;
/** 묶여 있거나 씨앗이 심겼을 때, 그것을 푸는 기술(고속스핀)의 점수 배율 */
const FREE_FAVOR = 1.5;

/** 풀죽음이 100% 일 때 공격기의 가치를 이만큼 더 쳐 준다 (상대의 다음 행동을 늦추는 값) */
const FLINCH_VALUE = 0.3;
/**
 * 방어류: 막아야 할 공격을 봤을 때 틱마다 방어를 쓰기 시작할 확률. 근접기는 발동까지 10틱쯤이라
 * 0.12 면 70% 쯤 막고, 날아오는 데 0.4초쯤 걸리는 투사체는 대부분 막는다. 신중하게 작전이면 더 잘 반응한다.
 */
const GUARD_REACT = 0.07;
const GUARD_REACT_CAREFUL = 0.14;
/** 버티기는 HP 가 이 비율 이하일 때만 쓴다 */
const ENDURE_HP = 0.35;

/** 상대가 잠들어 있을 때 변화기의 점수에 곱하는 값 */
const ASLEEP_SETUP_FAVOR = 2;

/** 이번에 구현한 변화기들의 값 (상대 HP 대비 피해로 환산한 감각적인 값) */
const SIDE_FIELD_VALUE: Record<'reflect' | 'lightscreen' | 'safeguard' | 'tailwind', number> = {
  reflect: 0.5,
  lightscreen: 0.5,
  safeguard: 0.3,
  tailwind: 0.35,
};
const SUBSTITUTE_VALUE = 0.4;
const TAUNT_VALUE = 0.3;
const ENCORE_VALUE = 0.35;
const TRICK_ROOM_VALUE = 0.45;
/** 일격기가 맞았을 때의 가치 (상대 HP 대비). 한 마리가 쓰러지므로 크게 본다. */
const OHKO_VALUE = 1.3;
/** 록온으로 다음 기술을 확정 명중시킬 때 얻는 가치의 상한 */
const LOCK_ON_VALUE = 0.5;

/** 벽에 대한 정보: 안쪽으로 미는 힘, 바깥 방향, 코너 여부 */
interface WallProbe {
  /** 안쪽으로 미는 벡터 (성분마다 0 ~ 1) */
  pushX: number;
  pushY: number;
  /** 벽 바깥 방향 (-1 / 0 / 1) */
  outX: number;
  outY: number;
  /** 벽에 얼마나 눌렸는지 (1 = 완전히 붙음, 0 = 여유) */
  blocked: number;
  /** 두 축 모두 벽에 닿은 코너인지 */
  corner: boolean;
}

/** 벽에 가까울수록 필드 안쪽으로 미는 벡터 */
function wallProbe(self: Pokemon): WallProbe {
  let pushX = 0;
  let pushY = 0;
  let outX = 0;
  let outY = 0;
  // 벽 = 지금 맵의 이동 가능 범위(박스). 맵마다 다르다.
  const field = fieldBox();
  const left = self.x - field.left;
  const right = field.right - self.x;
  const top = self.y - field.top;
  const bottom = field.bottom - self.y;
  if (left < WALL_MARGIN) {
    pushX += 1 - left / WALL_MARGIN;
    outX = -1;
  } else if (right < WALL_MARGIN) {
    pushX -= 1 - right / WALL_MARGIN;
    outX = 1;
  }
  if (top < WALL_MARGIN) {
    pushY += 1 - top / WALL_MARGIN;
    outY = -1;
  } else if (bottom < WALL_MARGIN) {
    pushY -= 1 - bottom / WALL_MARGIN;
    outY = 1;
  }
  return { pushX, pushY, outX, outY, blocked: Math.hypot(pushX, pushY), corner: outX !== 0 && outY !== 0 };
}

/** (x, y) 에서 (dx, dy) 방향으로 벽까지 남은 거리 (px). 벽을 향하지 않으면 무한대 */
function roomAhead(x: number, y: number, dx: number, dy: number): number {
  const field = fieldBox();
  let room = Infinity;
  if (dx < 0) room = Math.min(room, (x - field.left) / -dx);
  else if (dx > 0) room = Math.min(room, (field.right - x) / dx);
  if (dy < 0) room = Math.min(room, (y - field.top) / -dy);
  else if (dy > 0) room = Math.min(room, (field.bottom - y) / dy);
  return room;
}

/**
 * 벽 밖으로 나가는 성분을 지운다 (벽을 따라 미끄러짐).
 * 벽에 닿을 만큼 붙었을 때만 지우므로, 벽 근처에 있는 상대에게 다가가는 것은 막지 않는다.
 * 코너에서 완전히 막혀 남는 성분이 없으면 벽을 따라 돌아 나가는 방향을 더하는데,
 * 그 방향은 상대와 멀어지는 쪽으로 고르고 한동안 유지해서 매 틱 결정이 뒤집히지 않게 한다.
 */
function slideInField(self: Pokemon, probe: WallProbe, tx: number, ty: number, vx: number, vy: number): [number, number] {
  const field = fieldBox();
  let x = vx;
  let y = vy;
  if (probe.outX < 0 && self.x - field.left <= WALL_PIN) x = Math.max(x, 0);
  else if (probe.outX > 0 && field.right - self.x <= WALL_PIN) x = Math.min(x, 0);
  if (probe.outY < 0 && self.y - field.top <= WALL_PIN) y = Math.max(y, 0);
  else if (probe.outY > 0 && field.bottom - self.y <= WALL_PIN) y = Math.min(y, 0);
  if (Math.hypot(x, y) > 0.25) {
    // 막혀 있지 않으면 코너에서 정한 방향은 버린다 (다음에 막히면 그때 다시 고른다).
    self.cornerTicks = 0;
    return [x, y];
  }

  // 코너: 벽을 따라 두 방향으로 돌 수 있다. 상대와 멀어지는 쪽을 고른다.
  const options: [number, number][] = probe.corner
    ? [
        [-probe.outX, 0],
        [0, -probe.outY],
      ]
    : [
        [-probe.outY, probe.outX],
        [probe.outY, -probe.outX],
      ];
  if (self.cornerTicks <= 0) {
    let best = 0;
    let bestScore = -Infinity;
    options.forEach(([ox, oy], i) => {
      const score = ox * -tx + oy * -ty;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    self.cornerPick = best;
    self.cornerTicks = CORNER_TURN_TICKS;
  }
  self.cornerTicks--;
  const [ox, oy] = options[self.cornerPick] ?? options[0];
  return [x + ox, y + oy];
}

/** 공격기 한 번의 가치: 상대 최대 HP 대비 예상 피해 비율 */
function attackScore(self: Pokemon, foe: Pokemon, move: MoveDef): number {
  // 카운터 계열: 최근에 맞은 피해를 돌려주는 기술이라 그 기록이 남아 있을 때만 값이 있다.
  if (move.counter) {
    const taken = self.lastTaken;
    if (!taken || self.counterTicks <= 0) return 0;
    if (move.counter.kind === 'physical' && !taken.physical) return 0;
    if (move.counter.kind === 'special' && taken.physical) return 0;
    const accuracy = (move.accuracy ?? 100) / 100;
    return (taken.damage * move.counter.multiplier * accuracy) / foe.maxHp;
  }
  // 실제 판정과 같은 계산이라 타입 상성과 특성(무효·배율)이 함께 반영된다.
  const info = hitInfo(self, foe, move);
  if (info.immune) return 0;
  // 일격기: 위력이 0 이라 피해 공식으로는 값이 잡히지 않는다. 맞힐 확률만큼 한 마리분의 가치를 본다.
  if (move.ohko) {
    const chance = ohkoAccuracy(self, foe, move) / 100;
    return chance * OHKO_VALUE;
  }
  const physical = info.physical;
  const { maxHits, parentalBond } = effectOf(self);
  // 부자유친: 한 번만 때리는 공격기를 두 번 때린다 (두 번째 타격의 위력이 1/4 이라 합치면 1.25배).
  const bond = parentalBond && move.hits[1] === 1 && move.category !== 'Status' && move.id !== STRUGGLE_ID;
  const hits = maxHits ? move.hits[1] : bond ? 1 + STATS.parentalBondSecond : (move.hits[0] + move.hits[1]) / 2;
  const damage =
    move.damageKind !== null
      ? damageKindOf(move, self, foe, false)
      : move.fixedDamage !== null
        ? fixedDamageOf(move, self)
        : baseDamage(self.level, info.power, info.attack, info.defense, info.modifier * 0.925);
  let score = (damage * hits * ((move.accuracy ?? 100) / 100)) / foe.maxHp;
  // 클리어스모그: 상대의 올라간 랭크를 지우는 값.
  if (move.clearStages) {
    const gained = (Object.values(foe.stages) as number[]).reduce((sum, stage) => sum + Math.max(0, stage), 0);
    score += gained * 0.05;
  }
  // 급소의 기댓값과 풀죽음의 가치
  score *= 1 + critChance(self, foe, move) * (STATS.critMultiplier - 1);
  if (move.flinch > 0 && !effectOf(foe, self).noFlinch) score *= 1 + move.flinch * FLINCH_VALUE;
  // 구속기·소금절이: 맞히면 이어지는 피해와 묶어 두는 값. 이미 걸려 있으면 더 얻는 것이 없다.
  const accuracy = (move.accuracy ?? 100) / 100;
  if (move.trap && foe.trapTicks <= 0) {
    const ticks = Math.floor(moveTrapTicks(move) / STATS.trapDotTicks);
    score += accuracy * (ROOT_VALUE + (move.trap === 'damage' ? ticks * STATS.trapDamage : 0));
  }
  if (move.salt && foe.saltLeft <= 0) {
    const weak = foe.types.includes('Steel') || foe.types.includes('Water');
    score += accuracy * STATS.saltDamage * (weak ? 2 : 1) * STATS.saltTurns;
  }
  if (move.frees && (self.rootTicks > 0 || self.seededBy || entryCostOf(self.squad.hazards) > 0)) {
    score *= FREE_FAVOR;
  }
  // 교체·팀과 얽힌 공격기
  const sw = move.switch;
  if (sw.self) score *= leaveFactor(self, foe);
  if (sw.force) score += accuracy * forceValue(self, foe);
  if (sw.hazard) score += accuracy * hazardValue(foe, sw.hazard);
  if (sw.block && foe.bench.length > 0 && foe.blockedBy !== self && !foe.types.includes('Ghost')) {
    score += accuracy * (matchup(self, foe) > 0 ? BLOCK_VALUE : 0);
  }
  // 도구를 다루는 공격기
  const what = move.item;
  // 내던지기는 도구가 있어야 쓰고, 도구를 버리게 되므로 지녀서 손해인 도구가 아니면 아껴 둔다.
  if (what.fling) score *= !self.item ? 0 : ITEMS[self.item]?.harmful ? 1.3 : 0.3;
  // 폴터가이스트는 상대가 빈손인 것을 알면 쓰지 않는다 (모르면 일단 써 본다).
  if (what.needsTargetItem && foe.itemShown && !foe.item) score = 0;
  // 상대의 도구를 없애거나 가져오는 것은, 도구를 들고 있는 것을 알 때만 값이 있다.
  if ((what.removes || what.steals || what.eatsBerry) && foe.itemShown && foe.item) score += ITEM_VALUE;
  // 쓸수록 자신의 공격 능력치가 깎이는 기술(오버히트 등)은 연달아 쓰면 손해다.
  const attackStat = physical ? 'atk' : 'spa';
  if (move.stages.some((s) => s.target === 'self' && s.stat === attackStat && s.amount < 0)) {
    score *= 0.7;
  }
  if (move.chargeTurn) score *= 0.75;
  if (move.recharge) score *= 0.8;
  // 자폭기는 HP 가 얼마 안 남았을 때만 쓴다.
  if (move.selfDamage >= 1) score *= self.hp / self.maxHp < 0.25 ? 1.2 : 0.05;
  else if (move.selfDamage > 0) score *= self.hp / self.maxHp > move.selfDamage ? 0.7 : 0;
  return score;
}

/** attacker 가 가진 해당 분류의 공격기 중 가장 좋은 것의 가치 */
function bestAttack(attacker: Pokemon, defender: Pokemon, category?: 'Physical' | 'Special'): number {
  let best = 0;
  for (const move of attacker.moves) {
    if (move.category === 'Status' || (category && move.category !== category)) continue;
    best = Math.max(best, attackScore(attacker, defender, move));
  }
  return best;
}

/**
 * 랭크 변화 하나의 가치. 랭크는 얼마 뒤 풀리므로, 유지되는 동안 늘어나는 피해(또는 줄어드는 피해)를
 * 공격기와 같은 단위로 환산한다. 이 값이 공격기 한 번보다 커야 변화기를 쓸 이유가 있다.
 * @param owner 랭크가 바뀌는 쪽, other 그 상대
 */
function stageValue(owner: Pokemon, other: Pokemon, stat: StageKey, amount: number): number {
  const current = owner.stages[stat];
  const next = Math.max(-6, Math.min(6, current + amount));
  if (next === current) return 0;
  const ratio = stageMultiplier(next) / stageMultiplier(current);
  // 이미 걸려 있는 쪽으로 더 겹치는 것이면 남은 시간만큼만 유지된다.
  const fresh = current === 0 || Math.sign(next) !== Math.sign(current);
  const duration = fresh ? STATS.stageTicks : owner.stageTimers[stat];

  // 공격 쪽 능력치: owner 가 주는 피해가 ratio 배가 된다.
  if (stat === 'atk' || stat === 'spa') {
    const category = stat === 'atk' ? 'Physical' : 'Special';
    const mine = bestAttack(owner, other, category);
    return mine * (ratio - 1) * attacksWithin(owner, duration, category);
  }
  // 방어 쪽 능력치: owner 가 받는 피해가 1/ratio 배가 된다.
  if (stat === 'def' || stat === 'spd') {
    const category = stat === 'def' ? 'Physical' : 'Special';
    const theirs = bestAttack(other, owner, category);
    return theirs * (1 - 1 / ratio) * attacksWithin(other, duration, category);
  }
  // 스피드·명중·회피: 어느 정도까지만 가치가 있다고 본다.
  const useful = amount > 0 ? current < STAGE_GOAL : current > -STAGE_GOAL;
  if (!useful) return 0;
  return bestAttack(owner, other) * (stat === 'spe' ? 0.4 : 0.25) * (next - current);
}

/** 상대의 원거리 공격기가 발동한 뒤 dist 만큼 떨어진 곳에 닿을 때까지의 시간 (틱) */
function flightTicks(move: MoveDef, dist: number): number {
  const style = rangedStyle(move);
  // 레이저형·부채꼴형은 날아가는 것이 없어서 발동하는 순간 그 자리에서 판정이 난다.
  if (style === 'laser' || style === 'fan') return 0;
  const speed = moveProjectileSpeed(move);
  return (style === 'drop' ? STATS.dropHeight : dist) / speed;
}

/**
 * 상대가 다시 기술을 쓸 수 있을 때까지 남았다고 짐작하는 시간 (틱).
 * 상대의 쿨타임과 PP 는 들여다보지 않는다. 눈에 보이는 것(방금 기술을 썼는지, 그것이 원거리였는지)만 보고,
 * "기술을 쓰면 보통 이만큼은 쉰다"는 평균값으로 어림한다. 실제 쿨타임은 매번 다르고 기술별 쿨타임도
 * 모르므로 틀릴 수 있다 (틈인 줄 알고 변화기를 쓰다 끊기기도 하고, 실제로는 틈인데 놓치기도 한다).
 */
function guessLull(foe: Pokemon): number {
  const rest =
    STATS.attackRecover + STATS.cooldown * (foe.lastAttackRanged ? STATS.rangedCooldownScale : 1);
  return Math.max(0, rest - foe.sinceAttack);
}

/**
 * 짐작한 틈이 시전 시간의 이 비율만 돼도 "지금이면 안전할 수도 있다"고 보고 변화기를 쓴다.
 * 1 이면 짐작으로도 확실할 때만 써서 근접기를 가진 상대에게는 거의 못 쓰고, 낮출수록 자주 쓰다가 자주 끊긴다.
 */
const CAST_RISK = 0.8;

/**
 * 발동이 긴 기술(변화기)을 지금 시작해도 될 것 같은지. 상대의 쿨타임은 모르므로 보이는 것만으로 판단한다.
 * 상대가 방금 기술을 썼으면 한동안 못 쓸 것이라 짐작하고 (guessLull), 다가와서(또는 쏴서) 닿기까지의 시간이
 * 시전 시간과 비슷하거나 길면 쓴다. 짐작이라 틀릴 수 있다. 신중하게 작전이면 틈이 넉넉할 때만 쓴다.
 * (변화기는 근접 공격뿐 아니라 투사체에 맞아도 끊긴다.)
 */
function canFinishCast(self: Pokemon, foe: Pokemon, move: MoveDef): boolean {
  let need = self.castTicks(move);
  if (need <= STATS.attackWindup * 2) return true;
  // 신중하게: 틈을 더 넉넉하게 본다.
  need *= self.tactics.stance === 'careful' ? TACTIC_TUNING.carefulCastMargin : CAST_RISK;
  // 이미 날아오고 있는 것이 있으면 맞고 끊긴다.
  if (self.underFire) return false;
  // 잠들었거나 얼어 있는 상대는 오지 못한다.
  if (!foe.alive || foe.state === 'stun') return true;
  // 상대가 공격기를 쓰려는 중이면 곧 날아온다. 변화기를 시전하는 중이면 그동안은 틈이다.
  if (foe.windingUp) {
    return foe.currentMove?.category === 'Status';
  }
  const dist = Math.hypot(foe.x - self.x, foe.y - self.y);
  const ready = guessLull(foe);
  let strikeIn = Infinity;
  foe.moves.forEach((foeMove) => {
    if (foeMove.category === 'Status') return;
    if (isMelee(foeMove)) {
      const travel = Math.max(0, dist - foe.meleeEngageRange(foeMove)) / foe.speed;
      strikeIn = Math.min(strikeIn, Math.max(travel, ready) + foe.windupTicks(foeMove));
      return;
    }
    if (hitInfo(foe, self, foeMove).immune) return;
    const range = useRange(foe, foeMove);
    const travel = Math.max(0, dist - range) / foe.speed;
    const flight = flightTicks(foeMove, Math.min(dist, range));
    strikeIn = Math.min(strikeIn, Math.max(travel, ready) + foe.castTicks(foeMove) + flight);
  });
  return strikeIn >= need;
}

/** 신중하게 + HP 가 낮음: 거리를 두고 회복을 먼저 본다. */
function playingSafe(self: Pokemon): boolean {
  return (
    self.tactics.stance === 'careful' && self.hp <= self.maxHp * TACTIC_TUNING.carefulLowHp
  );
}

/** 작전에 따라 공격기의 점수에 곱하는 값. 작전이 없으면 1 */
function attackWeight(self: Pokemon, move: MoveDef): number {
  const T = TACTIC_TUNING;
  const { range, moves } = self.tactics;
  let weight = 1;
  if (range !== 'auto') {
    weight *= (range === 'close') === isMelee(move) ? T.rangeFavor : T.rangeDisfavor;
  }
  const slow = move.chargeTurn || move.recharge;
  switch (moves) {
    case 'quick':
      // 쿨타임이 가장 짧은 기술보다 긴 만큼, 한 사이클에 견주어 깎는다.
      weight *=
        (T.quickBonus * STAGE_CYCLE_TICKS) /
        (STAGE_CYCLE_TICKS + Math.max(0, moveCooldown(move) - STATS.moveCooldownMin));
      if (slow) weight *= T.quickSlowPenalty;
      break;
    case 'big':
      weight *= 1 + move.power / T.bigPowerScale;
      if (slow) weight *= T.bigChargeBonus;
      break;
    case 'debuff':
      if (move.ailments.length > 0 || move.stages.some((s) => s.target === 'foe' && s.amount < 0)) {
        weight *= T.debuffAttackFavor;
      }
      break;
    case 'heal':
      if (move.drain > 0) weight *= T.drainFavor;
      // 회복형 운영: 소금절이처럼 지속 피해를 남기는 공격기도 먼저 (2026-10-30)
      if (move.salt) weight *= T.stallDotFavor;
      break;
  }
  return weight;
}

/** 급소율이 stage 만큼 오른 채로 ticks 동안 싸울 때 늘어나는 피해 (공격기 한 번의 가치와 같은 단위) */
function critGain(self: Pokemon, foe: Pokemon, stage: number, ticks: number): number {
  if (effectOf(foe, self).noCrit) return 0;
  const chance = stage >= 3 ? 1 : stage === 2 ? 1 / 2 : 1 / 8;
  const extra = (chance - 1 / 24) * (STATS.critMultiplier - 1);
  return bestAttack(self, foe) * extra * attacksWithin(self, ticks);
}

/**
 * 날씨·필드를 바꾸는 변화기의 가치: 바꿨을 때 내 공격은 얼마나 세지고 상대의 공격은 얼마나 약해지는지를,
 * 실제로 바꿔 놓고 계산해 본 뒤 되돌린다. 모래바람의 피해와 그래스필드의 회복도 누가 받는지에 따라 더한다.
 * 이미 그 날씨·필드면 쓸 이유가 없다.
 */
function climateValue(self: Pokemon, foe: Pokemon, move: MoveDef): number {
  const { setWeather, setTerrain } = move.env;
  if (setWeather ? CLIMATE.weather === setWeather : CLIMATE.terrain === setTerrain) return 0;
  const edge = (): number => bestAttack(self, foe) - bestAttack(foe, self);
  const before = edge();
  const saved = { ...CLIMATE };
  if (setWeather) CLIMATE.weather = setWeather;
  else if (setTerrain) CLIMATE.terrain = setTerrain;
  const after = edge();
  Object.assign(CLIMATE, saved);

  const ticks = setWeather ? STATS.weatherTicks : STATS.terrainTicks;
  const turns = ticks / STATS.turnTicks;
  let value = (after - before) * attacksWithin(self, ticks);
  if (setWeather === 'sand') {
    const chipped = (who: Pokemon): number =>
      effectOf(who).weatherProof || who.types.some((type) => SAND_IMMUNE_TYPES.includes(type))
        ? 0
        : STATS.sandDamage * turns;
    value += chipped(foe) - chipped(self);
  }
  if (setTerrain === 'grassy') {
    const mended = (who: Pokemon): number =>
      who.grounded ? STATS.grassyHeal * STATS.regenScale * turns : 0;
    value += mended(self) - mended(foe);
  }
  return value;
}

// ---- 교체·팀과 얽힌 기술의 가치 ----

/** 기술로 빠질 때, 벤치의 상성 점수가 이만큼은 좋아야 값을 쳐 준다 (teamAi 의 교체 문턱과 같다) */
const LEAVE_MARGIN = 1.5;
/** 상대를 교체하지 못하게 묶는 것의 가치 (내가 유리한 상대일 때만 친다) */
const BLOCK_VALUE = 0.1;
/**
 * 설치기가 깔려 있는 동안 상대 쪽에 포켓몬이 몇 번쯤 나온다고 보는지.
 * 교체가 잦은 판에서 한쪽이 약 10초에 한 번 새로 나온다 (스스로 교체 + 쓰러진 뒤 선출).
 * 상대 벤치가 얼마 안 남았으면 그만큼 덜 나온다.
 */
const ENTRY_INTERVAL = 600;
function expectedEntries(side: Pokemon): number {
  return Math.min(side.bench.length * 2, STATS.hazardTicks / ENTRY_INTERVAL);
}

/**
 * 벤치에 지금 상대와 상성이 더 좋은 포켓몬이 있는 정도 (가장 좋은 벤치의 상성 점수 − 내 상성 점수).
 * 들어가면서 밟는 내 쪽 설치기의 값은 뺀다. 벤치가 없으면 null.
 */
function benchGain(self: Pokemon, foe: Pokemon): number | null {
  const bench = self.bench;
  if (bench.length === 0) return null;
  const best = Math.max(...bench.map((member) => matchup(member, foe)));
  return best - matchup(self, foe) - entryCostOf(self.squad.hazards) * 5;
}

/**
 * 치고 빠지는 공격기(유턴 등)의 가치 배율: 벤치에 더 나은 상대가 있으면 올리고,
 * 지금이 유리한 대면이면 (나가게 되므로) 조금 깎는다. 벤치가 없으면 그냥 공격기다.
 */
function leaveFactor(self: Pokemon, foe: Pokemon): number {
  const gain = benchGain(self, foe);
  if (gain === null) return 1;
  // 나온 포켓몬은 일반 교체처럼 경직되므로, 상성 차이가 뚜렷할 때만 값을 올린다.
  return gain >= LEAVE_MARGIN ? 1 + Math.min(0.5, (gain - LEAVE_MARGIN) * 0.2 + 0.15) : gain > 0 ? 1 : 0.8;
}

/**
 * 변화기로 빠지는 것(순간이동 등)의 가치: 교체 쿨타임·봉쇄와 상관없이 더 나은 대면을 만드는 값.
 * 나온 포켓몬이 경직되는 것은 일반 교체와 같으므로, 일반 교체를 할 만큼 차이가 날 때만 쓴다.
 */
function leaveValue(self: Pokemon, foe: Pokemon): number {
  const gain = benchGain(self, foe);
  return gain !== null && gain >= LEAVE_MARGIN ? Math.min(0.4, 0.1 + (gain - LEAVE_MARGIN) * 0.1) : 0;
}

/** 상대를 강제로 교체시키는 것의 가치: 상대가 올린 랭크를 날리고, 끌려 나온 포켓몬이 설치기를 밟고 경직된다. */
function forceValue(self: Pokemon, foe: Pokemon): number {
  if (foe.bench.length === 0 || foe.ingrained || effectOf(foe, self).noForcedSwitch) return 0;
  const boosts = (Object.values(foe.stages) as number[]).reduce((sum, stage) => sum + Math.max(0, stage), 0);
  return 0.03 + boosts * 0.08 + entryCostOf(foe.squad.hazards);
}

/**
 * 설치기 우선 작전이 노리는 기술인지, 그리고 그것이 아직 필드에 없는지 (2026-10-27).
 * 날씨·필드는 지금과 다르면, 상대 쪽 설치기(밟는 류)는 상대 벤치가 있고 아직 다 깔리지 않았으면 참.
 */
function setupMissing(foe: Pokemon, move: MoveDef): boolean {
  const { setWeather, setTerrain } = move.env;
  if (setWeather) return CLIMATE.weather !== setWeather;
  if (setTerrain) return CLIMATE.terrain !== setTerrain;
  const kind = move.switch.hazard;
  if (!kind || foe.bench.length === 0 || bouncesHazard(foe, move)) return false;
  const set = foe.squad.hazards;
  if (kind === 'stealthrock') return !set.stealthrock;
  if (kind === 'spikes') return set.spikes < 3;
  if (kind === 'toxicspikes') return set.toxicspikes < 2;
  return !set.stickyweb;
}

/**
 * 지금 써 봐야 아무것도 깔리지 않는 변화기 설치기인지 (2026-11-13 제보: 이미 깔린 스텔스록을 또 씀).
 * 상대 쪽에 이미 다 깔렸거나(스텔스록·네트는 한 번, 압정 3겹, 독압정 2겹) 상대 벤치가 없으면 참.
 * 점수로는 0 이지만, 쓸 만한 기술이 하나도 없을 때 "가장 먼저 쓸 수 있는 기술"로 골라지던 것을 막는다.
 */
function wastedHazard(foe: Pokemon, move: MoveDef): boolean {
  if (move.category !== 'Status' || !move.switch.hazard || move.env.setWeather || move.env.setTerrain) return false;
  return foe.bench.length === 0 || hazardValue(foe, move.switch.hazard) <= 0;
}

/** 매직미러 상대에게 변화기 설치기를 깔면 내 쪽으로 되돌아온다 (2026-11-05) */
function bouncesHazard(foe: Pokemon, move: MoveDef): boolean {
  return move.category === 'Status' && effectOf(foe).blockStatus === 'bounce';
}

/** 상대 쪽에 설치기를 한 겹 더 까는 것의 가치. 상대 벤치가 없거나 이미 다 깔려 있으면 0 */
function hazardValue(foe: Pokemon, kind: Hazard): number {
  const bench = foe.bench.length;
  if (bench === 0) return 0;
  const set = foe.squad.hazards;
  const scale = STATS.hazardScale;
  let perEntry = 0;
  if (kind === 'stealthrock') perEntry = set.stealthrock ? 0 : STATS.stealthRockDamage * scale;
  else if (kind === 'spikes') {
    const now = set.spikes > 0 ? STATS.spikesDamage[set.spikes - 1] : 0;
    perEntry = set.spikes >= 3 ? 0 : (STATS.spikesDamage[set.spikes] - now) * scale;
  } else if (kind === 'toxicspikes') perEntry = set.toxicspikes >= 2 ? 0 : set.toxicspikes === 0 ? 0.04 : 0.02;
  else perEntry = set.stickyweb ? 0 : 0.03;
  return perEntry * expectedEntries(foe);
}

/** 교체·팀과 얽힌 변화기의 가치 */
function teamValue(self: Pokemon, foe: Pokemon, move: MoveDef, accuracy: number): number {
  const sw = move.switch;
  let value = 0;
  if (sw.hazard && !bouncesHazard(foe, move)) value += hazardValue(foe, sw.hazard);
  if (sw.force) value += forceValue(self, foe) * accuracy;
  if (sw.clears) {
    // 내 쪽의 설치기를 치워서 얻는 것 − 상대 쪽의 것까지 치워서 잃는 것. 맞바꾸면 양쪽으로 값이 난다.
    const gain =
      entryCostOf(self.squad.hazards) * expectedEntries(self) -
      entryCostOf(foe.squad.hazards) * expectedEntries(foe);
    value += Math.max(0, sw.clears === 'swap' ? gain * 2 : gain);
  }
  const canHold = foe.bench.length > 0 && foe.blockedBy !== self && !foe.types.includes('Ghost');
  if ((sw.block === 'target' || sw.block === 'both') && canHold && matchup(self, foe) > 0) {
    value += BLOCK_VALUE * accuracy;
  }
  if (sw.yawn && foe.ailment === null && foe.yawnTicks === 0 && foe.canGetAilment('slp', self)) {
    value += AILMENT_VALUE.slp * 0.7 * accuracy;
  }
  const team = self.squad.members;
  if (sw.cureTeam) value += team.filter((member) => member.alive && member.ailment !== null).length * 0.15;
  if (sw.revive && team.some((member) => !member.alive)) value += 0.8;
  if (sw.healWish) {
    // 자신은 쓰러지므로, HP 가 얼마 안 남았고 벤치에 회복시킬 만한 포켓몬이 있을 때만 쓴다.
    const hurt = self.bench.some((member) => member.hp < member.maxHp * 0.6 || member.ailment !== null);
    if (hurt && self.hp < self.maxHp * 0.25) value += 0.6;
  }
  if (sw.perish && self.perishTicks === 0 && foe.perishTicks === 0) {
    // 나는 빠질 수 있고 상대는 빠질 수 없을 때만: 상대가 마지막 한 마리이거나, 내가 묶어 두었다.
    const foeStuck = foe.bench.length === 0 || foe.blockedBy === self;
    if (self.bench.length > 0 && !self.selfBlock && self.blockedBy === null && foeStuck) value += 0.9;
  }
  if (sw.self) {
    const leave = leaveValue(self, foe);
    // 배턴터치: 올려 둔 랭크를 넘겨주는 값
    const boosts = (Object.values(self.stages) as number[]).reduce((sum, stage) => sum + Math.max(0, stage), 0);
    value += leave + (sw.self === 'pass' && self.bench.length > 0 ? boosts * 0.1 : 0);
  }
  return value;
}

/**
 * 록온·마음의눈의 가치: 다음 기술을 확정 명중으로 바꿨을 때 늘어나는 기대 피해.
 * 일격기처럼 맞히면 한 마리가 쓰러지는 기술이 있으면 크게 본다. 명중률이 높은 기술뿐이면 0.
 */
function lockOnGain(self: Pokemon, foe: Pokemon): number {
  let best = 0;
  for (const move of self.moves) {
    if (move.category === 'Status' || move.id === STRUGGLE_ID) continue;
    if (hitInfo(self, foe, move).immune) continue;
    if (move.ohko) {
      const chance = ohkoAccuracy(self, foe, move) / 100;
      if (chance > 0 && chance < 1) best = Math.max(best, (1 - chance) * OHKO_VALUE);
      continue;
    }
    const accuracy = (move.accuracy ?? 100) / 100;
    if (accuracy >= 1) continue;
    const expected = attackScore(self, foe, move);
    if (expected > 0) best = Math.max(best, expected * (1 / accuracy - 1) * 0.6);
  }
  return Math.min(LOCK_ON_VALUE, best);
}

/** 지금 이 기술을 쓰는 것이 얼마나 좋은지. 공격기 한 번의 가치(상대 HP 대비 피해)와 같은 단위다. */
function scoreMove(self: Pokemon, foe: Pokemon, move: MoveDef): number {
  if (move.category !== 'Status') return attackScore(self, foe, move) * attackWeight(self, move);
  // 방어류는 미리 쓰지 않는다. 막아야 할 공격을 봤을 때만 쓴다 (guardReaction).
  if (move.guard) return 0;
  // 쓰다가 끊길 것이 뻔하면 시간만 버린다.
  if (!canFinishCast(self, foe, move)) return 0;

  const accuracy = (move.accuracy ?? 100) / 100;
  const mine = effectOf(self);
  const theirs = effectOf(foe, self);
  // 상대에게 거는 변화기가 통하지 않거나(황금몸) 되돌아오는(매직미러) 상대에게는 쓰지 않는다.
  // 록온은 상대에게 거는 것이 아니라 자신을 조준하는 기술이라 여기에 걸리지 않는다.
  if (!move.selfTarget && !move.lockOn && theirs.blockStatus) return 0;

  // 효과를 종류별로 따로 센다 (작전이 종류마다 다르게 기울인다).
  let boost = 0; // 자신의 랭크 변화
  let debuff = 0; // 상대의 랭크 변화와 상태이상
  let heal = 0;
  for (const { target, stat, amount, chance } of move.stages) {
    // 내 랭크가 오르면 이득, 상대 랭크가 오르면 손해다. 특성이 바꾸는 양(막음·뒤집음·두 배)을 반영한다.
    if (target === 'self') {
      const real = mine.stage ? mine.stage(self, stat, amount, self) : amount;
      boost += stageValue(self, foe, stat, real) * chance;
    } else {
      const real =
        theirs.reflectDrop && amount < 0
          ? 0
          : theirs.stage
            ? theirs.stage(foe, stat, amount, self)
            : amount;
      debuff -= stageValue(foe, self, stat, real) * chance * accuracy;
    }
  }
  // 지속 피해(맹독·독·화상·씨뿌리기)의 몫은 회복형 운영(회복기 우선)이 따로 키운다
  let dot = 0;
  for (const { ailment, chance } of move.ailments) {
    if (!foe.canGetAilment(ailment, self)) continue;
    const value = AILMENT_VALUE[ailment] * chance * accuracy;
    debuff += value;
    if (ailment === 'tox' || ailment === 'psn' || ailment === 'brn') dot += value;
  }
  // 날씨·필드를 바꾸는 변화기
  if (move.env.setWeather || move.env.setTerrain) boost += Math.max(0, climateValue(self, foe, move));
  // 씨뿌리기: 빼앗는 만큼의 피해에, 내가 회복하는 몫까지.
  if (move.leech && !foe.seededBy && !foe.types.includes('Grass')) {
    const value = STATS.leechDamage * (1 + STATS.healScale) * LINGER_TURNS * accuracy;
    debuff += value;
    dot += value;
  }
  // 변화기로 거는 구속 (문어굳히기): 랭크 변화는 위에서 셌고, 묶어 두는 값만 더한다.
  if (move.trap && foe.trapTicks <= 0) debuff += ROOT_VALUE * accuracy;
  // 지속 회복: 더 센 것이 걸려 있지 않을 때만. 회복형 운영(회복기 우선)은 판 초반에 먼저 깐다.
  if (move.regen > self.regen) {
    heal += move.regen * STATS.regenScale * REGEN_TURNS * (self.tactics.moves === 'heal' ? TACTIC_TUNING.stallRegenFavor : 1);
  }
  // 도구를 다루는 변화기
  const what = move.item;
  const burden = Boolean(self.item && ITEMS[self.item]?.harmful);
  const ownBerry = Boolean(self.item && ITEMS[self.item]?.berry);
  // 트릭·바꿔치기는 지녀서 손해인 도구를 떠넘길 때만, 매직룸도 그런 도구의 효과를 끌 때만 쓴다.
  if (what.swaps && burden) debuff += ITEM_VALUE * 3;
  if (what.magicRoom && burden && !self.itemOff) boost += ITEM_VALUE * 2;
  if ((what.embargo || what.removes) && foe.itemShown && foe.item) debuff += ITEM_VALUE * 2 * accuracy;
  if (what.recycle && !self.item && self.usedItem) boost += ITEM_VALUE * 3;
  if (what.stuffCheeks && ownBerry) boost += stageValue(self, foe, 'def', 2) + ITEM_VALUE;
  if (what.teatime && ownBerry) boost += ITEM_VALUE;
  // 급소율을 올리는 변화기: 유지되는 동안 늘어나는 피해의 기댓값. 이미 걸려 있으면 쓸 이유가 없다.
  if (move.critBoost > 0 && self.critBoostTicks <= 0) {
    boost += critGain(self, foe, move.critBoost, STATS.stageTicks);
  }
  if (move.sureCrit && self.sureCritTicks <= 0) boost += critGain(self, foe, 3, STATS.sureCritTicks);
  // 록온·마음의눈: 아직 조준 중이 아니고, 확정 명중으로 바꿀 값어치가 있는 공격기가 있을 때.
  if (move.lockOn && (self.lockOnTicks <= 0 || self.lockOnTarget !== foe)) {
    boost += lockOnGain(self, foe);
  }

  // ---- 이번에 구현한 변화기 ----
  // 잠자기: HP 가 절반 이하일 때만 (잠드는 동안 얻어맞는다). 가득이면 실패한다.
  if (move.rest) {
    if (self.hp >= self.maxHp && self.ailment === null) return 0;
    const missing = 1 - self.hp / self.maxHp;
    if (missing > 0.5) heal += missing * 1.1;
    else return 0;
  }
  // 대타출동: HP 가 넉넉하고 아직 대타가 없을 때.
  if (move.substitute) {
    if (self.subHp > 0 || self.hp / self.maxHp <= 0.5) return 0;
    boost += SUBSTITUTE_VALUE;
  }
  // 잠꼬대: 잠들어 있을 때만 쓸 수 있다 (usableNow 가 거르지만, 점수도 준다).
  if (move.sleepTalk) {
    if (self.ailment !== 'slp') return 0;
    boost += 0.25;
  }
  // 장막·순풍: 아직 걸려 있지 않을 때.
  if (move.sideField && FIELD.sides[self.side][move.sideField] <= 0) {
    boost += SIDE_FIELD_VALUE[move.sideField];
  }
  // 트릭룸: 상대보다 느릴 때 켜야 이득이다.
  if (move.trickRoom && FIELD.trickRoom <= 0) {
    if (self.stat('spe') < foe.stat('spe')) boost += TRICK_ROOM_VALUE;
    else return 0;
  }
  // 도발: 상대의 변화기가 많을수록 값어치가 크다. 대타가 서 있으면 통하지 않는다.
  if (move.taunt && foe.tauntTicks <= 0 && foe.subHp === 0) {
    const statuses = foe.moves.filter((other) => other.category === 'Status').length;
    if (statuses > 0) debuff += TAUNT_VALUE * statuses * accuracy;
  }
  // 앙코르: 상대가 이미 기술을 하나 쓴 뒤에만.
  if (move.encore && foe.encoreTicks <= 0 && foe.subHp === 0 && foe.lastUsedMove) {
    debuff += ENCORE_VALUE * accuracy;
  }
  // 흑안개: 상대의 올라간 랭크와 자신의 내려간 랭크를 되돌리는 값.
  if (move.haze) {
    const gained =
      (Object.values(foe.stages) as number[]).reduce((sum, stage) => sum + Math.max(0, stage), 0) +
      (Object.values(self.stages) as number[]).reduce((sum, stage) => sum + Math.max(0, -stage), 0);
    boost += gained * 0.1;
  }
  // 리프레시·브레이브차지: 지금 걸린 상태이상을 고치는 값 (잠듦·얼음은 더 크다. 맹독은 독으로 친다).
  if (move.cureStatus && self.ailment) {
    const cures =
      move.cureStatus === 'all' ||
      move.cureStatus.includes(self.ailment) ||
      (self.ailment === 'tox' && move.cureStatus.includes('psn'));
    if (cures) heal += 0.35 + (self.ailment === 'slp' || self.ailment === 'frz' ? 0.25 : 0);
  }
  // 자기암시: 상대의 랭크가 내 랭크보다 높을 때 그 차이만큼.
  if (move.copyStages) {
    const gain = (Object.keys(foe.stages) as StageKey[]).reduce(
      (sum, stat) => sum + Math.max(0, foe.stages[stat] - self.stages[stat]),
      0,
    );
    if (gain <= 0) return 0;
    boost += gain * 0.1;
  }
  // 뒤집어엎기: 상대의 올라간 랭크를 내리는 값.
  if (move.invertStages) {
    const gain = (Object.values(foe.stages) as number[]).reduce((sum, stage) => sum + Math.max(0, stage), 0);
    if (gain <= 0) return 0;
    debuff += gain * 0.1 * accuracy;
  }
  // 아픔나누기: 내 HP 가 상대보다 적을 때 그 차이만큼 회복하는 값.
  if (move.painSplit) {
    const diff = foe.hp / foe.maxHp - self.hp / self.maxHp;
    if (diff <= 0) return 0;
    heal += diff * 0.6 * accuracy;
  }
  const T = TACTIC_TUNING;
  const plan = self.tactics.moves;
  const safe = playingSafe(self);
  if (move.heal > 0) {
    const missing = 1 - self.hp / self.maxHp;
    const threshold = plan === 'heal' ? T.healThreshold : safe ? T.carefulHealThreshold : T.autoHealThreshold;
    if (missing > threshold) heal = missing * 1.2 * (plan === 'heal' || safe ? T.healFavor : 1);
  }
  if (plan === 'boost' && boost > 0) boost *= T.boostFavor;
  if (plan === 'debuff' && debuff > 0) debuff *= T.debuffFavor;
  // 회복형 운영: 상대에게 아직 없는 지속 피해부터 건다 (2026-10-30)
  if (plan === 'heal' && dot > 0) debuff += dot * (T.stallDotFavor - 1);
  // 교체·팀과 얽힌 변화기 (설치기, 울부짖기, 순간이동, 치유소원 등)
  const team = teamValue(self, foe, move, accuracy);
  let score = boost + debuff + heal + team;
  // 설치기 우선 (2026-10-27): 아직 없는 날씨·필드·상대 쪽 설치기면 먼저 깐다
  if (plan === 'setup' && setupMissing(foe, move)) score = Math.max(score, T.setupFloor) * T.setupFavor;
  // 다른 효과를 내고 교체해 나가는 변화기(막말내뱉기·썰렁개그)는, 지금이 유리한 대면이면 나가는 것이 손해다.
  if (move.switch.self && self.bench.length > 0 && leaveValue(self, foe) === 0) score *= 0.3;
  // 자신의 HP 를 깎는 변화기(배북 등)는 HP 가 넉넉할 때만 쓴다. (치유소원·초승달춤은 위에서 따로 본다.)
  if (move.selfDamage > 0 && !move.switch.healWish && self.hp / self.maxHp <= move.selfDamage + 0.1) return 0;
  // 시전이 오래 걸리는 만큼 그동안 공격을 못 하므로, 한 사이클에 견준 시간만큼 가치를 깎는다.
  const extra = Math.max(0, self.castTicks(move) - STATS.attackWindup) * STATS.castCostWeight;
  return score > 0 ? (score * STAGE_CYCLE_TICKS) / (STAGE_CYCLE_TICKS + extra) : score;
}

/** 상대가 이 거리 안에 있어야 이 기술을 쓴다 (자신에게 쓰는 변화기는 거리와 상관없다). */
function useRange(self: Pokemon, move: MoveDef): number {
  if (move.category === 'Status' && move.selfTarget) return Infinity;
  if (isMelee(move)) return self.meleeEngageRange(move);
  // 방사형은 파동이 닿는 범위 안쪽까지 다가가서 쓴다.
  if (move.category !== 'Status' && rangedStyle(move) === 'radial') {
    return Math.max(STATS.meleeStopDistance, moveRadius(move) - STATS.radialUseMargin);
  }
  // 부채꼴형도 부채꼴 끝에서 조금 안쪽까지 다가가서 쓴다 (방사형과 같은 이유).
  if (move.category !== 'Status' && rangedStyle(move) === 'fan') {
    return moveRadius(move) - STATS.fanUseMargin;
  }
  return STATS.rangedRange;
}

/** 한 기술만 계속 쓰게 될 때, 그 기술이 연달아 쓰기에 얼마나 나쁜지 (1 이면 문제없음) */
function lockPenalty(move: MoveDef): number {
  // 쓸 때마다 자신의 랭크가 내려가는 기술(인파이트 등)은 연달아 쓰면 금방 무너진다.
  return move.stages.some((s) => s.target === 'self' && s.amount < 0) ? 0.5 : 1;
}

/**
 * 회복형 운영(회복기 우선, 2026-10-30): 회복이 필요하고 회복기가 준비됐을 때 지금 쓸지(now) / 틈을 만들러 물러날지.
 * 필요 없거나 준비가 안 됐으면 null (평소대로 고른다).
 */
function stallHeal(self: Pokemon, foe: Pokemon): { index: number; now: boolean } | null {
  if (self.tactics.moves !== 'heal' || self.lockedMove || self.cooldown > 0) return null;
  const T = TACTIC_TUNING;
  const missing = 1 - self.hp / self.maxHp;
  if (missing <= T.healThreshold) return null;
  const index = self.moves.findIndex((move, i) => move.heal > 0 && self.pp[i] > 0 && self.moveCooldowns[i] <= 0 && self.usableNow(move));
  if (index < 0) return null;
  const move = self.moves[index];
  // 방어로 막은 직후(상대가 기술을 쓴 뒤라 틈) · 끊기지 않을 틈 · HP 가 많이 줄어 위험을 감수
  const justBlocked = self.age - self.lastGuardBlockAge <= T.guardHealWindow;
  const now = justBlocked || missing > T.stallRiskHeal || (!self.underFire && canFinishCast(self, foe, move));
  return { index, now };
}

/**
 * 작전의 시작 기술 (2026-11-03 사용자): 아직 첫 시전 전이면 그 기술의 칸. 정한 기술이 없거나,
 * 배운 기술에 없거나, 지금 쓸 수 없거나(PP·조건·상대에게 통하지 않음) 하면 null 이고 그 판에서는 더 보지 않는다.
 */
function openerIndex(self: Pokemon, foe: Pokemon): number | null {
  if (!self.openerPending) return null;
  const index = self.moves.findIndex((move) => move.id === self.tactics.opener);
  const move = index >= 0 ? self.moves[index] : null;
  const usable =
    move !== null &&
    self.pp[index] > 0 &&
    (!self.lockedMove || self.lockedMove === move) &&
    !move.guard &&
    !wastedHazard(foe, move) &&
    self.usableNow(move) &&
    !(move.env.needsTerrain && !CLIMATE.terrain) &&
    !(move.category !== 'Status' && hitInfo(self, foe, move).immune);
  if (!usable) {
    self.openerPending = false;
    return null;
  }
  return index;
}

/** 다음에 쓸 기술을 고른다. 쓸 만한 기술이 없으면 null. */
function chooseMove(self: Pokemon, foe: Pokemon): number | null {
  // 작전의 시작 기술: 첫 시전은 점수와 상관없이 그 기술 (쿨타임이 남았으면 기다린다)
  const opener = openerIndex(self, foe);
  if (opener !== null) return opener;
  let best: number | null = null;
  let bestScore = 0;
  let soonest: number | null = null;
  // 속박당해 다가갈 수 없으면, 지금 서 있는 자리에서 닿는 기술만 고른다.
  const dist = Math.hypot(foe.x - self.x, foe.y - self.y);
  const stuck = self.rootTicks > 0;
  const patience = self.tactics.moves === 'big' ? TACTIC_TUNING.bigWaitTicks : 30;
  // 무아지경: 처음 쓴 기술에 묶이므로, 첫 기술로 변화기를 고르면 그 판 내내 공격을 못 한다.
  const locking = Boolean(effectOf(self).lockMove) && !self.lockedMove;
  const mustAttack = locking && self.moves.some((move) => move.category !== 'Status');
  self.moves.forEach((move, i) => {
    // PP 가 떨어진 기술은 못 쓴다. 무아지경으로 묶였으면 그 기술만 쓴다.
    if (self.pp[i] <= 0) return;
    if (self.lockedMove && move !== self.lockedMove) return;
    if (mustAttack && move.category === 'Status') return;
    // 방어류는 반응으로만 쓰고, 속이기 같은 기술은 배틀이 시작된 직후에만 쓸 수 있다.
    if (move.guard || !self.usableNow(move)) return;
    // 아이언롤러는 필드가 없으면 실패한다.
    if (move.env.needsTerrain && !CLIMATE.terrain) return;
    // 이미 다 깔린 설치기는 후보에서 뺀다 (쓸 기술이 없을 때 마지막으로 고르는 soonest 에도 들어가지 않게)
    if (wastedHazard(foe, move)) return;
    if (soonest === null || self.moveCooldowns[i] < self.moveCooldowns[soonest]) soonest = i;
    // 공통 쿨타임이 끝날 때쯤 쓸 수 있는 기술만 후보로 본다. (큰 기술 위주면 더 오래 기다려 준다.)
    if (self.moveCooldowns[i] > self.cooldown + patience) return;
    if (stuck && dist > useRange(self, move)) return;
    let score = scoreMove(self, foe, move) * (0.8 + Math.random() * 0.4);
    // 지금 고르는 기술로 고정된다면, 계속 쓰기에 나쁜 기술(자신의 랭크가 내려가거나 반동이 있는 것)은 피한다.
    if (locking) score *= lockPenalty(move);
    // 잠든 상대는 때리면 깬다. 깨우기 전에 변화기(랭크업·회복)부터 쓴다.
    if (foe.ailment === 'slp' && move.category === 'Status') score *= ASLEEP_SETUP_FAVOR;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  if (best !== null) return best;

  // 후보가 없으면 가장 먼저 쿨타임이 끝나는 공격기를 기다린다.
  let fallback: number | null = null;
  self.moves.forEach((move, i) => {
    if (self.pp[i] <= 0) return;
    if (self.lockedMove && move !== self.lockedMove) return;
    if (move.category === 'Status' || hitInfo(self, foe, move).immune) return;
    if (!self.usableNow(move)) return;
    if (move.env.needsTerrain && !CLIMATE.terrain) return;
    if (fallback === null || self.moveCooldowns[i] < self.moveCooldowns[fallback]) fallback = i;
  });
  return fallback ?? soonest;
}

/** 상대가 지금 당장 근접기로 반격할 수 있을 것 같은지 (방금 기술을 쓴 직후가 아니고, 근접기를 갖고 있으면) */
function canPunish(foe: Pokemon): boolean {
  if (!foe.alive || (foe.state !== 'idle' && foe.state !== 'move')) return false;
  return guessLull(foe) <= 0 && foe.moves.some((move) => isMelee(move));
}

/**
 * 공격기를 쓰려고 기다리는 중에 긴 변화기를 끊기지 않고 쓸 틈이 생기면 (상대가 방금 기술을 써서
 * 쿨타임 중이거나 멀리 있으면) 그쪽으로 계획을 바꾼다. 틈은 금방 닫히므로 계획을 세울 때만 봐서는 놓친다.
 * @returns 쓸 기술의 인덱스 (바꾸지 않으면 planned 그대로)
 */
function castInOpening(self: Pokemon, foe: Pokemon, planned: number | null): number | null {
  // 작전의 시작 기술을 쓰려는 중이면 바꾸지 않는다
  if (planned === null || self.cooldown > 0 || self.lockedMove || self.openerPending) return planned;
  if (self.moves[planned].category === 'Status') return planned;
  let best = planned;
  let bestScore = scoreMove(self, foe, self.moves[planned]);
  self.moves.forEach((move, i) => {
    if (move.category !== 'Status' || self.pp[i] <= 0 || self.moveCooldowns[i] > 0) return;
    if (!self.usableNow(move)) return;
    // 공격기는 계획대로 쓰면 되므로, 시전이 길어 틈이 필요한 변화기만 본다.
    if (self.castTicks(move) <= STATS.attackWindup * 2) return;
    let score = scoreMove(self, foe, move);
    // 회복형 운영(회복기 우선): 틈이면 HP 가 조금만 줄어도 회복기를 먼저 (끊기지 않을 때만, 2026-10-30)
    if (self.tactics.moves === 'heal' && move.heal > 0 && score <= 0 && canFinishCast(self, foe, move)) {
      const missing = 1 - self.hp / self.maxHp;
      if (missing > TACTIC_TUNING.healOpeningThreshold) score = bestScore + missing;
    }
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/**
 * 방어류 기술을 지금 쓸지. 상대의 쿨타임은 모르므로, 눈에 보이는 위협에만 반응한다:
 * 이쪽으로 날아오는 것이 있거나, 상대가 닿는 거리에서 공격기 동작을 시작했을 때.
 * 반응은 완벽하지 않다 (틱마다 확률로 알아챈다).
 * @returns 쓸 방어류 기술의 인덱스. 쓰지 않으면 null
 */
function guardReaction(self: Pokemon, foe: Pokemon, dist: number): number | null {
  // 방어류는 공통 쿨타임 중에도 쓸 수 있다.
  if (self.lockedMove) return null;
  let pick: number | null = null;
  self.moves.forEach((move, i) => {
    if (pick !== null || !move.guard || self.pp[i] <= 0 || self.moveCooldowns[i] > 0) return;
    if (move.guard.kind === 'endure' && self.hp > self.maxHp * ENDURE_HP) return;
    pick = i;
  });
  if (pick === null) return null;

  let threat = self.underFire;
  const incoming = foe.currentMove;
  // 시전 대기 중인 기술은 언제 나올지 알 수 없으므로, 동작을 시작한 뒤에만 반응한다.
  if (!threat && foe.windingUp && !foe.charging && incoming && incoming.category !== 'Status') {
    threat = isMelee(incoming)
      ? dist <= foe.meleeEngageRange(incoming) + 40
      : rangedStyle(incoming) === 'laser' && dist <= STATS.laserLength;
  }
  if (!threat) return null;
  const react = self.tactics.stance === 'careful' ? GUARD_REACT_CAREFUL : GUARD_REACT;
  return Math.random() < react ? pick : null;
}

/**
 * 끊어내기: 상대가 변화기를 시전하는 중이면, 보고만 있지 말고 지금 나갈 수 있는 가장 빠른 기술로 끊는다.
 * 변화기는 제자리에서 기를 모으는 동안 상대를 바라보고만 있어서, 발동 전에 맞으면 근접이든 투사체든 끊긴다
 * (발동 직전 몇 틱은 맞아도 나가지만, 발동하기 전에 PP·기술 쿨타임은 줄지 않으므로 끊으면 상대는 한 번을 버린다).
 * 무엇을 시전 중인지는 눈으로 보이는 정보(currentMove)라서 다른 판단과 달리 확실히 알 수 있다.
 * @returns 쓸 기술의 인덱스. 지금 끊을 만한 기술이 없으면 null
 */
function cutCast(self: Pokemon, foe: Pokemon, dist: number): number | null {
  // 공통 쿨타임 중이면 아무 기술도 못 쓴다 (여기서 돌려주면 제자리에 얼어붙는다).
  if (self.cooldown > 0) return null;
  const casting = foe.currentMove;
  if (!casting || casting.category !== 'Status' || !foe.windingUp) return null;
  // 발동 직전 몇 틱 동안은 맞아도 기술이 끊기지 않으므로, 그 전에 들어가야 한다.
  const room = foe.castLeft - STATS.attackArmorTicks;
  if (room <= 0) return null;

  let best: number | null = null;
  let bestArrival = Infinity;
  let bestScore = 0;
  self.moves.forEach((move, i) => {
    if (move.category === 'Status' || self.pp[i] <= 0 || self.moveCooldowns[i] > 0) return;
    if (self.lockedMove && move !== self.lockedMove) return;
    if (!self.usableNow(move)) return;
    if (move.env.needsTerrain && !CLIMATE.terrain) return;
    if (hitInfo(self, foe, move).immune) return;
    // 지금 서 있는 자리에서 닿아야 한다. (달려들어 끊는 것은 하지 않는다: 대개 그 사이에 상대 기술이 나간다.)
    if (dist > useRange(self, move)) return;
    // 발동까지의 시간 + 원거리는 날아가는 시간까지. 이 안에 들어가야 발동을 앞지른다.
    const arrival = self.castTicks(move) + (isMelee(move) ? 0 : flightTicks(move, dist));
    if (arrival > room) return;
    const score = attackScore(self, foe, move);
    if (score <= 0) return;
    // 한 틱이라도 빨리 들어가는 기술을 쓴다 (늦으면 그냥 발동을 놓친다). 같은 속도면 센 기술.
    if (arrival < bestArrival || (arrival === bestArrival && score > bestScore)) {
      best = i;
      bestArrival = arrival;
      bestScore = score;
    }
  });
  return best;
}

/** 위협을 알아채고 뛸 확률을 굴린다 (작전에 따라 다르다). */
function dashReacts(self: Pokemon, base: number, careful: number): boolean {
  return Math.random() < (self.tactics.stance === 'careful' ? careful : base);
}

/**
 * 후보 방향 중에서 벽에 덜 막히고 상대에게서 멀어지는 쪽을 고른다.
 * 벽에 막히면 남은 거리를 버리고 그 자리에 서게 되므로, 갈 만큼의 공간이 있는 방향만 본다.
 * @returns 고른 방향 (단위 벡터). 갈 곳이 없으면 null
 */
function pickDirection(self: Pokemon, foe: Pokemon, candidates: [number, number][]): DashPlan | null {
  const distance = self.dashDistance;
  let best: DashPlan | null = null;
  let bestScore = -Infinity;
  for (const [px, py] of candidates) {
    if (roomAhead(self.x, self.y, px, py) < distance * 0.8) continue;
    // 붙어 있는 상대의 근접기에 걸리지 않도록, 멀어지는 쪽을 고른다.
    const gap = Math.hypot(self.x + px * distance - foe.x, self.y + py * distance - foe.y);
    if (gap > bestScore) {
      bestScore = gap;
      best = { dx: px, dy: py };
    }
  }
  return best;
}

/**
 * 날아오는 기술을 피할 방향: 상대가 쏜 기술은 상대 쪽에서 이쪽으로 날아오므로, 상대를 향하는 축에
 * 수직으로 비켜선다.
 * @returns 대쉬할 방향 (단위 벡터). 양쪽 다 막혔으면 상대 반대로 물러나는 방향
 */
function dodgeDirection(self: Pokemon, foe: Pokemon, tx: number, ty: number): DashPlan {
  const side = pickDirection(self, foe, [
    [-ty, tx],
    [ty, -tx],
  ]);
  // 양쪽 다 벽이면 상대 반대로 물러난다 (무적이 없어서 벽에 몰리면 그대로 맞는다).
  return side ?? { dx: -tx, dy: -ty };
}

/**
 * 백 대쉬 방향: 상대 반대로 물러난다 (뒤 → 뒤옆 순으로 본다).
 * @returns 대쉬할 방향. 벽에 몰려 갈 곳이 없으면 null: 달려드는 근접기를 거리로 흘리는 것이
 *   목적인데, 무적이 없어서 한 발짝도 못 가면 그대로 맞는다.
 */
function backDirection(self: Pokemon, foe: Pokemon, tx: number, ty: number): DashPlan | null {
  const k = Math.SQRT1_2;
  return pickDirection(self, foe, [
    [-tx, -ty],
    [-tx * k - ty * k, -ty * k + tx * k],
    [-tx * k + ty * k, -ty * k - tx * k],
  ]);
}

/**
 * 날아오는 기술을 대쉬로 피할지. 상대가 기술을 쓴 것은 눈에 보이지만 언제 맞는지는 알 수 없으므로,
 * 상대가 발동한 뒤 흐른 시간(sinceAttack)으로 남은 시간을 짐작해 도착이 임박했을 때만 뛴다
 * (무적이 없어서 일찍 뛰어도 손해는 없지만, 늦게 뛰면 맞을 자리를 못 벗어난다).
 * 알아채는 확률도 완벽하지 않아서 가끔은 맞는다.
 * @returns 대쉬할 방향. 뛰지 않으면 null
 */
function dodgeDash(self: Pokemon, foe: Pokemon, dist: number, tx: number, ty: number): DashPlan | null {
  if (!self.underFire || self.dashing || self.dashCooldown > 0 || self.rootTicks > 0) return null;
  // 남은 시간: 쏜 쪽과의 거리를 투사체 속도로 나눈 값에서, 발동한 뒤 흐른 시간을 뺀다.
  const left = dist / STATS.projectileSpeed - foe.sinceAttack;
  if (left > DASH_THREAT_LEAD || left < DASH_DODGE_MIN_LEAD) return null;
  if (!dashReacts(self, DASH_DODGE_REACT, DASH_DODGE_REACT_CAREFUL)) return null;
  return dodgeDirection(self, foe, tx, ty);
}

/**
 * 달려드는 근접기를 대쉬로 흘릴지. 상대가 기술을 시작한 것도 눈에 보이므로, 남은 선딜(castLeft)로
 * 언제 닿는지 짐작해 뒤로 물러난다. 무적이 없어서 발동하는 순간 손이 닿지 않을 만큼 벌어져야 하고,
 * 그래서 이쪽 대쉬(14px/틱)가 상대의 돌진(9px/틱)보다 빨라도 벌어지는 속도는 5px/틱뿐이다.
 * - 접근형(기본): 달려든 자리에서 손이 닿는 거리(lunge + reach)를 벗어나야 한다.
 * - 방사형: 그 자리에서 터지므로 반경(moveRadius) 밖까지 나가야 한다. 파동(10px/틱)보다 대쉬가 빨라
 *   터지기 전에 앞질러 나갈 수 있다.
 * - 순간이동형: 발동 직전에 이쪽 앞으로 옮겨 오므로 거리로는 못 벗어난다 (닿는 거리가 무한이라
 *   아래 판정에서 걸러진다).
 * @returns 대쉬할 방향. 뛰지 않으면 null
 */
function meleeDodge(self: Pokemon, foe: Pokemon, dist: number, tx: number, ty: number): DashPlan | null {
  if (self.dashing || self.dashCooldown > 0 || self.rootTicks > 0) return null;
  const move = foe.currentMove;
  if (!foe.windingUp || !move || !isMelee(move)) return null;
  // 이 기술이 아예 통하지 않으면(타입 면역) 맞고 말 것이 없다.
  if (hitInfo(foe, self, move).immune) return null;
  // 발동이 임박했을 때만 본다 (일찍 뛰면 대쉬가 먼저 끝나서 서 있게 된다).
  const left = foe.castLeft;
  if (left <= 0 || left > DASH_BACK_LEAD) return null;
  const style = meleeStyle(move);
  // 발동하는 순간의 간격: 서 있으면 상대가 달려든 만큼 좁혀지고, 뒤로 뛰면 이쪽이 물러난 만큼 벌어진다.
  const step = self.dashDistance / STATS.dashTicks;
  const charging = style === 'approach' ? moveDashSpeed(move) * left : 0;
  const standing = Math.max(STATS.meleeStopDistance, dist - charging);
  const fleeing = dist + step * Math.min(left, STATS.dashTicks) - charging;
  // 닿는 거리: 접근형은 돌진한 자리에서 손이 닿는 만큼(속박당했으면 제자리에서), 방사형은 파동이 퍼지는 만큼,
  // 부채꼴형은 달려든 자리에서 부채꼴이 뻗는 만큼이다 (옆으로 크게 뛰면 부채꼴 밖으로 나갈 수 있다).
  const reach =
    style === 'approach'
      ? foe.rootTicks > 0
        ? STATS.reach
        : STATS.lunge + STATS.reach
      : style === 'radial'
        ? moveRadius(move)
        : style === 'fan'
          ? STATS.lunge + moveRadius(move)
          : Infinity;
  // 서 있어도 안 맞으면 아낀다. 뒤로 뛰어도 못 벗어나면 뛰어 봐야 그대로 맞는다.
  // (순간이동형은 닿는 거리가 무한이라 여기서 걸러져 뛰지 않는다.)
  if (standing > reach) return null;
  if (fleeing <= reach) return null;
  if (!dashReacts(self, DASH_BACK_REACT, DASH_BACK_REACT_CAREFUL)) return null;
  return backDirection(self, foe, tx, ty);
}

/** 상대가 지금 때릴 수 있는 근접기의 사거리 (가장 멀리 닿는 것). 근접기가 없으면 0 */
function foeMeleeReach(foe: Pokemon): number {
  let reach = 0;
  for (const move of foe.moves) {
    if (isMelee(move)) reach = Math.max(reach, foe.meleeEngageRange(move));
  }
  return reach;
}

/**
 * 걸어서는 한참 걸리는데 한 번에 사거리 안까지 들어갈 수 있으면 대쉬로 좁힌다.
 * @returns 대쉬할 방향. 뛰지 않으면 null
 */
function closeInDash(
  self: Pokemon,
  foe: Pokemon,
  dist: number,
  move: MoveDef,
  readyIn: number,
  tx: number,
  ty: number,
): DashPlan | null {
  if (self.dashing || self.dashCooldown > 0 || self.rootTicks > 0) return null;
  // 멀리서 견제하는 작전이면 붙을 생각이 없다.
  if (self.tactics.range === 'far') return null;
  // 기술이 아직 멀었으면 뛰어봐야 그 자리에 서서 기다리게 된다.
  if (readyIn > DASH_CLOSE_TICKS) return null;
  const range = useRange(self, move);
  const need = dist - range;
  // 걸어서 금방 닿으면 걸어간다 (대쉬는 5초에 한 번뿐이라 아껴야 한다).
  if (need <= 0 || need / self.speed < DASH_CLOSE_TICKS) return null;
  const distance = self.dashDistance;
  // 한 번에 닿지 못하면 중간에서 서게 되므로 뛰지 않는다.
  if (need > distance) return null;
  // 상대가 바로 반격할 수 있으면, 그 근접기의 사거리 안까지 들어가는 대쉬는 하지 않는다.
  // (사거리 밖에서 멈추는 대쉬는 상관없다: 들어가서 이쪽이 먼저 때린다.)
  if (canPunish(foe) && dist - distance <= foeMeleeReach(foe)) return null;
  // 근접기는 바짝 붙는 것이 목적이라 그대로 뛴다. 원거리는 지나쳐 붙으면 오히려 불리하므로,
  // 사거리 안쪽 어느 정도 거리에서 멈추도록 남겨 둔다.
  if (!isMelee(move) && dist - distance < Math.min(range * 0.5, DASH_NEAR_LIMIT)) return null;
  // 벽에 막히면 돌진이 헛돈다.
  if (roomAhead(self.x, self.y, tx, ty) < distance * 0.7) return null;
  return { dx: tx, dy: ty };
}

/**
 * 기술을 마치면 후퇴(retreat) 모드가 되어 거리를 벌린 채 옆으로 돌고,
 * 도착할 때쯤 쿨타임이 끝나는 시점부터 추격(chase) 모드로 다음 기술의 사거리까지 다가가 쓴다.
 * 근접 기술은 붙어서, 원거리 기술은 떨어져서, 자신에게 쓰는 변화기는 그 자리에서 쓴다.
 * (retreat 로의 전환은 Pokemon 쪽에서 기술이 끝나거나 끊길 때 일어난다)
 * 벽에 몰리면 물러나려는 힘을 줄이고 벽을 따라 돌아 각을 만들며, 벽 밖으로는 나가지 않는다.
 */
export function decide(self: Pokemon, foe: Pokemon): Intent {
  // 상대의 도구는 발동해서 드러나기 전까지 모른다: 판단하는 동안에는 없는 것으로 친다.
  foe.itemMasked = !foe.itemShown;
  try {
    return think(self, foe);
  } finally {
    foe.itemMasked = false;
  }
}

/**
 * 잠든 동안의 지시: 잠꼬대만 고른다 (2026-10-31).
 * 잠꼬대가 없거나 PP·쿨타임이 떨어졌으면 아무것도 지시하지 않는다.
 */
function sleepTalkIntent(self: Pokemon): Intent {
  const index = self.moves.findIndex(
    (move, i) =>
      move.sleepTalk &&
      self.pp[i] > 0 &&
      !self.swapping &&
      self.entryTicks <= 0 &&
      self.cooldown <= 0 &&
      self.moveCooldowns[i] <= 0 &&
      (!self.lockedMove || move === self.lockedMove) &&
      self.usableNow(move),
  );
  return index >= 0 ? { ...STOP, useMove: index } : STOP;
}

function think(self: Pokemon, foe: Pokemon): Intent {
  if (!foe.alive) {
    self.face(foe.x, foe.y);
    return STOP;
  }
  // 잠든 동안에도 잠꼬대는 쓸 수 있다 (2026-10-31). 다른 기술은 Pokemon 이 막는다.
  const asleep = self.ailment === 'slp';
  if (self.state !== 'idle' && self.state !== 'move' && !(asleep && self.state === 'stun')) return STOP;
  if (asleep) return sleepTalkIntent(self);
  const T = TACTIC_TUNING;
  const tactics = self.tactics;

  const dx = foe.x - self.x;
  const dy = foe.y - self.y;
  const dist = Math.hypot(dx, dy) || 1;
  const tx = dx / dist;
  const ty = dy / dist;

  // 막아야 할 공격이 보이면 하던 계획보다 방어가 먼저다.
  const guardIndex = guardReaction(self, foe, dist);
  if (guardIndex !== null) return { ...STOP, useMove: guardIndex };

  // 상대가 변화기를 쓰기 시작했으면 멍하니 보고 있지 말고 지금 끊어낸다.
  // (시전 중이었다면 위에서 STOP 으로 돌려보냈으므로, 여기는 놀고 있던 경우에만 온다.)
  const cutIndex = cutCast(self, foe, dist);
  if (cutIndex !== null) return { ...STOP, useMove: cutIndex };

  // 날아오는 기술은 옆으로 비켜서고, 달려드는 근접기는 뒤로 물러나 흘린다
  // (방어 기술이 없는 포켓몬의 수단이다).
  const dodge = dodgeDash(self, foe, dist, tx, ty) ?? meleeDodge(self, foe, dist, tx, ty);
  if (dodge) return { ...STOP, dash: dodge };

  // 회복형 운영: 회복할 때면 바로 쓰고, 틈이 없으면 아래에서 물러나 틈을 만든다
  const stall = stallHeal(self, foe);
  if (stall?.now) {
    self.planned = null;
    return { ...STOP, useMove: stall.index };
  }
  const backOff = stall !== null;

  if (--self.strafeTimer <= 0) {
    self.strafeSign = Math.random() < 0.5 ? 1 : -1;
    self.strafeTimer = STRAFE_FLIP_MIN + Math.random() * (STRAFE_FLIP_MAX - STRAFE_FLIP_MIN);
  }

  // 쓰기로 한 기술의 PP 가 그사이 떨어졌으면 다시 고른다.
  if (self.planned !== null && !(self.pp[self.planned] > 0)) self.planned = null;
  // 쓰기로 한 변화기를 이제는 끊기지 않고 마칠 수 없게 됐으면 (상대가 다가왔으면) 다시 고른다.
  const waiting = self.planned !== null ? self.moves[self.planned] : null;
  if (waiting && waiting.category === 'Status' && !canFinishCast(self, foe, waiting)) {
    self.planned = null;
  }
  // 속박당해 다가갈 수 없는데 쓰기로 한 기술이 닿지 않으면, 닿는 기술로 다시 고른다.
  if (waiting && self.rootTicks > 0 && dist > useRange(self, waiting)) self.planned = null;
  if (self.planned === null) self.planned = chooseMove(self, foe);
  self.planned = castInOpening(self, foe, self.planned);
  const planned = self.planned;
  const move = planned !== null ? self.moves[planned] : null;
  const readyIn = planned !== null ? Math.max(self.cooldown, self.moveCooldowns[planned]) : Infinity;

  if (move && planned !== null && !backOff) {
    // 자신에게 쓰는 변화기는 거리와 상관없이 준비되는 대로 쓴다.
    if (move.category === 'Status' && move.selfTarget) {
      if (readyIn <= 0) return { ...STOP, useMove: planned };
    } else {
      const range = useRange(self, move);
      const inRange = dist <= range;
      // 상대도 이쪽으로 걸어오고 있으면 그만큼 빨리 만나게 된다 (상대의 속셈이 아니라 보이는 움직임으로 판단).
      const approaching = Math.max(0, -(foe.vx * tx + foe.vy * ty));
      const closing = self.speed + approaching;
      const ticksToReach = Math.max(0, dist - range) / closing;
      if (self.mode === 'retreat' && readyIn <= ticksToReach) self.mode = 'chase';
      // 쿨타임이 남은 채로 사거리에 들어와 버렸으면 서서 맞지 말고 다시 빠진다.
      if (self.mode === 'chase' && inRange && readyIn > 0) self.mode = 'retreat';

      if (self.mode === 'chase') {
        // 벽에 완전히 붙어 있으면 밖으로 나가는 성분을 지우고, 벽을 따라 상대에게 붙는다.
        if (!inRange) {
          // 걸어서는 한참 걸리는데 기술이 그즈음 준비되면, 대쉬로 한 번에 들어간다.
          const dash = closeInDash(self, foe, dist, move, readyIn, tx, ty);
          if (dash) return { ...STOP, dash };
          const [mx, my] = slideInField(self, wallProbe(self), tx, ty, tx, ty);
          return { ...STOP, moveX: mx, moveY: my };
        }
        self.face(foe.x, foe.y);
        // 매 틱 확률로 써서 반응 속도에 약간의 편차를 준다. 빠른 공격이면 덜 머뭇거린다.
        const eagerness = tactics.moves === 'quick' ? T.quickEagerness : 0.35;
        return { ...STOP, useMove: Math.random() < eagerness ? planned : null };
      }
    }
  }

  self.mode = 'retreat';
  // 쿨타임 동안 유지하는 거리는 작전에 따라 달라진다.
  let keep =
    tactics.range === 'close'
      ? T.closeDistance
      : tactics.range === 'far'
        ? T.farDistance
        : STATS.keepDistance;
  if (playingSafe(self)) keep = Math.max(keep, T.carefulLowHpDistance);
  // 회복형 운영: 회복할 틈을 만들러 물러난다
  if (backOff) keep = Math.max(keep, T.stallBackOffDistance);
  // 신중하게: 나는 아직 못 쓰는데 상대는 바로 때릴 수 있으면 더 물러나 있는다.
  if (tactics.stance === 'careful' && readyIn > 0 && canPunish(foe)) {
    keep = Math.max(keep, T.carefulThreatDistance);
  }
  // 멀어졌을 때 다시 다가가는 정도. 붙어서 싸울 때는 바짝 따라붙는다.
  const approach = tactics.range === 'close' ? 1 : 0.4;
  const radial = dist < keep ? -1 : dist > keep + 90 ? approach : 0;
  const probe = wallProbe(self);

  // 물러날 공간이 없는데(벽·코너) 뒤로 밀면 벽에 붙은 채 화면 밖을 향해 걷다가 멈칫거린다.
  // 벽이 가까울수록 정면 후퇴를 줄이고, 벽을 따라 돌면서 쿨타임을 기다린다.
  const room = roomAhead(self.x, self.y, -tx, -ty);
  const radialScale = radial < 0 ? Math.max(RETREAT_FLOOR, Math.min(1, room / RETREAT_ROOM)) : 1;
  // 벽에 눌렸을 때는 거리 유지보다 옆으로 도는 쪽이 낫다.
  const strafeWeight = probe.blocked > 0.15 ? PRESSED_STRAFE : 0.7;

  // 옆걸음 방향이 벽 쪽이면 반대로 돈다. 다만 매 틱 뒤집으면 제자리에서 떨기만 하므로,
  // 벽으로 밀리는 상태가 잠깐 이어질 때만 뒤집고, 뒤집은 뒤에는 한동안 유지한다.
  if ((-ty * probe.pushX + tx * probe.pushY) * self.strafeSign < 0) {
    if (++self.wallPushTicks >= WALL_FLIP_SUSTAIN && self.strafeHold <= 0) {
      self.strafeSign = -self.strafeSign;
      self.strafeHold = WALL_FLIP_HOLD;
      self.wallPushTicks = 0;
    }
  } else {
    self.wallPushTicks = 0;
  }
  if (self.strafeHold > 0) self.strafeHold--;

  const strafe = strafeWeight * self.strafeSign;
  const [mx, my] = slideInField(
    self,
    probe,
    tx,
    ty,
    tx * radial * radialScale - ty * strafe + probe.pushX * WALL_PUSH,
    ty * radial * radialScale + tx * strafe + probe.pushY * WALL_PUSH,
  );
  return { ...STOP, moveX: mx, moveY: my, speedScale: RETREAT_SPEED_SCALE };
}
