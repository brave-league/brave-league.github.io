// 탐험 나간 포켓몬은 목장에 없고, 오른쪽 알림 줄에 초상화 아이콘 → 누르면 "'ㅇㅇ'은(는) 탐험중입니다. 남은 일수: n" (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/explore-away.png 1280 720 검증기록/probe/explore-away.setup.js 300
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
    const eevee = createStarterOwned(byKey.get('0133'));
    c.owned.push(eevee);
    c.party.push(eevee.id);
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(800);
    const onMap = () => farm.mons.map((m) => m.owned?.id);
    checks.bothOnMapBefore = onMap().includes(eevee.id) && onMap().length === 2;
    const exploreBtn = () => farmEl.querySelector('[data-alert="explore"]');
    checks.noIconBefore = !exploreBtn() || exploreBtn().hidden === true; // 2026-10-26: 탐험마다 아이콘을 만든다 (없으면 없음)

    // 외출 > 탐험으로 이브이를 보낸다 (실제 화면)
    farm.onMenuSelect('outing', '탐험');
    const card = await until(() => document.querySelector('[data-explore]'));
    info.kind = card.dataset.explore;
    card.click();
    const row = await until(() => [...document.querySelectorAll('.explore-member')].find((b) => b.textContent.includes(byKey.get('0133').ko)));
    row.click();
    // 확인 창이 있으면 예
    const yes = await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 2000);
    yes?.click();
    await until(async () => (await store.load(0))?.explorations?.some((s) => s.monId === eevee.id), 8000);
    // 탐험 화면 닫기
    await wait(300);
    document.querySelector('[data-action="explore-close"], .explore-panel [data-action$="close"]')?.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(400);
    const saved = await store.load(0);
    info.exploration = saved.explorations;
    checks.notOnMap = !onMap().includes(eevee.id) && onMap().length === 1;
    const btn = exploreBtn();
    checks.iconShown = Boolean(btn) && !btn.hidden;
    const face = btn?.querySelector('img');
    checks.iconIsPortrait = Boolean(face?.src.includes('0133')) && face.complete && face.naturalWidth > 0;
    info.title = btn?.title;
    btn.click();
    const msg = await until(() => document.querySelector('.sky-dialog-message'), 4000);
    info.message = msg?.textContent;
    const daysLeft = saved.explorations[0].returnDay - saved.player.day;
    checks.popupText = info.message === `'이브이'는 탐험중입니다.\n남은 일수: ${Math.max(1, daysLeft)}`;
    checks.popupHasPortrait = Boolean(document.querySelector('.sky-dialog .sky-dialog-icon img'));
    info.daysLeft = daysLeft;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
