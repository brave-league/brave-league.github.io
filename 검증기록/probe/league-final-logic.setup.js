(async () => {
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const { ensureLeagueSeason } = await import('/src/app/leagueFixtures.ts');
  const { ensureLeagueFinal, finalReady } = await import('/src/app/leagueFinal.ts');
  const { loadLeagueSettings } = await import('/src/app/league.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const career = createStarterCareer('플레이어', byKey.get('0004'));
  const a = createStarterOwned(byKey.get('0001'));
  const b = createStarterOwned(byKey.get('0007'));
  a.level = 50; b.level = 50; career.owned[0].level = 50;
  career.owned.push(a, b); career.party.push(a.id, b.id);
  career.player = { ...career.player, day: 14, season: 2, period: '낮', rank: '주니어' }; // 결승날 14일 (2026-10-27)
  const settings = await loadLeagueSettings('/assets/');
  const season = ensureLeagueSeason(career, settings);
  const done = ensureLeagueFinal(season, settings, () => 0.01);
  return { final: done.league.final ?? null, ready: finalReady(done) };
})();