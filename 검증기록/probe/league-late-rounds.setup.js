// 리그 6·7차전·결승 버튼 (2026-10-27 보고: 6차·7차·결승 참가 버튼이 안 뜬다)
// 여름 11일 밤 · 1~5라운드 끝 · 경기표는 주니어인데 등급은 슈퍼(시즌 도중 바뀜) → 날짜 넘기기 12일(6차) → 경기 → 13일(7차) → 경기 → 14일(결승) 버튼이 매번 뜨는가.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/league-late-rounds.png 1280 720 검증기록/probe/league-late-rounds.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { steps: [] };
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const { ASSET_BASE } = await import('/src/assets/roster.ts');
    const { loadLeagueSettings, LEAGUE_IDS } = await import('/src/app/league.ts');
    const { ensureLeagueSeason } = await import('/src/app/leagueFixtures.ts');
    const { expForLevel } = await import('/src/game/exp.ts');
    const settings = await loadLeagueSettings(ASSET_BASE);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    let c = createStarterCareer('하나', byKey.get('0006'));
    for (const key of ['0009', '0003', '0025', '0094', '0130']) {
      const mon = createStarterOwned(byKey.get(key));
      c.owned.push(mon);
      c.party.push(mon.id);
    }
    c.owned = c.owned.map((mon) => ({ ...mon, level: 18, exp: expForLevel(byKey.get(mon.speciesKey).no, 18) }));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.player = { ...c.player, season: 2, day: 1, period: '낮', money: 1000, rank: '주니어' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '2:2', lastSeenKey: '2:2', champion: '레드' };
    c = ensureLeagueSeason(c, settings);
    const fixturesByLeague = {};
    for (const id of LEAGUE_IDS) {
      fixturesByLeague[id] = c.league.fixturesByLeague[id].map((f) => (f.round <= 5 ? { ...f, played: true, winner: f.home === 'player' || f.away === 'player' ? 'player' : f.home } : f));
    }
    c.league = { ...c.league, week: 5, fixturesByLeague, simulatedDays: [1, 3, 5, 8, 10] };
    // 시즌 도중 등급이 바뀐 세이브 (개발자 HUD 설정·스토리 승급 등): 경기표는 주니어, 등급은 슈퍼
    c.player = { ...c.player, day: 11, period: '밤', rank: window.__rank ?? '슈퍼' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(1500);
    const closePopups = async () => { for (let i = 0; i < 8; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .news-popup [data-action="close"], [data-action="news-close"], .sponsor-overlay [data-action="sponsor-close"]')?.click(); await wait(250); } };
    const skipDay = async (to) => {
      await closePopups();
      farm.onMenuSelect('manage', '날짜 넘기기');
      (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000))?.click();
      await until(async () => (await store.load(0)).player.day === to, 20000);
      await wait(3500);
      await closePopups();
    };
    const button = () => { const m = farmEl.querySelector('.home-match'); return m && !m.hidden ? m.querySelector('.home-match-label')?.textContent : null; };
    const playSeries = async () => {
      farmEl.querySelector('.home-match').click();
      for (let g = 0; g < 2; g++) {
        await until(() => document.querySelector('.friendly-screen'), 15000);
        await wait(500);
        for (const card of [...document.querySelectorAll('.friendly-card[data-id]')].slice(0, 3)) { card.click(); await wait(60); }
        (await until(() => { const b = document.querySelector('.friendly-start'); return b && !b.disabled ? b : null; }, 4000))?.click();
        const game = await until(() => (window.__pbl.game && !document.querySelector('.friendly-screen') ? window.__pbl.game : null), 20000);
        await wait(400);
        game.over = true; game.winnerSide = 0; game.overTicks = 9999;
      }
      (await until(() => document.querySelector('[data-action="confirm"]'), 15000))?.click();
      await until(() => !farmEl.hidden, 15000);
      await wait(2500);
      await closePopups();
    };
    const snap = async (label) => {
      const s = await store.load(0);
      const mine = s.league.fixturesByLeague.junior.filter((f) => f.home === 'player' || f.away === 'player').map((f) => `${f.round}@${f.day}${f.played ? '✓' : ''}`);
      info.steps.push({ label, day: s.player.day, period: s.player.period, button: button(), mine: mine.join(' '), final: s.league.final ?? null, story: s.story?.active ?? null });
    };
    await skipDay(12);
    await snap('day12');
    checks.round6 = /6차전/.test(button() ?? '');
    if (checks.round6) await playSeries();
    await snap('after6');
    await skipDay(13);
    await snap('day13');
    checks.round7 = /7차전/.test(button() ?? '');
    if (checks.round7) await playSeries();
    await snap('after7');
    await skipDay(14);
    await snap('day14');
    checks.final = /결승/.test(button() ?? '');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
