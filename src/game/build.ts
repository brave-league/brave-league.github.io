// 능력치 계산. 공식과 성격표는 자료/능력치공식_성격표.txt 를 따른다.
import type { RosterEntry } from '../assets/roster';
import { defaultMoves } from './data';
import { STATS } from './stats';
import { DEFAULT_TACTICS, type Tactics } from './tactics';

export const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
export type StatKey = (typeof STAT_KEYS)[number];
export type StatBlock = Record<StatKey, number>;

export const STAT_LABELS: Record<StatKey, string> = {
  hp: 'HP',
  atk: '공격',
  def: '방어',
  spa: '특공',
  spd: '특방',
  spe: '스피드',
};

export interface Nature {
  id: string;
  ko: string;
  /** ×1.1 되는 능력치 (무보정 성격은 없음) */
  up?: StatKey;
  /** ×0.9 되는 능력치 */
  down?: StatKey;
}

export const NATURES: Nature[] = [
  { id: 'hardy', ko: '노력' },
  { id: 'lonely', ko: '외로움', up: 'atk', down: 'def' },
  { id: 'brave', ko: '용감', up: 'atk', down: 'spe' },
  { id: 'adamant', ko: '고집', up: 'atk', down: 'spa' },
  { id: 'naughty', ko: '개구쟁이', up: 'atk', down: 'spd' },
  { id: 'bold', ko: '대담', up: 'def', down: 'atk' },
  { id: 'docile', ko: '온순' },
  { id: 'relaxed', ko: '무사태평', up: 'def', down: 'spe' },
  { id: 'impish', ko: '장난꾸러기', up: 'def', down: 'spa' },
  { id: 'lax', ko: '촐랑', up: 'def', down: 'spd' },
  { id: 'timid', ko: '겁쟁이', up: 'spe', down: 'atk' },
  { id: 'hasty', ko: '성급', up: 'spe', down: 'def' },
  { id: 'serious', ko: '성실' },
  { id: 'jolly', ko: '명랑', up: 'spe', down: 'spa' },
  { id: 'naive', ko: '천진난만', up: 'spe', down: 'spd' },
  { id: 'modest', ko: '조심', up: 'spa', down: 'atk' },
  { id: 'mild', ko: '의젓', up: 'spa', down: 'def' },
  { id: 'quiet', ko: '냉정', up: 'spa', down: 'spe' },
  { id: 'bashful', ko: '수줍음' },
  { id: 'rash', ko: '덜렁', up: 'spa', down: 'spd' },
  { id: 'calm', ko: '차분', up: 'spd', down: 'atk' },
  { id: 'gentle', ko: '얌전', up: 'spd', down: 'def' },
  { id: 'sassy', ko: '건방', up: 'spd', down: 'spa' },
  { id: 'careful', ko: '신중', up: 'spd', down: 'spe' },
  { id: 'quirky', ko: '변덕' },
];

export const LEVEL_MIN = 1;
/**
 * 이 게임의 레벨 상한 (원작과 같은 100). 2026-10-21 전에는 50 이었다.
 * 포켓몬이 실제로 자라는 한계는 트레이너 등급별 성장 제한이다 (주니어 20 … 챔피언 100, src/app/ranks.ts levelCapOf).
 */
export const LEVEL_MAX = 100;
/** 친밀도(은혜갚기·화풀이의 위력). 0~255, 기본값은 최대치다. */
export const FRIENDSHIP_MIN = 0;
export const FRIENDSHIP_MAX = 255;
export const FRIENDSHIP_DEFAULT = 255;
export const BASE_MIN = 1;
export const BASE_MAX = 255;
export const EV_MAX_PER_STAT = 252;
export const EV_MAX_TOTAL = 510;
/** 개체값은 조절 대상이 아니라서 최대치로 고정한다. */
export const IV = 31;

const SHEDINJA_NO = '0292';
/** 종족값 파일에 없는 포켓몬에게 쓰는 값 (파이리) */
const FALLBACK_BASE = [39, 52, 43, 60, 50, 65];

/** 선택 화면에서 조절하는 포켓몬 한 마리의 설정 */
export interface Build {
  level: number;
  nature: string;
  base: StatBlock;
  ev: StatBlock;
  /** 친밀도 0~255. 은혜갚기·화풀이의 위력을 정한다 (기본값 255). */
  friendship: number;
  /** 고른 특성 ID. 아직 배틀에는 효과가 없다. 특성 데이터가 없는 포켓몬은 null */
  ability: string | null;
  /** 지닌 도구 ID. 없으면 null */
  item: string | null;
  /** 세팅한 기술 ID (최대 4개) */
  moves: string[];
  /** 전투 전에 내린 작전 지시 (AI 가 따른다) */
  tactics: Tactics;
  /** 개체값 (0~31). 없으면 모두 31 (선택 화면·기존 배틀) */
  iv?: StatBlock;
}

export function toStatBlock(values: readonly number[]): StatBlock {
  return Object.fromEntries(STAT_KEYS.map((key, i) => [key, values[i] ?? 0])) as StatBlock;
}

export function baseStatsOf(entry: RosterEntry): StatBlock {
  return toStatBlock(entry.base ?? FALLBACK_BASE);
}

export function defaultBuild(entry: RosterEntry): Build {
  const base = baseStatsOf(entry);
  return {
    level: 50,
    nature: 'hardy',
    base,
    ev: toStatBlock([]),
    friendship: FRIENDSHIP_DEFAULT,
    ability: entry.abilities[0]?.id ?? null,
    item: null,
    moves: defaultMoves(entry, base.atk, base.spa),
    tactics: { ...DEFAULT_TACTICS },
  };
}

function natureMult(natureId: string, key: StatKey): number {
  const nature = NATURES.find((n) => n.id === natureId);
  if (nature?.up === key) return 1.1;
  if (nature?.down === key) return 0.9;
  return 1;
}

function calcStat(key: StatKey, base: number, ev: number, level: number, nature: string, iv = IV): number {
  const core = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100);
  if (key === 'hp') return core + level + 10;
  return Math.floor((core + 5) * natureMult(nature, key));
}

/** 설정으로부터 실제 능력치를 계산한다. */
export function calcStats(entry: RosterEntry, build: Build): StatBlock {
  const stats = toStatBlock(
    STAT_KEYS.map((key) => calcStat(key, build.base[key], build.ev[key], build.level, build.nature, build.iv?.[key] ?? IV)),
  );
  if (entry.no === SHEDINJA_NO) stats.hp = 1; // 껍질몬의 HP 는 항상 1
  return stats;
}

/**
 * 스피드 능력치가 기준보다 얼마나 빠른지를 나타내는 배율 (1 = 기준).
 * 같은 레벨의 기준 포켓몬(파이리, 노력치 0, 무보정) 대비 비율로 정하므로 레벨 자체는
 * 배율을 바꾸지 않고, 종족값·노력치·성격만 영향을 준다.
 */
export function speedRatioOf(spe: number, level: number): number {
  const reference = calcStat('spe', STATS.referenceSpeedBase, 0, level, 'hardy');
  const ratio = Math.sqrt(spe / reference);
  return Math.min(STATS.speedRatioMax, Math.max(STATS.speedRatioMin, ratio));
}

/** 필드 이동 속도 (px/틱) */
export function moveSpeedOf(spe: number, level: number): number {
  return STATS.moveSpeed * speedRatioOf(spe, level);
}

/**
 * 공격 선딜·후딜 (틱). 스피드가 높을수록 짧아지되, 이동 속도보다는 완만하게 변한다.
 * @param reverse 트릭룸처럼 빠를수록 늦게 움직이는 규칙일 때 true (상대와의 빠르기를 뒤집는다)
 * @param foeSpe 상대의 스피드. 트릭룸에서 느린 쪽이 먼저 나가도록 비교한다 (없으면 자신과 같게 본다)
 */
export function attackTimingOf(
  spe: number,
  level: number,
  reverse = false,
  foeSpe?: number,
): { windup: number; recover: number } {
  // 트릭룸: 상대보다 느릴수록 배율이 커진다 (빠른 쪽은 1보다 작아져 늦게 낸다).
  // 두 포켓몬의 스피드를 직접 견주므로, 둘 다 기준보다 빨라도 순서가 뒤집힌다.
  const ratio = reverse
    ? Math.min(STATS.speedRatioMax, Math.max(STATS.speedRatioMin, Math.sqrt((foeSpe ?? spe) / spe)))
    : speedRatioOf(spe, level);
  const speed = ratio ** STATS.attackSpeedExponent;
  return {
    windup: Math.max(1, Math.round(STATS.attackWindup / speed)),
    recover: Math.max(1, Math.round(STATS.attackRecover / speed)),
  };
}

/** 랭크(−6~+6)에 따른 능력치 배율 */
export function stageMultiplier(stage: number): number {
  return stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage);
}

/** 명중·회피 랭크에 따른 명중률 배율 */
export function accuracyMultiplier(stage: number): number {
  const clamped = Math.max(-6, Math.min(6, stage));
  return clamped >= 0 ? (3 + clamped) / 3 : 3 / (3 - clamped);
}

/**
 * 본가 피해 공식의 난수를 뺀 값에 이 게임의 피해 배율(STATS.damageScale)을 곱한 것.
 * @param modifier 자속·타입 상성·화상 등을 곱한 배율
 */
export function baseDamage(
  level: number,
  power: number,
  attack: number,
  defense: number,
  modifier: number,
): number {
  const core = Math.floor((Math.floor((2 * level) / 5 + 2) * power * attack) / Math.max(1, defense));
  return (Math.floor(core / 50) + 2) * modifier * STATS.damageScale;
}

/** 기술 한 방의 피해량 (난수 85~100%) */
export function calcDamage(
  level: number,
  power: number,
  attack: number,
  defense: number,
  modifier: number,
): number {
  const damage = baseDamage(level, power, attack, defense, modifier) * (0.85 + Math.random() * 0.15);
  // 소수점 아래는 그 확률만큼 올림한다 (1.4 는 40% 확률로 2). 그냥 버리면 한 방이 약한
  // 연속 공격 기술이 매번 손해를 봐서, 여러 번 때려도 한 번 센 기술보다 훨씬 약해진다.
  const whole = Math.floor(damage);
  return Math.max(1, whole + (Math.random() < damage - whole ? 1 : 0));
}
