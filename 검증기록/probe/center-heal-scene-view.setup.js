// 포켓몬센터 회복 연출 화면 캡처 (3초 뒤 닫기 활성화, 2026-10-25).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/center-heal-scene-view.png 1280 720 검증기록/probe/center-heal-scene-view.setup.js 350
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
  career.owned[0].fatigue = 80;
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(250);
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
  await wait(100);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  await until(() => document.querySelector('.center-heal-scene'));
  await wait(3300);
  const scene = document.querySelector('.center-heal-scene');
  const done = scene?.querySelector('[data-action="center-heal-done"]');
  return {
    checks: {
      scene: Boolean(scene),
      ready: scene?.classList.contains('is-ready') === true,
      closeEnabled: done?.disabled === false,
      title: scene?.querySelector('.center-heal-title')?.textContent === '회복 완료!',
    },
  };
})();
