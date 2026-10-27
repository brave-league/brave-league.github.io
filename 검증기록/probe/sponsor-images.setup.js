// 스폰서 강제 팝업이 열리는 순간 후보 로고가 모두 떠 있는지 (2026-10-27 수정 확인)
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const sp = await import('/src/app/sponsor.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    let c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, starterChosen: true, 'leagueAutoLossFix:v1': true };
    delete c.flags['season14:v1'];
    c.player = { ...c.player, season: 4, day: 5, period: '낮', money: 5000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: `${c.player.season}:3`, lastSeenKey: `${c.player.season}:3`, champion: '레드' };
    delete c.sponsor;
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const screen = await until(async () => {
      document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
      return document.querySelector('.sponsor-overlay');
    }, 20000);
    checks.overlay = Boolean(screen);
    info.notice = screen?.querySelector('.sponsor-notice')?.textContent ?? '';
    const imgs = () => [...(screen?.querySelectorAll('.sponsor-card img') ?? [])];
    const measure = () => imgs().map((img) => ({ src: img.src.split('/').pop(), complete: img.complete, nw: img.naturalWidth, w: img.getBoundingClientRect().width }));
    info.atOpen = measure();
    checks.cards = imgs().length === 8;
    checks.allLoadedAtOpen = info.atOpen.length === 8 && info.atOpen.every((img) => img.complete && img.nw > 0);
    checks.visibleAtOpen = info.atOpen.every((img) => img.w > 0);
    await wait(250);
    info.after250 = measure();
    checks.allLoaded250 = info.after250.every((img) => img.complete && img.nw > 0);
    info.saved = (await store.load(0))?.sponsor;
    // 현황/업그레이드 탭도 그림이 있는지
    screen?.querySelector('[data-tab="upgrade"]')?.click();
    await wait(100);
    checks.upgradeTab = Boolean(screen?.querySelector('.sponsor-overlay, .sponsor-panel'));
    if (window.__shot) return { checks, info };
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
