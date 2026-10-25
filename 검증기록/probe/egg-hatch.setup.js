// 알 부화 (2026-10-24): 3일 뒤 날짜 전환에서 부화, 초상화·IV·이로치 팝업, 목장/박스 추가.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/egg-hatch.png 1280 720 검증기록/probe/egg-hatch.setup.js 350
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
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const helper = career.owned[0];
  helper.fatigue = 5;
  career.player = { ...career.player, day: 3, period: '밤' };
  career.hatchery = {
    eggs: [
      {
        id: 'test-egg',
        slot: 0,
        startSeason: 1,
        startDay: 2,
        hatchSeason: 1,
        hatchDay: 4,
      },
    ],
  };
  const beforeOwned = career.owned.length;
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);

  const originalRandom = Math.random;
  Math.random = () => 0.5;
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
  document.querySelector(`.center-row[data-mon="${helper.id}"]`)?.click();
  await wait(120);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  await wait(3250);
  document.querySelector('[data-action="center-heal-done"]')?.click();
  await wait(1200);

  const popup = await until(() => document.querySelector('.egg-hatch-overlay'));
  Math.random = originalRandom;
  checks.popup = Boolean(popup);
  checks.title = popup?.querySelector('.egg-hatch-title')?.textContent === '알에서 포켓몬이 태어났다!';
  checks.iv = popup?.querySelector('.egg-hatch-iv')?.textContent === '3V';
  const portrait = popup?.querySelector('.egg-hatch-portrait img');
  if (portrait) await until(() => portrait.complete && portrait.naturalWidth > 0, 5000);
  checks.portrait = Boolean(portrait) && portrait.complete && portrait.naturalWidth > 0;
  const after = window.__pbl.career;
  result.ownedBefore = beforeOwned;
  result.ownedAfter = after.owned.length;
  result.hatchedName = popup?.querySelector('.egg-hatch-name')?.textContent ?? '';
  checks.added = after.owned.length === beforeOwned + 1;
  checks.eggCleared = (after.hatchery?.eggs ?? []).length === 0;
  checks.saved = (await store.load(0))?.owned?.length === beforeOwned + 1;

  popup?.querySelector('[data-action="egg-hatch-done"]')?.click();
  await wait(250);
  checks.closed = !document.querySelector('.egg-hatch-overlay');
  return done();
})();
