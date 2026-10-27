window.__case = 'day21';
// 스폰서 강제 팝업 (2026-10-27)
// window.__case = 'late'  : 업데이트 전 세이브(스폰서 기록 없음) · 여름 5일 → 불러오면 '업데이트' 안내와 함께 팝업 → 계약
// window.__case = 'day21' : 봄 14일(마지막 날) · 아직 안 정함 → 팝업 · [계약 거절] → 정규시즌 아이콘은 안내만
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/sponsor-late.png 1280 720 검증기록/probe/sponsor-late.setup.js 400
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { case: window.__case };
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const sp = await import('/src/app/sponsor.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const late = window.__case === 'late';
    let c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.player = { ...c.player, season: late ? 2 : 1, day: late ? 5 : 14, period: '낮', money: 5000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: `${c.player.season}:3`, lastSeenKey: `${c.player.season}:3`, champion: '레드' };
    if (!late) c = sp.ensureSponsorBundle(c).career; // 봄 묶음은 이미 있음 (안 정함)
    delete c.sponsor?.lateAllowed;
    if (late) delete c.sponsor;
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    // 경기일 안내 등 다른 팝업이 먼저 뜨면 닫는다
    const screen = await until(async () => {
      document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
      return document.querySelector('.sponsor-overlay');
    }, 20000);
    checks.forcedOpen = Boolean(screen);
    info.notice = screen?.querySelector('.sponsor-notice')?.textContent;
    checks.notice = late ? /업데이트/.test(info.notice ?? '') : /프리시즌 마지막 날/.test(info.notice ?? '');
    checks.refuseButton = Boolean(screen?.querySelector('[data-action="sponsor-refuse"]'));
    await wait(500);
    if (window.__shot) return { checks, info };
    if (late) {
      screen.querySelector('.sponsor-card[data-sponsor="devon"]').click();
      await wait(100);
      screen.querySelector('[data-action="sponsor-contract"]').click();
      (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 3000)).click();
      await wait(500);
      const saved = await store.load(0);
      checks.lateContracted = JSON.stringify(saved.sponsor.contracts) === '["devon"]' && saved.sponsor.decided && !saved.sponsor.lateAllowed;
      document.querySelector('.sponsor-overlay [data-action="sponsor-close"]').click();
      await wait(300);
      // 이제 정규시즌: 아이콘은 현황만 (계약 탭 버튼 꺼짐)
      farmEl.querySelector('[data-home-hud-sponsor]').click();
      const again = await until(() => document.querySelector('.sponsor-overlay'), 4000);
      checks.regularShowsStatus = Boolean(again?.querySelector('.sponsor-tab.is-active[data-tab="status"]')) && again.querySelectorAll('.sponsor-row').length === 1;
    } else {
      screen.querySelector('[data-action="sponsor-refuse"]').click();
      (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 3000)).click();
      await until(() => !document.querySelector('.sponsor-overlay'), 4000);
      let saved = await store.load(0);
      checks.refused = saved.sponsor.decided && saved.sponsor.contracts.length === 0;
      await wait(1500);
      checks.noReopen = !document.querySelector('.sponsor-overlay');
      // 정규시즌으로 넘긴 세이브: 아이콘 → 안내만
      const summer = sp.ensureSponsorBundle({ ...saved, player: { ...saved.player, season: 2, day: 2 } }).career;
      window.__pbl.farm && (await (async () => {
        // 같은 세션에서 날짜를 바꾸는 대신 규칙으로 확인
        info.summer = { canPick: sp.canPickSponsor(summer), contracts: summer.sponsor.contracts.length };
      })());
      checks.summerNoPick = !sp.canPickSponsor(summer) && summer.sponsor.contracts.length === 0;
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
