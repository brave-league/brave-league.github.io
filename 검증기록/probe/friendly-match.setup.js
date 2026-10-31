// 친선 로스터 6마리 등록 → 랜덤 매칭 → 기존 VS 창 진입, 온라인 점수 미반영 확인.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/friendly-match.png 1280 720 검증기록/probe/friendly-match.setup.js 900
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
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const online = await import('/src/app/onlineLeague.ts');
    const { createFakeOnlineLeague } = online;
    const { createFakeFriendlyApi } = await import('/src/app/friendlyLeague.ts');
    window.__pblOnlineFake = createFakeOnlineLeague();
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
    const career = createStarterCareer('하나', byKey.get('0004'));
    const pool = window.__pbl.roster.filter((entry) => entry.available && entry.key === entry.no && byKey.has(entry.key));
    const mine = pool.slice(0, 6).map((entry) => createWildOwned(entry, 50));
    career.owned = mine;
    career.party = mine.map((mon) => mon.id);
    career.boxes = [];
    career.flags = { ...career.flags, tutorialDone: true, exploredOnce: true };
    career.story = { active: null, done: {} };
    career.player = { ...career.player, season: 1, day: 3, period: '낮', money: 50000, rank: '브레이브' };
    career.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const foe = pool.slice(10, 16).map((entry) => createWildOwned(entry, 50));
    window.__pblFriendlyFake = createFakeFriendlyApi(
      [{ name: '상대', avatarKey: '0025', avatarEmotion: 'Normal', team: online.rosterSnapshot(foe) }],
      { name: '나', avatarKey: '0025', avatarEmotion: 'Normal' },
    );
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
    screen.querySelector('.ol-tab[data-tab="friendly"]')?.click();
    await until(() => document.querySelector('.ol-friendly'), 8000);
    [...screen.querySelectorAll('button')].find((button) => button.textContent === '친선 로스터 등록')?.click();
    await until(() => document.querySelector('.ol-owned'), 5000);
    const owned = [...screen.querySelectorAll('.ol-owned')].slice(0, 6);
    for (const button of owned) {
      button.click();
      await wait(80);
    }
    const save = [...screen.querySelectorAll('button')].find((button) => button.textContent === '등록');
    checks.saveEnabled = save?.disabled === false;
    save?.click();
    await until(() => [...screen.querySelectorAll('strong')].some((node) => node.textContent?.includes('친선 로스터 6마리')), 8000);
    const match = [...screen.querySelectorAll('button')].find((button) => button.textContent === '랜덤 매칭');
    checks.matchButton = Boolean(match) && match.disabled === false;
    match?.click();
    const vs = await until(() => document.querySelector('.friendly-screen'), 10000);
    checks.vsOpened = Boolean(vs);
    checks.title = vs?.textContent?.includes('친선전') === true;
    checks.noOnlineScore = !vs?.textContent?.includes('점');
    checks.localSeries = Boolean((await store.load(0))?.flags?.friendlySeries);
    info.vsText = vs?.textContent?.slice(0, 180) ?? '';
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
