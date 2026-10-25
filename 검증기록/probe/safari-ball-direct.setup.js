// 사파리 몬스터볼 버튼 → 목록 없이 바로 들기 · 미니게임 성공 범위 (대성공 ×1.2 · 성공 ×1.3) (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/safari-ball-direct.png 1280 720 검증기록/probe/safari-ball-direct.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let i = 0; i < ms / 50; i++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const info = {};
  await until(() => window.__pbl);
  const { createStarterCareer, withUpdatedAt } = await import('/src/app/career.ts');
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const c = createStarterCareer('하나', window.__pbl.roster.find((e) => e.key === '0004'), new Date(), 'female');
  await new LocalCareerStore(guestDbName()).save(
    withUpdatedAt({
      ...c,
      player: { ...c.player, day: 2 },
      flags: { ...c.flags, tutorialStarted: true, tutorialDone: true },
      story: { active: null, done: { 'tutorial-exam': { at: 1, count: 1 }, 'tutorial-village': { at: 1, count: 1 } } },
    }),
  );
  document.querySelector('[data-action="guest"]')?.click();
  await until(() => document.querySelector('#dev-home-screen:not([hidden])'), 30000);
  await wait(1200);
  document.querySelector('.home-menu-item[data-menu="outing"] > .home-menu-button')?.click();
  document.querySelector('.home-menu-row[data-item="사파리존"]')?.click();
  (await until(() => document.querySelector('[data-map="map_01"] [data-action="enter"]')))?.click();
  await until(() => document.querySelector('#safari-screen:not([hidden]) .safari-catch-menu'), 15000);
  await wait(800);
  const ui = window.__pbl.safari.catchUi;
  const toggle = document.querySelector('.safari-item[data-toggle="ball"]');
  toggle?.click();
  await wait(200);
  checks.ballHeldImmediately = ui.holding === 'pokeball';
  checks.listNotOpened = document.querySelector('.safari-ball-menu')?.hidden === true;
  checks.toggleMarkedHeld = toggle?.classList.contains('is-held') === true;
  checks.ghostFollows = Boolean(document.querySelector('.safari-drag-ghost'));
  info.shot = 'held';
  // 다시 누르면 내려놓는다
  toggle?.click();
  await wait(150);
  checks.secondClickDrops = ui.holding === null;
  // 미니게임 범위
  const id = window.__pbl.safari.mons[0].id;
  const thrown = ui.use('pokeball', id);
  const gauge = await until(() => {
    const host = document.querySelector('#safari-screen .safari-gauge');
    return host?.game?.running ? host : null;
  }, 4000);
  const holder = gauge ? [gauge, ...gauge.querySelectorAll('*')].find((node) => node.style.getPropertyValue('--gm-core-width')) : null;
  info.core = holder?.style.getPropertyValue('--gm-core-width');
  info.mid = holder?.style.getPropertyValue('--gm-mid-width');
  const coreZone = gauge?.querySelector('.gm-zone-core')?.getBoundingClientRect();
  const midZone = gauge?.querySelector('.gm-zone-mid')?.getBoundingClientRect();
  info.zonePx = { core: coreZone?.width, mid: midZone?.width };
  // 기본(0.025 / 0.11) 대비 1.2 / 1.3 배인지: 폭 비율 = (0.11×1.3)/(0.025×1.2) ≈ 4.77 (기본은 4.4)
  checks.zoneRatio = Boolean(coreZone && midZone) && Math.abs(midZone.width / coreZone.width - (0.143 / 0.03)) < 0.15;
  gauge?.game?.stop();
  await thrown;
  return { checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
})();
