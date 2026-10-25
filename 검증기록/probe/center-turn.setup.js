// 포켓몬센터 회복 1턴이 밤을 넘겨 다음 날 낮으로 가고, 팝업을 닫은 뒤 목장으로 돌아오는지 (2026-10-23).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/center-turn.png 1280 720 검증기록/probe/center-turn.setup.js 300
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
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const bulba = createStarterOwned(byKey.get('0001'));
  career.owned.push(bulba);
  career.party.push(bulba.id);
  career.player = { ...career.player, day: 3, period: '밤', money: 60000 };
  career.owned[0].fatigue = 50;
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(50);
  menu
    .querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬센터"]')
    .click();
  await until(() => document.querySelector('.center-panel'));
  await wait(200);
  document.querySelector('[data-action="center-heal"]')?.click();
  await wait(100);
  const day0 = window.__pbl.career.player.day;
  document.querySelector('.center-row.is-heal')?.click();
  await wait(120);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  await wait(3250);
  document.querySelector('[data-action="center-heal-done"]')?.click();
  await wait(1200);
  await wait(2000);
  const after = window.__pbl.career;
  const checks = {
    dayChanged: after.player.day === day0 + 1,
    periodReset: after.player.period === '낮',
    fatigueZero: after.owned[0].fatigue === 0,
    centerClosed: !document.querySelector('.center-overlay'),
    farmShown: Boolean(document.querySelector('#dev-home-screen.is-player:not([hidden])')),
  };
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), day: after.player.day, period: after.player.period };
})();
