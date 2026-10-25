// 알 부화장 UI (2026-10-24): 가방 알, 둥지 1칸 기본, 알 넣기, 둥지/온도 업그레이드.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/hatchery-ui.png 1280 720 검증기록/probe/hatchery-ui.setup.js 350
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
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
  const { createStarterCareer } = await import('/src/app/career.ts');
  const { eggIvRates, eggPool, hatcheryDays, hatcherySlotCount } = await import('/src/app/hatchery.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 3, period: '낮', money: 100000 };
  career.inventory = { egg: 3 };
  career.inventoryOrder = ['egg'];
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  const open = async (label = '목장') => {
    const menu = farm.querySelector('.home-menu');
    menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
    await wait(50);
    menu
      .querySelector(`.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="${label}"]`)
      .click();
    await until(() => document.querySelector('.hatchery-panel'));
    await wait(250);
  };
  await open();

  checks.ranchDefault = document.querySelector('.hatchery-title')?.textContent === '목장';
  checks.noRanchTabs = !document.querySelector('.hatchery-tabs');
  checks.ranchCards = document.querySelectorAll('.hatchery-ranch-card').length === 3;
  document.querySelector('[data-action="hatchery-close"]')?.click();
  await wait(250);
  await open('알 부화장');
  checks.hatcheryTitle = document.querySelector('.hatchery-title')?.textContent === '알 부화장';
  checks.noHatcheryTabs = !document.querySelector('.hatchery-tabs');
  checks.title = document.querySelector('.hatchery-title')?.textContent === '알 부화장';
  checks.threeSlots = document.querySelectorAll('.hatchery-slot').length === 3;
  checks.oneUnlocked = document.querySelectorAll('.hatchery-slot:not(.is-locked)').length === 1;
  checks.twoLocked = document.querySelectorAll('.hatchery-slot.is-locked').length === 2;
  checks.eggCount = document.querySelector('.hatchery-sub')?.textContent?.includes('보유 알 3개') === true;
  checks.hatchDays = hatcheryDays(window.__pbl.career) === 3;
  const pool = eggPool(byKey);
  checks.eggPool =
    pool.some((entry) => entry.key === '0001') &&
    !['0150', '0151', '0789', '0800'].some((key) => pool.some((entry) => entry.key === key));
  const firstImage = document.querySelector('.hatchery-slot[data-slot="0"] img');
  if (firstImage) await until(() => firstImage.complete && firstImage.naturalWidth > 0, 5000);
  checks.emptyArt = Boolean(firstImage) && firstImage.naturalWidth === 1024 && firstImage.naturalHeight === 1536;

  document.querySelector('.hatchery-slot[data-slot="0"] [data-action="hatchery-set-egg"]')?.click();
  await wait(300);
  checks.eggUsed = (window.__pbl.career.inventory?.egg ?? 0) === 2;
  checks.oneEggSet = window.__pbl.career.hatchery?.eggs?.length === 1;
  checks.remaining = document.querySelector('.hatchery-slot[data-slot="0"] .hatchery-slot-days')?.textContent === '부화까지 3일';
  checks.savedEgg = (await store.load(0))?.hatchery?.eggs?.length === 1;

  document.querySelector('[data-action="hatchery-upgrade-open"]')?.click();
  await wait(120);
  checks.upgradeScreen = document.querySelector('.hatchery-title')?.textContent === '알 부화장 업그레이드';
  checks.upgradeCategories = [...document.querySelectorAll('.upgrade-cat')].map((el) => el.querySelector('strong')?.textContent).join() ===
    '온도 조절,둥지 추가,부화환경 조성';
  checks.temperaturePrices = ['10,000G', '20,000G'].every(
    (price, index) => document.querySelector(`.upgrade-level[data-level="${index + 1}"] em`)?.textContent === price,
  );
  document.querySelector('[data-upgrade-cat="environment"]')?.click();
  await wait(80);
  checks.environmentEffects = ['3V 70 · 4V 15 · 5V 10 · 6V 5', '고품질 +5% (65/18/12/5)', '고품질 +10% (60/20/13/7)', '고품질 +15% (55/23/15/7)'].every(
    (effect, index) => document.querySelector(`.upgrade-level[data-level="${index}"] span`)?.textContent === effect,
  );
  const maxRates = eggIvRates({
    ...window.__pbl.career,
    hatcheryUpgrades: { ...window.__pbl.career.hatcheryUpgrades, environment: 3 },
  });
  checks.environmentRates = maxRates.every((rate, index) => Math.abs(rate - [0.55, 0.23, 0.15, 0.07][index]) < 1e-9);

  document.querySelector('[data-upgrade-cat="nest"]')?.click();
  await wait(80);
  document.querySelector('[data-action="upgrade-buy"]')?.click();
  await wait(300);
  checks.nestBought = hatcherySlotCount(window.__pbl.career) === 2;
  document.querySelector('[data-upgrade-cat="temperature"]')?.click();
  await wait(80);
  document.querySelector('[data-action="upgrade-buy"]')?.click();
  await wait(300);
  checks.temperatureBought = hatcheryDays(window.__pbl.career) === 2;
  document.querySelector('[data-action="hatchery-back"]')?.click();
  await wait(180);
  checks.twoUnlocked = document.querySelectorAll('.hatchery-slot:not(.is-locked)').length === 2;
  checks.headerDays = document.querySelector('.hatchery-sub')?.textContent?.includes('부화 2일') === true;
  checks.eggDaysAfterUpgrade = document.querySelector('.hatchery-slot[data-slot="0"] .hatchery-slot-days')?.textContent === '부화까지 2일';
  result.slots = hatcherySlotCount(window.__pbl.career);
  result.days = hatcheryDays(window.__pbl.career);
  result.money = window.__pbl.career.player.money;
  return done();
})();
