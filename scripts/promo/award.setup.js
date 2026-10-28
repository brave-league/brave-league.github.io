// 홍보 영상: 브레이브 리그 시상식 (꽃가루가 흩날리는 우승 장면).
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await wait(50);
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const roster = ['0006', '0448', '0130', '0445', '0700', '0025'].map((k) => byKey.get(k)).filter(Boolean);
  const foes = ['0149', '0248', '0376', '0282', '0094', '0373'].map((k) => byKey.get(k)).filter(Boolean);
  const { LeagueAwardScreen } = await import('/src/ui/leagueAwardScreen.ts');
  const screen = new LeagueAwardScreen({
    leagueKo: '브레이브 리그',
    champion: { name: '하나', image: '/assets/ui/character/female-portrait.png', roster },
    runnerUp: { name: '카일', image: null, roster: foes },
    mvp: { trainerName: '하나', monName: '리자몽', entry: byKey.get('0006'), koCount: 9, shiny: false, gender: 'none' },
    promotions: ['하나'],
    winPrize: 100000,
    runnerPrize: 50000,
    championIsPlayer: true,
    runnerUpIsPlayer: false,
    brave: true,
  });
  screen.show();
  await wait(300);
  for (let i = 0; i < 5; i++) { screen.root.click(); await wait(120); }
  await wait(1200);
  return { ok: true, state: screen.state() };
})();
