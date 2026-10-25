// 소유 포켓몬의 작전 지시 저장 (2026-10-25).
// 선택 화면(개발 시뮬레이터)의 작전 탭과 같은 값을 개체별로 세이브에 남긴다.
// 배틀은 buildOfOwned()가 이 값을 Build.tactics 로 넘기므로 모든 모드에 자동 적용된다.
import { normalizeOwned, withUpdatedAt } from './career';
import { normalizeTactics, type Tactics } from '../game/tactics';
import type { CareerSaveV1 } from '../shared/types';

export function setOwnedTactics(career: CareerSaveV1, monId: string, tactics: Tactics): CareerSaveV1 {
  let changed = false;
  const owned = career.owned.map((source) => {
    if (source.id !== monId) return source;
    changed = true;
    return { ...normalizeOwned(source), tactics: normalizeTactics(tactics) };
  });
  return changed ? withUpdatedAt({ ...career, owned }) : career;
}
