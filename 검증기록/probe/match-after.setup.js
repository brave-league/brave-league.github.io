// 친선전을 마치고 [확인] → 저녁 농장: 경기 버튼 숨김 + 훈련·배틀·외출 탭 잠금 해제.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/match-after.png 1280 720 검증기록/probe/match-after.setup.js 900
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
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

  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const team = [
    ['0006', 20],
    ['0009', 19],
    ['0003', 20],
    ['0025', 18],
    ['0094', 19],
    ['0149', 20],
  ].map(([key, level]) => createWildOwned(byKey.get(key), level));
  career.owned = team;
  career.party = team.map((mon) => mon.id);
  career.player = { ...career.player, season: 1, day: 6, period: '낮', rank: '주니어', money: 500 };
  career.flags = { ...career.flags, 'friendlySquad:1': team.map((mon) => mon.id).join(',') };
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  const match = await until(() => farm?.querySelector('.home-match:not([hidden])'));
  checks.matchButton = Boolean(match);
  if (!match) return done();
  match.click();
  const screen = await until(() => document.querySelector('.friendly-screen'));
  checks.screenOpened = Boolean(screen);
  if (!screen) return done();
  await until(() => screen.querySelectorAll('.friendly-card').length === 6);
  for (const index of [0, 2, 4]) {
    screen.querySelectorAll('.friendly-card')[index]?.click();
    await wait(60);
  }
  screen.querySelector('.friendly-start')?.click();
  const game = await until(() => window.__pbl.game, 20000);
  checks.battleStarted = Boolean(game);
  if (!game) return done();
  game.over = true;
  game.winnerSide = 0;
  game.overTicks = 9999;
  const resultPanel = await until(() => document.querySelector('.sky-scene.is-result'), 10000);
  checks.resultOpened = Boolean(resultPanel);
  if (!resultPanel) return done();
  const confirm = [...resultPanel.querySelectorAll('button')].find((button) => button.textContent.trim() === '확인');
  confirm?.click();
  const back = await until(
    () => document.querySelector('#dev-home-screen.is-player:not([hidden])') &&
      !document.querySelector('.home-match:not([hidden])'),
    12000,
  );
  checks.backToFarm = Boolean(back);
  await wait(400);
  checks.buttonHidden = !document.querySelector('.home-match:not([hidden])');
  checks.tabsUnblocked = document.querySelectorAll('.home-menu-item.is-blocked').length === 0;
  const saved = await store.load(0);
  result.saved = { day: saved?.player.day, period: saved?.player.period, money: saved?.player.money, flag: saved?.flags['friendlyDone:1:1'] };
  checks.evening = saved?.player.period === '밤';
  checks.money = saved?.player.money === 1500;
  checks.flag = saved?.flags['friendlyDone:1:1'] === true;
  return done();
})();
