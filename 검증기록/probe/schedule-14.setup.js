// 일정표 14일 (2026-10-27 한 계절 14일): 7칸 × 2줄, 1·2주차.
// window.__case = 'summer'(기본): 여름 12일(금, 6차전) — 리그 1·3·5·8·10·12·13일 + 결승 14일(일)
// window.__case = 'autumn'      : 가을 3일 — 친선전 6·13일(토)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/schedule-14.png 1280 720 검증기록/probe/schedule-14.setup.js 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { case: window.__case ?? 'summer' };
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const autumn = info.case === 'autumn';
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.player = { ...c.player, season: autumn ? 3 : 2, day: autumn ? 3 : 12, period: '낮', rank: '주니어', money: 500 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: `${c.player.season}:2`, lastSeenKey: `${c.player.season}:2`, champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .sponsor-overlay [data-action="sponsor-close"]')?.click(); await wait(200); }
    farmEl.querySelector('[data-home-hud-calendar]').click();
    const screen = await until(() => document.querySelector('.schedule-screen'), 5000);
    checks.opened = Boolean(screen);
    await wait(400);
    const cells = [...screen.querySelectorAll('.schedule-day')];
    const events = [...screen.querySelectorAll('.schedule-day.is-event')].map((cell) => Number(cell.dataset.day));
    const labels = [...screen.querySelectorAll('.schedule-event')].map((node) => [...node.querySelectorAll('.schedule-event-line')].map((line) => line.textContent).join(' '));
    info.events = events;
    info.labels = labels;
    info.meta = screen.querySelector('.schedule-meta-sub')?.textContent;
    info.today = screen.querySelector('.schedule-today')?.textContent;
    checks.days14 = cells.length === 14;
    checks.weeks2 = screen.querySelectorAll('.schedule-week-label').length === 2;
    checks.weekLabels = [...screen.querySelectorAll('.schedule-week-ko')].map((n) => n.textContent).join() === '1주차,2주차';
    checks.sundays = [...screen.querySelectorAll('.schedule-day.is-weekend')].map((cell) => cell.dataset.day).join() === '7,14';
    checks.meta = info.meta === '2주 · 14일';
    if (autumn) {
      checks.friendlyDays = events.join() === '6,13';
      checks.todayText = /3일 \(수\)/.test(info.today ?? '');
    } else {
      checks.leagueDays = events.join() === '1,3,5,8,10,12,13,14';
      checks.labels = labels[0] === '주니어리그 1차전' && labels[6] === '주니어리그 7차전' && labels[7] === '주니어리그 결승';
      checks.finalSunday = Boolean(screen.querySelector('.schedule-day[data-day="14"].is-weekend.is-event'));
      checks.round7Saturday = Boolean(screen.querySelector('.schedule-day[data-day="13"].is-event')) && !screen.querySelector('.schedule-day[data-day="13"].is-weekend');
      checks.todayEvent = screen.querySelector('.schedule-day.is-today')?.dataset.day === '12' && screen.querySelector('.schedule-day.is-today').classList.contains('is-event');
    }
    // 칸이 화면 밖으로 넘치지 않는다
    const box = screen.querySelector('.schedule-day[data-day="14"]').getBoundingClientRect();
    info.lastCell = { top: Math.round(box.top), bottom: Math.round(box.bottom), h: Math.round(box.height) };
    checks.fits = box.bottom <= window.innerHeight && box.height > 60;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
