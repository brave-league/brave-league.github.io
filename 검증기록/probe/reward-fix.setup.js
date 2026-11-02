// 온라인 리그 W44 2위 상금 보정 (2026-11-02, src/app/onlineLeague.ts ONLINE_REWARD_FIXES · main.ts applyOnlineRewardFixes)
// 가짜 서버(window.__pblOnlineFake)로 돈다 — 실서버에는 쓰지 않는다.
// window.__rfCase:
//   'old' (기본) 예전 빌드로 W44 2위 보상(40,000G)을 받은 세이브 → 화면을 열면 360,000G 한 번, 다시 열면 없음
//   'new' 아직 W44 보상을 안 받은 2위 → 새 보상표로 400,000G를 받고 받은 돈이 기록되며, 보정은 붙지 않음
// 실행: 파일 맨 앞에 window.__rfCase = '...'; 를 붙인 사본으로
//   PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs <png> 1280 720 <사본> 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const v = await fn();
      if (v) return v;
      await wait(50);
    }
    return null;
  };
  const CASE = window.__rfCase ?? 'old';
  const checks = {};
  const info = { case: CASE };
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  const q = (sel) => document.querySelector(sel);
  const alertText = () => q('.sky-dialog')?.textContent ?? '';
  const closeAlert = async () => {
    q('.sky-dialog [data-answer="ok"]')?.click();
    q('.sky-dialog [data-answer="yes"]')?.click();
    await wait(300);
  };
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const ol = await import('/src/app/onlineLeague.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));

    // ---- 조건 (모듈) ----
    const fix = ol.ONLINE_REWARD_FIXES.find((f) => f.id === '2026-W44-rank2');
    checks.fixData = Boolean(fix) && fix.season === '2026-W44' && fix.rank === 2 && fix.money === 360000 && ol.ONLINE_REWARD_FIXES.length === 1;
    const base = { flags: {} };
    const withFlags = (flags) => ({ ...base, flags });
    checks.listOld = ol.rewardFixesToCheck(withFlags({ 'onlineReward:2026-W44': true })).length === 1;
    checks.listNotClaimed = ol.rewardFixesToCheck(withFlags({})).length === 0;
    checks.listOtherSeason = ol.rewardFixesToCheck(withFlags({ 'onlineReward:2026-W45': true })).length === 0;
    checks.listNewBuild = ol.rewardFixesToCheck(withFlags({ 'onlineReward:2026-W44': true, 'onlineRewardMoney:2026-W44': 400000 })).length === 0;
    checks.listAlreadyFixed = ol.rewardFixesToCheck(withFlags({ 'onlineReward:2026-W44': true, 'onlineRewardFix:2026-W44-rank2': true })).length === 0;
    const rec = (rank, games, season = '2026-W44') => ({ season, rank, rating: 1100, games });
    checks.appliesRank2 = ol.rewardFixApplies(fix, rec(2, 5), 5);
    checks.notRank1 = !ol.rewardFixApplies(fix, rec(1, 5), 5);
    checks.notRank3 = !ol.rewardFixApplies(fix, rec(3, 5), 5);
    checks.notFewGames = !ol.rewardFixApplies(fix, rec(2, 4), 5);
    checks.notNoRecord = !ol.rewardFixApplies(fix, null, 5);
    checks.notOtherSeason = !ol.rewardFixApplies(fix, rec(2, 5, '2026-W45'), 5);

    // ---- 세이브 ----
    const c = createStarterCareer('하나', byKey.get('0004'), new Date(), 'female');
    for (const key of ['0007', '0001', '0025', '0133', '0143', '0035']) {
      const mon = createStarterOwned(byKey.get(key));
      mon.level = 50;
      c.owned.push(mon);
      if (c.party.length < 6) c.party.push(mon.id);
    }
    c.flags = { ...c.flags, tutorialStarted: true, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    if (CASE === 'old') c.flags['onlineReward:2026-W44'] = true;
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    c.story = { active: null, done: Object.fromEntries(stories.filter((s) => !s.id.startsWith('ending-')).map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '3:1', lastSeenKey: '3:1', champion: '레드' };
    c.player = { ...c.player, rank: '브레이브', season: 3, day: 2, period: '낮', money: 1000 };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(3)), decided: true };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);

    // ---- 가짜 서버: 지금은 W45, W44 에 나는 2위 ----
    const fake = ol.createFakeOnlineLeague();
    fake.now = new Date('2026-11-02T12:00:00+09:00');
    fake.minGamesForReward = 5;
    const team = ol.rosterSnapshot(['0006', '0009', '0003', '0026', '0094', '0130'].map((k) => createStarterOwned(byKey.get(k))));
    fake.addPlayer({ userId: 'rival', name: '라이벌', team }, 1000);
    const r = (rating) => ({ rating, wins: 5, losses: 0, games: 5, defWins: 0, defLosses: 0 });
    fake.ratings.set('2026-W44|rival', r(1200));
    fake.ratings.set('2026-W44|me', r(1100));
    if (CASE === 'old') {
      // 예전 빌드에서 이미 받았다: 서버에는 받은 기록, 세이브에는 onlineReward 표시만
      fake.claims.add('2026-W44');
      fake.claimRecords.set('2026-W44', { season: '2026-W44', rank: 2, rating: 1100, games: 5 });
    }
    window.__pblOnlineFake = fake;

    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 6; i++) { q('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    const icon = await until(() => q('.home-hud-online'), 5000);
    const money0 = window.__pbl.career.player.money;
    icon.click();

    if (CASE === 'old') {
      await until(() => q('.sky-dialog'), 10000);
      info.alert = alertText();
      checks.fixShown = /보상 보정/.test(info.alert) && /360,000G/.test(info.alert);
      await closeAlert();
      await until(() => q('.ol-me-rating'), 8000);
      await wait(400);
      info.money = [money0, window.__pbl.career.player.money];
      checks.moneyPlus360k = window.__pbl.career.player.money === money0 + 360000;
      checks.fixFlag = window.__pbl.career.flags['onlineRewardFix:2026-W44-rank2'] === true;
      const saved = await store.load(0);
      checks.saved = saved?.player.money === money0 + 360000 && saved?.flags['onlineRewardFix:2026-W44-rank2'] === true;
      // 다시 열면 아무것도 없다
      q('[data-action="ol-close"]').click();
      await wait(400);
      q('.home-hud-online').click();
      await until(() => q('.ol-me-rating'), 8000);
      await wait(800);
      checks.onceOnly = !q('.sky-dialog') && window.__pbl.career.player.money === money0 + 360000;
    } else {
      await until(() => q('.sky-dialog'), 10000);
      info.alert = alertText();
      checks.claimShown = /2위/.test(info.alert) && /400,000G/.test(info.alert);
      await closeAlert();
      await wait(800);
      info.secondAlert = alertText();
      checks.noFixAlert = !/보상 보정/.test(info.secondAlert);
      await closeAlert();
      await until(() => q('.ol-me-rating'), 8000);
      await wait(400);
      info.money = [money0, window.__pbl.career.player.money];
      checks.moneyPlus400k = window.__pbl.career.player.money === money0 + 400000;
      checks.moneyFlag = window.__pbl.career.flags['onlineRewardMoney:2026-W44'] === 400000;
      checks.noFixFlag = !window.__pbl.career.flags['onlineRewardFix:2026-W44-rank2'];
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
