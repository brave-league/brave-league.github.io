// 결승날 14일 (2026-10-27 한 계절 14일, 예전 final-day20): 여름 13일(토, 7차전) 밤, 내 정규 7경기 전승(1위) → 날짜 넘기기로 14일(일)
// → 결승이 생기고 버튼이 뜨며, 일요일이지만 경기일 잠금(훈련·배틀·외출)이 걸린다. 브레이브 1위 챔피언 갱신도 이날.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/final-day14.png 1280 720 검증기록/probe/final-day14.setup.js 600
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
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.player = { ...c.player, season: 2, day: 1, period: '낮', rank: '주니어' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c = ensureLeagueSeason(c, settings);
    const records = {};
    const add = (id, win) => { const r = records[id] ?? { played: 0, wins: 0, losses: 0, draws: 0, points: 0 }; r.played++; if (win) { r.wins++; r.points += 3; } else r.losses++; records[id] = r; };
    const fixtures = c.league.fixturesByLeague.junior.map((f) => {
      const mine = f.home === 'player' || f.away === 'player';
      const winner = mine ? 'player' : f.home;
      add(winner, true);
      add(winner === f.home ? f.away : f.home, false);
      return { ...f, played: true, winner };
    });
    c.player = { ...c.player, day: 13, period: '밤' };
    c.news = { items: [], lastWeekKey: '2:2', lastSeenKey: '2:2', champion: '레드' };
    c.league = { ...c.league, week: 7, simulatedDays: [1, 3, 5, 8, 10, 12, 13], fixturesByLeague: { ...c.league.fixturesByLeague, junior: fixtures }, standingsByLeague: { ...c.league.standingsByLeague, junior: records }, standings: records };
    info.before = { final: c.league.final ?? null, playerRecord: records.player };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(1000);
    farm.onMenuSelect('manage', '날짜 넘기기');
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000))?.click();
    await until(async () => (await store.load(0)).player.day === 14, 20000);
    await wait(4000);
    // 뉴스 등 팝업 닫기
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .news-popup [data-action="close"], [data-action="news-close"]')?.click(); await wait(300); }
    const saved = await store.load(0);
    info.after = { day: saved.player.day, period: saved.player.period, final: saved.league.final ?? null };
    const match = farmEl.querySelector('.home-match');
    info.button = { hidden: match?.hidden, label: match?.querySelector('.home-match-label')?.textContent };
    checks.finalCreated = Boolean(saved.league.final) && saved.league.final.playerIn === true && !saved.league.final.played;
    checks.buttonShown = Boolean(match) && !match.hidden && /결승/.test(info.button.label ?? '');
    info.hud = farmEl.querySelector('.pobre-hud-day')?.textContent;
    checks.sunday = info.hud === '14일(일)';
    // 결승날: 일요일 잠금 대신 경기일 잠금 (훈련도 잠김)
    const blocked = [...farmEl.querySelectorAll('.home-menu-item.is-blocked[data-menu]')].map((el) => el.dataset.menu);
    info.blocked = blocked;
    checks.matchLock = ['training', 'battle', 'outing'].every((id) => blocked.includes(id));
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
