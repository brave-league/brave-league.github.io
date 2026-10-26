// 지하 투기장: 배팅 금액 + 버튼 위 '최대치' (2026-10-26) — 누르면 걸 수 있는 최대 금액, 최대면 꺼짐
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/arena-max.png 1280 720 검증기록/probe/arena-max.setup.js 400
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { maxBet } = await import('/src/app/casino.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 7300, rank: '슈퍼' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(800);
    window.__pbl.farm.onMenuSelect('outing', '카지노');
    (await until(() => document.querySelector('[data-casino="arena"]'))).click();
    const arena = await until(() => document.querySelector('.arena-screen'));
    await wait(800);
    const max = arena.querySelector('[data-action="max"]');
    const plus = arena.querySelector('[data-action="plus"]');
    const mr = max.getBoundingClientRect();
    const pr = plus.getBoundingClientRect();
    info.rects = { max: [Math.round(mr.left), Math.round(mr.top), Math.round(mr.width), Math.round(mr.height)], plus: [Math.round(pr.left), Math.round(pr.top), Math.round(pr.width), Math.round(pr.height)] };
    checks.aboveplus = mr.bottom <= pr.top + 1 && Math.abs((mr.left + mr.right) / 2 - (pr.left + pr.right) / 2) <= 2;
    checks.label = max.textContent === '최대치';
    const expected = maxBet(c.player);
    info.expected = expected;
    max.click();
    await wait(100);
    const bet = Number(arena.querySelector('.arena-amt').dataset.bet);
    info.bet = bet;
    checks.setsMax = bet === expected && expected > 0;
    checks.disabledAtMax = max.disabled && plus.disabled;
    arena.querySelector('[data-action="minus"]').click();
    await wait(50);
    checks.reenabled = !max.disabled;
    max.click();
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
