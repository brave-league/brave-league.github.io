(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const info = {};
  const checks = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam','tutorial-village','tutorial-training','tutorial-explore','story-5','story-6','story-7','story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 50000 };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    farmEl.querySelector('[data-home-hud-factory]')?.click();
    const screen = await until(() => document.querySelector('.factory-screen'), 8000);
    [...screen.querySelectorAll('button')].find((b) => b.textContent === '새 도전')?.click();
    await until(() => document.querySelector('.factory-draft'), 8000);
    const chip = document.querySelector('.factory-draft-chip img');
    info.chip = chip ? { w: chip.getBoundingClientRect().width, h: chip.getBoundingClientRect().height } : null;
    const chips = [...document.querySelectorAll('.factory-draft-chip')];
    const detailName = () => document.querySelector('.factory-draft-detail .factory-mon-name')?.textContent ?? '';
    const before = detailName();
    chips[1]?.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
    await wait(150);
    info.hover = { before, after: detailName(), picked: document.querySelectorAll('.factory-draft-slot b').length };
    checks.hoverShowsInfo = detailName() !== before && document.querySelectorAll('.factory-draft-slot b').length === 0;
    chips[2]?.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    await wait(150);
    info.hold = { name: detailName(), picked: document.querySelectorAll('.factory-draft-slot b').length };
    checks.holdShowsInfo = detailName() === chips[2]?.querySelector('.factory-draft-name')?.textContent && document.querySelectorAll('.factory-draft-slot b').length === 0;
    info.picker = document.querySelector('.factory-draft-picker')?.getBoundingClientRect();
    document.querySelector('.factory-exit')?.click();
    await wait(500);
    document.querySelector('[data-home-hud-factory]')?.click();
    await until(() => document.querySelector('.factory-screen'), 8000);
    await wait(500);
    checks.reopenHub = !document.querySelector('.factory-draft') && Boolean(document.querySelector('.factory-run-head'));
  } catch (e) { info.error = String(e?.stack ?? e); }
  return { info, checks, failed: Object.entries(checks).filter(([, value]) => !value).map(([key]) => key) };
})();


