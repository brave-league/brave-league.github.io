// 일요일 휴일 잠금이 다음 월요일 턴 이후 바로 풀리는지 (2026-10-25).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendly-monday-unlock.png 1280 720 검증기록/probe/friendly-monday-unlock.setup.js 350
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
  career.player = { ...career.player, day: 7, period: '밤', money: 50000 };
  career.owned[0].fatigue = 50;
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(250);
  const outing = document.querySelector('.home-menu-item[data-menu="outing"]');
  const checks = { sundayBlocked: outing?.classList.contains('is-blocked') === true };
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(60);
  menu
    .querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬센터"]')
    .click();
  await until(() => document.querySelector('.center-panel'));
  await wait(200);
  document.querySelector('[data-action="center-heal"]')?.click();
  await wait(150);
  document.querySelector('.center-row.is-heal')?.click();
  await wait(150);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  const scene = await until(() => document.querySelector('.center-heal-scene'));
  checks.scene = Boolean(scene);
  await wait(3350);
  document.querySelector('[data-action="center-heal-done"]')?.click();
  await wait(1800);
  const day = window.__pbl.career.player.day;
  const mondayOuting = document.querySelector('.home-menu-item[data-menu="outing"]');
  const match = document.querySelector('.home-match');
  checks.monday = day === 8;
  checks.outingUnlocked = mondayOuting?.classList.contains('is-blocked') === false;
  checks.noMatchButton = match?.hidden === true;
  checks.centerClosed = !document.querySelector('.center-overlay');
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
    day,
  };
})();
