// 탐험 업그레이드 3종 + 훈련 시설 확장 가격 (2026-10-24).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/exploration-upgrade.png 1280 720 검증기록/probe/exploration-upgrade.setup.js 350
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 20; t++) {
      const value = await fn();
      if (value) return value;
      await wait(20);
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
  const {
    explorationEarlyReturnChance,
    explorationFatigueCost,
    explorationLevel,
  } = await import('/src/app/explorationUpgrades.ts');
  const { explorationEggChance, explorationRates } = await import('/src/app/exploration.ts');
  const { TRAINING_UPGRADE_DEFS } = await import('/src/app/trainingUpgrades.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const hero = createStarterOwned(byKey.get('0001'));
  const friend = createStarterOwned(byKey.get('0004'));
  friend.fatigue = 5;
  career.owned.push(hero, friend);
  career.party.push(hero.id, friend.id);
  career.player = { ...career.player, day: 3, period: '밤', money: 300000 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  const openExploration = async () => {
    const menu = farm.querySelector('.home-menu');
    menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
    await wait(50);
    menu
      .querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="탐험"]')
      .click();
    await until(() => document.querySelector('.explore-panel'));
    await wait(120);
  };
  await openExploration();
  document.querySelector('[data-action="explore-upgrade-open"]')?.click();
  await wait(150);

  checks.upgradeScreen = document.querySelector('.explore-title')?.textContent === '탐험 업그레이드';
  checks.categories = [...document.querySelectorAll('.upgrade-cat')].map((el) => el.querySelector('strong')?.textContent).join() ===
    '탐사 장치 강화,빠른 발걸음,수분 보충,냄새 탐지';
  const desc = document.querySelector('.upgrade-desc');
  checks.description = desc?.textContent === '좋은 아이템을 가져 올 확률을 늘립니다.';
  checks.descriptionUnderline = getComputedStyle(desc).textDecorationLine.includes('underline');
  checks.devicePrices = ['10,000G', '20,000G', '30,000G'].every(
    (price, index) => document.querySelector(`.upgrade-level[data-level="${index + 1}"] em`)?.textContent === price,
  );

  const buy = async () => {
    document.querySelector('[data-action="upgrade-buy"]')?.click();
    await wait(220);
  };
  await buy();
  checks.deviceBought = explorationLevel(window.__pbl.career, 'device') === 1;
  checks.deviceMoney = window.__pbl.career.player.money === 290000;
  checks.deviceSaved = (await store.load(0))?.explorationUpgrades?.device === 1;

  document.querySelector('[data-upgrade-cat="quick"]')?.click();
  await wait(80);
  checks.quickPrices = ['5,000G', '10,000G', '15,000G'].every(
    (price, index) => document.querySelector(`.upgrade-level[data-level="${index + 1}"] em`)?.textContent === price,
  );
  for (let i = 0; i < 3; i++) await buy();
  checks.quickMax = explorationLevel(window.__pbl.career, 'quick') === 3;

  document.querySelector('[data-upgrade-cat="water"]')?.click();
  await wait(80);
  checks.waterPrices = ['5,000G', '10,000G', '15,000G'].every(
    (price, index) => document.querySelector(`.upgrade-level[data-level="${index + 1}"] em`)?.textContent === price,
  );
  await buy();
  checks.waterLevel = explorationLevel(window.__pbl.career, 'water') === 1;

  document.querySelector('[data-upgrade-cat="smell"]')?.click();
  await wait(80);
  checks.smellPrices = ['5,000G', '10,000G', '15,000G'].every(
    (price, index) => document.querySelector(`.upgrade-level[data-level="${index + 1}"] em`)?.textContent === price,
  );
  checks.smellDescription = document.querySelector('.upgrade-desc')?.textContent ===
    '포켓몬 알을 가져올 확률을 높입니다.';
  await buy();
  checks.smellLevel = explorationLevel(window.__pbl.career, 'smell') === 1;
  result.levels = {
    device: explorationLevel(window.__pbl.career, 'device'),
    quick: explorationLevel(window.__pbl.career, 'quick'),
    water: explorationLevel(window.__pbl.career, 'water'),
    smell: explorationLevel(window.__pbl.career, 'smell'),
  };
  result.money = window.__pbl.career.player.money;
  result.currentCategory = document.querySelector('.upgrade-cat.is-active strong')?.textContent ?? '';

  const ratesAfter = explorationRates(window.__pbl.career, 'simple');
  checks.ratesAfter =
    Math.abs(ratesAfter.normal - 0.8) < 1e-9 &&
    Math.abs(ratesAfter.rare - 0.16) < 1e-9 &&
    Math.abs(ratesAfter.unique - 0.04) < 1e-9;
  const maxRates = explorationRates(
    {
      ...window.__pbl.career,
      explorationUpgrades: { ...window.__pbl.career.explorationUpgrades, device: 3 },
    },
    'hard',
  );
  checks.ratesMax =
    Math.abs(maxRates.normal - 0.41) < 1e-9 &&
    Math.abs(maxRates.rare - 0.44) < 1e-9 &&
    Math.abs(maxRates.unique - 0.15) < 1e-9;
  checks.fatigueAfter = explorationFatigueCost(window.__pbl.career) === 15;
  checks.eggChance = Math.abs(explorationEggChance(window.__pbl.career, 'simple') - 0.08) < 1e-9;
  checks.earlyChance = Math.abs(explorationEarlyReturnChance(window.__pbl.career) - 0.3) < 1e-9;
  const trainingSpace = TRAINING_UPGRADE_DEFS.find((def) => def.id === 'space')?.levels;
  checks.trainingPrices = trainingSpace?.[1]?.price === 10000 && trainingSpace?.[2]?.price === 20000;

  document.querySelector('[data-action="explore-upgrade-back"]')?.click();
  await wait(150);
  const help = document.querySelector('.explore-card[data-explore="simple"] .explore-help');
  checks.rateTooltip = help?.dataset.tip === '일반 80% · 레어 16% · 유니크 4% · 알 8%';
  checks.cardFatigue = document.querySelector('.explore-card[data-explore="simple"] .explore-card-meta')?.textContent === '피로도 +15';

  result.earlyChanceAtSend = explorationEarlyReturnChance(window.__pbl.career);
  const originalRandom = Math.random;
  Math.random = () => 0;
  result.randomAfterOverride = Math.random();
  document.querySelector('.explore-card[data-explore="hard"]')?.click();
  await wait(150);
  document.querySelector(`.explore-member[data-mon="${hero.id}"]`)?.click();
  await until(() => !document.querySelector('.explore-panel'), 4000);
  await wait(1400);
  checks.noReturnOnSend = !document.querySelector('.explore-return-overlay');
  checks.stillExploring = Boolean(window.__pbl.career.exploration);
  result.explorationAfterSend = window.__pbl.career.exploration ?? null;

  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(50);
  menu
    .querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬센터"]')
    .click();
  await until(() => document.querySelector('.center-panel'));
  await wait(150);
  document.querySelector('.art-choice-card')?.click();
  await wait(100);
  document.querySelector(`.center-row[data-mon="${friend.id}"]`)?.click();
  await wait(120);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  await wait(3250);
  document.querySelector('[data-action="center-heal-done"]')?.click();
  await wait(1200);
  const earlyPopup = await until(() => document.querySelector('.explore-return-overlay'), 20000);
  Math.random = originalRandom;
  checks.earlyReturnOnDayChange = Boolean(earlyPopup);
  checks.eggPopup = Boolean(earlyPopup?.querySelector('.explore-return-egg'));
  checks.eggInventory = (window.__pbl.career.inventory?.egg ?? 0) === 1;
  checks.earlyKicker = earlyPopup?.querySelector('.explore-return-kicker')?.textContent === '조기 귀환';
  checks.earlyTitle = /일찍 돌아왔다!$/.test(earlyPopup?.querySelector('.explore-return-title')?.textContent ?? '');
  checks.earlyLead = earlyPopup?.querySelector('.explore-return-lead')?.textContent === '빠른 발걸음으로 어려운 탐험에서';
  result.dayAfter = window.__pbl.career.player.day;
  checks.cleared = !window.__pbl.career.exploration;
  checks.returned = window.__pbl.career.owned.find((mon) => mon.id === hero.id)?.exploring === false;
  checks.returnFatigue = window.__pbl.career.owned.find((mon) => mon.id === hero.id)?.fatigue === 15;
  earlyPopup?.querySelector('[data-action="explore-return-done"]')?.click();
  await wait(150);

  await openExploration();
  document.querySelector('[data-action="explore-upgrade-open"]')?.click();
  await wait(200);
  checks.reopened = document.querySelector('.explore-title')?.textContent === '탐험 업그레이드';
  return done();
})();
