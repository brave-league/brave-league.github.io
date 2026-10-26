// 지하 투기장 항복 (2026-10-26 보고: 항복하면 늘 오른쪽(블루)이 이겼다 → 블루에 걸고 항복하면 돈을 땄다)
// 블루에 걸고 항복 → 레드 승 · 빗나감(판돈 잃음). 확인 문구에 '블루 팀이 진 것으로'.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/arena-surrender.png 1280 720 검증기록/probe/arena-surrender.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 20; t++) { const v = await fn(); if (v) return v; await wait(20); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const career = createStarterCareer('게스트', byKey.get('0004'));
    career.player = { ...career.player, money: 3000, rank: '슈퍼', period: '낮', day: 3, season: 1 };
    career.flags = { ...career.flags, tutorialDone: true };
    career.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    career.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(career);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(800);
    const menu = farmEl.querySelector('.home-menu');
    menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
    (await until(() => menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="카지노"]'))).click();
    const lobby = await until(() => document.querySelector('.sky-scene.is-casino'));
    lobby.querySelector('[data-casino="arena"]').click();
    const arena = await until(() => document.querySelector('.arena-screen'));
    await wait(800);
    arena.querySelector('[data-pick="blue"]').click();
    await wait(50);
    const bet = Number(arena.querySelector('.arena-amt').dataset.bet);
    arena.querySelector('[data-action="start"]').click();
    const game = await until(() => window.__pbl.game && !document.querySelector('.arena-screen') && window.__pbl.game, 15000);
    await wait(1200);
    const button = await until(() => { const b = document.querySelector('.battle-surrender'); return b && !b.hidden ? b : null; }, 8000);
    checks.surrenderShown = Boolean(button);
    button?.click();
    const message = await until(() => document.querySelector('.sky-dialog-message'), 4000);
    info.message = message?.textContent;
    checks.messageNamesPick = /블루 팀이 진 것으로/.test(info.message ?? '');
    document.querySelector('.sky-dialog [data-answer="yes"]')?.click();
    await wait(200);
    info.winner = game.winnerSide;
    checks.pickedSideLoses = game.over && game.winnerSide === 0;
    const res = await until(() => document.querySelector('.is-arena-result'), 10000);
    info.title = res?.querySelector('.sky-scene-title')?.textContent;
    checks.notWin = Boolean(res) && res.querySelector('.sky-scene-title')?.textContent !== '적중!';
    res?.querySelector('[data-action="confirm"]')?.click();
    await until(() => !farmEl.hidden && !document.querySelector('.is-arena-result'), 8000);
    await wait(400);
    const final = await store.load(0);
    info.money = { bet, final: final.player.money };
    checks.betLost = final.player.money === 3000 - bet;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
