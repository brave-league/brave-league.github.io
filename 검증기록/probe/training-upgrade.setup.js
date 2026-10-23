// 훈련장 업그레이드(B안) + 시설 확장 2마리 훈련 검증 (2026-10-23).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/training-upgrade.png 1280 760 검증기록/probe/training-upgrade.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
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

  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const { trainingCapacity } = await import('/src/app/trainingUpgrades.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('업그레이드검증', byKey.get('0001'));
  for (const key of ['0004', '0007']) career.owned.push(createStarterOwned(byKey.get(key)));
  career.party = career.owned.map((mon) => mon.id);
  career.player = { ...career.player, day: 3, season: 1, period: '낮', money: 30000 };
  career.weather = { season: 1, week: 1, id: 'fog', name: '안개', typesUp: ['Ghost', 'Dark'], typesDown: ['Fighting', 'Normal'], image: null };
  career.training = { gear: 0, safety: 0, space: 0 };
  checks.capacityStart = trainingCapacity(career) === 1;

  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  await wait(500);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-button').click();
  await wait(50);
  menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="트레이닝"]')?.click();
  const scene = await until(() => document.querySelector('.sky-scene.is-training'));
  checks.opened = Boolean(scene);
  if (!scene) return done();
  const screen = window.__pbl.training;
  await wait(250);

  const open = await until(() => scene.querySelector('[data-action="open-upgrade"]'));
  checks.upgradeButton = Boolean(open);
  open?.click();
  const upgrade = await until(() => (screen.state().phase === 'upgrade' ? scene.querySelector('.training-upgrade') : null));
  checks.upgradeOpened = Boolean(upgrade);
  if (!upgrade) return done();
  await wait(200);
  const k = farm.getBoundingClientRect().width / 1280;
  const size = (node) => {
    const rect = node.getBoundingClientRect();
    return { w: rect.width / k, h: rect.height / k };
  };
  const navButtons = [...upgrade.querySelectorAll('.training-upgrade-cat')];
  result.nav = navButtons.map((button) => button.textContent.trim());
  checks.upgradeTitle = scene.querySelector('.training-upgrade-title')?.textContent === '훈련장 업그레이드';
  checks.upgradeMoney = scene.querySelector('.training-upgrade-money')?.textContent?.includes('30,000G') ?? false;
  checks.upgradeNav = navButtons.length === 3 && navButtons[0].classList.contains('is-active');
  checks.upgradeNavCentered = navButtons.every((button) => getComputedStyle(button).textAlign === 'center');
  // 2026-10-23: 3개가 413px 안에 다 들어가게 132px로 나눠 가진다 (예전 150px는 셋째 카드가 잘렸다)
  const navHeights = navButtons.map((b) => Math.round(size(b).h));
  checks.upgradeNavHeight = navHeights.every((h) => h >= 120 && h <= 132) && new Set(navHeights).size === 1;
  checks.upgradeNavLabel = navButtons.map((button) => button.querySelector('strong')?.textContent).join(',') === '기구 추가,안전 교육,시설 확장';
  checks.upgradeLevels = upgrade.querySelectorAll('.training-upgrade-level').length === 5;
  checks.upgradeCurrent = upgrade.querySelector('.training-upgrade-level.is-current b')?.textContent === 'LV.0';
  checks.upgradeBuy = upgrade.querySelector('[data-action="buy-upgrade"]')?.textContent === '5,000G 구매';

  const buy = async () => {
    scene.querySelector('[data-action="buy-upgrade"]')?.click();
    await wait(300);
  };
  await buy();
  checks.gearBought = screen.state().upgrades.gear === 1 && screen.state().money === 25000;
  checks.gearCurrent = scene.querySelector('.training-upgrade-level.is-current b')?.textContent === 'LV.1';
  checks.gearNext = scene.querySelector('.training-upgrade-next')?.textContent?.includes('LV.2');
  scene.querySelectorAll('.training-upgrade-cat')[1]?.click();
  await wait(100);
  checks.safetyDetail = scene.querySelector('.training-upgrade-cat-title')?.textContent === '안전 교육';
  await buy();
  checks.safetyBought = screen.state().upgrades.safety === 1 && screen.state().money === 20000;
  scene.querySelectorAll('.training-upgrade-cat')[2]?.click();
  await wait(100);
  checks.spaceDetail = scene.querySelector('.training-upgrade-cat-title')?.textContent === '시설 확장';
  checks.spaceLevels = scene.querySelectorAll('.training-upgrade-level').length === 3;
  await buy();
  checks.spaceBought = screen.state().upgrades.space === 1 && screen.state().money === 15000;
  checks.capacity2 = screen.state().capacity === 2;

  scene.querySelector('[data-action="close-upgrade"]')?.click();
  await wait(120);
  checks.backPick = screen.state().phase === 'pick';
  const cards = [...scene.querySelectorAll('.sky-mon-card')];
  cards[1]?.click();
  await wait(80);
  checks.multiSelected = screen.state().selectedIds.length === 2 && scene.querySelectorAll('.sky-mon-card.is-selected').length === 2;
  checks.orderBadges = [...scene.querySelectorAll('.stage-pick-order')].map((node) => node.textContent).join(',') === '1,2';
  checks.nextLabel = scene.querySelector('[data-action="choose"]')?.textContent === '다음 (2/2)';
  scene.querySelector('[data-action="choose"]')?.click();
  await until(() => screen.state().phase === 'ready' && screen.state().loaded);
  screen.rng = () => 0.1;
  screen.gaugeMs = 80;
  scene.querySelector('[data-action="start"]')?.click();
  await until(() => screen.state().phase === 'result', 5000);
  checks.resultPhase = screen.state().phase === 'result';
  checks.resultCount = screen.state().rolls.length === 2;
  checks.resultPoints = screen.state().rolls.every((entry) => entry.points === 35);
  checks.resultRows = scene.querySelectorAll('.training-result-row').length === 2;
  const add35 = async () => {
    for (let i = 0; i < 3; i++) {
      scene.querySelector('.training-step[data-step="10"]')?.click();
      await wait(25);
    }
    scene.querySelector('.training-step[data-step="5"]')?.click();
    await wait(25);
  };
  scene.querySelector('[data-action="next"]')?.click();
  await until(() => screen.state().phase === 'allocate');
  await add35();
  checks.allocFirst = screen.state().index === 0 && screen.state().plan.hp === 35;
  const firstLabel = scene.querySelector('[data-action="finish"]')?.textContent;
  scene.querySelector('[data-action="finish"]')?.click();
  await until(() => screen.state().phase === 'allocate' && screen.state().index === 1, 5000);
  checks.allocSecond = screen.state().phase === 'allocate' && screen.state().index === 1 && screen.state().plan.hp === 0;
  checks.firstNextLabel = firstLabel === '다음';
  await add35();
  scene.querySelector('[data-action="finish"]')?.click();
  await until(() => screen.state().phase === 'done', 5000);
  checks.donePhase = screen.state().phase === 'done';
  checks.doneGroups = scene.querySelectorAll('.training-done-group').length === 2;
  const saved = await store.load(0);
  result.saved = { money: saved?.player.money, training: saved?.training, evs: (saved?.owned ?? []).map((mon) => mon.evs?.hp ?? 0) };
  checks.savedMoney = saved?.player.money === 15000;
  checks.savedUpgrades = saved?.training?.gear === 1 && saved?.training?.safety === 1 && saved?.training?.space === 1;
  checks.savedEvs = (saved?.owned ?? []).slice(0, 2).every((mon) => mon.evs?.hp === 35);
  return done();
})();
