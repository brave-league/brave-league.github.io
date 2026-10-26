// 카지노 투기장에 나올 수 있는 모든 종의 배틀 스프라이트(일반·이로치·암컷)가 받아지는지 (2026-10-26, '이미지 로드 실패' 추적)
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 400 && !window.__pbl; i++) await wait(50);
  const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
  const { wildEligible, expProfileOf } = await import('/src/game/exp.ts');
  const roster = window.__pbl.roster;
  const pool = roster.filter((e) => e.available && e.key === e.no && wildEligible(e, 50) && expProfileOf(e).final !== false);
  const bad = [];
  const combos = [];
  for (const e of pool) for (const shiny of [false, true]) for (const female of [false, true]) combos.push([e, shiny, female]);
  for (let i = 0; i < combos.length; i += 24) {
    await Promise.all(combos.slice(i, i + 24).map(([e, shiny, female]) =>
      loadSpriteSet(e, shiny, female).catch((err) => bad.push(`${e.key} ${e.ko} shiny=${shiny} female=${female}: ${err.message}`))));
  }
  return { pool: pool.length, combos: combos.length, bad: bad.slice(0, 60), badCount: bad.length, failed: bad.length ? ['bad'] : [] };
})();
