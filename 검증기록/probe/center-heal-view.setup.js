(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 12000) => {
    for (let t = 0; t < ms / 20; t++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const a = createStarterOwned(byKey.get('0001'));
  const b = createStarterOwned(byKey.get('0004'));
  const c = createStarterOwned(byKey.get('0007'));
  a.fatigue = 80; b.fatigue = 30; c.fatigue = 10;
  career.owned.push(a, b, c);
  career.party.push(a.id, b.id, c.id);
  career.player = { ...career.player, day: 3, period: '밤', money: 60000 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(50);
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬센터"]').click();
  await until(() => document.querySelector('.center-panel'));
  await wait(150);
  document.querySelector('[data-action="center-heal"]')?.click();
  await wait(150);
  const rows = [...document.querySelectorAll('.center-row.is-heal')];
  const checks = {};
  checks.rows = rows.length >= 3;
  checks.gauge = rows.every((row) => Boolean(row.querySelector('.center-fatigue-fill')));
  document.querySelectorAll('.center-row.is-heal')[1]?.click(); await wait(120);
  document.querySelectorAll('.center-row.is-heal')[2]?.click(); await wait(120);
  document.querySelectorAll('.center-row.is-heal')[3]?.click(); await wait(120);
  checks.selected = document.querySelectorAll('.center-row.is-selected').length === 3;
  checks.count = document.querySelector('.center-heal-count')?.textContent;
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
