// 사파리존 포획 규칙 (화면과 분리 — 난수는 rng 로 받아 probe 가 정할 수 있다).
// 자료: 자료/ui/safari zone/catch.json → public/assets/data/safari_catch.json (경계도·포획 보정·행동·볼 배율).
// 사용자 결정(2026-10-20):
// - 기본 포획률 = 원작 capture_rate ÷ 255 × 0.5 (캐터피 255 → 50%, 나인테일 75 → 15%, 스타터 45 → 8.8%)
// - 최종 포획률 = 기본 × 볼 배율 × 포획 보정 + 미니게임 보너스(대성공 +50%p · 성공 +30%p · 손이 떨렸다 0), 최대 100%
//   (catch.json 의 timing 배율 1.3/1.0/0.7 대신 사용자가 정한 더하기를 쓴다)
// - 흔들림: 성공이면 3번, 실패면 1~3번 무작위
// - 행동(볼 실패·먹이·돌)이 끝날 때마다 도망 판정: random(0,100) < 경계도
// - 잡은 포켓몬은 목장(트레이너 등급별 수용량)에, 넘치면 박스(30칸씩)로
import { rankColumn } from './ranks';
import { ASSET_BASE, type RosterEntry } from '../assets/roster';
import { expProfileOf } from '../game/exp';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { normalizeBoxes, putInBox } from './boxStorage';
import { normalizeOwned, ownedStats, withUpdatedAt } from './career';

export type SafariBall = 'pokeball' | 'greatball' | 'ultraball';
export type SafariItem = SafariBall | 'bait' | 'rock';
/** 미니게임 판정 (gaugeMinigame 의 grade 와 같다) */
export type CatchTiming = 'core' | 'mid' | 'outer';

/** 야생 한 마리의 사파리 상태 (사파리 화면 안에서만, 세이브하지 않는다) */
export interface CatchState {
  /** 경계도 (도망 확률 %, 0~100) */
  flee: number;
  /** 포획 보정 배율 (0.5~2.0) */
  modifier: number;
}

/** 볼 정보: 이름·배율·그림·미니게임 편도 시간(ms, 길수록 쉽다) */
export const SAFARI_BALLS: Record<SafariBall, { ko: string; multiplier: number; image: string; halfTripMs: number }> = {
  pokeball: { ko: '몬스터볼', multiplier: 1.0, image: 'pokeball', halfTripMs: 320 },
  greatball: { ko: '슈퍼볼', multiplier: 1.5, image: 'greatball', halfTripMs: 400 },
  ultraball: { ko: '하이퍼볼', multiplier: 2.0, image: 'ultraball', halfTripMs: 480 },
};

/** catch.json 값 (불러오지 못하면 이 값을 쓴다 — 자료와 같다) */
export const CATCH_RULES = {
  flee: { min: 0, max: 100, start: 20 },
  modifier: { min: 0.5, max: 2.0, start: 1.0 },
  ball: { flee: 10, modifier: 0 },
  bait: { flee: -35, modifier: -0.2 },
  rock: { flee: 30, modifier: 0.4 },
};

/** 미니게임 보너스 (포획률에 더하는 %p, 사용자 결정) */
export const TIMING_BONUS: Record<CatchTiming, number> = { core: 0.5, mid: 0.3, outer: 0 };
/** 미니게임 판정 문구 (배틀 기술명과 같은 팝업) */
export const TIMING_TEXT: Record<CatchTiming, string> = {
  core: '대성공! 포획률 +50%!',
  mid: '성공! 포획률 +30%!',
  outer: '손이 떨렸다!',
};

/** 트레이너 등급별 목장 수용량 (주니어 6 … 마스터 20 · 브레이브 25 · 챔피언 30, 표는 src/app/ranks.ts). 넘치면 박스로 */
export const RANCH_CAPACITY: Record<string, number> = rankColumn('ranchCapacity');
/** 박스 한 칸 수 */
export const BOX_SIZE = 30;

export function itemImage(item: SafariItem): string {
  const name = item === 'bait' ? 'oranberry' : item === 'rock' ? 'floatstone' : SAFARI_BALLS[item].image;
  return `${ASSET_BASE}safari/items/${name}.webp`;
}

/** catch.json 을 읽어 CATCH_RULES 를 맞춘다 (없거나 깨졌으면 기본값 그대로). */
export async function loadCatchRules(): Promise<void> {
  try {
    const response = await fetch(`${ASSET_BASE}data/safari_catch.json`);
    if (!response.ok) return;
    const data = (await response.json()).safari_catch_system;
    const states = data?.states;
    const actions = data?.actions;
    const items = data?.items;
    if (states?.flee_rate) {
      CATCH_RULES.flee = { min: states.flee_rate.min, max: states.flee_rate.max, start: states.flee_rate.default };
    }
    if (states?.catch_modifier) {
      CATCH_RULES.modifier = {
        min: states.catch_modifier.min,
        max: states.catch_modifier.max,
        start: states.catch_modifier.default,
      };
    }
    const action = (key: 'ball' | 'bait' | 'rock', name: string): void => {
      const value = actions?.[name];
      if (value) CATCH_RULES[key] = { flee: value.flee_rate_change, modifier: value.catch_modifier_change };
    };
    action('ball', 'throw_ball');
    action('bait', 'throw_bait');
    action('rock', 'throw_rock');
    if (items?.poke_ball) SAFARI_BALLS.pokeball.multiplier = items.poke_ball.ball_multiplier;
    if (items?.great_ball) SAFARI_BALLS.greatball.multiplier = items.great_ball.ball_multiplier;
    if (items?.ultra_ball) SAFARI_BALLS.ultraball.multiplier = items.ultra_ball.ball_multiplier;
  } catch (error) {
    console.warn('사파리 포획 규칙을 읽지 못했습니다. 기본값을 씁니다.', error);
  }
}

export function newCatchState(fleeReduction = 0): CatchState {
  return {
    flee: clamp(CATCH_RULES.flee.start - Math.max(0, fleeReduction), CATCH_RULES.flee.min, CATCH_RULES.flee.max),
    modifier: CATCH_RULES.modifier.start,
  };
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

function applyChange(state: CatchState, change: { flee: number; modifier: number }): CatchState {
  return {
    flee: clamp(state.flee + change.flee, CATCH_RULES.flee.min, CATCH_RULES.flee.max),
    modifier: Math.round(clamp(state.modifier + change.modifier, CATCH_RULES.modifier.min, CATCH_RULES.modifier.max) * 100) / 100,
  };
}

/** 기본 포획률 (0~0.5) = 원작 capture_rate ÷ 255 × 0.5 */
export function baseCatch(entry: { no: string }): number {
  const rate = expProfileOf(entry).catchRate ?? 45;
  return (clamp(rate, 0, 255) / 255) * 0.5;
}

/** 최종 포획률 (0~1) */
export function catchChance(entry: { no: string }, state: CatchState, ball: SafariBall, timing: CatchTiming): number {
  return clamp(baseCatch(entry) * SAFARI_BALLS[ball].multiplier * state.modifier + TIMING_BONUS[timing], 0, 1);
}

export interface BallOutcome {
  caught: boolean;
  /** 볼이 흔들리는 횟수 (성공 3, 실패 1~3) */
  shakes: number;
  chance: number;
  /** 던진 뒤의 상태 (실패면 경계도 +10) */
  state: CatchState;
}

/** 볼을 던진다 (미니게임 판정 뒤). rng 는 0~1 난수 (probe 가 정할 수 있게) */
export function throwBall(
  entry: { no: string },
  state: CatchState,
  ball: SafariBall,
  timing: CatchTiming,
  rng: () => number = Math.random,
): BallOutcome {
  const chance = catchChance(entry, state, ball, timing);
  const caught = rng() < chance;
  if (caught) return { caught, shakes: 3, chance, state };
  return { caught, shakes: 1 + Math.floor(rng() * 3), chance, state: applyChange(state, CATCH_RULES.ball) };
}

/** 먹이: 경계도 −35, 포획 보정 −0.2 */
export function throwBait(state: CatchState): CatchState {
  return applyChange(state, CATCH_RULES.bait);
}

/** 돌: 경계도 +30, 포획 보정 +0.4 */
export function throwRock(state: CatchState): CatchState {
  return applyChange(state, CATCH_RULES.rock);
}

/** 행동이 끝날 때 도망 판정: random(0,100) < 경계도 */
export function fleeCheck(state: CatchState, rng: () => number = Math.random): boolean {
  return rng() * 100 < state.flee;
}

/** 등급별 목장 수용량 (모르는 등급은 주니어) */
export function ranchCapacity(rank: string | undefined): number {
  return RANCH_CAPACITY[rank ?? ''] ?? RANCH_CAPACITY['주니어'];
}

export interface CaughtResult {
  career: CareerSaveV1;
  mon: OwnedPokemon;
  /** 'ranch' = 목장(party), 'box' = 박스 */
  place: 'ranch' | 'box';
}

/**
 * 잡은 포켓몬을 세이브에 넣는다: 목장 수 < 등급 수용량이면 목장(party), 아니면 박스(30칸씩, 꽉 차면 새 박스).
 * 개체는 사파리 야생 그대로(개체값·성격·기술·이로치), HP 가득·상태 없음·친밀도 70·받은 때 지금.
 */
export function addCaught(
  career: CareerSaveV1,
  owned: OwnedPokemon,
  entry: RosterEntry,
  now: Date = new Date(),
): CaughtResult {
  const base = normalizeOwned({ ...owned, friendship: 70, status: 'none', acquiredAt: now.toISOString() }, entry);
  const mon: OwnedPokemon = { ...base, hp: ownedStats(entry, base).hp, pendingMoves: [], notices: undefined };
  const capacity = ranchCapacity(career.player.rank);
  const owned2 = [...career.owned, mon];
  if (career.party.length < capacity) {
    return { career: withUpdatedAt({ ...career, owned: owned2, party: [...career.party, mon.id] }), mon, place: 'ranch' };
  }
  // 박스: 앞 박스부터 첫 빈칸('')에, 다 차면 새 박스 (src/app/boxStorage.ts)
  const boxes = normalizeBoxes({ ...career, boxes: putInBox(normalizeBoxes(career), mon.id), owned: owned2 });
  return { career: withUpdatedAt({ ...career, owned: owned2, boxes }), mon, place: 'box' };
}
