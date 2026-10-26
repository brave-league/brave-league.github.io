// 기권하기 · 날짜 넘기기 (2026-10-26)
// window.__fsCase: 'friendly' (친선전 기권 → 3판 2선 전패·저녁·결과창, 경기일 '날짜 넘기기' 잠금)
//                 'skip' (운영 > 날짜 넘기기: 아니오면 그대로, 예면 다음 날 낮 · 입원 턴 흐름)
// 실행: 파일 앞에 window.__fsCase = '...'; 를 붙인 사본으로
//   PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/forfeit-skipday.png 1280 720 <사본> 400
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
  const CASE = window.__fsCase ?? 'friendly';
  const checks = {};
  const info = { case: CASE };
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  const answer = async (which) => {
    const button = await until(() => document.querySelector(`.sky-dialog [data-answer="${which}"]`), 5000);
    button?.click();
    return Boolean(button);
  };
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    const second = createStarterOwned(byKey.get('0007'));
    c.owned.push(second);
    c.party.push(second.id);
    c.flags = { ...c.flags, tutorialDone: true };
    // 튜토리얼 스토리는 모두 끝낸 것으로 (시험용 화면만 보이게)
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    if (CASE === 'friendly') {
      c.player = { ...c.player, season: 1, day: 6, period: '낮' };
      c.flags['friendlySquad:1'] = [c.owned[0].id, second.id].join(',');
    } else {
      c.player = { ...c.player, season: 1, day: 3, period: '낮' };
      second.hospitalTurns = 3;
    }
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    const menu = farm.querySelector('.home-menu');
    const career = () => window.__pbl.career;

    if (CASE === 'friendly') {
      // 경기일: 날짜 넘기기도 잠긴다
      menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
      await wait(100);
      const skipRow = menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="날짜 넘기기"]');
      checks.skipRowExists = Boolean(skipRow);
      checks.skipLockedOnMatchDay = skipRow?.classList.contains('is-exploring-locked') === true;
      menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
      await wait(100);
      document.querySelector('.home-match')?.click();
      const forfeit = await until(() => document.querySelector('.friendly-forfeit'), 15000);
      checks.forfeitButton = Boolean(forfeit);
      const box = forfeit?.getBoundingClientRect();
      info.forfeitRect = box && { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width) };
      checks.forfeitTopRight = Boolean(box) && box.x > 640 && box.y < 120;
      // 아니오 → 그대로
      forfeit?.click();
      await answer('no');
      await wait(300);
      checks.noKeepsScreen = Boolean(document.querySelector('.friendly-forfeit')) && !document.querySelector('.sky-scene.is-result');
      // 예 → 결과창(패배)
      document.querySelector('.friendly-forfeit')?.click();
      info.confirmText = (await until(() => document.querySelector('.sky-dialog-message'), 3000))?.textContent;
      checks.confirmMentionsSeries = /남은 판도 모두 패배/.test(info.confirmText ?? '');
      await answer('yes');
      const result = await until(() => document.querySelector('.sky-scene.is-result'), 15000);
      checks.resultShown = Boolean(result);
      info.resultText = result?.querySelector('h2, .sky-scene-title')?.textContent;
      checks.screenClosed = !document.querySelector('.friendly-forfeit');
      const { friendlySeries } = await import('/src/app/friendly.ts');
      const series = friendlySeries(career(), 1, 1);
      info.series = series.results;
      checks.allLost = JSON.stringify(series.results) === JSON.stringify(['L', 'L']);
      checks.evening = career().player.period === '밤';
      result?.querySelector('[data-action="confirm"]')?.click();
      checks.backHome = Boolean(await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])') && !document.querySelector('.sky-scene.is-result'), 15000));
      checks.matchButtonGone = Boolean(await until(() => document.querySelector('.home-match')?.hidden !== false, 5000));
      return done();
    }

    // ── 날짜 넘기기 ──
    const openSkip = async () => {
      if (!menu.querySelector('.home-menu-item[data-menu="manage"].is-open')) menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
      await wait(100);
      menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="날짜 넘기기"]')?.click();
    };
    await openSkip();
    info.confirmText = (await until(() => document.querySelector('.sky-dialog-message'), 5000))?.textContent;
    checks.confirmText = /아무것도 하지 않고 하루를 넘깁니다/.test(info.confirmText ?? '') && /진행하시겠습니까/.test(info.confirmText ?? '');
    await answer('no');
    await wait(500);
    checks.noKeepsDay = career().player.day === 3 && career().player.period === '낮';
    await openSkip();
    await answer('yes');
    await until(() => career().player.day === 4, 20000);
    await wait(2500);
    checks.nextDayMorning = career().player.day === 4 && career().player.period === '낮';
    checks.hospitalTicked = (career().owned.find((m) => m.id === second.id)?.hospitalTurns ?? 9) === 0;
    checks.saved = (await store.load(0))?.player.day === 4;
    // 입원했던 포켓몬이 퇴원하면 퇴원 팝업이 목장을 잠깐 멈춘다 (정상). 그 팝업이 없는데 멈춰 있으면 실패.
    info.dischargePopup = Boolean(document.querySelector('[class*="discharge"]'));
    checks.homeUsable = !window.__pbl.farm?.paused || info.dischargePopup;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
