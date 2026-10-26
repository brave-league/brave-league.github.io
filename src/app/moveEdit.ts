// 기술 변경·순서 변경 (2026-10-24). 배웠던 기술(learnedMoves) 안에서 4칸을 다시 채운다.
import type { RosterEntry } from '../assets/roster';
import { normalizeOwned, withUpdatedAt } from './career';
import { DATA, levelUpMovesAt } from '../game/data';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';

/**
 * 기술머신으로만 배울 수 있는 기술인가 (2026-10-26): 이 종이 기술머신으로 배울 수 있고(배울 수 있는 기술 목록),
 * 지금 레벨까지의 레벨업 기술에는 없는 기술. 한 번 배웠어도 기술 칸에서 빼면 기술 변경으로 다시 넣을 수 없다
 * (다시 넣으려면 기술머신을 또 쓴다). 지금 기술 칸에 있는 기술은 그대로 둘 수 있다.
 */
export function isTmOnlyMove(entry: RosterEntry | undefined, mon: Pick<OwnedPokemon, 'level'>, moveId: string): boolean {
  if (!entry?.dataId) return false;
  const learnset = DATA.learnsets[entry.dataId] ?? [];
  if (!learnset.includes(moveId)) return false;
  return !levelUpMovesAt(entry.dataId, mon.level).includes(moveId);
}

/** 기술 변경에서 고를 수 있는 기술: 배웠던 기술 중 기술머신 전용이 아닌 것 + 지금 기술 칸 */
export function relearnableMoves(entry: RosterEntry | undefined, mon: OwnedPokemon): Set<string> {
  const out = new Set(mon.moves);
  for (const id of mon.learnedMoves ?? []) if (!isTmOnlyMove(entry, mon, id)) out.add(id);
  return out;
}

export function setOwnedMoves(
  career: CareerSaveV1,
  byKey: Map<string, RosterEntry>,
  monId: string,
  moves: string[],
  pp: number[],
): CareerSaveV1 {
  let changed = false;
  const owned = career.owned.map((source) => {
    if (source.id !== monId) return source;
    const mon = normalizeOwned(source, byKey.get(source.speciesKey));
    const allowed = relearnableMoves(byKey.get(source.speciesKey), mon);
    const nextMoves: string[] = [];
    for (const id of moves) {
      if (nextMoves.length >= 4 || nextMoves.includes(id)) continue;
      if (!allowed.has(id) || !DATA.moves[id]?.usable) continue;
      nextMoves.push(id);
    }
    if (nextMoves.length === 0) return mon;
    const nextPp = nextMoves.map((id, index) => {
      if (mon.moves[index] === id && Number.isFinite(pp[index])) {
        return Math.max(0, Math.min(DATA.moves[id]?.pp ?? 0, Math.floor(pp[index])));
      }
      return DATA.moves[id]?.pp ?? 0;
    });
    changed = true;
    return {
      ...mon,
      moves: nextMoves,
      pp: nextPp,
      learnedMoves: [...new Set([...(mon.learnedMoves ?? []), ...nextMoves])],
    };
  });
  return changed ? withUpdatedAt({ ...career, owned }) : career;
}
