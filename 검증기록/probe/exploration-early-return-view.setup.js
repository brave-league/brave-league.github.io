// 조기 귀환 팝업 화면 캡처 (2026-10-24): 빠른 발걸음 LV.3, 날짜가 바뀔 때 성공.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/exploration-early-return-view.png 1280 720 검증기록/probe/exploration-early-return-view.setup.js 350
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
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const helper = career.owned[0];
  helper.fatigue = 5;
  const hero = createStarterOwned(byKey.get('0001'));
  career.owned.push(hero);
  career.party.push(hero.id);
  career.explorationUpgrades = { device: 0, quick: 3, water: 0 };
  career.player = { ...career.player, day: 3, period: '밤' };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);

  const originalRandom = Math.random;
  Math.random = () => 0;
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  await wait(50);
  menu
    .querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="탐험"]')
    .click();
  await until(() => document.querySelector('.explore-panel'));
  document.querySelector('.explore-card[data-explore="hard"]')?.click();
  await wait(120);
  document.querySelector(`.explore-member[data-mon="${hero.id}"]`)?.click();
  await until(() => !document.querySelector('.explore-panel'), 4000);
  await wait(1200);
  checks.noReturnOnSend = !document.querySelector('.explore-return-overlay');

  const menuAfter = farm.querySelector('.home-menu');
  menuAfter.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(50);
  menuAfter
    .querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬센터"]')
    .click();
  await until(() => document.querySelector('.center-panel'));
  await wait(150);
  document.querySelector('.art-choice-card')?.click();
  await wait(100);
  document.querySelector(`.center-row[data-mon="${helper.id}"]`)?.click();
  await wait(120);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  await wait(3250);
  document.querySelector('[data-action="center-heal-done"]')?.click();
  await wait(1200);
  const popup = await until(() => document.querySelector('.explore-return-overlay'));
  Math.random = originalRandom;
  checks.popup = Boolean(popup);
  checks.kicker = popup?.querySelector('.explore-return-kicker')?.textContent === '조기 귀환';
  checks.title = /일찍 돌아왔다!$/.test(popup?.querySelector('.explore-return-title')?.textContent ?? '');
  checks.lead = popup?.querySelector('.explore-return-lead')?.textContent === '빠른 발걸음으로 어려운 탐험에서';
  checks.day = window.__pbl.career.player.day === 4;
  return done();
})();
