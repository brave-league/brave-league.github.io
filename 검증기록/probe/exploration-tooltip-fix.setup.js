// 탐험 카드 물음표 정보창이 카드 밖으로 보이고 클릭으로 고정되는지 (2026-10-25).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/exploration-tooltip-fix.png 1280 720 검증기록/probe/exploration-tooltip-fix.setup.js 350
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
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 3, period: '낮', money: 50000 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  await wait(60);
  menu
    .querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="탐험"]')
    .click();
  await until(() => document.querySelector('.explore-panel'));
  await wait(150);
  const help = document.querySelector('.explore-card[data-explore="simple"] .explore-help');
  const card = help?.closest('.explore-card');
  help?.click();
  await wait(120);
  const pseudo = help ? getComputedStyle(help, '::after') : null;
  const checks = {
    opened: help?.classList.contains('is-open') === true,
    ariaExpanded: help?.getAttribute('aria-expanded') === 'true',
    cardOverflow: card ? getComputedStyle(card).overflow === 'visible' : false,
    content: pseudo?.content?.includes('일반') === true,
    visible: pseudo ? pseudo.display !== 'none' && pseudo.visibility !== 'hidden' && pseudo.opacity !== '0' : false,
    noClipping: card ? getComputedStyle(card).overflow !== 'hidden' : false,
  };
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
    tip: help?.dataset.tip ?? '',
    cardOverflow: card ? getComputedStyle(card).overflow : null,
  };
})();
