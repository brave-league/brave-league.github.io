// 날짜 넘기기 뒤 '하루 시작' 스토리 · 아이템 선택지 (2026-10-26)
// 시험용 스토리 하나(dayStart, 4일)로 바꿔 끼우고: 3일 → 날짜 넘기기 → 스토리 시작 → 아이템 선택지에서 고른 도구가 가방에.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/skipday-story-itemchoice.png 1280 720 검증기록/probe/skipday-story-itemchoice.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    const story = {
      id: 'probe-day4', title: 'probe', enabled: true, priority: 999, repeat: 'once',
      trigger: { timing: 'dayStart', dayMin: 4, dayMax: 4 },
      steps: [
        { id: 'a1', kind: 'say', speaker: '유리', text: '4일 아침이야.' },
        { id: 'a2', kind: 'itemChoice', title: '하나 가져가', style: 'cards', variable: 'picked', popup: true, items: [{ item: 'oranberry', qty: 2 }, { item: 'leftovers', qty: 1 }] },
        { id: 'a3', kind: 'say', speaker: '유리', text: '{var:picked:label} 골랐네.' },
      ],
    };
    const realFetch = window.fetch;
    window.fetch = (input, init) => String(input).includes('data/stories.json')
      ? Promise.resolve(new Response(JSON.stringify({ version: 1, stories: [story] }), { headers: { 'Content-Type': 'application/json' } }))
      : realFetch(input, init);
    (await import('/src/app/story/storyData.ts')).forgetStoryCache();
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮' };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    checks.noStoryOnDay3 = !document.querySelector('.story-dialog-overlay:not([hidden])');
    const menu = farm.querySelector('.home-menu');
    menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
    await wait(100);
    menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="날짜 넘기기"]')?.click();
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000))?.click();
    const line = await until(() => document.querySelector('.story-dialog-overlay:not([hidden])'), 20000);
    checks.storyAfterSkip = Boolean(line);
    info.day = window.__pbl.career.player.day;
    // 대사 넘기기 → 아이템 카드
    for (let i = 0; i < 20 && !document.querySelector('.story-choice-overlay'); i++) {
      const overlay = document.querySelector('.story-dialog-overlay:not([hidden])');
      if (overlay) { overlay.click(); await wait(60); overlay.click(); }
      await wait(250);
    }
    const choice = await until(() => {
      const node = document.querySelector('.story-choice-overlay');
      return node && node.style.visibility !== 'hidden' ? node : null;
    }, 8000);
    checks.itemCards = choice?.querySelectorAll('.story-choice-card').length === 2 && choice.querySelectorAll('.story-choice-item').length === 2;
    info.labels = [...(choice?.querySelectorAll('.story-choice-label') ?? [])].map((n) => n.textContent);
    choice?.querySelector('.story-choice-card[data-value="leftovers"]')?.click();
    const popup = await until(() => document.querySelector('.story-item-overlay'), 5000);
    checks.itemPopup = /먹다남은음식/.test(popup?.textContent ?? '');
    popup?.querySelector('button')?.click();
    const after = await until(() => /먹다남은음식 골랐네/.test(document.querySelector('.story-dialog-overlay:not([hidden])')?.textContent ?? '') || null, 8000);
    checks.labelVar = Boolean(after);
    checks.gotItem = (window.__pbl.career.inventory?.leftovers ?? 0) === 1 && !(window.__pbl.career.inventory?.oranberry);
    window.fetch = realFetch;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
