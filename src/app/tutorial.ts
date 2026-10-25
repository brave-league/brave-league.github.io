// 전투 튜토리얼 (2026-10-25 사용자 지시, 자료/계획/전투 튜토리얼.txt).
// 새 세이브(스타터 선택 직후)에 한 번: 시험관 대화 → 대여 6마리로 3마리 선택 → 3v3 단판
// (교체 쿨타임 설명 + 상성 교체 실습) → 결과(71점 합격 고정) → 암전 → 목장 → 주니어 승급 팝업.
import type { RosterEntry } from '../assets/roster';
import { defaultBuild } from '../game/build';
import { DATA, levelUpMovesAt } from '../game/data';
import { createStarterOwned } from './career';
import type { LeagueMember, LeagueTrainer } from './league';
import type { OwnedPokemon } from '../shared/types';

/** 스타터를 제외한 대여 포켓몬 수 (합계 6마리) */
export const TUTORIAL_RENTAL_COUNT = 5;
/** VS 에서 고르는 출전 수 (3v3 단판) */
export const TUTORIAL_TEAM_SIZE = 3;

export const TUTORIAL_EXAMINER_ID = 'tutorial-examiner';
export const TUTORIAL_EXAMINER_NAME = '시험관';

/** 시험관이 쓰는 스타터 3종: 파이리 / 꼬부기 / 이상해씨 */
export const STARTER_KEYS = ['0004', '0007', '0001'] as const;

/** 스타터 풀만으로 5마리를 못 채울 때 쓰는 예비 종 (roster에 없으면 건너뛴다) */
const FALLBACK_POOL = ['0019', '0016', '0025', '0041', '0060', '0104', '0118', '0133'];

/** 시험관 (VS 화면 오른쪽 트레이너) */
export function tutorialExaminerTrainer(): LeagueTrainer {
  return {
    id: TUTORIAL_EXAMINER_ID,
    name: TUTORIAL_EXAMINER_NAME,
    image: 'ui/tutorial/elete.webp',
    color: '#c9a25a',
    startLeague: 'junior',
    rosters: { junior: [], super: [], hyper: [], master: [], brave: [] },
  };
}

/** 공격 타입 하나 → 방어 타입들의 상성 배율 */
function typeMultiplier(attackType: string, defenderTypes: string[]): number {
  return defenderTypes.reduce((total, type) => total * (DATA.typechart[attackType]?.[type] ?? 1), 1);
}

/** attacker 가 defender 에게 갖는 타입 상성 점수 (클수록 유리) */
export function typeAdvantageScore(attacker: RosterEntry, defender: RosterEntry): number {
  return attacker.types.reduce((sum, type) => sum + typeMultiplier(type, defender.types), 0);
}

/** 파이리/꼬부기/이상해씨 중 target 에게 가장 유리한 타입의 종 */
export function bestStarterAgainst(byKey: Map<string, RosterEntry>, target: RosterEntry): string {
  let best: string = STARTER_KEYS[0];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const key of STARTER_KEYS) {
    const entry = byKey.get(key);
    if (!entry) continue;
    const score = typeAdvantageScore(entry, target);
    if (score > bestScore) {
      bestScore = score;
      best = key;
    }
  }
  return best;
}

/** 그 레벨에 배우는 기술. statusOnly 면 변화기(공격하지 않는 기술)만 고른다. */
function safeMoves(entry: RosterEntry, level: number, statusOnly: boolean): string[] {
  const learned = levelUpMovesAt(entry.dataId, level);
  if (statusOnly) {
    const status = learned.filter((id) => DATA.moves[id]?.category === 'Status');
    if (status.length > 0) return status.slice(0, 4);
  }
  return learned.length > 0 ? learned.slice(-4) : defaultBuild(entry).moves;
}

/**
 * 시험관 3마리 (파이리/꼬부기/이상해씨). 리드는 `targetKey`(플레이어가 1번으로 고른 포켓몬)에게
 * 가장 유리한 타입으로 정하고, 변화기만 써서 교체 실습이 안전하게 한다.
 */
export function tutorialExaminerMembers(
  byKey: Map<string, RosterEntry>,
  targetKey: string,
): LeagueMember[] {
  const target = byKey.get(targetKey) ?? byKey.get(STARTER_KEYS[0]);
  const lead = target ? bestStarterAgainst(byKey, target) : STARTER_KEYS[0];
  const keys = [lead, ...STARTER_KEYS.filter((key) => key !== lead)];
  const members: LeagueMember[] = [];
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index];
    const entry = byKey.get(key);
    if (!entry) continue;
    members.push({
      species: key,
      level: 5,
      nature: '',
      ability: entry.abilities[0]?.id ?? '',
      moves: safeMoves(entry, 5, index === 0),
      item: null,
      ivs: null,
      evs: null,
      shiny: false,
      gender: null,
    });
  }
  return members;
}

/** 대여 5마리 (파이리/꼬부기/이상해씨를 우선 포함해 상성 카운터를 보장한다) */
export function tutorialRentals(
  byKey: Map<string, RosterEntry>,
  starterKey: string,
  pool: string[],
  now: Date,
): OwnedPokemon[] {
  const starters = STARTER_KEYS.filter((key) => key !== starterKey);
  const candidates = [...new Set([...starters, ...pool, ...FALLBACK_POOL])].filter(
    (key) => key !== starterKey && byKey.has(key),
  );
  return candidates
    .slice(0, TUTORIAL_RENTAL_COUNT)
    .map((key) => byKey.get(key))
    .filter((entry): entry is RosterEntry => Boolean(entry))
    .map((entry) => createStarterOwned(entry, now));
}
