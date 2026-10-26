// 다전제(친선전 3판 2선 · 리그 결승 5판 3선)에서 CPU 가 판마다 스쿼드를 고친다 (2026-10-26 사용자 결정).
// - CPU 가 이긴 판(무승부 포함) 다음에는 그 3마리를 그대로 둔다.
// - CPU 가 진 판 다음에는, 방금 판에 플레이어가 낸 포켓몬을 보고 6마리 중 타입 상성이 가장 좋은 3마리로 다시 고른다.
//   선봉은 플레이어가 방금 낸 선봉에게 가장 강한 포켓몬.
// - 바뀐 것은 플레이어에게 알리지 않는다 (VS 화면에는 지금처럼 6마리만 보인다).
// 시리즈 기록(결과·플레이어 출전 id)만으로 처음부터 다시 계산하므로 따로 저장할 것이 없다.
import type { RosterEntry } from '../assets/roster';
import { typeAdvantageScore } from './tutorial';

export type SeriesResult = 'W' | 'L' | 'D';

export interface SeriesGame {
  /** 플레이어 기준 결과 (W = 플레이어 승 = CPU 패) */
  result: SeriesResult;
  /** 그 판에 플레이어가 낸 포켓몬 종 (출전 순서, 첫째가 선봉) */
  playerSpecies: string[];
}

interface Member {
  species: string;
  level: number;
}

/**
 * 레벨 1 차이의 무게 (상대 한 마리당, 타입 상성 점수 단위). 상성 점수가 상대 수만큼 쌓이므로 레벨도 상대 수만큼 곱한다.
 * 5레벨 낮으면 한 마리를 상대로 상성 한 단계(약 1.5)쯤 손해, 15레벨 낮으면 상성이 아주 좋아도 잘 안 고른다.
 */
const LEVEL_WEIGHT = 0.3;

/** a 가 b 를 상대로 얼마나 유리한가 (내 공격 상성 - 상대 공격 상성) */
function matchup(a: RosterEntry, b: RosterEntry): number {
  return typeAdvantageScore(a, b) - typeAdvantageScore(b, a);
}

/**
 * 플레이어가 낸 포켓몬들을 상대로 members 중 size 마리를 고른다. 첫째가 선봉.
 * 플레이어 포켓몬을 알 수 없으면 null (그대로 둔다).
 */
export function counterSquad<T extends Member>(
  members: readonly T[],
  playerSpecies: readonly string[],
  byKey: Map<string, RosterEntry>,
  size = 3,
): T[] | null {
  const players = playerSpecies.map((key) => byKey.get(key)).filter((entry): entry is RosterEntry => Boolean(entry));
  if (players.length === 0) return null;
  const maxLevel = Math.max(...members.map((member) => member.level));
  const scored = members
    .map((member, index) => {
      const entry = byKey.get(member.species);
      if (!entry) return null;
      const typeScore = players.reduce((sum, player) => sum + matchup(entry, player), 0);
      return { member, entry, index, score: typeScore + (member.level - maxLevel) * LEVEL_WEIGHT * players.length };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const picked = scored.slice(0, size);
  if (picked.length === 0) return null;
  // 선봉: 플레이어 선봉에게 가장 강한 포켓몬 (같으면 전체 점수가 높은 쪽)
  const lead = players[0];
  const leadIndex = picked.reduce(
    (best, row, index) => (matchup(row.entry, lead) > matchup(picked[best].entry, lead) ? index : best),
    0,
  );
  const [leader] = picked.splice(leadIndex, 1);
  return [leader, ...picked].map((row) => row.member);
}

/**
 * 이번 판에 CPU 가 낼 스쿼드. initial 은 1판 스쿼드(지금까지의 고정 규칙),
 * history 는 이미 끝난 판들 (순서대로).
 */
export function cpuSeriesSquad<T extends Member>(
  members: readonly T[],
  initial: readonly T[],
  history: readonly SeriesGame[],
  byKey: Map<string, RosterEntry>,
): T[] {
  let squad = [...initial];
  for (const game of history) {
    if (game.result !== 'W') continue;
    squad = counterSquad(members, game.playerSpecies, byKey, initial.length) ?? squad;
  }
  return squad;
}
