// 복구 코드 'final' (2026-10-26): 결승을 놓치고 가을로 넘어간 세이브만 여름 14일 낮(결승날, 2026-10-27 예전 20일)로 되돌리고 결승을 다시 짠다.
// - 대상: 가을 1일, 여름 리그 1위, 결승은 나 없이 CPU 끼리 끝남 → 설정에 'final' → 확인 → 여름 14일 낮 · 결승 버튼
// - 안전장치: 틀린 코드 · 리그 기록 없는 세이브 · 1·2위 아님 · 두 번째 사용 → 바뀌지 않음
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/repair-final.png 1280 720 검증기록/probe/repair-final.setup.js 500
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
    const { repairMissedFinal } = await import('/src/app/leagueFinal.ts');
    const settings = await loadLeagueSettings(ASSET_BASE);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const leagueCareer = (playerWins) => {
      let c = createStarterCareer('하나', byKey.get('0006'));
      c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
      c.player = { ...c.player, season: 2, day: 1, period: '낮', rank: '주니어' };
      c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
      c = ensureLeagueSeason(c, settings);
      const records = {};
      const add = (id, win) => { const r = records[id] ?? { played: 0, wins: 0, losses: 0, draws: 0, points: 0 }; r.played++; if (win) { r.wins++; r.points += 3; } else r.losses++; records[id] = r; };
      const fixtures = c.league.fixturesByLeague.junior.map((f) => {
        const mine = f.home === 'player' || f.away === 'player';
        const winner = mine ? (playerWins ? 'player' : (f.home === 'player' ? f.away : f.home)) : f.home;
        add(winner, true);
        add(winner === f.home ? f.away : f.home, false);
        return { ...f, played: true, winner };
      });
      const top = Object.entries(records).filter(([id]) => id !== 'player').sort((a, b) => b[1].points - a[1].points).slice(0, 2).map(([id]) => id);
      c.player = { ...c.player, season: 3, day: 1, period: '낮' };
      c.news = { items: [], lastWeekKey: '3:1', lastSeenKey: '3:1', champion: '레드' };
      c.league = { ...c.league, week: 7, fixturesByLeague: { ...c.league.fixturesByLeague, junior: fixtures }, standingsByLeague: { ...c.league.standingsByLeague, junior: records }, standings: records,
        final: { league: 'junior', season: 2, home: top[0], away: top[1], playerIn: false, played: true, winner: top[0], runnerUp: top[1] } };
      return c;
    };

    // 규칙 함수 안전장치
    const fresh = createStarterCareer('둘', byKey.get('0004'));
    fresh.player = { ...fresh.player, season: 3, day: 1 };
    info.noLeague = repairMissedFinal(fresh, settings);
    checks.otherUserUntouched = 'reason' in info.noLeague;
    const loser = leagueCareer(false);
    info.notTop2 = repairMissedFinal(loser, settings);
    checks.notTop2Refused = 'reason' in info.notTop2 && /1·2위/.test(info.notTop2.reason);
    const inSeason = { ...leagueCareer(true), player: { ...leagueCareer(true).player, season: 2, day: 13 } };
    checks.beforeFinalRefused = 'reason' in repairMissedFinal(inSeason, settings);

    // 대상 세이브: 실제 화면
    const target = leagueCareer(true);
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(target);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1000);
    for (let i = 0; i < 4; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(200); }
    const openSettings = async () => {
      farmEl.querySelector('.home-settings, [data-home-settings], .home-gear, [aria-label="설정"]')?.click();
      return until(() => document.querySelector('.settings-overlay [data-setting="repair-code"]'), 4000);
    };
    let input = await openSettings();
    if (!input) {
      // 톱니바퀴 선택자를 못 찾으면 직접 연다
      const { SettingsPopup } = await import('/src/ui/settingsPopup.ts');
      info.settingsFallback = true;
    }
    checks.inputShown = Boolean(input);
    const enter = async (code) => {
      input = document.querySelector('.settings-overlay [data-setting="repair-code"]');
      input.value = code;
      document.querySelector('.settings-overlay [data-action="settings-repair"]').click();
      await wait(300);
    };
    await enter('wrong');
    info.wrong = document.querySelector('.settings-repair-message')?.textContent;
    checks.wrongCode = /올바르지 않은/.test(info.wrong ?? '') && (await store.load(0)).player.season === 3;
    await enter('final');
    const confirm = await until(() => document.querySelector('.sky-dialog-message'), 4000);
    info.confirm = confirm?.textContent;
    document.querySelector('.sky-dialog [data-answer="yes"]').click();
    await until(() => /결승날로 돌아왔습니다/.test(document.querySelector('.settings-repair-message')?.textContent ?? ''), 8000);
    info.done = document.querySelector('.settings-repair-message')?.textContent;
    const saved = await store.load(0);
    info.after = { season: saved.player.season, day: saved.player.day, period: saved.player.period, final: saved.league.final };
    checks.rewoundToSummer14 = saved.player.season === 2 && saved.player.day === 14 && saved.player.period === '낮';
    checks.finalRedrawn = saved.league.final?.playerIn === true && saved.league.final.played === false;
    checks.keptProgress = saved.owned.length === target.owned.length && saved.player.money === target.player.money;
    await enter('final');
    info.again = document.querySelector('.settings-repair-message')?.textContent;
    checks.onlyOnce = /이미/.test(info.again ?? '');
    document.querySelector('[data-action="settings-close"]')?.click();
    await wait(600);
    const match = farmEl.querySelector('.home-match');
    info.button = match?.querySelector('.home-match-label')?.textContent;
    checks.finalButton = Boolean(match) && !match.hidden && /결승/.test(info.button ?? '');
    info.hud = window.__pbl.farm.hud.getState();
    checks.hudSummer = info.hud.season === '여름' && info.hud.day === 14;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
