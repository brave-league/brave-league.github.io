// 목장: 입원·피로 100 포켓몬은 제자리 잠/쓰러짐 · 정보창 기술 설명 툴팁 (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/rest-tooltip.png 1280 720 검증기록/probe/rest-tooltip.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    const hosp = createStarterOwned(byKey.get('0007'));
    hosp.hospitalTurns = 3;
    const tired = createStarterOwned(byKey.get('0001'));
    tired.fatigue = 100;
    c.owned.push(hosp, tired);
    c.party.push(hosp.id, tired.id);
    c.flags = { ...c.flags, tutorialDone: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await until(() => [...farm.motions.values()].every((m) => m.data), 15000);
    await wait(500);
    const m = (id) => farm.motions.get(id);
    const pos = (id) => ({ x: Math.round(m(id).mon.x), y: Math.round(m(id).mon.y) });
    const start = { hosp: pos(hosp.id), tired: pos(tired.id), ok: pos(c.owned[0].id) };
    let walked = false;
    for (let i = 0; i < 40; i++) {
      if (m(c.owned[0].id).animName === 'Walk') walked = true;
      await wait(200);
    }
    info.anims = { hosp: m(hosp.id).animName, tired: m(tired.id).animName, ok: m(c.owned[0].id).animName, faintStyle: m(hosp.id).data?.set.faintStyle };
    checks.hospResting = m(hosp.id).animName === 'Faint' && JSON.stringify(pos(hosp.id)) === JSON.stringify(start.hosp);
    checks.tiredResting = m(tired.id).animName === 'Faint' && JSON.stringify(pos(tired.id)) === JSON.stringify(start.tired);
    checks.healthyWalks = walked;
    checks.faintImgShown = m(hosp.id).faintImg?.style.display === 'block';
    // 나으면 일어난다
    m(tired.id).mon.owned = { ...m(tired.id).mon.owned, fatigue: 0 };
    await wait(400);
    checks.getsUpWhenHealed = m(tired.id).animName !== 'Faint';

    // 기술 툴팁
    const { MonInfoPanel } = await import('/src/ui/monInfoPanel.ts');
    const panel = new MonInfoPanel(document.body);
    panel.open(byKey.get('0004'), c.owned[0]);
    await wait(300);
    const row = document.querySelector('.mi-move');
    row?.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(150);
    const tip = document.querySelector('.move-tip');
    info.tip = tip?.textContent;
    checks.tooltipShown = Boolean(tip) && !tip.hidden && /위력|변화/.test(tip.textContent ?? '') && (tip.querySelector('.move-tip-desc')?.textContent ?? '').length > 5;
    const tipBox = tip?.getBoundingClientRect();
    checks.tooltipOnScreen = Boolean(tipBox) && tipBox.left >= 0 && tipBox.right <= window.innerWidth && tipBox.top >= 0;
    // 사진용으로 툴팁을 띄운 채 둔다
    info.tipRect = tipBox && { x: Math.round(tipBox.x), y: Math.round(tipBox.y), w: Math.round(tipBox.width) };
    row?.dispatchEvent(new MouseEvent('mouseleave'));
    await wait(100);
    checks.tooltipHides = tip?.hidden === true;
    row?.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(200);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
