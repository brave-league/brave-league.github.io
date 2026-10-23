// CPU 리그 '단판' 시뮬레이션 소요 시간 측정 (2026-10-22).
// 같은 여름 시즌에서 기본 단판(1경기)과 비교용 3판 2선을 번갈아 돌려 콜드/웜 시간을 비교한다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/cpu-single.png 1280 720 검증기록/probe/cpu-single.setup.js 1200
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 60000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };

  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('단판측정', byKey.get('0004'));
  career.player = { ...career.player, season: 2, day: 2, period: '밤', rank: '주니어', money: 500 };
  career.league = { season: 0, week: 1, schedule: [] };
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  await until(() => farm.querySelector('.home-bubbles'));
  await wait(300);

  const run = async (day, format) => {
    const t0 = performance.now();
    const next = await window.__pbl.league.simulateDay(day, { format });
    return { ms: Math.round(performance.now() - t0), career: next };
  };

  // 1) 콜드 단판 (스프라이트·팀 첫 로드 포함)
  const singleCold = await run(4, 'single');
  result.singleColdMs = singleCold.ms;
  // 2) 웜 단판 (다음 경기일)
  const singleWarm = await run(6, 'single');
  result.singleWarmMs = singleWarm.ms;
  // 3) 웜 3판 2선 (같은 조건 비교)
  const bestOf3Warm = await run(9, 'best-of-3');
  result.bestOf3WarmMs = bestOf3Warm.ms;
  // 4) 다시 웜 단판
  const singleWarm2 = await run(11, 'single');
  result.singleWarm2Ms = singleWarm2.ms;
  // 5) 웜 3판 2선 한 번 더
  const bestOf3Warm2 = await run(13, 'best-of-3');
  result.bestOf3Warm2Ms = bestOf3Warm2.ms;

  const careerEnd = bestOf3Warm2.career;
  const fixtures = careerEnd.league.fixturesByLeague ?? {};
  const played = (id, day) => (fixtures[id] ?? []).filter((fixture) => fixture.day === day && fixture.played).length;
  result.played = {
    day3: played('junior', 4) + played('super', 4) + played('hyper', 4) + played('master', 4) + played('brave', 4),
    day5: played('junior', 6) + played('super', 6) + played('hyper', 6) + played('master', 6) + played('brave', 6),
    day8: played('junior', 9) + played('super', 9) + played('hyper', 9) + played('master', 9) + played('brave', 9),
    day10: played('junior', 11) + played('super', 11) + played('hyper', 11) + played('master', 11) + played('brave', 11),
    day12: played('junior', 13) + played('super', 13) + played('hyper', 13) + played('master', 13) + played('brave', 13),
  };
  checks.day3Played = result.played.day3 === 25;
  checks.day5Played = result.played.day5 === 25;
  checks.day8Played = result.played.day8 === 25;
  checks.day10Played = result.played.day10 === 25;
  checks.day12Played = result.played.day12 === 25;
  checks.simulated = ['4', '6', '9', '11', '13'].every((day) => (careerEnd.league.simulatedDays ?? []).includes(Number(day)));
  checks.singleFasterWarm = singleWarm.ms < bestOf3Warm.ms || singleWarm2.ms < bestOf3Warm2.ms;
  result.summary = {
    coldSinglePerMatchMs: Math.round(singleCold.ms / 25),
    warmSinglePerMatchMs: Math.round(((singleWarm.ms + singleWarm2.ms) / 2 / 25) * 10) / 10,
    warmBestOf3PerMatchMs: Math.round(((bestOf3Warm.ms + bestOf3Warm2.ms) / 2 / 25) * 10) / 10,
  };
  // 캡처용으로 순위표를 연다
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(80);
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="순위표"]')?.click();
  await until(() => document.querySelector('.standings-screen'));
  await wait(300);
  return done();
})();
