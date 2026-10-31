// 친선전 탭이 온라인 리그 화면에 열리고, 온라인 점수와 섞이지 않는지 확인.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/friendly-tab.png 1280 720 검증기록/probe/friendly-tab.setup.js 800
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { createFakeOnlineLeague } = await import('/src/app/onlineLeague.ts');
    const { createFakeFriendlyApi } = await import('/src/app/friendlyLeague.ts');
    window.__pblOnlineFake = createFakeOnlineLeague();
    window.__pblFriendlyFake = createFakeFriendlyApi([], { name: '나', avatarKey: '0025', avatarEmotion: 'Normal' });
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
    const career = createStarterCareer('하나', byKey.get('0004'));
    career.flags = { ...career.flags, tutorialDone: true, exploredOnce: true };
    career.story = { active: null, done: {} };
    career.player = { ...career.player, season: 1, day: 3, period: '낮', money: 50000, rank: '브레이브' };
    career.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(career);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 6; i++) {
      document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
      await wait(150);
    }
    farmEl.querySelector('[data-home-hud-online]')?.click();
    const screen = await until(() => document.querySelector('.ol-screen'), 10000);
    checks.opened = Boolean(screen);
    if (!screen) throw new Error('online screen did not open');
    const tabs = [...screen.querySelectorAll('.ol-tab')].map((tab) => tab.textContent);
    info.tabs = tabs;
    checks.hasFriendlyTab = tabs.includes('친선전');
    screen.querySelector('.ol-tab[data-tab="friendly"]')?.click();
    await until(() => document.querySelector('.ol-friendly'), 8000);
    checks.friendlyBody = Boolean(screen.querySelector('.ol-friendly'));
    checks.noRatingInFriendlySide = !screen.querySelector('.ol-me-rating');
    checks.noOnlineRankingInFriendly = !screen.querySelector('.ol-ranking');
    info.side = screen.querySelector('.ol-side')?.textContent ?? '';
    info.body = screen.querySelector('.ol-friendly')?.textContent ?? '';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return {
    checks,
    info,
    failed: Object.entries(checks)
      .filter(([, value]) => !value)
      .map(([key]) => key),
  };
})();


