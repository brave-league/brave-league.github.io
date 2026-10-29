// 리그 출전 등록 · 로스터 (2026-10-27, 자료/계획/계획쓰.txt).
// - 프리시즌 마지막 날(14일)에 다가올 정규시즌 리그에 출전할지 묻는다. 안 나가면 그 정규시즌은 리그 없이(일정 흑백, 경기날도 자유).
// - 나가면 로스터 6마리 + 벤치 3마리를 고른다(목장·박스에서, 박스 포켓몬은 목장으로 나온다).
//   단 목장 수용량만큼만 (사용자 결정 2026-10-27): 주니어(6)는 로스터 6 · 벤치 0, 슈퍼(9)부터 6+3.
//   정규 리그 경기·결승의 스쿼드는 이 9마리 안에서만 바꾼다. 이 9마리는 정규시즌 동안 박스에 넣을 수 없다.
// - 정하지 않은 채 정규시즌이 되면 출전으로 본다(로스터는 그때 고른다). 이 기능 전부터 정규시즌이던 세이브도 같다.
// 기록은 career.leagueEntry ({ season: 그 정규시즌 차례, joined, roster, bench }).
import type { CareerSaveV1, LeagueEntryState } from '../shared/types';
import { withUpdatedAt } from './career';
import { DAYS_PER_SEASON, seasonNameOf } from './gameTime';

export const ROSTER_SIZE = 6;
export const BENCH_SIZE = 3;

function isPreseason(season: number): boolean {
  const name = seasonNameOf(season);
  return name === '봄' || name === '가을';
}

/** 지금(정규시즌) 또는 다가올(프리시즌) 정규시즌의 차례 */
export function entrySeason(career: CareerSaveV1): number {
  return isPreseason(career.player.season) ? career.player.season + 1 : career.player.season;
}

/** 그 정규시즌의 등록 기록 (없으면 null) */
export function leagueEntryOf(career: CareerSaveV1, season = entrySeason(career)): LeagueEntryState | null {
  const entry = career.leagueEntry;
  return entry && entry.season === season ? entry : null;
}

/** 그 정규시즌 리그에 나가는지. 정하지 않았으면 나간다 */
export function joinsLeague(career: CareerSaveV1, season = entrySeason(career)): boolean {
  return leagueEntryOf(career, season)?.joined ?? true;
}

/** 프리시즌 마지막 날인데 아직 출전 여부를 정하지 않았다 → 묻는다 */
export function leagueEntryDue(career: CareerSaveV1): boolean {
  if (!isPreseason(career.player.season) || career.player.dayLabel) return false;
  return career.player.day >= DAYS_PER_SEASON && !leagueEntryOf(career);
}

/** 이번 정규시즌 리그에 나가는데 로스터를 아직 고르지 않았다 → 로스터 창 (이 기능 전 세이브 포함) */
export function rosterDue(career: CareerSaveV1, inLeague: boolean): boolean {
  if (isPreseason(career.player.season) || !inLeague) return false;
  const entry = leagueEntryOf(career);
  return !entry || (entry.joined && entry.roster.length === 0);
}

/** 이번 정규시즌 로스터+벤치 (나가지 않거나 아직 안 골랐으면 빈 배열) */
export function rosterIds(career: CareerSaveV1): string[] {
  if (isPreseason(career.player.season)) return [];
  const entry = leagueEntryOf(career);
  if (!entry?.joined) return [];
  const owned = new Set(career.owned.map((mon) => mon.id));
  return [...entry.roster, ...entry.bench].filter((id) => owned.has(id));
}

/**
 * 지금 정규시즌 또는 프리시즌에 미리 등록해 둔 다가올 정규시즌의 로스터+벤치 (나가지 않으면 빈 배열).
 * rosterIds 와 달리 프리시즌의 등록도 센다 — 합체·분리를 막는 데 쓴다 (2026-10-29 사용자: 등록해 두면 합체·분리 못 하게).
 */
export function registeredIds(career: CareerSaveV1): string[] {
  const entry = leagueEntryOf(career);
  return entry?.joined ? [...entry.roster, ...entry.bench] : [];
}

/** 정규시즌 로스터 포켓몬은 박스에 넣을 수 없다 (boxStorage.boxBlockReason) */
export function rosterBoxBlock(career: CareerSaveV1, id: string): string | null {
  return rosterIds(career).includes(id) ? '리그 로스터 포켓몬은 정규시즌 동안 박스에 넣을 수 없습니다' : null;
}

/** 출전하지 않는다 (다가올 정규시즌) */
export function declineLeague(career: CareerSaveV1): CareerSaveV1 {
  return withUpdatedAt({ ...career, leagueEntry: { season: entrySeason(career), joined: false, roster: [], bench: [] } });
}

/** 로스터·벤치 마리 수: 6 + 3, 가진 포켓몬이나 목장 수용량이 모자라면 그만큼만 (주니어 목장 6 → 6 + 0) */
export function rosterNeed(total: number, capacity: number): { roster: number; bench: number } {
  const roster = Math.min(ROSTER_SIZE, total, capacity);
  return { roster, bench: Math.max(0, Math.min(BENCH_SIZE, total - roster, capacity - roster)) };
}

/**
 * 출전 등록: 로스터·벤치를 적고, 박스에 있던 포켓몬은 목장으로 꺼낸다.
 * 목장 자리가 모자라면 error (capacity = 지금 등급의 목장 수용량).
 */
export function registerLeague(
  career: CareerSaveV1,
  roster: string[],
  bench: string[],
  capacity: number,
): { career: CareerSaveV1 } | { error: string } {
  const owned = new Set(career.owned.map((mon) => mon.id));
  const picked = [...roster, ...bench];
  if (new Set(picked).size !== picked.length || picked.some((id) => !owned.has(id))) return { error: '고른 포켓몬을 다시 확인해 주세요.' };
  const need = rosterNeed(career.owned.length, capacity);
  // 벤치는 비워 둬도 된다 (2026-10-27: 탐험중·목장이 가득 차 벤치를 다 채울 수 없는 세이브가 등록하지 못했다)
  if (roster.length !== need.roster || bench.length > need.bench) {
    return { error: `로스터 ${need.roster}마리를 골라 주세요.` };
  }
  const inParty = new Set(career.party);
  const fromBox = picked.filter((id) => !inParty.has(id));
  if (career.party.length + fromBox.length > capacity) {
    return {
      error: `목장 자리가 부족합니다. 박스에서 ${fromBox.length}마리를 꺼내야 하는데 목장에 ${Math.max(0, capacity - career.party.length)}자리만 남았습니다. 목장 포켓몬을 고르거나 먼저 박스로 옮겨 주세요.`,
    };
  }
  const moving = new Set(fromBox);
  const next: CareerSaveV1 = {
    ...career,
    party: [...career.party, ...fromBox],
    boxes: career.boxes.map((box) => box.map((id) => (moving.has(id) ? '' : id))),
    leagueEntry: { season: entrySeason(career), joined: true, roster: [...roster], bench: [...bench] },
  };
  return { career: withUpdatedAt(next) };
}
