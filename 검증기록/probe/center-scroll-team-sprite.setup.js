// (1) 포켓몬센터 회복: 목록 아래쪽 포켓몬을 눌러도 목록이 맨 위로 튀지 않는다
// (2) 훈련 여러 마리(공간 업그레이드 최대 = 2마리): 줄마다 초상화가 아니라 도트 스프라이트(오른쪽을 봄)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/center-scroll-team-sprite.png 1280 720 검증기록/probe/center-scroll-team-sprite.setup.js 800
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
    for (const key of ['0001', '0007', '0025', '0133', '0016', '0019', '0041', '0043', '0060', '0063', '0066']) {
      const mon = createStarterOwned(byKey.get(key));
      mon.fatigue = 60;
      c.owned.push(mon);
      c.party.push(mon.id);
    }
    c.owned[0].fatigue = 60;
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
    const farm = window.__pbl.farm;
    await wait(800);

    // (1) 센터 회복 목록
    farm.onMenuSelect('manage', '포켓몬센터');
    (await until(() => document.querySelector('[data-action="center-heal"]'))).click();
    const list = await until(() => document.querySelector('.center-list'));
    await wait(200);
    list.scrollTop = list.scrollHeight;
    await wait(100);
    const before = list.scrollTop;
    info.scroll = { before, max: list.scrollHeight - list.clientHeight };
    const rows = [...list.querySelectorAll('.center-row[data-mon]')];
    rows[rows.length - 1].click();
    await wait(200);
    const listAfter = document.querySelector('.center-list');
    info.scroll.after = listAfter.scrollTop;
    checks.scrollable = before > 50;
    checks.scrollKept = Math.abs(listAfter.scrollTop - before) <= 2;
    checks.rowSelected = listAfter.querySelector(`.center-row[data-mon="${rows[rows.length - 1].dataset.mon}"]`)?.classList.contains('is-selected');
    document.querySelector('[data-action="center-close"]').click();
    await wait(300);

    // (2) 훈련 3마리
    farm.onMenuSelect('training', '트레이닝');
    await until(() => document.querySelector('.sky-mon-card[data-id]'), 8000);
    await wait(300);
    const pickRows = [...document.querySelectorAll('.sky-mon-card[data-id]')].slice(0, 3);
    for (const row of pickRows) { row.click(); await wait(80); }
    info.picked = pickRows.length;
    (await until(() => { const b = document.querySelector('[data-action="choose"]'); return b && !b.disabled ? b : null; }, 3000))?.click();
    await until(() => document.querySelector('.training-team-stack'), 8000);
    await wait(1500);
    const mons = [...document.querySelectorAll('.training-team-mon')];
    info.team = mons.map((m) => ({ tag: m.tagName, cls: m.className, w: Math.round(m.getBoundingClientRect().width), h: Math.round(m.getBoundingClientRect().height), sheet: m.querySelector('.story-front-sheet')?.style.backgroundImage?.slice(-40), row: m.querySelector('.story-front-sheet')?.style.getPropertyValue('--row-y') }));
    checks.teamStrips = mons.length >= 2; // 공간 업그레이드 최대치만큼 (2마리)
    checks.spritesNotPortraits = mons.length >= 2 && mons.every((m) => m.tagName === 'SPAN' && m.querySelector('.story-front-sheet') && /Idle-Anim\.png/.test(m.querySelector('.story-front-sheet').style.backgroundImage));
    checks.facingRight = mons.every((m) => m.querySelector('.story-front-sheet')?.style.getPropertyValue('--row-y').startsWith('-'));
    checks.fitsStrip = mons.every((m) => { const r = m.getBoundingClientRect(); const s = m.closest('.training-team-strip').getBoundingClientRect(); return r.height <= 120 && r.bottom <= s.bottom + 1 && r.left >= s.left; });
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
