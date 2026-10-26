// 포켓몬센터 회복 목록 피로도 게이지가 잘리지 않는지 (2026-10-26). 7마리 + 부상·입원 줄로 목록을 넘치게 한다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/center-gauge.png 1280 720 검증기록/probe/center-gauge.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 20; t++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  const checks = {};
  const info = {};
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  ['0001', '0007', '0025', '0133', '0129', '0152'].forEach((key, i) => {
    const mon = createStarterOwned(byKey.get(key));
    mon.fatigue = 15 * (i + 1);
    if (i % 2 === 0) mon.injuries = ['leg'];
    career.owned.push(mon);
    career.party.push(mon.id);
  });
  career.player = { ...career.player, day: 3, period: '낮', money: 60000, rank: '마스터' };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
  await wait(300);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(60);
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬센터"]').click();
  await until(() => document.querySelector('.center-panel'));
  await wait(150);
  document.querySelector('[data-action="center-heal"]')?.click();
  await wait(300);
  const rows = [...document.querySelectorAll('.center-row.is-heal')];
  info.rows = rows.map((row) => {
    const box = row.getBoundingClientRect();
    const gauge = row.querySelector('.center-fatigue-gauge')?.getBoundingClientRect();
    return { rowTop: Math.round(box.top), rowBottom: Math.round(box.bottom), gaugeBottom: Math.round(gauge?.bottom ?? -1), scroll: row.scrollHeight, client: row.clientHeight };
  });
  checks.rows = rows.length === 7;
  checks.gaugeInsideRow = info.rows.every((row) => row.gaugeBottom > 0 && row.gaugeBottom <= row.rowBottom);
  checks.noRowOverflow = info.rows.every((row) => row.scroll <= row.client + 1);
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
