// 훈련 팝업 [업그레이드] 버튼 위치 확인용 캡처 (2026-10-23).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/training-upgrade-button.png 1280 760 검증기록/probe/training-upgrade-button.setup.js 400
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
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('버튼확인', byKey.get('0001'));
  career.player = { ...career.player, day: 3, season: 1, period: '낮' };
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
  await wait(400);
  const button = scene.querySelector('[data-action="open-upgrade"]');
  checks.button = Boolean(button) && button.textContent === '업그레이드';
  if (button) {
    const rect = button.getBoundingClientRect();
    const panel = scene.getBoundingClientRect();
    result.rect = { button: [rect.left, rect.top, rect.width, rect.height], panel: [panel.left, panel.top, panel.width, panel.height] };
    checks.insidePanel = rect.right <= panel.right && rect.bottom <= panel.bottom;
    const other = scene.querySelector('[data-action="choose"]')?.getBoundingClientRect();
    checks.normalSize = Boolean(other) && Math.round(rect.height) === Math.round(other.height) && rect.width >= other.width;
    checks.visible = getComputedStyle(button).display !== 'none' && rect.width > 0;
  }
  return done();
})();
