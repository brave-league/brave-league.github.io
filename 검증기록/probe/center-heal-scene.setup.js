// 포켓몬센터 회복 연출: 3초 동안 배경 위에서 진행하고, 닫아야 턴이 넘어간다 (2026-10-25).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/center-heal-scene.png 1280 720 검증기록/probe/center-heal-scene.setup.js 350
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
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const a = createStarterOwned(byKey.get('0001'));
  const b = createStarterOwned(byKey.get('0007'));
  a.fatigue = 80;
  b.fatigue = 70;
  career.owned.push(a, b);
  career.party.push(a.id, b.id);
  career.player = { ...career.player, day: 3, period: '밤', money: 50000 };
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
  document.querySelectorAll('.center-row.is-heal')[1]?.click();
  await wait(80);
  document.querySelectorAll('.center-row.is-heal')[2]?.click();
  await wait(120);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  const scene = await until(() => document.querySelector('.center-heal-scene'));
  await wait(200);
  const earlyDay = window.__pbl.career.player.day;
  const earlyDone = scene?.querySelector('[data-action="center-heal-done"]');
  const checks = {
    scene: Boolean(scene),
    background: scene ? getComputedStyle(scene).backgroundImage.includes('center/hospital.png') : false,
    portraits: scene?.querySelectorAll('.center-heal-portrait img').length === 2,
    progress: Boolean(scene?.querySelector('.center-heal-bar span')),
    closeDisabledEarly: earlyDone?.disabled === true,
    noTurnYet: earlyDay === 3,
  };
  await wait(3350);
  checks.ready = scene?.classList.contains('is-ready') === true;
  checks.closeEnabled = earlyDone?.disabled === false;
  checks.completeText = scene?.querySelector('.center-heal-title')?.textContent === '회복 완료!';
  earlyDone?.click();
  await wait(1800);
  const after = window.__pbl.career;
  checks.turnAdvanced = after.player.day === 4;
  checks.healed = after.owned.find((mon) => mon.id === a.id)?.fatigue === 30 &&
    after.owned.find((mon) => mon.id === b.id)?.fatigue === 20;
  checks.sceneClosed = !document.querySelector('.center-heal-scene');
  checks.centerClosed = !document.querySelector('.center-overlay');
  checks.farmShown = Boolean(document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
    day: after.player.day,
  };
})();
