window.__stopAt = 'summer';
// 운영 탭 정리 (2026-10-27): 순위표·뉴스를 HUD 왼쪽 아이콘(일정 옆)으로. 글자는 그림 바로 밑 두꺼운 도트 글씨.
// 일정표 왼쪽 위에 프리시즌(봄·가을)/정규시즌(여름·겨울).
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/hud-shortcuts.png 1280 720 검증기록/probe/hud-shortcuts.setup.js 500
// window.__stopAt = 'spring' | 'summer' 이면 그 계절 일정표를 띄운 채 사진 (hud-shortcuts-*.setup.js)
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  const rect = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
  const overlap = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const season = window.__stopAt === 'summer' ? 2 : 1;
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.player = { ...c.player, season, day: 3, period: '낮' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: `${season}:1`, lastSeenKey: `${season}:1`, champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    for (let i = 0; i < 4; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(200); }

    const openSchedule = async () => {
      farmEl.querySelector('[data-home-hud-calendar]').click();
      return until(() => document.querySelector('.schedule-screen'), 8000);
    };
    if (window.__stopAt === 'farm') return { farm: true };
    if (window.__stopAt) {
      await openSchedule();
      await wait(600);
      return { phase: document.querySelector('[data-season-phase]')?.textContent };
    }

    // 아이콘 3개: 왼쪽부터 뉴스 · 순위표 · 일정, HUD 왼쪽, 겹치지 않음
    const news = farmEl.querySelector('[data-home-hud-news]');
    const standings = farmEl.querySelector('[data-home-hud-standings]');
    const calendar = farmEl.querySelector('[data-home-hud-calendar]');
    const hud = farmEl.querySelector('.pobre-hud, [class*="pobre"]');
    info.rects = { news: news && rect(news), standings: standings && rect(standings), calendar: calendar && rect(calendar), hud: hud && rect(hud) };
    checks.threeIcons = Boolean(news && standings && calendar);
    checks.order = info.rects.news.r <= info.rects.standings.l && info.rects.standings.r <= info.rects.calendar.l;
    checks.leftOfHud = !hud || info.rects.calendar.r <= info.rects.hud.l + 2;
    const body = rect(document.body);
    checks.onScreen = [news, standings, calendar].every((e) => { const r = rect(e); return r.l >= body.l && r.t >= body.t; });
    // 글자는 그림 바로 밑 + 두꺼운 테두리
    info.labels = [news, standings, calendar].map((b) => {
      const img = b.querySelector('img');
      const label = b.querySelector('.home-hud-shortcut-label');
      return { text: label.textContent, below: rect(label).t >= rect(img).b - 6, stroke: getComputedStyle(label).webkitTextStrokeWidth, loaded: img.complete && img.naturalWidth > 0 };
    });
    checks.labels = JSON.stringify(info.labels.map((l) => l.text)) === JSON.stringify(['뉴스', '순위표', '일정']);
    checks.labelsBelow = info.labels.every((l) => l.below);
    checks.thickOutline = info.labels.every((l) => parseFloat(l.stroke) >= 3);
    checks.imagesLoaded = info.labels.every((l) => l.loaded);

    // 운영 탭은 4칸, 순위표·뉴스 없음
    const rows = [...farmEl.querySelectorAll('.home-menu-item[data-menu="manage"] .home-menu-row')].map((r) => r.dataset.item);
    info.manageRows = rows;
    checks.manageFour = JSON.stringify(rows) === JSON.stringify(['포켓몬센터', '목장', '알 부화장', '날짜 넘기기']);

    // 누르면 열린다
    standings.click();
    checks.standingsOpens = Boolean(await until(() => document.querySelector('.standings-screen'), 8000));
    await wait(300);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    document.querySelector('.standings-screen [data-action$="close"], .standings-screen [data-action="exit"], .standings-screen .standings-close')?.click();
    await until(() => !document.querySelector('.standings-screen'), 6000);
    await wait(600);
    news.click();
    checks.newsOpens = Boolean(await until(() => document.querySelector('.news-archive-screen'), 8000));
    await wait(300);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    document.querySelector('.news-archive-screen [data-action$="close"], .news-archive-screen [data-action="exit"]')?.click();
    await until(() => !document.querySelector('.news-archive-screen'), 6000);
    await wait(600);
    const sched = await openSchedule();
    checks.scheduleOpens = Boolean(sched);
    await wait(400);
    const phase = document.querySelector('[data-season-phase]');
    info.phase = phase?.textContent;
    checks.phaseSpring = info.phase === '프리시즌';
    const meta = document.querySelector('.schedule-meta');
    const exit = document.querySelector('.schedule-exit');
    const board = document.querySelector('.schedule-board');
    info.schedRects = { phase: phase && rect(phase), meta: meta && rect(meta), exit: exit && rect(exit), board: board && rect(board) };
    checks.phaseNoOverlap = !overlap(info.schedRects.phase, info.schedRects.meta) && !overlap(info.schedRects.phase, info.schedRects.exit) && !overlap(info.schedRects.phase, info.schedRects.board);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
