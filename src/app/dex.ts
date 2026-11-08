// 도감 (2026-10-29 사용자): 한 번이라도 가져 본 포켓몬(종 key)을 세이브에 남긴다.
// 잡기·부화·진화·합체 등 길이 많아, 저장할 때마다(save.ts LocalCareerStore · cloudSave.ts SyncedCareerStore) 지금 가진 포켓몬을 더한다.
// 놓아주거나 진화해 지금은 없어도 한 번 저장된 뒤라면 기록이 남는다.
// 하위 진화 단계 (2026-11-08 사용자): 진화한 종을 잡으면 그 아래 단계(진화 전)도 잡은 것으로 친다.
// 진화 표는 로스터가 있어야 알 수 있어 main.ts 가 로스터를 받은 뒤 setDexLineage 로 넣는다. 넣기 전 저장은 아래 단계를 더하지 않고,
// 넣은 뒤 첫 저장이 예전 기록(이미 윗단계만 있는 세이브)의 아래 단계까지 채운다.
import type { CareerSaveV1 } from '../shared/types';

/** 종 key → 바로 아래 진화 전 종 key 들 (evolution.ts preEvolutionMap) */
let lineage: Map<string, string[]> | null = null;

export function setDexLineage(map: Map<string, string[]> | null): void {
  lineage = map;
}

/** 종 key 들 + 그 아래 진화 단계 전부 (순서: 원래 순서 뒤에 새로 찾은 것) */
export function withLowerStages(keys: Iterable<string>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const visit = (key: string): void => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push(key);
  };
  for (const key of keys) visit(key);
  if (!lineage) return out;
  for (let i = 0; i < out.length; i++) {
    for (const lower of lineage.get(out[i]) ?? []) visit(lower);
  }
  return out;
}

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
  const added = withLowerStages([...before, ...ownedSpecies(career)]).filter((key) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (added.length === 0 && career.dex) return career;
  return { ...career, dex: [...before, ...added] };
}

/** 잡아 본 종 key (세이브 기록 + 지금 가진 것) */
export function caughtSpecies(career: CareerSaveV1): Set<string> {
  return new Set(withLowerStages([...(career.dex ?? []), ...ownedSpecies(career)]));
}
