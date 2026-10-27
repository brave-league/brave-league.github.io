// 정규 리그 경기 (2026-10-26 보고: '주니어 리그 1차전'이 당일에도 홈 오른쪽 아래에 안 뜬다 — 경기 흐름이 없었다)
// - 여름 1일(월) 낮 (2026-10-27 14일 달력, 예전 2일): 경기 버튼 '주니어 리그 1차전' · 훈련/배틀/외출 잠금 → 출전 화면(3판 2선) → 2판 승(판마다 경험치) → 결과 → 순위표·1,000G·저녁·피로도 +5
// - 부전패(지난 경기) · 예전 자동 처리 세이브를 전승으로 고치기 (규칙 함수)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/league-match.png 1280 720 검증기록/probe/league-match.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const { ASSET_BASE } = await import('/src/assets/roster.ts');
    const { loadLeagueSettings } = await import('/src/app/league.ts');
    const { ensureLeagueSeason } = await import('/src/app/leagueFixtures.ts');
    const lm = await import('/src/app/leagueMatch.ts');
    const settings = await loadLeagueSettings(ASSET_BASE);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const base = () => {
      const c = createStarterCareer('하나', byKey.get('0006'));
      c.owned[0].level = 20;
      for (const key of ['0009', '0003', '0025', '0094', '0130']) {
        const mon = createStarterOwned(byKey.get(key));
        mon.level = 20;
        c.owned.push(mon);
        c.party.push(mon.id);
      }
      c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
      c.player = { ...c.player, season: 2, day: 1, period: '낮', money: 1000, rank: '주니어' };
      c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
      c.news = { items: [], lastWeekKey: '2:1', lastSeenKey: '2:1', champion: '레드' };
      return ensureLeagueSeason(c, settings);
    };

    // ---- 규칙 함수 ----
    const fresh = base();
    const today = lm.leagueMatchToday(fresh);
    info.today = today;
    checks.todayRound1 = Boolean(today) && today.round === 1 && today.day === 1;
    checks.noMatchAtNight = lm.leagueMatchToday({ ...fresh, player: { ...fresh.player, period: '밤' } }) === null;
    checks.noMatchOffDay = lm.leagueMatchToday({ ...fresh, player: { ...fresh.player, day: 2 } }) === null;
    // 부전패: 5일이 되면 1·3일 경기가 패배로
    const missed = lm.forfeitMissedLeagueMatches({ ...fresh, player: { ...fresh.player, day: 5 } });
    const mine = (c) => c.league.fixturesByLeague.junior.filter((f) => f.home === 'player' || f.away === 'player');
    info.forfeit = mine(missed).filter((f) => f.played).map((f) => [f.round, f.winner]);
    const rec = missed.league.standingsByLeague.junior.player;
    checks.forfeitLosses = info.forfeit.length === 2 && info.forfeit.every(([, w]) => w !== 'player') && rec.losses === 2 && rec.points === 0;
    checks.mirrorStandings = missed.league.standings.player.losses === 2;
    // 예전 자동 처리 세이브 고치기: 진 경기 → 승리, 상대 기록도 뒤집힘
    const lostFixture = mine(missed)[0];
    const foeBefore = { ...missed.league.standingsByLeague.junior[lostFixture.home === 'player' ? lostFixture.away : lostFixture.home] };
    const fixed = lm.migrateAutoLeagueLosses(missed);
    const recFixed = fixed.career.league.standingsByLeague.junior.player;
    const foeAfter = fixed.career.league.standingsByLeague.junior[lostFixture.home === 'player' ? lostFixture.away : lostFixture.home];
    info.fixed = { player: recFixed, foeBefore, foeAfter };
    checks.migrateToWins = fixed.changed && recFixed.wins === 2 && recFixed.losses === 0 && recFixed.points === 6 && recFixed.played === 2;
    checks.migrateFoeFlipped = foeAfter.losses === foeBefore.losses + 1 && foeAfter.wins === foeBefore.wins - 1 && foeAfter.played === foeBefore.played;
    checks.migrateOnce = lm.migrateAutoLeagueLosses(fixed.career).changed === false;
    // 예전 버그로 못 치른 지난 경기(안 적힘)도 승리로
    const unplayedPast = lm.migrateAutoLeagueLosses({ ...fresh, player: { ...fresh.player, day: 5 } });
    checks.migrateMissedPastToWins = unplayedPast.career.league.standingsByLeague.junior.player.wins === 2;

    // ---- 실제 화면: 1일 낮 경기 ----
    const c = base();
    c.flags['leagueAutoLossFix:v1'] = true;
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(900);
    const match = farmEl.querySelector('.home-match');
    info.label = [match?.querySelector('.home-match-label')?.textContent, match?.querySelector('.home-match-sub')?.textContent];
    checks.buttonShown = Boolean(match) && !match.hidden && info.label[0] === '주니어 리그 1차전';
    checks.menusLocked = ['training', 'battle', 'outing'].every((id) => farmEl.querySelector(`.home-menu-item[data-menu="${id}"]`)?.classList.contains('is-blocked'));
    match.click();
    const screen = await until(() => document.querySelector('.friendly-screen'), 10000);
    await wait(500);
    checks.screenOpens = Boolean(screen);
    info.tabs = [...document.querySelectorAll('.friendly-tab')].map((t) => t.textContent);
    checks.bestOf3Cells = document.querySelectorAll('.friendly-series-cell').length === 3;
    const playGame = async (win) => {
      const cards = [...document.querySelectorAll('.friendly-card[data-id]')].slice(0, 3);
      for (const card of cards) { card.click(); await wait(60); }
      (await until(() => { const b = document.querySelector('.friendly-start'); return b && !b.disabled ? b : null; }, 4000))?.click();
      const game = await until(() => (window.__pbl.game && !document.querySelector('.friendly-screen') ? window.__pbl.game : null), 20000);
      await wait(500);
      game.over = true;
      game.winnerSide = win ? 0 : 1;
      game.overTicks = 9999;
    };
    await playGame(true);
    await until(() => document.querySelector('.friendly-screen'), 15000);
    await wait(600);
    info.notice = document.querySelector('.friendly-series-notice')?.textContent;
    checks.midSeriesBack = /1차전 승리 · 1승 0패 · 경험치 \+[\d,]+/.test(info.notice ?? '');
    await playGame(true);
    const res = await until(() => document.querySelector('[data-action="confirm"]'), 15000);
    checks.resultShown = Boolean(res);
    await wait(300);
    res.click();
    await until(() => !farmEl.hidden, 15000);
    await wait(1200);
    const saved = await store.load(0);
    const f1 = mine(saved).find((f) => f.round === 1);
    info.after = { fixture: f1, record: saved.league.standingsByLeague.junior.player, money: saved.player.money, period: saved.player.period };
    checks.fixtureWon = f1.played && f1.winner === 'player';
    checks.standingsWin = saved.league.standingsByLeague.junior.player.wins === 1 && saved.league.standings.player.points === 3;
    checks.gold1000 = saved.player.money === 2000;
    checks.evening = saved.player.period === '밤';
    checks.buttonHiddenAfter = farmEl.querySelector('.home-match')?.hidden === true;
    // 이긴 판의 출전 포켓몬은 경험치를 받았고, 시리즈 피로도는 +5
    const gained = saved.owned.filter((mon) => mon.exp > (c.owned.find((o) => o.id === mon.id)?.exp ?? 0));
    info.gained = gained.length;
    checks.expGained = gained.length >= 3;
    checks.fatigue5 = saved.owned.filter((mon) => (mon.fatigue ?? 0) > 0).every((mon) => mon.fatigue === 5);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
