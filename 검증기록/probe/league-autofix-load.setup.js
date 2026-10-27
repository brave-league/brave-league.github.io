// 예전 세이브 보정 (2026-10-26): 결승날(14일, 2026-10-27 예전 20일), 내 정규 경기가 자동 처리로 전패 · 나 없이 CPU 결승이 끝난 세이브를 불러오면
// → 전승으로 고치고, 결승을 고친 순위로 다시 짜서 내가 결승에 오르고 경기 버튼이 뜬다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/league-autofix-load.png 1280 720 검증기록/probe/league-autofix-load.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { ASSET_BASE } = await import('/src/assets/roster.ts');
    const { loadLeagueSettings } = await import('/src/app/league.ts');
    const { ensureLeagueSeason } = await import('/src/app/leagueFixtures.ts');
    const settings = await loadLeagueSettings(ASSET_BASE);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    let c = createStarterCareer('하나', byKey.get('0006'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 2, day: 1, period: '낮', rank: '주니어' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '2:2', lastSeenKey: '2:2', champion: '레드' };
    c = ensureLeagueSeason(c, settings);
    // 예전 방식: 모든 경기 결과를 적는다 — 내 경기는 전패, CPU 경기는 홈 승
    const records = {};
    const add = (id, out) => { const r = records[id] ?? { played: 0, wins: 0, losses: 0, draws: 0, points: 0 }; r.played++; if (out === 'w') { r.wins++; r.points += 3; } else r.losses++; records[id] = r; };
    const fixtures = c.league.fixturesByLeague.junior.map((f) => {
      const mine = f.home === 'player' || f.away === 'player';
      const winner = mine ? (f.home === 'player' ? f.away : f.home) : f.home;
      add(winner, 'w');
      add(winner === f.home ? f.away : f.home, 'l');
      return { ...f, played: true, winner };
    });
    const top = Object.entries(records).sort((a, b) => b[1].points - a[1].points).slice(0, 2).map(([id]) => id);
    c.player = { ...c.player, day: 14 };
    c.league = {
      ...c.league,
      week: 7,
      fixturesByLeague: { ...c.league.fixturesByLeague, junior: fixtures },
      standingsByLeague: { ...c.league.standingsByLeague, junior: records },
      standings: records,
      final: { league: 'junior', season: 2, home: top[0], away: top[1], playerIn: false, played: true, winner: top[0], runnerUp: top[1] },
    };
    info.before = { player: records.player, final: c.league.final };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    const saved = await store.load(0);
    info.after = { player: saved.league.standingsByLeague.junior.player, final: saved.league.final, flag: saved.flags['leagueAutoLossFix:v1'] };
    checks.allWins = info.after.player.wins === 7 && info.after.player.losses === 0;
    checks.finalRedrawnWithPlayer = saved.league.final?.playerIn === true && saved.league.final?.played === false;
    checks.flagged = saved.flags['leagueAutoLossFix:v1'] === true;
    const match = farmEl.querySelector('.home-match');
    info.label = match?.querySelector('.home-match-label')?.textContent;
    checks.finalButton = Boolean(match) && !match.hidden && /결승/.test(info.label ?? '');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
