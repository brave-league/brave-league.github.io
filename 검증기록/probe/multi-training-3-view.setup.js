// 실제 3마리 동시 훈련 화면 캡처 (2026-10-23).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/multi-training-3-actual.png 1280 760 검증기록/probe/multi-training-3-view.setup.js 500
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
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('3마리훈련', byKey.get('0001'));
  for (const key of ['0004', '0007']) career.owned.push(createStarterOwned(byKey.get(key)));
  career.party = career.owned.map((mon) => mon.id);
  career.player = { ...career.player, day: 3, season: 1, period: '낮' };
  career.weather = { season: 1, week: 1, id: 'heatwave', name: '폭염', typesUp: ['Fire', 'Dragon'], typesDown: ['Grass', 'Ice'], image: null };
  career.training = { gear: 0, safety: 0, space: 2 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  if (!farm) return done();
  await wait(500);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-button').click();
  await wait(50);
  menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="트레이닝"]')?.click();
  const scene = await until(() => document.querySelector('.sky-scene.is-training'));
  if (!scene) return done();
  const screen = window.__pbl.training;
  await wait(250);
  const cards = [...scene.querySelectorAll('.sky-mon-card')];
  cards[1]?.click();
  await wait(60);
  cards[2]?.click();
  await wait(80);
  checks.selected3 = screen.state().selectedIds.length === 3 && screen.state().capacity === 3;
  scene.querySelector('[data-action="choose"]')?.click();
  await until(() => screen.state().phase === 'ready' && screen.state().loaded);
  screen.gaugeMs = 8000;
  scene.querySelector('[data-action="start"]')?.click();
  await until(() => screen.state().phase === 'training', 5000);
  await wait(450);
  const stack = scene.querySelector('.training-team-stack');
  checks.stack = Boolean(stack) && stack.classList.contains('is-three');
  checks.strips = scene.querySelectorAll('.training-team-strip').length === 3;
  checks.alt = scene.querySelectorAll('.training-team-strip.is-alt').length === 0;
  checks.mons = scene.querySelectorAll('.training-team-mon').length === 3;
  checks.bags = scene.querySelectorAll('.training-team-bag').length === 3;
  const k = farm.getBoundingClientRect().width / 1280;
  const heights = [...scene.querySelectorAll('.training-team-strip')].map((node) => Math.round(node.getBoundingClientRect().height / k));
  const widths = [...scene.querySelectorAll('.training-team-strip')].map((node) => Math.round(node.getBoundingClientRect().width / k));
  result.heights = heights;
  result.widths = widths;
  checks.height = heights.every((h) => h === 330);
  checks.width = widths.every((w) => w === 206);
  checks.training = screen.state().phase === 'training';
  return done();
})();
