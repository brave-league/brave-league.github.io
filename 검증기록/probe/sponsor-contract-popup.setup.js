// 기존(스폰서 이전) 정규시즌 세이브가 실제 불러오기에서 후보 목록을 보여 주는지 확인
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    let c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, starterChosen: true, 'leagueAutoLossFix:v1': true };
    delete c.flags['season14:v1'];
    c.player = { ...c.player, season: 2, day: 5, period: '낮', money: 5000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: `${c.player.season}:3`, lastSeenKey: `${c.player.season}:3`, champion: '레드' };
    delete c.sponsor;
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const screen = await until(async () => {
      document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
      return document.querySelector('.sponsor-overlay');
    }, 20000);
    checks.forcedOpen = Boolean(screen);
    info.notice = screen?.querySelector('.sponsor-notice')?.textContent ?? '';
    checks.notice = /업데이트/.test(info.notice);
    checks.cards = screen?.querySelectorAll('.sponsor-card').length ?? 0;
    checks.activeTab = screen?.querySelector('.sponsor-tab.is-active')?.dataset.tab;
    info.saved = (await store.load(0))?.sponsor;
    if (screen) {
      screen.querySelector('[data-action="sponsor-close"]')?.click();
      await wait(300);
      farmEl.querySelector('[data-home-hud-sponsor]')?.click();
      const again = await until(() => document.querySelector('.sponsor-overlay'), 5000);
      checks.reopenCards = again?.querySelectorAll('.sponsor-card').length ?? 0;
      checks.reopenTab = again?.querySelector('.sponsor-tab.is-active')?.dataset.tab;
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => v !== true && typeof v === 'boolean' && !v).map(([k]) => k) };
})();
