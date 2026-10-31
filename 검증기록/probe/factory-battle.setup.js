// 배틀팩토리에서 VS 출전을 누른 뒤 홈 UI가 아니라 배틀 화면이 보이는지 확인.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/factory-battle.png 1280 720 검증기록/probe/factory-battle.setup.js 800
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
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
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
    const screen = await until(() => document.querySelector('.factory-screen'), 8000);
    [...screen.querySelectorAll('button')].find((b) => b.textContent === '새 도전')?.click();
    await until(() => document.querySelector('.factory-draft'), 8000);
    for (let i = 0; i < 3; i++) {
      screen.querySelectorAll('.factory-draft-chip')[i].click();
      await wait(150);
    }
    [...screen.querySelectorAll('.factory-draft-side button')].find((b) => b.textContent === '출전')?.click();
    const vs = await until(() => document.querySelector('.friendly-screen'), 12000);
    const myCards = [...vs.querySelectorAll('.friendly-card')];
    for (const card of myCards.slice(0, 3)) {
      card.click();
      await wait(120);
    }
    const start = vs.querySelector('.friendly-start');
    info.start = start?.textContent;
    start?.click();
    await wait(1800);
    const home = document.querySelector('#dev-home-screen');
    const stage = document.querySelector('#stage');
    info.homeHidden = home?.hidden ?? null;
    info.stageHidden = stage?.hidden ?? null;
    info.factoryHidden = screen?.hidden ?? null;
    info.friendlyGone = !document.querySelector('.friendly-screen');
    checks.homeHidden = home?.hidden === true;
    checks.stageShown = stage?.hidden !== true;
    checks.friendlyGone = !document.querySelector('.friendly-screen');
    checks.factoryHidden = screen?.hidden === true;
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
