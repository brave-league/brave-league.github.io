// 기술 변경·순서 변경 (2026-10-24). 배웠던 기술(learnedMoves) 안에서 4칸을 다시 채운다.
import type { RosterEntry } from '../assets/roster';
import { normalizeOwned, withUpdatedAt } from './career';
import { DATA } from '../game/data';
import type { CareerSaveV1 } from '../shared/types';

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
    const allowed = new Set([...(mon.learnedMoves ?? []), ...mon.moves]);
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
