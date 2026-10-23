// 경기일 버튼 색 후보 C — coral. (골드는 match-day.png, 블루는 match-button-blue.png)
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/match-button-coral.png 1280 720 검증기록/probe/match-button-coral.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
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
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, season: 1, day: 6, period: '낮', rank: '주니어', money: 500 };
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  const match = await until(() => farm?.querySelector('.home-match:not([hidden])'));
  checks.matchButton = Boolean(match);
  if (!match) return done();
  match.dataset.theme = 'coral-cyan';
  const sidebar = match.querySelector('.home-match-sidebar');
  if (sidebar) sidebar.src = sidebar.src.replace('02_charcoal_gold', '03_coral_cyan');
  await wait(250);
  checks.theme = match.dataset.theme === 'coral-cyan';
  checks.sidebar = (sidebar?.getAttribute('src') ?? '').includes('03_coral_cyan');
  checks.label = match.querySelector('.home-match-label')?.textContent === '친선전';
  return done();
})();
