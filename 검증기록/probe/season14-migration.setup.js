// 한 계절 21일 → 14일 세이브 옮기기 (2026-10-27, src/app/seasonMigration.ts)
// 1) 규칙: 프리시즌 15~21일 → 14일 낮 · 정규시즌은 경기표를 새 날로, 내 다음 경기 날을 넘지 않게 · 결승 전후 → 14일
//    승급한 날·스토리 완료 날 ×21 → ×14 · 알·탐험 남은 일수 유지 · 두 번 옮기지 않음 · 새 세이브는 그대로
// 2) 화면: 여름 12일(금) 밤, 5라운드까지 치름(예전 6라운드 = 13일) → 불러오면 12일 낮 6차전 버튼, 그날 CPU 경기도 치러짐
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/season14-migration.png 1280 720 검증기록/probe/season14-migration.setup.js 500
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
    const { loadLeagueSettings, LEAGUE_IDS } = await import('/src/app/league.ts');
    const { ensureLeagueSeason } = await import('/src/app/leagueFixtures.ts');
    const { migrateSeasonLength, oldAbsoluteToNew, SEASON14_FLAG } = await import('/src/app/seasonMigration.ts');
    const { absoluteDay } = await import('/src/app/gameTime.ts');
    const { explorationDaysLeft } = await import('/src/app/exploration.ts');
    const { hatcheryRemainingDays } = await import('/src/app/hatchery.ts');
    const settings = await loadLeagueSettings(ASSET_BASE);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const OLD = [2, 4, 6, 9, 11, 13, 16];
    // 예전 달력 세이브: 표시 없음, 경기표는 예전 날
    const oldCareer = (season, day, period, playedRounds = 0) => {
      let c = createStarterCareer('하나', byKey.get('0006'));
      const { [SEASON14_FLAG]: _drop, ...flags } = c.flags;
      c.flags = { ...flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
      c.player = { ...c.player, season, day: 1, period: '낮', rank: '주니어' };
      c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
      c.news = { items: [], lastWeekKey: `${season}:3`, lastSeenKey: `${season}:3`, champion: '레드' };
      c = ensureLeagueSeason(c, settings);
      if (c.league.fixturesByLeague) {
        const fixturesByLeague = {};
        for (const id of LEAGUE_IDS) {
          fixturesByLeague[id] = (c.league.fixturesByLeague[id] ?? []).map((f) => {
            const old = { ...f, day: OLD[f.round - 1] };
            if (f.round > playedRounds) return old;
            const mine = f.home === 'player' || f.away === 'player';
            return { ...old, played: true, winner: mine ? 'player' : f.home };
          });
        }
        c.league = { ...c.league, week: playedRounds, fixturesByLeague, simulatedDays: OLD.filter((d) => d <= day && OLD.indexOf(d) < playedRounds) };
      }
      c.player = { ...c.player, day, period };
      return c;
    };

    // ── 1) 규칙 ──
    const spring = migrateSeasonLength(oldCareer(1, 18, '밤'));
    checks.springClamp = spring.player.day === 14 && spring.player.period === '낮' && spring.flags[SEASON14_FLAG] === true;
    const springEarly = migrateSeasonLength(oldCareer(1, 9, '황혼'));
    checks.springKeep = springEarly.player.day === 9 && springEarly.player.period === '황혼';

    const b = migrateSeasonLength(oldCareer(2, 9, '황혼', 4));
    info.b = { day: b.player.day, period: b.player.period, sim: b.league.simulatedDays, days: [...new Set(b.league.fixturesByLeague.junior.map((f) => `${f.round}:${f.day}`))] };
    checks.leagueKeepDay = b.player.day === 9 && b.player.period === '황혼';
    checks.fixturesRemapped = Object.values(b.league.fixturesByLeague).every((list) => list.every((f) => f.day === [1, 3, 5, 8, 10, 12, 13][f.round - 1]));
    checks.simulatedRemapped = JSON.stringify(b.league.simulatedDays) === '[1,3,5,8]';

    const c12 = migrateSeasonLength(oldCareer(2, 12, '밤', 5));
    info.c12 = { day: c12.player.day, period: c12.player.period };
    checks.pulledOntoMatchDayMorning = c12.player.day === 12 && c12.player.period === '낮';
    const today = migrateSeasonLength(oldCareer(2, 9, '낮', 3)); // 예전 4라운드(9일) 당일 → 새 8일 경기날
    info.today = { day: today.player.day, period: today.player.period };
    checks.matchDayToday = today.player.day === 8 && today.player.period === '낮';
    const allDone = migrateSeasonLength(oldCareer(2, 17, '황혼', 7));
    checks.afterRoundsToFinalDay = allDone.player.day === 14 && allDone.player.period === '낮';
    const finalDay = migrateSeasonLength(oldCareer(2, 20, '황혼', 7));
    checks.finalDayKeepsPeriod = finalDay.player.day === 14 && finalDay.player.period === '황혼';
    const award = migrateSeasonLength(oldCareer(2, 21, '밤', 7));
    checks.awardDay = award.player.day === 14 && award.player.period === '밤';

    // 절대 일: 여름 20일 승급(예전 41) → 여름 14일(새 28)
    const promoted = oldCareer(3, 2, '낮');
    promoted.player.promotedAt = 41;
    promoted.story.done['story-6'] = { at: 30, count: 1 }; // 여름 9일
    const p = migrateSeasonLength(promoted);
    checks.promotedAt = p.player.promotedAt === 28 && p.player.promotedAt === absoluteDay({ player: { season: 2, day: 14 } });
    checks.storyAt = p.story.done['story-6'].at === absoluteDay({ player: { season: 2, day: 9 } });
    checks.absHelper = oldAbsoluteToNew(0) === 0 && oldAbsoluteToNew(21) === 14 && oldAbsoluteToNew(22) === 15;

    // 알: 봄 10일, 봄 19일 부화(남은 9일) → 새 달력 남은 9일
    const egg = oldCareer(1, 10, '낮');
    egg.hatchery = { eggs: [{ id: 'e1', slot: 0, startSeason: 1, startDay: 8, hatchSeason: 1, hatchDay: 19 }] };
    const e = migrateSeasonLength(egg);
    info.egg = e.hatchery.eggs[0];
    checks.eggRemaining = hatcheryRemainingDays(e, e.hatchery.eggs[0]) === 9 && e.hatchery.eggs[0].hatchSeason === 2 && e.hatchery.eggs[0].hatchDay === 5;

    // 탐험: 봄 18일, 17일 출발 · 20일 귀환(남은 2일) → 14일, 남은 2일
    const ex = oldCareer(1, 18, '낮');
    const monId = ex.owned[0].id;
    ex.owned[0] = { ...ex.owned[0], exploring: true };
    ex.explorations = [{ kind: 'normal', monId, season: 1, departDay: 17, returnDay: 20 }];
    const x = migrateSeasonLength(ex);
    info.exploration = x.explorations[0];
    checks.explorationRemaining = explorationDaysLeft(x, monId) === 2;

    checks.onlyOnce = migrateSeasonLength(spring) === spring;
    const fresh = createStarterCareer('둘', byKey.get('0004'));
    checks.newSaveFlagged = fresh.flags[SEASON14_FLAG] === true && migrateSeasonLength(fresh) === fresh;

    // ── 2) 화면: 여름 12일 밤 · 5라운드까지 · CPU 6라운드(예전 13일)는 아직 ──
    const live = oldCareer(2, 12, '밤', 5);
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(live);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(2500);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(200); }
    const saved = await store.load(0);
    const cpuRound6 = Object.values(saved.league.fixturesByLeague).flatMap((list) => list ?? []).filter((f) => f.round === 6 && f.home !== 'player' && f.away !== 'player');
    info.live = { day: saved.player.day, period: saved.player.period, sim: saved.league.simulatedDays, cpu6Played: cpuRound6.filter((f) => f.played).length, cpu6: cpuRound6.length };
    checks.liveDay = saved.player.day === 12 && saved.player.period === '낮' && saved.flags[SEASON14_FLAG] === true;
    checks.liveCpuCaughtUp = cpuRound6.length > 0 && cpuRound6.every((f) => f.played && f.day === 12) && saved.league.simulatedDays.includes(12);
    const match = farmEl.querySelector('.home-match');
    info.button = match?.querySelector('.home-match-label')?.textContent;
    checks.liveMatchButton = Boolean(match) && !match.hidden && /6차전/.test(info.button ?? '');
    checks.liveHud = farmEl.querySelector('.pobre-hud-day')?.textContent === '12일(금)';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
