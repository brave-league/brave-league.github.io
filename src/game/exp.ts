// 경험치표와 야생 출현 레벨 (scripts/fetch-exp.mjs → public/assets/data/pokemon_exp.json).
// - exp: 총 경험치. 레벨 1의 총 경험치는 0이고, 레벨이 오를수록 커진다.
// - 성장률(1~6)마다 레벨별 총 경험치 표를 그대로 받아 쓴다 (원작 경험치표).
// - 야생 출현: minLevel(이 종이 나올 수 있는 최소 레벨)과 nextLevel(다음 레벨업 진화 레벨).
//   nextLevel 이상이면 진화 전 모습은 야생에 나오지 않는다.
import { ASSET_BASE } from '../assets/roster';

/** 이 게임의 레벨 상한 (src/game/build.ts 의 LEVEL_MAX 와 같다, 100). 등급별 성장 제한은 src/app/ranks.ts */
export const EXP_LEVEL_MAX = 100;

export interface ExpSpecies {
  /** 원작 획득 경험치 (base_experience) */
  baseExp: number;
  /** 성장률 id (1~6) */
  growth: number;
  /** 야생에 나올 수 있는 최소 레벨 */
  minLevel: number;
  /** 다음 레벨업 진화 레벨 (없으면 null) */
  nextLevel: number | null;
  /** 전설·환상·울트라비스트(와 그 진화 전)가 아니면 true */
  wild: boolean;
  /** 원작 포획률 0~255 (없으면 45 로 본다. src/app/safariCatch.ts) */
  catchRate?: number;
  /** 도구(사용·지니고 레벨업)·친밀도로 진화한 종(과 그 뒤 진화, 진화 전이 아기면 제외)이면 true — 사파리에서 뺀다 (2026-10-27) */
  safariBan?: boolean;
  /** 전설·환상·울트라비스트·패러독스(와 그 진화 전)면 true — 브레이브 등급부터 사파리에 낮은 확률로 나온다 (2026-10-27) */
  special?: boolean;
  /** 아이템 사용·통신으로 진화한 종(과 그 뒤 진화)이면 true — 프리배틀 야생에서 뺀다 (src/app/freeBattle.ts) */
  tradeOrItemEvo?: boolean;
  /** 더 진화하지 않는 최종진화형(진화 없는 종 포함)이면 true — 지하 투기장은 이 종만 (src/app/casino.ts) */
  final?: boolean;
  /** 진화 전 도감번호 (없으면 진화 전이 없는 종) */
  prevo?: string;
  /** 진화 전에서 이 종으로 진화하는 데 필요한 레벨 (레벨업 진화는 그 레벨, 친밀도 15, 도구 25, 통신 30 — 약속값) */
  evoReq?: number;
  /**
   * 레벨업 진화 대상: [대상 도감번호, 레벨, 성별 조건(0 무관 · 1 암컷 · 2 수컷), 공격-방어 조건(null · 1 공격>방어 · 0 같음 · -1 공격<방어)].
   * 진화 판단은 src/app/evolution.ts 가 한다.
   */
  evo?: [string, number, number, number | null][];
}

interface ExpData {
  growth: Record<string, number[]>;
  species: Record<string, ExpSpecies>;
}

export const EXP: ExpData = { growth: {}, species: {} };

const FALLBACK: ExpSpecies = { baseExp: 50, growth: 2, minLevel: 0, nextLevel: null, wild: true };

/** 게임 데이터를 읽을 때 함께 부른다 (src/game/data.ts). 표가 없으면 레벨^3 으로 대신한다. */
export async function loadExpData(): Promise<void> {
  try {
    const response = await fetch(`${ASSET_BASE}data/pokemon_exp.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as Partial<ExpData>;
    EXP.growth = data.growth ?? {};
    EXP.species = data.species ?? {};
  } catch (error) {
    EXP.growth = {};
    EXP.species = {};
    console.warn('경험치표를 읽지 못했습니다. 레벨^3 경험치로 대신합니다 (npm run fetch-exp → npm run assets).', error);
  }
}

/** 도감번호로 종의 경험치·야생 정보를 찾는다. 모르는 종은 기본값. */
export function expProfileOf(entry: { no: string }): ExpSpecies {
  return EXP.species[entry.no] ?? FALLBACK;
}

/** 그 레벨에 도달하는 데 필요한 총 경험치 */
export function expForLevel(no: string, level: number): number {
  const wanted = Math.max(0, Math.min(100, Math.floor(level)));
  const profile = EXP.species[no] ?? FALLBACK;
  const table = EXP.growth[String(profile.growth)];
  if (table && Number.isFinite(table[wanted])) return table[wanted];
  return wanted ** 3;
}

/** 총 경험치로 레벨을 구한다 (1~EXP_LEVEL_MAX) */
export function levelForExp(no: string, exp: number): number {
  const value = Math.max(0, Math.floor(exp));
  for (let level = EXP_LEVEL_MAX; level >= 1; level--) {
    if (value >= expForLevel(no, level)) return level;
  }
  return 1;
}

/** 결과 화면의 경험치 게이지에 쓰는 값 (현재 레벨 안에서의 진행) */
export function expProgress(no: string, exp: number): { level: number; into: number; need: number; ratio: number } {
  const level = levelForExp(no, exp);
  const start = expForLevel(no, level);
  const next = level >= EXP_LEVEL_MAX ? start : expForLevel(no, level + 1);
  const into = Math.max(0, Math.min(Math.max(0, next - start), Math.floor(exp) - start));
  const need = Math.max(0, next - start);
  return { level, into, need, ratio: need > 0 ? into / need : 1 };
}

/**
 * 야생 한 마리를 쓰러뜨렸을 때의 경험치 (원작 획득 공식 × 5, 2026-10-27 예전 × 3).
 * 원작처럼 상대 레벨이 높을수록 많이 받는다. 여러 마리면 각각 계산해 더한다.
 */
export function expGainForDefeat(entry: { no: string }, level: number): number {
  const base = expProfileOf(entry).baseExp;
  return Math.floor((base * Math.max(1, Math.floor(level))) / 7) * 5;
}

/** 이 종이 그 레벨의 야생으로 나올 수 있는지 (진화 단계·전설 제외) */
export function wildEligible(entry: { no: string }, level: number): boolean {
  const profile = expProfileOf(entry);
  if (!profile.wild) return false;
  if (level < profile.minLevel) return false;
  if (profile.nextLevel !== null && level >= profile.nextLevel) return false;
  return true;
}

