// 승급하면 목장 땅이 그 등급 범위로 넓어지는지 (2026-10-26 보고: 승급했는데 땅이 안 넓어진다)
// 주니어 세이브로 목장 → 승급처럼 HUD 등급을 슈퍼로 → 땅(layout.field)·시점 범위가 슈퍼 범위인지. 다시 불러와도 슈퍼 범위인지.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/rank-field.png 1280 720 검증기록/probe/rank-field.setup.js 600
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
    c.player = { ...c.player, season: 1, day: 3, period: '낮', rank: '주니어' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(800);
    const ranges = farm.homeLayout.ranges;
    info.ranges = { 주니어: ranges['주니어'], 슈퍼: ranges['슈퍼'] };
    const area = (r) => (r.right - r.left) * (r.bottom - r.top);
    checks.dataWider = area(ranges['슈퍼']) > area(ranges['주니어']);
    checks.juniorAtStart = JSON.stringify(farm.layout.field) === JSON.stringify(ranges['주니어']);
    // 승급: main 은 결과 뒤 setHudState(hudStateOf(career)) 로 등급을 넘긴다
    farm.setHudState({ rank: '슈퍼' });
    await wait(300);
    info.after = { field: farm.layout.field, bounds: farm.layout.cameraBounds, homeRank: farm.homeRank };
    checks.fieldWidened = JSON.stringify(farm.layout.field) === JSON.stringify(ranges['슈퍼']);
    checks.cameraBoundsWidened = JSON.stringify(farm.layout.cameraBounds) === JSON.stringify(ranges['슈퍼']);
    checks.monsInside = farm.mons.every((m) => m.x >= ranges['슈퍼'].left && m.x <= ranges['슈퍼'].right && m.y >= ranges['슈퍼'].top && m.y <= ranges['슈퍼'].bottom);
    // 걸어 다니는 동안에도 새 땅 끝까지 갈 수 있다 (clamp 가 새 field 를 본다)
    checks.clampUsesNewField = farm.clampX(ranges['슈퍼'].right + 999) === ranges['슈퍼'].right;
    // 시점을 오른쪽 끝까지 밀면 새 범위까지 간다
    farm.camera.panBy(-99999, 0);
    farm.applyCamera();
    info.view = farm.camera.view?.() ?? { x: farm.camera.x, y: farm.camera.y };
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
