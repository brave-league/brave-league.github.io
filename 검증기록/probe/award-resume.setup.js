// 결승 뒤 못 본 시상식 다시 열기 (2026-10-30 제보: 슈퍼리그 결승 뒤 새 배포 알림 → 시상식 없이 넘어감, 보상은 들어옴)
// 세이브에 flags.pendingLeagueAward 가 남아 있으면 목장이 조용할 때 시상식을 연다 → 닫으면 표시가 지워지고, 다시 들어와도 안 열린다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/award-resume.png 1280 720 검증기록/probe/award-resume.setup.js 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    c.story = { active: null, done: Object.fromEntries(stories.filter((s) => !s.id.startsWith('ending-')).map((s) => [s.id, { at: 0, count: 1 }])) };
    c.flags = {
      ...c.flags,
      tutorialStarted: true,
      tutorialDone: true,
      exploredOnce: true,
      'leagueAutoLossFix:v1': true,
      pendingLeagueAward: JSON.stringify({ league: 'super', winnerId: 'player', runnerUpId: 'trainer-9', promotion: null, ending: false }),
    };
    c.player = { ...c.player, rank: '하이퍼', season: 3, day: 2, period: '낮' };
    c.news = { items: [], lastWeekKey: '3:1', lastSeenKey: '3:1', champion: '레드' };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(3)), decided: true };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const award = await until(() => document.querySelector('.league-award'), 20000);
    info.text = award?.textContent?.slice(0, 120);
    checks.awardResumed = Boolean(award) && /슈퍼 리그/.test(info.text ?? '');
    // 끝까지 넘기기 (클릭으로 다음 장면 → 닫힘)
    for (let i = 0; i < 20 && document.querySelector('.league-award'); i++) {
      document.querySelector('.league-award')?.click();
      await wait(400);
    }
    checks.closed = !document.querySelector('.league-award');
    await wait(500);
    const saved = await store.load(0);
    checks.flagCleared = !('pendingLeagueAward' in (saved?.flags ?? {})) && !('pendingLeagueAward' in window.__pbl.career.flags);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
