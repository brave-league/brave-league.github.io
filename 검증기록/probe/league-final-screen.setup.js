(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => {
    for (let i = 0; i < ms / 20; i++) {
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
  const career = createStarterCareer('플레이어', byKey.get('0004'));
  const a = createStarterOwned(byKey.get('0001'));
  const b = createStarterOwned(byKey.get('0007'));
  career.owned.push(a, b);
  career.party.push(a.id, b.id);
  career.player = { ...career.player, day: 20, season: 2, period: '낮', rank: '주니어' };
  career.league.final = { league: 'junior', season: 2, home: 'player', away: 'trainer-1', playerIn: true, played: false };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(300);
  const match = document.querySelector('.home-match');
  const checks = { button: Boolean(match) && !match.hidden, label: match?.querySelector('.home-match-label')?.textContent === '주니어 리그 결승' };
  match?.click();
  await until(() => document.querySelector('.friendly-screen'));
  await wait(500);
  checks.screen = Boolean(document.querySelector('.friendly-screen'));
  checks.title = document.querySelector('.friendly-tab.is-active')?.textContent === '리그 결승';
  checks.cells = document.querySelectorAll('.friendly-series-cell').length === 5;
  checks.format = [...document.querySelectorAll('.friendly-tab')].some((el) => el.textContent?.includes('5판 3선'));
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();