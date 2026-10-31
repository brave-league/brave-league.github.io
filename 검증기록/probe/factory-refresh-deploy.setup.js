// 배포로 빌드가 바뀐 뒤 전투 중 새로고침: 같은 상대/팀으로 VS 재개, 연승 유지 확인.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/factory-refresh-deploy.png 1280 720 검증기록/probe/factory-refresh-deploy.setup.js 600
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
    const domain = await import('/src/app/factory.ts');
    const roster = window.__pbl.roster;
    const byKey = new Map(roster.map((entry) => [entry.key, entry]));
    const career = createStarterCareer('하나', byKey.get('0004'));
    career.flags = { ...career.flags, tutorialDone: true, exploredOnce: true };
    career.story = {
      active: null,
      done: Object.fromEntries(
        ['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }]),
      ),
    };
    career.player = { ...career.player, season: 1, day: 3, period: '낮', money: 50000 };
    career.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const rentals = domain.rollFactoryRentals(roster);
    const team = rentals.slice(0, 3);
    const opponent = domain.rollFactoryOpponent(roster, team);
    career.factory = {
      best: 0,
      bestAt: null,
      history: [],
      run: {
        id: domain.factoryId('test-run'),
        startedAt: new Date().toISOString(),
        streak: 4,
        phase: 'battle',
        team,
        opponent,
        battleStartedAt: new Date().toISOString(),
        battleBuild: 'http://old-deploy/assets/index-OLD.js',
      },
    };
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
    farmEl.querySelector('[data-home-hud-factory]')?.click();
    await until(() => document.querySelector('.friendly-screen'), 10000);
    await wait(600);
    const saved = await store.load(0);
    info.run = saved?.factory?.run ?? null;
    info.history = saved?.factory?.history ?? [];
    checks.vsReopened = Boolean(document.querySelector('.friendly-screen'));
    checks.runKept = Boolean(saved?.factory?.run) && saved.factory.run.streak === 4 && saved.factory.run.phase === 'vs';
    checks.noLoss = !saved?.factory?.history?.length;
    checks.teamKept = saved?.factory?.run?.team?.length === 3 && saved?.factory?.run?.opponent?.length === 3;
    info.notice = document.querySelector('.friendly-series-notice')?.textContent ?? '';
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
