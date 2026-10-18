// 팀 단위의 AI 판단: 언제 누구로 교체할지, 쓰러진 뒤 누구를 내보낼지.
//
// 상대 팀의 기술 구성·특성·도구는 모르는 것으로 한다. 아는 것은 상대 포켓몬의 타입과,
// 지금까지 실제로 쓰는 것을 본 기술(Pokemon.seenMoves)뿐이다. 그래서 피해 계산(hit.ts)을 쓰지 않고
// 타입 상성표만으로 유불리를 따진다. 자기 팀의 기술은 당연히 안다.
import { DATA, typeMultiplier } from './data';
import type { Pokemon } from './pokemon';

/** 자속 보정. 상대의 특성을 모르므로 적응력 같은 것은 치지 않는다 */
const STAB = 1.5;

/**
 * 벤치의 포켓몬이 지금 나와 있는 포켓몬보다 상성 점수가 이만큼은 좋아야 교체한다.
 * 교체해 들어가면 한동안 움직이지 못하고 맞으므로, 차이가 뚜렷하지 않으면 손해다.
 */
const SWITCH_MARGIN = 1.5;
/** 상대의 HP 가 이 비율 아래면 교체하지 않고 마무리한다 */
const FINISH_HP = 0.25;
/** HP 가 이 비율 아래인 벤치 포켓몬은 교체해 들여보내지 않는다 (들어가서 맞다가 쓰러진다) */
const BENCH_MIN_HP = 0.35;
/** 쓰러진 뒤 내보낼 포켓몬을 고를 때, 남은 HP 를 상성 점수에 이만큼 쳐 준다 */
const HP_WEIGHT = 0.5;
/** 멸망의노래가 이만큼(틱) 남으면 상성과 상관없이 교체해 나간다 */
const PERISH_ESCAPE = 300;
/** 설치기로 잃는 HP 비율 1 을 상성 점수 얼마로 칠지 (10% 를 잃으면 문턱이 0.5 오른다) */
const HAZARD_WEIGHT = 5;
/** 하품에 걸렸을 때 교체 문턱을 이만큼 낮춘다 */
const YAWN_LEAN = 1;
/**
 * 메가진화한 모습이 이 배율 이상으로 맞게 되면서 지금보다 더 아파지면, 그 대면에서는 아낀다.
 * (2배 = 새 약점이 생긴 것. 그렇게 아픈데 되받을 이점도 없으면 미룬다.)
 */
const MEGA_WEAKNESS = 2;

/** mine 이 types 를 자속으로 쓸 때, foe 의 타입에 낼 수 있는 가장 높은 배율. 공격기가 없으면 1 */
function offenseWith(mine: Pokemon, foe: Pokemon, types: readonly string[]): number {
  let best = 0;
  let any = false;
  mine.moves.forEach((move, i) => {
    if (move.category === 'Status' || mine.pp[i] <= 0) return;
    any = true;
    const stab = types.includes(move.type) ? STAB : 1;
    best = Math.max(best, typeMultiplier(move.type, foe.shownTypes) * stab);
  });
  return any ? best : 1;
}

/** mine 의 공격기가 foe 의 타입에 낼 수 있는 가장 높은 배율 (자속 포함). 공격기가 없으면 1 */
function offense(mine: Pokemon, foe: Pokemon): number {
  return offenseWith(mine, foe, mine.baseTypes);
}

/**
 * foe 가 types 인 포켓몬에게 낼 수 있다고 짐작하는 가장 높은 배율.
 * 본 적 있는 공격기의 타입과, 상대 자신의 타입(자속기를 갖고 있으리라 짐작)으로 따진다.
 */
function threatOn(foe: Pokemon, types: readonly string[]): number {
  const attackTypes = new Set(foe.shownTypes);
  for (const id of foe.seenMoves) {
    const move = DATA.moves[id];
    if (move && move.category !== 'Status') attackTypes.add(move.type);
  }
  let worst = 0;
  for (const type of attackTypes) {
    const stab = foe.shownTypes.includes(type) ? STAB : 1;
    worst = Math.max(worst, typeMultiplier(type, types) * stab);
  }
  return worst;
}

/**
 * foe 가 mine 에게 낼 수 있다고 짐작하는 가장 높은 배율.
 * 본 적 있는 공격기의 타입과, 상대 자신의 타입(자속기를 갖고 있으리라 짐작)으로 따진다.
 */
function threat(foe: Pokemon, mine: Pokemon): number {
  return threatOn(foe, mine.baseTypes);
}

/** mine 이 foe 를 상대할 때의 상성 점수. 클수록 유리하다 */
export function matchup(mine: Pokemon, foe: Pokemon): number {
  return offense(mine, foe) - threat(foe, mine);
}

/**
 * 지금 나와 있는 포켓몬을 교체하는 것이 나은지 본다.
 * @returns 교체해 들여보낼 포켓몬의 팀 안 번호. 교체하지 않으면 null
 */
export function chooseSwitch(
  team: readonly Pokemon[],
  active: Pokemon,
  foe: Pokemon,
  entryCost = 0,
): number | null {
  // 멸망의노래가 곧 끝나면 무엇보다 먼저 빠진다. 하품에 걸렸으면 잠들기 전에 빠지는 쪽으로 기운다.
  const mustLeave = active.perishTicks > 0 && active.perishTicks <= PERISH_ESCAPE;
  // 발버둥밖에 못 쓰는 포켓몬은 남은 기술이 있는 포켓몬과 바꾸는 편이 언제나 낫다: 실제 기술 대신
  // 위력 50 에 반동까지 붙는 발버둥을 계속 쓰게 되므로, 상성 차이는 따질 것이 없다.
  const stuck = active.struggling;
  // 상대가 거의 쓰러졌으면 발버둥으로 밀어붙여 마무리한다 (그럴 때 바꾸는 쪽이 손해다).
  if (!mustLeave && (!foe.alive || foe.hp < foe.maxHp * FINISH_HP)) return null;
  const current = matchup(active, foe);
  let best: number | null = null;
  // 내 쪽에 설치기가 깔려 있으면, 들어가면서 잃는 HP 만큼 교체의 문턱이 올라간다.
  const margin = SWITCH_MARGIN + entryCost * HAZARD_WEIGHT - (active.yawnTicks > 0 ? YAWN_LEAN : 0);
  let bestScore = mustLeave || stuck ? -Infinity : current + margin;
  team.forEach((member, i) => {
    if (member === active || !member.alive) return;
    if (!mustLeave && member.hp < member.maxHp * BENCH_MIN_HP) return;
    // 바꿔 들어갈 쪽도 발버둥뿐이면 바꿔도 달라지는 것이 없다 (교체 쿨타임만 축낸다).
    if (stuck && member.struggling) return;
    const score = matchup(member, foe);
    if (score >= bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/**
 * 메가진화를 지금 할지. 기본은 "나오자마자"다: 상대의 타입은 개전 전부터 알고 있고, 아껴 두어도
 * 새로 얻을 정보가 없다. 다만 메가진화한 모습이 지금 상대에게 더 아프게 맞게 되면서(새 약점이
 * 생기거나 배율이 2배 이상으로 오르면서) 되받을 이점도 없으면, 그 대면에서는 아낀다.
 * 아낀 뒤에도 매 틱 다시 따지므로, 상대가 바뀌거나 기술이 드러나 상황이 달라지면 곧바로 메가진화한다.
 * @returns 지금 메가진화하면 true
 */
export function chooseMega(active: Pokemon, foe: Pokemon): boolean {
  const mega = active.mega;
  // 할 수 있는 것이 없으면 (메가스톤이 없거나 이미 진화했으면) 당연히 하지 않는다.
  if (!mega || active.megaed) return false;
  // 새 모습이 이 상대에게 2배 이상으로 맞으면서 지금보다 더 아파지는가.
  const hurt = threatOn(foe, mega.entry.types);
  const hurtMore = hurt >= MEGA_WEAKNESS && hurt > threatOn(foe, active.baseTypes);
  // 그 대신 새로 얻은 타입으로 이 상대를 2배로 때릴 수 있으면(드래곤 대 드래곤, 고스트 대 고스트처럼
  // 서로 아프게 때리는 맞대결이면) 타입적 불리함으로 보지 않는다.
  const hitHarder = mega.entry.types
    .filter((type) => !active.baseTypes.includes(type))
    .some((type) => typeMultiplier(type, foe.shownTypes) >= MEGA_WEAKNESS);
  return hitHarder || !hurtMore;
}

/**
 * 쓰러졌거나 기술로 나가는 포켓몬 대신 내보낼 포켓몬을 고른다: 상대와 상성이 가장 좋고 HP 가 많이 남은 쪽.
 * @param exclude 지금 나와 있는 포켓몬 (유턴 등으로 나가는 중이면 그 포켓몬은 고르지 않는다)
 * @returns 팀 안 번호. 남은 포켓몬이 없으면 null
 */
export function chooseReplacement(
  team: readonly Pokemon[],
  foe: Pokemon,
  exclude: Pokemon | null = null,
): number | null {
  /** 이 포켓몬을 내보낼 때의 점수: 상성과 남은 HP. */
  const scoreOf = (member: Pokemon): number =>
    matchup(member, foe) + (member.hp / member.maxHp) * HP_WEIGHT;
  /** 발버둥뿐인 포켓몬은 빼고(readyOnly) 볼지 정해서, 그중 가장 좋은 하나를 고른다. */
  const pick = (readyOnly: boolean): number | null => {
    let best: number | null = null;
    let bestScore = -Infinity;
    team.forEach((member, i) => {
      if (!member.alive || member === exclude) return;
      if (readyOnly && member.struggling) return;
      const score = scoreOf(member);
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    return best;
  };
  // 쓸 기술이 남은 포켓몬을 먼저 본다. 그런 포켓몬이 하나도 없을 때만 발버둥뿐인 포켓몬을 내보낸다
  // (발버둥뿐인 포켓몬은 나오자마자 다시 교체하게 되므로, 내보낼 이유가 없다).
  const ready = pick(true);
  return ready !== null ? ready : pick(false);
}
