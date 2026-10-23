// 프리배틀 9단계(초급·중급·고급 각 3단계) UI 검증 + 캡처 (2026-10-22).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/free-tiers.png 1280 760 검증기록/probe/free-tiers.setup.js 500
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
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(createStarterCareer('단계검증', byKey.get('0004')));
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  await wait(400);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
  await wait(80);
  menu.querySelector('.home-menu-item[data-menu="battle"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]')?.click();
  const buttons = await until(() => {
    const rows = [...document.querySelectorAll('.sky-choice[data-tier]')];
    return rows.length === 9 ? rows : null;
  });
  checks.nineTiers = Boolean(buttons);
  if (!buttons) return done();
  await wait(250);
  result.groups = [...document.querySelectorAll('.sky-tier-group-title')].map((node) => node.textContent);
  result.tiers = buttons.map((button) => [button.dataset.tier, button.querySelector('.sky-choice-title')?.textContent, button.querySelector('.sky-choice-desc')?.textContent]);
  checks.groups = JSON.stringify(result.groups) === JSON.stringify(['초급 배틀', '중급 배틀', '고급 배틀']);
  checks.stages = buttons.every((button, index) => button.querySelector('.sky-choice-title')?.textContent === `${(index % 3) + 1}단계`);
  checks.ranges =
    result.tiers[0]?.[2] === 'LV.1~5 야생과 대결합니다.' &&
    result.tiers[1]?.[2] === 'LV.5~10 야생과 대결합니다.' &&
    result.tiers[2]?.[2] === 'LV.10~15 야생과 대결합니다.' &&
    result.tiers[3]?.[2] === 'LV.15~20 야생과 대결합니다.' &&
    result.tiers[4]?.[2] === 'LV.20~25 야생과 대결합니다.' &&
    result.tiers[5]?.[2] === 'LV.25~30 야생과 대결합니다.' &&
    result.tiers[6]?.[2] === 'LV.25~30 야생과 대결합니다.' &&
    result.tiers[7]?.[2] === 'LV.30~35 야생과 대결합니다.' &&
    result.tiers[8]?.[2] === 'LV.35~40 야생과 대결합니다.';
  const panel = document.querySelector('.sky-scene');
  checks.fits = Boolean(panel) && panel.getBoundingClientRect().height <= window.innerHeight;
  checks.noScroll = document.querySelector('.sky-scene-body')?.scrollHeight <= document.querySelector('.sky-scene-body')?.clientHeight + 1;
  return done();
})();
