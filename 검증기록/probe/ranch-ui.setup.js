// 운영 > 목장 탭 (2026-10-24): 동물 구매, 알 부화장 탭 전환, 짝수 날 생산.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/ranch-ui.png 1280 720 검증기록/probe/ranch-ui.setup.js 350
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
  const { collectRanchProducts, tickRanchProducts } = await import('/src/app/ranch.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 10, period: '낮', money: 100000 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(250);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(60);
  const panel = menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden])');
  const entry = panel.querySelector('.home-menu-row[data-item="목장"]');
  checks.menu = Boolean(entry);
  checks.hatcheryMenu = Boolean(panel.querySelector('.home-menu-row[data-item="알 부화장"]'));
  checks.sixRows = panel.querySelectorAll('.home-menu-row').length === 6;
  entry?.click();
  await until(() => document.querySelector('.hatchery-panel'));
  await wait(250);

  checks.title = document.querySelector('.hatchery-title')?.textContent === '목장';
  checks.cards = document.querySelectorAll('.hatchery-ranch-card').length === 3;
  const cardSheet = document.querySelector('.hatchery-ranch-sheet');
  const cardFrame = cardSheet?.style.transform ?? '';
  await wait(700);
  checks.cardIdleAnimation = Boolean(cardSheet) && cardSheet.style.transform !== cardFrame;
  checks.miltankCount = document.querySelector('.hatchery-ranch-card[data-ranch="miltank"] .hatchery-ranch-count')?.textContent === '1/3';
  checks.prices = ['10,000G', '5,000G', '5,000G'].every(
    (price, index) => document.querySelectorAll('.hatchery-ranch-price')[index]?.textContent === price,
  );
  checks.purchase = (() => {
    const first = window.__pbl.career.ranch?.animals[0];
    return first?.kind === 'miltank' && first.slot === 0;
  })();
  document.querySelector('[data-ranch-buy="mareep"]')?.click();
  await wait(300);
  checks.bought = window.__pbl.career.ranch?.animals.filter((a) => a.kind === 'mareep').length === 1;
  checks.money = window.__pbl.career.player.money === 95000;
  checks.saved = (await store.load(0))?.ranch?.animals.filter((a) => a.kind === 'mareep').length === 1;

  document.querySelector('[data-action="hatchery-close"]')?.click();
  await wait(250);
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(60);
  menu
    .querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="알 부화장"]')
    ?.click();
  await until(() => document.querySelector('.hatchery-panel'));
  await wait(220);
  checks.eggsScreen = document.querySelector('.hatchery-title')?.textContent === '알 부화장';
  checks.noTabs = !document.querySelector('.hatchery-tabs');
  document.querySelector('[data-action="hatchery-close"]')?.click();
  await wait(250);

  const day1 = tickRanchProducts({ ...window.__pbl.career, player: { ...window.__pbl.career.player, day: 1 } });
  const ready = (day1.ranch?.animals ?? []).filter((a) => a.ready).length;
  checks.oddDay = ready === 2;
  const day2 = tickRanchProducts({ ...window.__pbl.career, player: { ...window.__pbl.career.player, day: 2 } });
  checks.evenDay = !(day2.ranch?.animals ?? []).some((a) => a.ready);
  const collected = collectRanchProducts(day1, 'milk');
  checks.collect = (collected?.inventory?.milk ?? 0) === 1 && (collected?.ranch?.animals ?? []).filter((a) => a.ready).length === 1;
  return done();
})();