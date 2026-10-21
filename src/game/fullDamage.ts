// 피해 배율(STATS.damageScale)을 받지 않고 원작 그대로의 피해를 주는 기술 (hit.ts 의 hitInfo, moveText.ts 의 설명).
// 대가로 최대 HP 의 일정 비율(철제광선·클로로블라스트·깜짝헤드 50%, 발버둥 1/4)을 원작 그대로 잃는데,
// 피해만 0.5배(STATS.damageScale)로 줄면 준 피해 대비 대가가 약 2배 무거워진다. (준 피해 비례인 일반 반동은 배율을 이미 따라가서 그대로 둔다)

const FULL_DAMAGE_MOVES: ReadonlySet<string> = new Set(['steelbeam', 'chloroblast', 'mindblown', 'struggle']);

/** 이 기술이 원작 그대로의 피해를 주는지 */
export function dealsFullDamage(moveId: string): boolean {
  return FULL_DAMAGE_MOVES.has(moveId);
}
