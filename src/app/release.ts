// 포켓몬 놓아주기 (2026-10-29 사용자): 박스 화면에서만, 박스에 맡긴 포켓몬만. 되돌릴 수 없다.
// - 막는 것: 스타팅 포켓몬('스타팅 포켓몬은 놓아줄 수 없습니다!' — 진화해도 개체 id 가 그대로라 계속 막힌다) ·
//   합체한 포켓몬(안에 든 상대까지 사라지므로 분리한 뒤) · 리그 로스터·벤치 등록(프리시즌에 미리 등록한 것 포함) ·
//   탐험중·입원중 · 목장에 있는 포켓몬(박스로 옮긴 뒤).
// - 지우는 것: owned · 박스 칸 · 목장 줄 · 리그 등록 · 퇴원 팝업 대기 · 탐험 기록에서 그 id. 지닌 도구는 가방으로 돌려준다.
//   flags 에 남는 스쿼드·시리즈 기록(친선전·결승 스쿼드 등)은 읽을 때 없는 포켓몬을 건너뛰므로 그대로 둔다
//   (src/app/friendly.ts friendlySquad · leagueFinal.ts finalSquad). 엔딩 크레딧·리그 MVP 는 그때의 owned·목장에서 고르므로 놓아준 포켓몬은 나오지 않는다.
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { normalizeBoxes } from './boxStorage';
import { withUpdatedAt } from './career';
import { addInventory } from './inventory';
import { registeredIds } from './leagueEntry';
import { isOnlineRoster } from './onlineRoster';

/**
 * 스타팅 포켓몬(첫 파트너)의 개체 id. 2026-10-25 부터는 새 게임이 flags.starterId 에 적는다.
 * 그 전 세이브는 기록이 없어서 첫 포켓몬(owned[0] — createStarterCareer 가 스타팅을 맨 앞에 넣고, owned 는 순서를 바꾸지 않는다)으로 본다.
 * 개체 id 는 진화·폼 체인지·합체에도 바뀌지 않으므로 진화한 스타팅도 계속 스타팅이다.
 */
export function starterIdOf(career: CareerSaveV1): string | null {
  const flagged = String(career.flags.starterId ?? '');
  if (flagged) return flagged;
  return career.owned[0]?.id ?? null;
}

export const STARTER_RELEASE_MESSAGE = '스타팅 포켓몬은 놓아줄 수 없습니다!';

/** 이 포켓몬을 놓아줄 수 없는 까닭 (놓아줄 수 있으면 null) */
export function releaseBlock(career: CareerSaveV1, id: string): string | null {
  const mon = career.owned.find((row) => row.id === id);
  if (!mon) return '포켓몬을 찾지 못했습니다';
  if (starterIdOf(career) === id) return STARTER_RELEASE_MESSAGE;
  if (mon.fusedWith) return '합체한 포켓몬은 분리한 뒤 놓아줄 수 있습니다';
  if (registeredIds(career).includes(id)) return '리그 로스터·벤치에 등록한 포켓몬은 놓아줄 수 없습니다';
  // 온라인 리그 로스터 (2026-10-30 사용자: 놓아주기·합체만 막는다)
  if (isOnlineRoster(career, id)) return '온라인 리그 로스터에 등록한 포켓몬은 놓아줄 수 없습니다';
  if (mon.exploring || career.exploration?.monId === id || career.explorations?.some((state) => state.monId === id)) {
    return '탐험중인 포켓몬은 놓아줄 수 없습니다';
  }
  if ((mon.hospitalTurns ?? 0) > 0) return '입원중인 포켓몬은 놓아줄 수 없습니다';
  if (career.party.includes(id) || !normalizeBoxes(career).some((box) => box.includes(id))) {
    return '박스에 있는 포켓몬만 놓아줄 수 있습니다';
  }
  return null;
}

/** 놓아준다. item = 가방으로 돌려준 지닌 도구 (없으면 null) */
export function releaseMon(
  career: CareerSaveV1,
  id: string,
): { career: CareerSaveV1; released: OwnedPokemon; item: string | null } | { error: string } {
  const block = releaseBlock(career, id);
  if (block) return { error: block };
  const released = career.owned.find((row) => row.id === id)!;
  const drop = (ids: string[] | undefined): string[] | undefined => (ids ? ids.filter((other) => other !== id) : ids);
  let next: CareerSaveV1 = {
    ...career,
    owned: career.owned.filter((row) => row.id !== id),
    party: career.party.filter((other) => other !== id),
    boxes: normalizeBoxes(career).map((box) => box.map((other) => (other === id ? '' : other))),
    ...(career.leagueEntry ? { leagueEntry: { ...career.leagueEntry, roster: drop(career.leagueEntry.roster)!, bench: drop(career.leagueEntry.bench)! } } : {}),
    ...(career.pendingEarlyDischarges ? { pendingEarlyDischarges: drop(career.pendingEarlyDischarges) } : {}),
    ...(career.pendingNormalDischarges ? { pendingNormalDischarges: drop(career.pendingNormalDischarges) } : {}),
    ...(career.explorations ? { explorations: career.explorations.filter((state) => state.monId !== id) } : {}),
  };
  if (next.exploration?.monId === id) {
    const { exploration: _, ...rest } = next;
    next = rest as CareerSaveV1;
  }
  const item = released.item && released.item.trim() ? released.item : null;
  if (item) next = addInventory(next, item, 1);
  return { career: withUpdatedAt(next), released, item };
}
