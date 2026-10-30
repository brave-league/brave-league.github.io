// 트레이닝: 노력치 510 을 다 채운 포켓몬은 흑백·못 고름 + '노력치 꽉참!' (2026-10-30 사용자)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/training-ev-full.png 1280 720 검증기록/probe/training-ev-full.setup.js 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    const full = createStarterOwned(byKey.get('0001'));
    full.evs = { hp: 252, atk: 252, def: 6, spa: 0, spd: 0, spe: 0 };
    const almost = createStarterOwned(byKey.get('0007'));
    almost.evs = { hp: 252, atk: 252, def: 5, spa: 0, spd: 0, spe: 0 };
    for (const mon of [full, almost]) {
      c.owned.push(mon);
      c.party.push(mon.id);
    }
    c.training = { gear: 0, safety: 0, space: 9 };
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 5000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(800);
    window.__pbl.farm.onMenuSelect('training', '트레이닝');
    await until(() => document.querySelector('.sky-mon-card[data-id]'), 8000);
    await wait(300);
    const card = (id) => document.querySelector(`.sky-mon-card[data-id="${id}"]`);
    info.fullText = card(full.id)?.textContent;
    checks.fullBlocked = card(full.id)?.disabled === true && card(full.id).classList.contains('is-blocked') && /노력치 꽉참!/.test(info.fullText ?? '');
    checks.fullGray = getComputedStyle(card(full.id)).filter.includes('grayscale');
    checks.almostOpen = card(almost.id)?.disabled === false && !/노력치 꽉참/.test(card(almost.id).textContent);
    card(full.id).click();
    await wait(200);
    checks.cannotPick = card(full.id).getAttribute('aria-pressed') === 'false' && document.querySelector('[data-action="choose"]')?.disabled === true;
    card(almost.id).click();
    await wait(200);
    checks.otherPickable = card(almost.id).getAttribute('aria-pressed') === 'true';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
