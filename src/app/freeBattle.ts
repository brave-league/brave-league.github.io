// 프리배틀: 난이도별 야생 팀 생성, 승리 보상(경험치·레벨업·기술 대기열), 기술 습득/교체.
// 배틀 엔진은 커리어를 모르므로, 배틀이 끝난 뒤 main.ts 가 이 함수들로 세이브를 갱신한다.
import type { RosterEntry } from '../assets/roster';
import { DATA, levelUpMovesBetween } from '../game/data';
import { expForLevel, expGainForDefeat, expProfileOf, levelForExp, wildEligible } from '../game/exp';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { createWildOwned, healParty, normalizeOwned, ownedStats, withUpdatedAt } from './career';
import { evolutionTarget, withNotice } from './evolution';
import { adjustFriendship, FRIENDSHIP_LOSS, FRIENDSHIP_WIN } from './friendship';
import { levelCapOf, rankOf, type Rank } from './ranks';

export type FreeBattleTierGroup = 'beginner' | 'intermediate' | 'advanced' | 'master' | 'brave' | 'champion';
export type FreeBattleTierId = `${FreeBattleTierGroup}-${1 | 2 | 3 | 4 | 5 | 6}`;

/**
 * 프리배틀 큰 난이도와 여는 트레이너 등급 (2026-10-28 사용자: 마스터·브레이브·챔피언 배틀 추가).
 * 그 등급이 되면(승급) 열린다 — 승급 팝업의 '프리배틀에서 ○○배틀이 해금됐다!' 도 여기서 읽는다.
 */
export const FREE_BATTLE_GROUPS: { id: FreeBattleTierGroup; ko: string; short: string; rank: Rank }[] = [
  { id: 'beginner', ko: '초급 배틀', short: '초급', rank: '주니어' },
  { id: 'intermediate', ko: '중급 배틀', short: '중급', rank: '슈퍼' },
  { id: 'advanced', ko: '고급 배틀', short: '고급', rank: '하이퍼' },
  { id: 'master', ko: '마스터 배틀', short: '마스터', rank: '마스터' },
  { id: 'brave', ko: '브레이브 배틀', short: '브레이브', rank: '브레이브' },
  { id: 'champion', ko: '챔피언 배틀', short: '챔피언', rank: '챔피언' },
];

/** 이 등급이 되면서 새로 열리는 프리배틀 이름 ('중급' 등, 없으면 null) — 승급 팝업 */
export function freeBattleUnlockedBy(rank: string): string | null {
  return FREE_BATTLE_GROUPS.find((group) => group.rank !== '주니어' && group.rank === rankOf(rank))?.short ?? null;
}

/** 레벨 구간 [min, max] 들로 한 묶음의 단계를 만든다 */
function stagesOf(group: FreeBattleTierGroup, ranges: [number, number][]): FreeBattleTier[] {
  const info = FREE_BATTLE_GROUPS.find((entry) => entry.id === group)!;
  return ranges.map(([minLevel, maxLevel], index) => ({
    id: `${group}-${index + 1}` as FreeBattleTierId,
    group,
    groupKo: info.ko,
    stage: index + 1,
    ko: `${info.short} ${index + 1}단계`,
    minLevel,
    maxLevel,
    desc: `LV.${minLevel}~${maxLevel} 야생과 대결합니다.`,
  }));
}

export interface FreeBattleTier {
  id: FreeBattleTierId;
  /** 화면에서 묶는 큰 난이도 */
  group: FreeBattleTierGroup;
  /** 큰 난이도의 한국어 이름 */
  groupKo: string;
  /** 그 안의 단계 (1~3) */
  stage: number;
  ko: string;
  minLevel: number;
  maxLevel: number;
  /** 화면에 그대로 보여 주는 설명 */
  desc: string;
}

/** 초급·중급·고급 각 3단계 (2026-10-22 사용자 지시). 경계 레벨은 양쪽 단계에 모두 들어간다. */
export const FREE_BATTLE_TIERS: FreeBattleTier[] = [
  { id: 'beginner-1', group: 'beginner', groupKo: '초급 배틀', stage: 1, ko: '초급 1단계', minLevel: 1, maxLevel: 5, desc: 'LV.1~5 야생과 대결합니다.' },
  { id: 'beginner-2', group: 'beginner', groupKo: '초급 배틀', stage: 2, ko: '초급 2단계', minLevel: 5, maxLevel: 10, desc: 'LV.5~10 야생과 대결합니다.' },
  { id: 'beginner-3', group: 'beginner', groupKo: '초급 배틀', stage: 3, ko: '초급 3단계', minLevel: 10, maxLevel: 15, desc: 'LV.10~15 야생과 대결합니다.' },
  { id: 'intermediate-1', group: 'intermediate', groupKo: '중급 배틀', stage: 1, ko: '중급 1단계', minLevel: 15, maxLevel: 20, desc: 'LV.15~20 야생과 대결합니다.' },
  { id: 'intermediate-2', group: 'intermediate', groupKo: '중급 배틀', stage: 2, ko: '중급 2단계', minLevel: 20, maxLevel: 25, desc: 'LV.20~25 야생과 대결합니다.' },
  { id: 'intermediate-3', group: 'intermediate', groupKo: '중급 배틀', stage: 3, ko: '중급 3단계', minLevel: 25, maxLevel: 30, desc: 'LV.25~30 야생과 대결합니다.' },
  { id: 'advanced-1', group: 'advanced', groupKo: '고급 배틀', stage: 1, ko: '고급 1단계', minLevel: 25, maxLevel: 30, desc: 'LV.25~30 야생과 대결합니다.' },
  { id: 'advanced-2', group: 'advanced', groupKo: '고급 배틀', stage: 2, ko: '고급 2단계', minLevel: 30, maxLevel: 35, desc: 'LV.30~35 야생과 대결합니다.' },
  { id: 'advanced-3', group: 'advanced', groupKo: '고급 배틀', stage: 3, ko: '고급 3단계', minLevel: 35, maxLevel: 40, desc: 'LV.35~40 야생과 대결합니다.' },
  // 2026-10-28 사용자: 마스터 3단계 · 브레이브 3단계 · 챔피언 6단계 (5레벨씩, 경계 레벨은 양쪽에)
  ...stagesOf('master', [[40, 45], [45, 50], [50, 55]]),
  ...stagesOf('brave', [[55, 60], [60, 65], [65, 70]]),
  ...stagesOf('champion', [[70, 75], [75, 80], [80, 85], [85, 90], [90, 95], [95, 100]]),
];

/** 야생 한 마리: 목록 항목과 그 레벨로 만든 개체 */
export interface WildOpponent {
  entry: RosterEntry;
  owned: OwnedPokemon;
  level: number;
}

export function tierById(id: FreeBattleTierId): FreeBattleTier {
  return FREE_BATTLE_TIERS.find((tier) => tier.id === id) ?? FREE_BATTLE_TIERS[0];
}

/**
 * 선택한 마리 수만큼 야생 팀을 만든다.
 * - 티어 범위의 정수 레벨을 뽑고, 그 레벨에 맞는 진화 단계의 기본 모습만 고른다.
 * - 전설·환상·울트라비스트(와 진화 전)·패러독스는 제외된다 (src/game/exp.ts 의 wildEligible).
 * - 아이템 사용·통신으로 진화한 종도 뺀다 — 레벨대에 비해 너무 강하다 (사용자 결정 2026-10-20, 사파리는 그대로).
 * - 같은 팀 안에서 같은 종은 되도록 피한다.
 * @param random 테스트에서 결과를 고정하려고 넘길 수 있다.
 */
export function rollWildTeam(
  roster: RosterEntry[],
  count: number,
  tier: FreeBattleTier,
  random: () => number = Math.random,
): WildOpponent[] {
  const wanted = Math.max(1, Math.min(3, Math.floor(count)));
  const base = roster.filter((entry) => entry.available && entry.key === entry.no);
  const used = new Set<string>();
  const out: WildOpponent[] = [];
  for (let i = 0; i < wanted; i++) {
    const level = Math.max(
      tier.minLevel,
      Math.min(tier.maxLevel, tier.minLevel + Math.floor(random() * (tier.maxLevel - tier.minLevel + 1))),
    );
    const candidates = base.filter((entry) => wildEligible(entry, level) && !expProfileOf(entry).tradeOrItemEvo);
    if (candidates.length === 0) {
      throw new Error(`LV.${level} 야생 포켓몬 후보를 찾지 못했습니다.`);
    }
    const fresh = candidates.filter((entry) => !used.has(entry.no));
    const pool = fresh.length > 0 ? fresh : candidates;
    const entry = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
    used.add(entry.no);
    out.push({ entry, owned: createWildOwned(entry, level), level });
  }
  return out;
}

/** 쓰러뜨린 야생들의 경험치 합 (원작 획득 공식 × 5) */
export function battleExpReward(wilds: WildOpponent[]): number {
  return wilds.reduce((sum, wild) => sum + expGainForDefeat(wild.entry, wild.level), 0);
}

/** 결과 화면 한 줄 */
export interface BattleRewardRow {
  id: string;
  speciesKey: string;
  name: string;
  shiny: boolean;
  gender: 'male' | 'female' | 'none';
  beforeLevel: number;
  afterLevel: number;
  beforeExp: number;
  afterExp: number;
  /** 실제로 오른 경험치 (등급 성장 제한에 닿아 있으면 0 — 넘친 경험치는 버린다) */
  gain: number;
  /** 이 배틀 때 트레이너 등급의 성장 레벨 제한과 그 등급 */
  levelCap: number;
  capRank: string;
  /** 이번에 새로 대기열에 들어간 기술 */
  newMoves: string[];
  /** 처리해야 할 대기 기술 전체 */
  pendingMoves: string[];
}

export interface AppliedBattleResult {
  career: CareerSaveV1;
  rows: BattleRewardRow[];
  /** 이번 배틀에서 상대가 준 경험치 합 (나누기 전) */
  totalGain: number;
}

/**
 * 한 마리에게 경험치를 준다 (배틀 결과·경험사탕 공용, 2026-10-26).
 * 등급 성장 제한을 넘는 몫은 버리고, 레벨업 사이 기술은 대기열에, 목장 알림(새 기술·진화)을 붙인다.
 */
function gainExp(
  source: OwnedPokemon,
  entry: RosterEntry,
  byKey: Map<string, RosterEntry>,
  gain: number,
  levelCap: number,
  capRank: string,
  now: number,
): { mon: OwnedPokemon; row: BattleRewardRow } {
  const mon = normalizeOwned(source, entry);
  const beforeLevel = mon.level;
  const beforeExp = mon.exp;
  const maxExp = expForLevel(entry.no, levelCap);
  const afterExp = Math.max(beforeExp, Math.min(maxExp, beforeExp + gain));
  const afterLevel = levelForExp(entry.no, afterExp);
  const pending = [...(mon.pendingMoves ?? [])];
  const newMoves = levelUpMovesBetween(entry.dataId, beforeLevel, afterLevel).filter(
    (id) => !mon.moves.includes(id) && !pending.includes(id),
  );
  pending.push(...newMoves);
  let next: OwnedPokemon = {
    ...mon,
    level: afterLevel,
    exp: afterExp,
    pendingMoves: pending,
  };
  // 목장 알림: 새 기술이 생겼으면 전구, 이번 레벨업으로 처음 진화할 수 있게 되었으면 별.
  if (newMoves.length > 0) next = withNotice(next, 'learn', now);
  if (afterLevel > beforeLevel && !evolutionTarget(entry, mon, byKey) && evolutionTarget(entry, next, byKey)) {
    next = withNotice(next, 'evolve', now + 1);
  }
  return {
    mon: next,
    row: {
      id: next.id,
      speciesKey: next.speciesKey,
      name: next.nickname || entry.ko,
      shiny: next.shiny,
      gender: next.gender,
      beforeLevel,
      afterLevel,
      beforeExp,
      afterExp,
      gain: Math.max(0, afterExp - beforeExp),
      levelCap,
      capRank,
      newMoves,
      pendingMoves: pending,
    },
  };
}

/** 경험사탕 등으로 한 마리에게만 경험치를 준다 (회복·친밀도 변화 없음). 그 개체가 없으면 null. */
export function grantExp(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
  monId: string,
  gain: number,
): { career: CareerSaveV1; row: BattleRewardRow } | null {
  const source = career.owned.find((mon) => mon.id === monId);
  const entry = source ? byKey.get(source.speciesKey) : undefined;
  if (!source || !entry) return null;
  const capRank = rankOf(career.player.rank);
  const { mon, row } = gainExp(source, entry, byKey, Math.max(0, Math.floor(gain)), levelCapOf(capRank), capRank, Date.now());
  return { career: { ...career, owned: career.owned.map((row) => (row.id === monId ? mon : row)) }, row };
}

/**
 * 배틀 경험치를 나눠 준다 (회복·친밀도는 건드리지 않는다 — 공식전 판마다, 2026-10-27).
 * 상대 경험치 합(배율 적용)을 출전 마리 수로 나누고, 나머지는 출전 순서가 빠른 포켓몬부터 1씩 더 받는다.
 * fixedGain 이 있으면 상대 계산 대신 그 값을 나눈다 (스토리 보상).
 */
export function grantBattleExp(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
  selectedIds: string[],
  wilds: WildOpponent[],
  expMultiplier = 1,
  fixedGain: number | null = null,
): AppliedBattleResult {
  const totalGain =
    fixedGain !== null ? Math.max(0, Math.floor(fixedGain)) : Math.round(battleExpReward(wilds) * Math.max(1, expMultiplier));
  // 등급별 성장 레벨 제한 (주니어 20 … 챔피언 100). 제한 레벨의 시작 경험치를 넘게는 쌓이지 않는다(버려진다).
  const capRank = rankOf(career.player.rank);
  const levelCap = levelCapOf(capRank);
  // 상대 경험치 합을 출전 수로 나눈다. 나머지는 앞 순서부터 1씩 (합계를 버리지 않는다).
  const shareBase = selectedIds.length > 0 ? Math.floor(totalGain / selectedIds.length) : 0;
  const remainder = selectedIds.length > 0 ? totalGain % selectedIds.length : 0;
  const shareById = new Map(
    selectedIds.map((id, index) => [id, shareBase + (index < remainder ? 1 : 0)]),
  );
  const selected = new Set(selectedIds);
  const rows: BattleRewardRow[] = [];
  // 이번 배틀에서 생긴 목장 알림의 시각 (새 기술 → 진화 순으로 1ms 차이: 같은 배틀이면 진화 말풍선이 먼저 뜬다)
  const now = Date.now();
  const owned = career.owned.map((source) => {
    const entry = byKey.get(source.speciesKey);
    if (!entry || !selected.has(source.id)) return source;
    const { mon, row } = gainExp(source, entry, byKey, shareById.get(source.id) ?? 0, levelCap, capRank, now);
    rows.push(row);
    return mon;
  });
  // 결과 창은 출전 순서대로 보여 준다.
  rows.sort((a, b) => selectedIds.indexOf(a.id) - selectedIds.indexOf(b.id));
  return { career: { ...career, owned }, rows, totalGain };
}

/**
 * 같은 시리즈(다전제)의 판별 결과 줄을 한 마리당 한 줄로 합친다 (2026-10-27).
 * 처음 줄의 '전' 값과 마지막 줄의 '후' 값을 쓰고, 오른 경험치는 더한다. 처음 나온 순서대로.
 */
export function mergeRewardRows(earlier: BattleRewardRow[], later: BattleRewardRow[]): BattleRewardRow[] {
  const out = earlier.map((row) => ({ ...row }));
  for (const row of later) {
    const index = out.findIndex((entry) => entry.id === row.id);
    if (index < 0) {
      out.push({ ...row });
      continue;
    }
    const first = out[index];
    out[index] = {
      ...row,
      beforeLevel: first.beforeLevel,
      beforeExp: first.beforeExp,
      gain: first.gain + row.gain,
      newMoves: [...new Set([...first.newMoves, ...row.newMoves])],
    };
  }
  return out;
}

/**
 * 배틀 결과를 세이브에 반영한다.
 * - 이겼을 때만 야생들의 경험치 합을 출전 마리 수로 나눠 한 마리씩 받는다.
 *   나눠떨어지지 않는 나머지는 출전 순서가 빠른 포켓몬부터 1씩 더 받는다.
 *   기절한 개체도 받는다.
 * - 레벨업하면 그 사이에 배우는 기술을 pendingMoves 에 쌓는다.
 * - 결과와 상관없이 파티 전원을 회복한다 (사용자 결정).
 */
export function applyBattleResult(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
  selectedIds: string[],
  wilds: WildOpponent[],
  won: boolean,
  /** 배틀 업그레이드 '효율적인 싸움' 배율 (2026-10-23) */
  expMultiplier = 1,
  /** 친밀도 변화 (기본: 승리 +10 / 패배 -5, 무승부는 호출하는 쪽이 0을 넘긴다) */
  friendshipDelta = won ? FRIENDSHIP_WIN : -FRIENDSHIP_LOSS,
  /** 스토리 보상처럼 정해진 경험치를 줄 때 (상대 계산 대신, 2026-10-25) */
  fixedGain: number | null = null,
): AppliedBattleResult {
  // 지면 경험치 없음 (정해진 보상 fixedGain 은 승패와 상관없이 그대로 준다)
  const granted = grantBattleExp(career, byKey, selectedIds, wilds, expMultiplier, fixedGain ?? (won ? null : 0));
  const { owned } = granted.career;
  const { rows, totalGain } = granted;
  // 회복은 경험치·레벨을 반영한 뒤에 한다 (레벨업으로 최대 HP 가 늘 수 있다).
  const healed = healParty({ ...career, owned }, byKey);
  // 친밀도는 이번 배틀에 출전한 포켓몬만 변한다 (무승부는 0).
  return { career: adjustFriendship(healed, selectedIds, friendshipDelta), rows, totalGain };
}

/**
 * 대기 중인 기술을 배운다.
 * - 4칸 미만이면 뒤에 추가한다.
 * - 4칸이면 replaceIndex 자리를 잊고 그 자리에 넣는다.
 * - 새 기술의 PP 는 최대 PP 로 채운다.
 */
export function learnPendingMove(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
  monId: string,
  moveId: string,
  replaceIndex: number | null,
): CareerSaveV1 {
  const move = DATA.moves[moveId];
  if (!move?.usable) return career;
  let changed = false;
  const owned = career.owned.map((source) => {
    if (source.id !== monId) return source;
    const entry = byKey.get(source.speciesKey);
    const mon = normalizeOwned(source, entry);
    if (!mon.moves.includes(moveId) && !(mon.pendingMoves ?? []).includes(moveId)) return mon;
    if (mon.moves.includes(moveId)) {
      changed = true;
      return { ...mon, pendingMoves: (mon.pendingMoves ?? []).filter((id) => id !== moveId) };
    }
    let moves = [...mon.moves];
    let pp = [...mon.pp];
    if (moves.length < 4) {
      moves.push(moveId);
      pp.push(move.pp);
    } else if (replaceIndex !== null && replaceIndex >= 0 && replaceIndex < 4) {
      moves[replaceIndex] = moveId;
      pp[replaceIndex] = move.pp;
    } else {
      return mon;
    }
    changed = true;
    // 잊은 기술이 대기열에 남아 있지 않게 정리한다 (보통은 대기열에 없다).
    const pending = (mon.pendingMoves ?? []).filter((id) => id !== moveId && !moves.includes(id));
    return {
      ...mon,
      moves,
      pp,
      pendingMoves: pending,
      learnedMoves: [...new Set([...(mon.learnedMoves ?? []), ...moves, moveId])].filter((id) => Boolean(DATA.moves[id]?.usable)),
    };
  });
  if (!changed) return career;
  return withUpdatedAt({
    ...career,
    owned: owned.map((mon) => {
      if (mon.id !== monId) return mon;
      const entry = byKey.get(mon.speciesKey);
      return entry ? { ...mon, hp: Math.min(ownedStats(entry, mon).hp, mon.hp) } : mon;
    }),
  });
}

/** 대기 중인 기술을 그만둔다 (대기열에서 지운다). */
export function discardPendingMove(career: CareerSaveV1, monId: string, moveId: string): CareerSaveV1 {
  let changed = false;
  const owned = career.owned.map((mon) => {
    if (mon.id !== monId) return mon;
    const pending = (mon.pendingMoves ?? []).filter((id) => id !== moveId);
    if (pending.length === (mon.pendingMoves ?? []).length) return mon;
    changed = true;
    return { ...mon, pendingMoves: pending };
  });
  return changed ? withUpdatedAt({ ...career, owned }) : career;
}
