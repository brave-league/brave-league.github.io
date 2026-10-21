// 피해 배율 검증 (2026-10-20, STATS.damageScale 0.19 → 0.5, 사용자 결정: 초반 Lv.5 기본기 대면 약 8~10타)
//  - Lv.5 파이리 할퀴기(위력 40, 자속 없음, 보통 상성) → Lv.5 이상해씨: 평균 피해·쓰러뜨리는 타수 (2000판)
//  - Lv.50 피카츄 10만볼트(위력 90, 자속 1.5, 전기→전기 0.5) 미러: 타수 (기록용)
//  성격은 노력(보정 없음), 개체값 31, 노력치 0.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/damage-scale.png 1280 760 검증기록/probe/damage-scale.setup.js 100
(async () => {
  const checks = {};
  const result = {};
  const { STATS } = await import('/src/game/stats.ts');
  const { calcDamage } = await import('/src/game/build.ts');
  const { createStarterOwned, ownedStats } = await import('/src/app/career.ts');
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await new Promise((r) => setTimeout(r, 50));
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const statsOf = (key, level) => {
    const entry = byKey.get(key);
    const mon = { ...createStarterOwned(entry), level, nature: 'hardy' };
    return ownedStats(entry, mon);
  };
  /** 쓰러뜨릴 때까지 때린 횟수의 평균 */
  const hitsToKo = (level, power, atk, def, hp, modifier, runs = 2000) => {
    let total = 0;
    let dmgSum = 0;
    let dmgN = 0;
    for (let i = 0; i < runs; i++) {
      let left = hp;
      let hits = 0;
      while (left > 0) {
        const d = calcDamage(level, power, atk, def, modifier);
        dmgSum += d;
        dmgN++;
        left -= d;
        hits++;
      }
      total += hits;
    }
    return { hits: Math.round((total / runs) * 100) / 100, avgDamage: Math.round((dmgSum / dmgN) * 100) / 100 };
  };
  result.damageScale = STATS.damageScale;
  checks.scaleIs05 = STATS.damageScale === 0.5;

  const char5 = statsOf('0004', 5);
  const bulba5 = statsOf('0001', 5);
  result.lv5 = { charAtk: char5.atk, bulbaDef: bulba5.def, bulbaHp: bulba5.hp, ...hitsToKo(5, 40, char5.atk, bulba5.def, bulba5.hp, 1) };
  checks.lv5Hits8to10 = result.lv5.hits >= 8 && result.lv5.hits <= 10;

  const pika50 = statsOf('0025', 50);
  result.lv50 = { spa: pika50.spa, spd: pika50.spd, hp: pika50.hp, ...hitsToKo(50, 90, pika50.spa, pika50.spd, pika50.hp, 1.5 * 0.5) };
  checks.lv50Faster = result.lv50.hits >= 5 && result.lv50.hits <= 10;

  result.checks = checks;
  result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  return result;
})();
