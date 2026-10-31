// 배틀팩토리 (2026-10-31 사용자 결정)
// - 카지노의 무작위 생성 기준(Lv.50 최종진화·전설 제외·무작위 노력치/도구)을 쓰되, 모든 렌탈의 공격 기술 3개 이상 보장.
// - 6마리 드래프트는 도전 시작 때 한 번. 매 전투 직전 기존 VS 화면에서 3마리 순서를 정한다.
// - 승리하면 상대 3마리 중 1마리와 내 1마리를 교체(건너뛰기 가능). 패배/포기/무승부/전투 중 이탈이면 도전 종료.
// - 랭킹은 기존 온라인 리그와 완전히 별개. 최고 연승과 best_at(먼저 달성한 사람이 위)만 쓴다.
import type { RosterEntry } from '../assets/roster';
import { ownedStats, withUpdatedAt, createWildOwned } from './career';
import { arenaItem, randomEvs } from './casino';
import { DATA, learnableMoves, levelUpMovesAt } from '../game/data';
import { defaultBuild } from '../game/build';
import { expProfileOf, wildEligible } from '../game/exp';
import type { CareerSaveV1, FactoryEndReason, FactoryHistoryEntry, FactoryRunState, FactoryState, OwnedPokemon } from '../shared/types';
import type { LeagueMember } from './league';

export const FACTORY_LEVEL = 50;
export const FACTORY_TEAM_SIZE = 3;
export const FACTORY_DRAFT_SIZE = 6;
export const FACTORY_HISTORY_LIMIT = 10;
export const FACTORY_ATTACK_MIN = 3;

export interface FactoryIntel {
  reveal: number;
  lead: boolean;
  firstMove: boolean;
  note: string;
}

export function factoryOf(career: CareerSaveV1): FactoryState {
  return career.factory ?? { best: 0, bestAt: null, history: [], run: null };
}

export function withFactory(career: CareerSaveV1, factory: FactoryState): CareerSaveV1 {
  return withUpdatedAt({ ...career, factory });
}

export function factoryId(prefix: string): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return `${prefix}:${random}`;
}

/** 0~6연승 3마리, 7~13연승 2마리+선봉, 14연승~ 선봉 1마리+첫 기술 (사용자 결정) */
export function factoryIntel(streak: number): FactoryIntel {
  if (streak < 7) {
    return { reveal: 3, lead: true, firstMove: false, note: '상대 3마리와 출전 순서를 모두 알려 드립니다.' };
  }
  if (streak < 14) {
    return { reveal: 2, lead: true, firstMove: false, note: '상대 2마리와 선봉만 알려 드립니다. 나머지는 직접 확인하세요.' };
  }
  return { reveal: 1, lead: true, firstMove: true, note: '상대 선봉 1마리와 첫 기술만 알려 드립니다.' };
}

export function factoryPool(roster: RosterEntry[]): RosterEntry[] {
  return roster.filter(
    (entry) =>
      entry.available &&
      entry.key === entry.no &&
      wildEligible(entry, FACTORY_LEVEL) &&
      expProfileOf(entry).final !== false,
  );
}

function isAttack(id: string): boolean {
  const move = DATA.moves[id];
  return Boolean(move?.usable) && move.category !== 'Status';
}

function countAttacks(moves: readonly string[]): number {
  return moves.filter(isAttack).length;
}

/**
 * 카지노 생성 그대로 만든 뒤, 공격 기술이 3개 미만이면 그 레벨에 배우는 공격 기술로 채운다.
 * 그래도 3개를 못 채우면 그 종은 이번 뽑기에서 버린다.
 */
function rollFactoryMon(entry: RosterEntry, rng: () => number): OwnedPokemon | null {
  const owned = createWildOwned(entry, FACTORY_LEVEL);
  const moves = [...owned.moves];
  const learned = levelUpMovesAt(entry.dataId, FACTORY_LEVEL);
  const fallback = [...defaultBuild(entry).moves, ...learnableMoves(entry).map((move) => move.id)];
  const candidates = [...learned, ...fallback].filter((id, index, list) => list.indexOf(id) === index && isAttack(id));
  while (countAttacks(moves) < FACTORY_ATTACK_MIN) {
    const next = candidates.find((id) => !moves.includes(id));
    if (!next) break;
    const replaceAt = moves.findIndex((id) => !isAttack(id));
    if (replaceAt >= 0) moves[replaceAt] = next;
    else if (moves.length < 4) moves.push(next);
    else break;
  }
  if (countAttacks(moves) < FACTORY_ATTACK_MIN) return null;
  owned.moves = moves;
  owned.pp = moves.map((id) => DATA.moves[id]?.pp ?? 0);
  owned.evs = randomEvs(rng);
  owned.item = arenaItem(entry, rng);
  owned.friendship = 100;
  owned.status = 'none';
  owned.fatigue = 0;
  owned.injuries = [];
  owned.hospitalTurns = 0;
  owned.exploring = false;
  owned.hp = ownedStats(entry, owned).hp;
  return owned;
}

/** 6마리 드래프트. 서로 다른 종, 가능하면 서로 다른 도구. */
export function rollFactoryRentals(roster: RosterEntry[], rng: () => number = Math.random, count = FACTORY_DRAFT_SIZE): OwnedPokemon[] {
  const pool = factoryPool(roster);
  if (pool.length < count) throw new Error('배틀팩토리 렌탈을 만들 포켓몬이 부족합니다.');
  const team: OwnedPokemon[] = [];
  const usedSpecies = new Set<string>();
  const usedItems = new Set<string>();
  for (let tries = 0; tries < 500 && team.length < count; tries++) {
    const entry = pool[Math.floor(rng() * pool.length)];
    if (usedSpecies.has(entry.no)) continue;
    const owned = rollFactoryMon(entry, rng);
    if (!owned) continue;
    if (owned.item && usedItems.has(owned.item)) {
      // 도구만 다시 뽑아 본다. 그래도 겹치면 그대로 쓴다(종은 절대 겹치지 않게).
      for (let retry = 0; retry < 12 && owned.item && usedItems.has(owned.item); retry++) {
        owned.item = arenaItem(entry, rng);
      }
    }
    usedSpecies.add(entry.no);
    if (owned.item) usedItems.add(owned.item);
    team.push(owned);
  }
  if (team.length < count) throw new Error('배틀팩토리 렌탈을 만들지 못했습니다.');
  return team;
}

/** 다음 상대 3마리. 내 3마리와 종이 겹치지 않게. */
export function rollFactoryOpponent(
  roster: RosterEntry[],
  playerTeam: readonly OwnedPokemon[],
  rng: () => number = Math.random,
): OwnedPokemon[] {
  const pool = factoryPool(roster);
  const team: OwnedPokemon[] = [];
  const usedSpecies = new Set(playerTeam.map((mon) => mon.speciesKey));
  const usedItems = new Set(playerTeam.map((mon) => mon.item).filter((item): item is string => Boolean(item)));
  for (let tries = 0; tries < 500 && team.length < FACTORY_TEAM_SIZE; tries++) {
    const entry = pool[Math.floor(rng() * pool.length)];
    if (usedSpecies.has(entry.no) || usedSpecies.has(entry.key)) continue;
    const owned = rollFactoryMon(entry, rng);
    if (!owned) continue;
    if (owned.item && usedItems.has(owned.item)) {
      for (let retry = 0; retry < 12 && owned.item && usedItems.has(owned.item); retry++) {
        owned.item = arenaItem(entry, rng);
      }
    }
    usedSpecies.add(entry.no);
    if (owned.item) usedItems.add(owned.item);
    team.push(owned);
  }
  if (team.length < FACTORY_TEAM_SIZE) throw new Error('배틀팩토리 상대를 만들지 못했습니다.');
  return team;
}

/** 전투가 끝난 렌탈을 다음 전투 전에 완전히 회복한다. */
export function healFactoryTeam(team: OwnedPokemon[], byKey: Map<string, RosterEntry>): OwnedPokemon[] {
  return team.map((mon) => {
    const entry = byKey.get(mon.speciesKey);
    return {
      ...mon,
      hp: entry ? ownedStats(entry, mon).hp : mon.hp,
      pp: mon.moves.map((id) => DATA.moves[id]?.pp ?? 0),
      status: 'none',
      fatigue: 0,
      injuries: [],
      hospitalTurns: 0,
      exploring: false,
    };
  });
}

/** VS 화면 표시용 변환 */
export function factoryMemberOf(mon: OwnedPokemon): LeagueMember {
  return {
    species: mon.speciesKey,
    level: mon.level,
    nature: mon.nature ?? 'hardy',
    ability: mon.ability,
    moves: [...mon.moves],
    item: mon.item,
    ivs: mon.ivs ?? null,
    evs: mon.evs ?? null,
    shiny: mon.shiny,
    gender: mon.gender,
  };
}

export function createFactoryDraft(rentals: OwnedPokemon[], now = new Date()): FactoryRunState {
  return {
    id: factoryId('factory-run'),
    startedAt: now.toISOString(),
    streak: 0,
    phase: 'draft',
    draft: rentals,
    team: [],
  };
}

export function confirmFactoryDraft(run: FactoryRunState, team: OwnedPokemon[], opponent: OwnedPokemon[]): FactoryRunState {
  return { ...run, phase: 'vs', draft: undefined, team, opponent };
}

/** 최고 연승 갱신. 같은 연승을 다시 해도 bestAt은 그대로 둔다. */
export function applyFactoryBest(state: FactoryState, streak: number, at = new Date(), team?: readonly string[]): FactoryState {
  if (streak <= state.best) return state;
  return { ...state, best: streak, bestAt: at.toISOString(), bestTeam: team ? [...team] : state.bestTeam };
}

export function endFactoryRun(
  state: FactoryState,
  run: FactoryRunState,
  reason: FactoryEndReason,
  now = new Date(),
): { state: FactoryState; entry: FactoryHistoryEntry } {
  const entry: FactoryHistoryEntry = {
    startedAt: run.startedAt,
    endedAt: now.toISOString(),
    streak: run.streak,
    reason,
  };
  const history = [entry, ...state.history].slice(0, FACTORY_HISTORY_LIMIT);
  return { state: { ...state, run: null, history }, entry };
}

export function queueFactoryPending(state: FactoryState, best: number, bestAt: string | null, team?: readonly string[]): FactoryState {
  if (best <= 0 || !bestAt) return state;
  if (state.pendingBest && state.pendingBest.best >= best) return state;
  return { ...state, pendingBest: { best, bestAt, team: team ? [...team] : state.bestTeam } };
}

export function clearFactoryPending(state: FactoryState): FactoryState {
  return state.pendingBest ? { ...state, pendingBest: null } : state;
}

/** 서버/로컬 중 높은 최고 기록을 화면에 쓴다. */
export function mergeFactoryBest(state: FactoryState, best: number, bestAt: string | null, team?: readonly string[]): FactoryState {
  if (best <= state.best) return state;
  return { ...state, best, bestAt, bestTeam: team ? [...team] : state.bestTeam };
}

