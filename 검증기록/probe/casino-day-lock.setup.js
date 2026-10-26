// 카지노를 이용한 날에는 외출 > 카지노 칸을 흑백으로 잠근다 (2026-10-26). 다음 날 풀린다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/casino-day-lock.png 1280 720 검증기록/probe/casino-day-lock.setup.js 300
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
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 5000, rank: '슈퍼' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(800);
    const row = () => farmEl.querySelector('.home-menu-row[data-item="카지노"]');
    const openOuting = () => farmEl.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
    checks.unlockedBefore = !row().classList.contains('is-day-locked');

    // 실제로 카지노 → 투기장 → 블루에 걸고 시작 → 항복으로 빨리 끝낸다
    openOuting();
    (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="카지노"]'))).click();
    const lobby = await until(() => document.querySelector('.sky-scene.is-casino'));
    lobby.querySelector('[data-casino="arena"]').click();
    const arena = await until(() => document.querySelector('.arena-screen'));
    await wait(800);
    arena.querySelector('[data-pick="blue"]').click();
    await wait(50);
    arena.querySelector('[data-action="start"]').click();
    const game = await until(() => window.__pbl.game && !document.querySelector('.arena-screen') && window.__pbl.game, 15000);
    await wait(800);
    game.surrender(1);
    const res = await until(() => document.querySelector('.is-arena-result'), 12000);
    res?.querySelector('[data-action="confirm"]')?.click();
    await until(() => !farmEl.hidden && !document.querySelector('.is-arena-result'), 10000);
    await wait(600);
    const saved = await store.load(0);
    info.casinoDay = saved.player.casinoDay;

    const r = row();
    checks.lockedAfterUse = r.classList.contains('is-day-locked') && r.getAttribute('aria-disabled') === 'true';
    const style = getComputedStyle(r);
    info.filter = getComputedStyle(r, '::before').backdropFilter;
    checks.grayscale = /grayscale\(1\)/.test(info.filter);
    const box = r.getBoundingClientRect();
    info.rowRect = [Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height)];
    info.tip = r.dataset.lockTip;
    // 눌러도 카지노가 열리지 않는다
    openOuting();
    await wait(200);
    r.click();
    await wait(600);
    checks.clickIgnored = !document.querySelector('.sky-scene.is-casino');
    openOuting();
    await wait(200);
    // 사진용: 외출 메뉴를 펼친 채 잠긴 칸에 마우스
    openOuting();
    await wait(200);
    r.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    await wait(300);
    const rr = r.getBoundingClientRect();
    const pr = r.parentElement.getBoundingClientRect();
    const ps = getComputedStyle(r.parentElement);
    info.layout = { row: [rr.left, rr.top, rr.width, rr.height].map(Math.round), panel: [pr.left, pr.top, pr.width, pr.height].map(Math.round), panelDisplay: ps.display, alignItems: ps.alignItems, padding: ps.padding, rowWidth: getComputedStyle(r).width, sky: getComputedStyle(r).getPropertyValue('--sky') };

    // 다음 날이면 풀린다 (날짜만 바꾼 세이브로 확인)
    const { canPlayToday } = await import('/src/app/casino.ts');
    checks.nextDayCanPlay = canPlayToday({ ...saved.player, day: saved.player.day + 1 });
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
