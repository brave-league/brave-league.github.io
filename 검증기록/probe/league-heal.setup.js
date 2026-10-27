// 예전 세이브 리그 보정 (2026-10-27, 모든 세이브에 자동 — 맞는 세이브는 그대로)
// (1) 순위표를 경기 기록에서 다시 계산: 어긋난 승점·빠진 최근 전적을 바로잡고, 맞는 순위표는 바꾸지 않는다
// (2) 겨울 결승날(14일, 2026-10-27 예전 20일)인데 지난 여름 결승이 남아 결승이 없던 세이브 → 불러오면 이번 시즌 결승이 생기고 버튼이 뜬다
// (3) 복구 코드 final: 더 지난 시즌 결승 기록이 남아 있어도 놓친 결승을 되돌린다
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/league-heal.png 1280 720 검증기록/probe/league-heal.setup.js 500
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
    const { applyResult, preparePreviousRanks, rebuildLeagueStandings } = await import('/src/app/leagueStandings.ts');
    const { repairMissedFinal } = await import('/src/app/leagueFinal.ts');
    const settings = await loadLeagueSettings(ASSET_BASE);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const base = (season) => {
      let c = createStarterCareer('하나', byKey.get('0006'));
      c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
      c.player = { ...c.player, season, day: 1, period: '낮', rank: '주니어' };
      c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
      c.news = { items: [], lastWeekKey: `${season}:2`, lastSeenKey: `${season}:2`, champion: '레드' };
      return ensureLeagueSeason(c, settings);
    };
    // 게임 규칙대로 순위표를 쌓는다 (라운드마다 직전 순위 → 결과)
    const play = (c, rounds, playerWins) => {
      const records = Object.fromEntries(Object.keys(c.league.standingsByLeague.junior).map((k) => [k, { played: 0, wins: 0, losses: 0, draws: 0, points: 0 }]));
      const fixtures = c.league.fixturesByLeague.junior.map((f) => ({ ...f }));
      for (let round = 1; round <= rounds; round++) {
        preparePreviousRanks(records);
        for (const f of fixtures.filter((x) => x.round === round)) {
          const mine = f.home === 'player' || f.away === 'player';
          const winner = mine ? (playerWins ? 'player' : (f.home === 'player' ? f.away : f.home)) : f.home;
          f.played = true;
          f.winner = winner;
          applyResult(records, f.home, f.away, winner === f.home ? 'home' : 'away');
        }
      }
      return { ...c, league: { ...c.league, week: rounds, fixturesByLeague: { ...c.league.fixturesByLeague, junior: fixtures }, standingsByLeague: { ...c.league.standingsByLeague, junior: records }, standings: records } };
    };

    // (1) 맞는 순위표는 그대로, 어긋난 순위표는 바로잡힘
    const good = play(base(2), 5, true);
    checks.correctUntouched = rebuildLeagueStandings(good) === good;
    const broken = JSON.parse(JSON.stringify(good));
    broken.league.standingsByLeague.junior.player = { played: 5, wins: 7, losses: 0, draws: 0, points: 99 }; // 예전 보정이 만든 듯한 어긋난 행 (최근 전적 없음)
    broken.league.standings = broken.league.standingsByLeague.junior;
    const fixed = rebuildLeagueStandings(broken);
    const row = fixed.league.standingsByLeague.junior.player;
    info.fixedRow = row;
    checks.brokenRowFixed = row.played === 5 && row.wins === 5 && row.points === 15 && JSON.stringify(row.form) === JSON.stringify(['W', 'W', 'W', 'W', 'W']);
    checks.mirrorFixed = fixed.league.standings.player.points === 15;

    // (3) 복구 코드: 가을(시즌 3)인데 결승 기록은 그보다 앞 시즌(시즌 1… 테스트로 2-4=-? → 여름 이전 기록) 것이 남아 있음
    const missed = play(base(2), 7, true);
    missed.player = { ...missed.player, season: 3, day: 1 };
    missed.league.final = { league: 'junior', season: 0, home: 'player', away: 'trainer-4', playerIn: true, played: true, winner: 'player', runnerUp: 'trainer-4' };
    const repaired = repairMissedFinal(missed, settings);
    info.repair = 'reason' in repaired ? repaired.reason : { season: repaired.career.player.season, day: repaired.career.player.day, final: repaired.career.league.final };
    checks.repairIgnoresOldFinal = !('reason' in repaired) && repaired.career.league.final.season === 2 && repaired.career.league.final.playerIn;

    // (2) 실제 화면: 겨울(시즌 4) 14일 · 7전승 · 지난 여름(시즌 2) 결승이 남은 예전 세이브를 불러온다
    const winter = play(base(4), 7, true);
    winter.player = { ...winter.player, day: 14, period: '낮' };
    winter.league.final = { league: 'junior', season: 2, home: 'player', away: 'trainer-4', playerIn: true, played: true, winner: 'trainer-4', runnerUp: 'player' };
    // 순위표도 어긋나 있다 (내 행 최근 전적 없음)
    delete winter.league.standingsByLeague.junior.player.form;
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(winter);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    const saved = await store.load(0);
    info.after = { final: saved.league.final, playerRow: saved.league.standingsByLeague.junior.player };
    checks.finalHealedOnLoad = saved.league.final?.season === 4 && saved.league.final.playerIn === true && !saved.league.final.played;
    checks.formHealedOnLoad = (saved.league.standingsByLeague.junior.player.form ?? []).length === 5;
    const match = farmEl.querySelector('.home-match');
    info.button = match?.querySelector('.home-match-label')?.textContent;
    checks.finalButton = Boolean(match) && !match.hidden && /결승/.test(info.button ?? '');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
