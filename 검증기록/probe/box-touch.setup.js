// 박스 화면 터치 조작 검증 (2026-10-21, src/ui/boxScreen.ts)
//  사용자 지시로 '길게 눌러 집기'를 없애고 홈 UI 처럼 바꿨다:
//  - 손가락으로 칸을 누른 채 움직이면 바로 집어 끈다(포켓몬 칸 touch-action: none), 다른 칸에 놓으면 옮겨짐(세이브)
//  - 짧게 탭 → 정보(선택), 집지 않음
//  - 손가락으로 누를 때 칸 위 검은 '이름 Lv.n' 표시가 뜨지 않는다 (마우스로 올리면 뜬다)
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/box-touch.png 1280 760 검증기록/probe/box-touch.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
    for (let t = 0; t < ms / 40; t++) {
      const value = await fn();
      if (value) return value;
      await wait(40);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  const base = roster.filter((entry) => entry.key === entry.no);

  // 마스터 등급(목장 20칸)에 16마리
  const career = createStarterCareer('게스트', byKey.get('0004'));
  for (const entry of base.slice(20, 35)) {
    const mon = createStarterOwned(entry);
    career.owned.push(mon);
    career.party.push(mon.id);
  }
  career.player = { ...career.player, rank: '마스터' };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  if (!farmEl) return done();
  await wait(300);
  farmEl.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
  (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="박스"]'))).click();
  const screen = await until(() => document.querySelector('.box-screen'));
  if (!screen) return done();
  await wait(300);
  const grid = screen.querySelector('.box-ranch-grid');
  const slot = (i) => grid.querySelectorAll('.box-slot')[i];
  const center = (node) => {
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const touch = (type, target, p, id = 7) =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: id, pointerType: 'touch', isPrimary: true }));
  const ghost = () => screen.querySelector('.box-ghost');
  const cursorShown = () => !screen.querySelector('.box-cursor, [class*="cursor"]')?.hidden;
  checks.touchActionNone = getComputedStyle(slot(0)).touchAction === 'none';

  // 1) 짧게 탭 → 선택, 검은 이름 표시 없음
  const s1 = slot(1);
  const id1 = s1.dataset.id;
  s1.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
  touch('pointerdown', s1, center(s1));
  await wait(60);
  checks.noCursorOnTouch = !cursorShown();
  touch('pointerup', window, center(s1));
  await wait(150);
  checks.tapSelects = !ghost() && Boolean(screen.querySelector(`.box-slot.is-selected[data-id="${id1}"]`)) && !cursorShown();

  // 2) 누른 채 바로 끌기 → 집어서 다른 칸으로 (길게 누르지 않아도)
  const from = slot(0);
  const fromId = from.dataset.id;
  const to = slot(3);
  const toId = to.dataset.id;
  const p0 = center(from);
  touch('pointerdown', from, p0);
  touch('pointermove', window, { x: p0.x + 12, y: p0.y + 8 });
  await wait(30);
  checks.dragImmediate = Boolean(ghost()) && screen.querySelector(`.box-slot[data-id="${fromId}"]`)?.classList.contains('is-lifted');
  touch('pointermove', window, center(to));
  await wait(40);
  touch('pointerup', window, center(to));
  await until(async () => (await store.load(0)).party[3] === fromId, 3000);
  const saved = await store.load(0);
  result.party = saved.party.slice(0, 4);
  checks.moved = saved.party[3] === fromId && saved.party[0] === toId && !ghost();

  // 3) 마우스로 올리면 이름 표시는 그대로
  const s2 = slot(2);
  s2.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
  await wait(30);
  checks.mouseHoverCursor = cursorShown();
  s2.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  return done();
})();
