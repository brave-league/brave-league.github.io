// 훈련 시설 확장 가격 확인 (2026-10-24): 2마리 10,000G / 3마리 20,000G.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/training-space-price.png 1280 760 검증기록/probe/training-space-price.setup.js 500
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
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('업그레이드화면', byKey.get('0001'));
  career.player = { ...career.player, day: 3, season: 1, period: '낮', money: 30000 };
  career.training = { gear: 1, safety: 0, space: 0 };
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
  if (!scene) return done();
  await wait(200);
  scene.querySelector('[data-action="open-upgrade"]')?.click();
  const upgrade = await until(() => document.querySelector('.training-upgrade'));
  checks.opened = Boolean(upgrade);
  if (!upgrade) return done();
  await wait(500);
  checks.title = document.querySelector('.training-upgrade-title')?.textContent === '훈련장 업그레이드';
  checks.nav = document.querySelectorAll('.training-upgrade-cat').length === 3;
  checks.levels = document.querySelectorAll('.training-upgrade-level').length === 5;
  checks.buy = Boolean(document.querySelector('[data-action="buy-upgrade"]'));
  document.querySelector('[data-upgrade="space"]')?.click();
  await wait(250);
  const rows = [...document.querySelectorAll('.training-upgrade-level')];
  checks.spacePrices = rows.find((row) => row.dataset.level === '1')?.querySelector('em')?.textContent === '10,000G' && rows.find((row) => row.dataset.level === '2')?.querySelector('em')?.textContent === '20,000G';
  checks.spaceTitle = document.querySelector('.training-upgrade-cat-title')?.textContent === '시설 확장';
  return done();
})();
