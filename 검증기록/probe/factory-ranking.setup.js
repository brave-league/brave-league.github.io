(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {}; const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { createFakeFactoryApi } = await import('/src/app/factoryApi.ts');
    window.__pblFactoryFake = createFakeFactoryApi([
      { name: '하나', best: 17, bestAt: '2026-10-30T01:00:00.000Z', team: ['0006','0130','0003'] },
      { name: '지우', best: 17, bestAt: '2026-10-30T02:00:00.000Z', team: ['0025','0094','0149'] },
      { name: '민준', best: 12, bestAt: '2026-10-30T03:00:00.000Z', team: ['0065','0068','0143'] },
    ], '나');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam','tutorial-village','tutorial-training','tutorial-explore','story-5','story-6','story-7','story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 50000 };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    farmEl.querySelector('[data-home-hud-factory]')?.click();
    const screen = await until(() => document.querySelector('.factory-screen'), 8000);
    [...screen.querySelectorAll('.factory-tab')].find((b) => b.textContent === '랭킹')?.click();
    await until(() => document.querySelector('.factory-rank-row'), 8000);
    const rows = [...document.querySelectorAll('.factory-rank-row')];
    checks.rows = rows.length >= 3;
    checks.teamIcons = rows.every((row) => row.querySelectorAll('.factory-rank-team img').length === 3);
    checks.denseRank = rows.slice(0,3).map((row) => row.querySelector('b')?.textContent).join() === '1,1,2';
    info.rowCount = rows.length;
    info.first = rows[0]?.textContent;
  } catch (e) { info.error = String(e?.stack ?? e); }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
