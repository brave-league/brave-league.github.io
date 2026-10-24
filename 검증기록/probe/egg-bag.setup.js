// 가방 '알' 분류 (2026-10-24): 알 아이템, 수량, 부화장 안내, 장착/판매 버튼 없음.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/egg-bag.png 1280 720 검증기록/probe/egg-bag.setup.js 350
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
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 10, period: '낮' };
  career.inventory = { egg: 2 };
  career.inventoryOrder = ['egg'];
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
  await wait(50);
  menu
    .querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="가방"]')
    .click();
  await until(() => document.querySelector('.bag-panel'));
  await wait(150);
  document.querySelector('[data-tab="egg"]')?.click();
  await wait(250);

  checks.tab = document.querySelector('[data-tab="egg"]')?.classList.contains('is-active') === true;
  checks.row = Boolean(document.querySelector('.bag-item[data-item="egg"]'));
  checks.qty = document.querySelector('.bag-item[data-item="egg"] .bag-item-qty')?.textContent === '×2';
  checks.hint = document.querySelector('.bag-item[data-item="egg"] .bag-item-price')?.textContent === '부화장에서 사용';
  checks.noHold = !document.querySelector('.bag-item[data-item="egg"] .bag-hold');
  checks.noSell = !document.querySelector('.bag-item[data-item="egg"] .bag-sell');
  checks.noGrade = !document.querySelector('.bag-item[data-item="egg"] .item-grade-badge');
  const icon = document.querySelector('.bag-item[data-item="egg"] img');
  if (icon) await until(() => icon.complete && icon.naturalWidth > 0, 5000);
  checks.icon = Boolean(icon) && icon.complete && icon.naturalWidth > 0;
  result.desc = document.querySelector('.bag-item[data-item="egg"] .bag-item-desc')?.textContent ?? '';
  return done();
})();
