// 도감 (2026-10-29 사용자): 한 번이라도 가져 본 포켓몬(종 key)을 세이브에 남긴다.
// 잡기·부화·진화·합체 등 길이 많아, 저장할 때마다(save.ts LocalCareerStore · cloudSave.ts SyncedCareerStore) 지금 가진 포켓몬을 더한다.
// 놓아주거나 진화해 지금은 없어도 한 번 저장된 뒤라면 기록이 남는다.
import type { CareerSaveV1 } from '../shared/types';

/** 지금 가진 포켓몬(합체한 상대 포함)의 종 key */
function ownedSpecies(career: CareerSaveV1): string[] {
  const keys: string[] = [];
  for (const mon of career.owned ?? []) {
    keys.push(mon.speciesKey);
    if (mon.fusedWith) keys.push(mon.fusedWith.speciesKey);
  }
  return keys;
}

/** 도감 기록에 지금 가진 포켓몬을 더한 세이브 (바뀐 게 없으면 그대로 돌려준다) */
export function withDex(career: CareerSaveV1): CareerSaveV1 {
  const before = career.dex ?? [];
  const seen = new Set(before);
  const added = ownedSpecies(career).filter((key) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (added.length === 0 && career.dex) return career;
  return { ...career, dex: [...before, ...added] };
}

/** 잡아 본 종 key (세이브 기록 + 지금 가진 것) */
export function caughtSpecies(career: CareerSaveV1): Set<string> {
  return new Set([...(career.dex ?? []), ...ownedSpecies(career)]);
}
