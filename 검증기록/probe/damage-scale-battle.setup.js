// 피해 배율 실제 배틀 시간 (2026-10-20): 화면 없이 Game.step()(60틱/초)만 돌려 AI 대 AI 한 판이 끝나는 시간을 잰다.
//  배율 0.19(예전)와 0.5(지금)를 번갈아 넣고, 대면마다 6판씩 평균 (100초 제한 = 6000틱).
//  - Lv.5 파이리 vs Lv.5 이상해씨 (첫 파트너 기술 그대로)
//  - Lv.5 꼬부기 vs Lv.5 피카츄
//  - Lv.50 피카츄 미러
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/damage-scale-battle.png 1280 760 검증기록/probe/damage-scale-battle.setup.js 100
(async () => {
  const checks = {};
  const result = {};
  const { STATS } = await import('/src/game/stats.ts');
  const { Game } = await import('/src/game/game.ts');
  const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
  const { createStarterOwned, createWildOwned, buildOfOwned } = await import('/src/app/career.ts');
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await new Promise((r) => setTimeout(r, 50));
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const fighter = async (key, level) => {
    const entry = byKey.get(key);
    const mon = level === 5 ? createStarterOwned(entry) : createWildOwned(entry, level);
    return { entry, sprites: await loadSpriteSet(entry), shiny: false, gender: mon.gender, build: buildOfOwned(entry, mon), mega: null };
  };
  const duel = async (a, b, level) => {
    const game = new Game([await fighter(a, level), await fighter(b, level)], () => {});
    let ticks = 0;
    while (!game.over && ticks < 6000) {
      game.step();
      ticks++;
    }
    return ticks / 60;
  };
  const original = STATS.damageScale;
  const matchups = [
    ['0004', '0001', 5],
    ['0007', '0025', 5],
    ['0025', '0025', 50],
  ];
  result.seconds = {};
  try {
    for (const scale of [0.19, 0.5]) {
      STATS.damageScale = scale;
      for (const [a, b, level] of matchups) {
        const times = [];
        for (let i = 0; i < 6; i++) times.push(await duel(a, b, level));
        times.sort((x, y) => x - y);
        const median = (times[2] + times[3]) / 2;
        result.seconds[`${scale} ${a}v${b} Lv${level}`] = { median: Math.round(median * 10) / 10, all: times.map((t) => Math.round(t * 10) / 10) };
      }
    }
  } finally {
    STATS.damageScale = original;
  }
  const m = (scale, a, b, level) => result.seconds[`${scale} ${a}v${b} Lv${level}`].median;
  checks.earlyMuchShorter = m(0.5, '0004', '0001', 5) < m(0.19, '0004', '0001', 5) * 0.7;
  checks.earlyUnder40s = m(0.5, '0004', '0001', 5) < 40 && m(0.5, '0007', '0025', 5) < 40;
  result.checks = checks;
  result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  return result;
})();
