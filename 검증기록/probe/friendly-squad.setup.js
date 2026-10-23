// 친선전 스쿼드 6마리 선택 화면 (저장된 스쿼드 없음 → 스쿼드 모드).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendly-squad.png 1280 720 검증기록/probe/friendly-squad.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 12000) => {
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
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));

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
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await until(() => farmEl.querySelector('.home-bubbles'));
  await wait(300);

  const match = await until(() => document.querySelector('.home-match:not([hidden])'));
  checks.hasMatchButton = Boolean(match);
  match?.click();
  const screen = await until(() => document.querySelector('.friendly-screen'));
  checks.screenOpened = Boolean(screen);
  if (!screen) return done();
  await until(() => document.querySelector('.friendly-motion.is-ready'), 4000);
  await wait(300);

  const modal = screen.querySelector('.friendly-squad');
  checks.squadMode = Boolean(modal) && !screen.querySelector('.friendly-board');
  checks.squadCards = screen.querySelectorAll('.friendly-squad-card').length === 6;
  const confirm = () => screen.querySelector('.friendly-squad-foot .friendly-start');
  checks.confirmDisabledFirst = Boolean(confirm()?.disabled);
  // 6마리를 다 채우지 않아도 3마리부터 확정 가능 (2026-10-22)
  for (let index = 0; index < 3; index += 1) {
    screen.querySelectorAll('.friendly-squad-card')[index]?.click();
    await wait(60);
  }
  checks.squadPicked = screen.querySelectorAll('.friendly-squad-card.is-picked').length === 3;
  checks.squadOrders = [...screen.querySelectorAll('.friendly-squad-card.is-picked .friendly-order')]
    .map((node) => node.textContent)
    .join('') === '123';
  checks.confirmAtThree = !confirm()?.disabled;
  checks.confirmEnabled = !confirm()?.disabled;
  checks.count = screen.querySelector('.friendly-squad-count')?.textContent === '3 / 6';
  result.squad = {
    cards: screen.querySelectorAll('.friendly-squad-card').length,
    picked: screen.querySelectorAll('.friendly-squad-card.is-picked').length,
    confirm: confirm()?.textContent,
  };
  return done();
})();
