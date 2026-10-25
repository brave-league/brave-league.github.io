// 타입 상성 점수 (2026-10-25 전투 튜토리얼에서 시작, 2026-10-26부터 스토리 배틀 공용).
// 전투 튜토리얼 자체는 스토리 'tutorial-exam'(public/assets/data/stories.json)으로 옮겼다:
// 대여 포켓몬·시험관 팀·교체 실습은 스토리 배틀 스텝(src/main.ts storyBattle)이 맡는다.
import type { RosterEntry } from '../assets/roster';
import { DATA } from '../game/data';

/** 공격 타입 하나 → 방어 타입들의 상성 배율 */
function typeMultiplier(attackType: string, defenderTypes: string[]): number {
  return defenderTypes.reduce((total, type) => total * (DATA.typechart[attackType]?.[type] ?? 1), 1);
}

/** attacker 가 defender 에게 갖는 타입 상성 점수 (클수록 유리) */
export function typeAdvantageScore(attacker: RosterEntry, defender: RosterEntry): number {
  return attacker.types.reduce((sum, type) => sum + typeMultiplier(type, defender.types), 0);
}
