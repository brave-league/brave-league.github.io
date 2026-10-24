(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 12000) => {
    for (let i = 0; i < ms / 20; i++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const roster = ['0001', '0004', '0007', '0010', '0013', '0016'].map((k) => byKey.get(k)).filter(Boolean);
  const { LeagueAwardScreen } = await import('/src/ui/leagueAwardScreen.ts');
  const screen = new LeagueAwardScreen({
    leagueKo: '주니어 리그',
    champion: { name: '플레이어', image: '/assets/ui/character/male-portrait.png', roster },
    runnerUp: { name: 'DODO House', image: null, roster },
    mvp: { trainerName: '플레이어', monName: '이상해씨', entry: byKey.get('0001'), koCount: 5, shiny: false, gender: 'none' },
    promotions: ['플레이어', 'DODO House'],
    winPrize: 10000,
    runnerPrize: 5000,
    championIsPlayer: true,
    runnerUpIsPlayer: false,
    brave: false,
  });
  screen.show();
  await wait(300);
  for (let i = 0; i < 5; i++) { screen.root.click(); await wait(100); }
  await wait(900);
  const portrait = screen.root.querySelector('.league-award-portrait img');
  if (portrait) await until(() => portrait.complete && portrait.naturalWidth > 0, 4000);
  const checks = {
    background: getComputedStyle(screen.root).backgroundImage.includes('charcoal_gold'),
    confetti: screen.root.querySelectorAll('.league-award-confetti-piece').length >= 50,
    championScene: Boolean(screen.root.querySelector('.league-award-portrait')),
    portrait: Boolean(portrait) && portrait.complete && portrait.naturalWidth > 0,
    roster: screen.root.querySelectorAll('.league-award-sheet').length >= 4,
    text: (screen.root.querySelector('.league-award-text')?.textContent ?? '').includes('우승 축하합니다'),
  };
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), state: screen.state() };
})();