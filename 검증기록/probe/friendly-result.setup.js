// 친선전 3판 2선 검증: 1차전 승리 → 팀 선택 화면(1승 0패) → 2차전 승리 → 결과·1,000G·완료.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendly-result.png 1280 720 검증기록/probe/friendly-result.setup.js 600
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
  ].map(([key, level]) => {
    const mon = createWildOwned(byKey.get(key), level);
    mon.item = 'leftovers';
    return mon;
  });
  career.owned = team;
  career.party = team.map((mon) => mon.id);
  career.player = { ...career.player, season: 1, day: 6, period: '낮', rank: '주니어', money: 500 };
  career.flags = { ...career.flags, 'friendlySquad:1': team.map((mon) => mon.id).join(',') };
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  const match = await until(() => document.querySelector('.home-match:not([hidden])'));
  checks.hasMatchButton = Boolean(match);
  match?.click();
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

  const back = await until(() => document.querySelector('.friendly-screen .friendly-series-score'), 10000);
  checks.seriesBack = Boolean(back);
  result.mid = back?.textContent;
  checks.midScore = back?.textContent === '1승 0패';
  checks.midCell = document.querySelector('.friendly-series-cell.is-win')?.textContent === '승';
  if (!back) return done();
  const screen2 = document.querySelector('.friendly-screen');
  for (const index of [1, 3, 5]) {
    screen2.querySelectorAll('.friendly-card')[index]?.click();
    await wait(60);
  }
  screen2.querySelector('.friendly-start')?.click();
  const game2 = await until(() => window.__pbl.game, 20000);
  checks.battle2 = Boolean(game2);
  if (!game2) return done();
  game2.over = true;
  game2.winnerSide = 0;
  game2.overTicks = 9999;
  const panel = await until(() => document.querySelector('.sky-scene.is-result'), 10000);
  checks.resultOpened = Boolean(panel);
  if (!panel) return done();
  const text = panel.textContent ?? '';
  result.text = text.slice(0, 180);
  checks.kicker = text.includes('친선전 결과');
  checks.win = text.includes('승리!');
  checks.gold = text.includes('승리 보상 1,000 G');
  checks.reward = panel.querySelector('.sky-scene-lead')?.dataset.reward === '1000';
  checks.sub = text.includes('친선전:');

  const saved = await store.load(0);
  result.saved = { money: saved?.player.money, flag: saved?.flags['friendlyDone:1:1'], day: saved?.player.day, period: saved?.player.period };
  checks.money = saved?.player.money === 1500;
  checks.flag = saved?.flags['friendlyDone:1:1'] === true;
  result.series = saved?.flags['friendlySeries:1:1'];
  checks.series = JSON.parse(saved?.flags['friendlySeries:1:1'] ?? '{}').results?.join('') === 'WW';
  checks.turn = saved?.player.day === 6 && saved?.player.period === '밤';
  return done();
})();
