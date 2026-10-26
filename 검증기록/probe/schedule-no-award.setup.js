// 일정표: 여름·겨울 마지막의 'ㅇㅇ리그 시상'을 적지 않는다 (2026-10-26). 7라운드 + 결승만.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/schedule-no-award.png 1280 720 검증기록/probe/schedule-no-award.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { seasonEvents } = await import('/src/app/schedule.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.player = { ...c.player, season: 2, rank: '슈퍼' };
    const events = seasonEvents(c);
    info.events = events.map((e) => `${e.day} ${e.label}`);
    checks.noAward = !events.some((e) => e.kind === 'award' || /시상/.test(e.label));
    checks.roundsAndFinal = events.length === 8 && events[7].label === '슈퍼리그 결승';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
