// 박스 화면 터치 조작 검증 (2026-10-21, src/ui/boxScreen.ts LONG_PRESS_MS)
//  - 짧게 탭 → 정보(선택), 집지 않음
//  - 길게 누르기 전에 움직임 → 집지 않음(스크롤은 브라우저 몫), 시간이 지나도 집지 않음
//  - 길게 누르기(350ms) → 집음(유령 그림·is-lifted), 집은 동안 touchmove 는 막힘(스크롤 안 됨), 다른 칸에 놓으면 옮겨짐(세이브)
//  - 마우스는 그대로: 누르고 바로 끌면 집음 (box.setup.js 가 더 자세히 본다)
//  - 목장 칸이 많으면(마스터 20칸) 목장 목록이 넘쳐서 스크롤된다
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
  const { LONG_PRESS_MS } = await import('/src/ui/boxScreen.ts');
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
  result.grid = [grid.scrollHeight, grid.clientHeight];
  checks.ranchOverflows = grid.scrollHeight > grid.clientHeight;
  const slot = (i) => grid.querySelectorAll('.box-slot')[i];
  const center = (node) => {
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const touch = (type, target, p, id = 7) =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: id, pointerType: 'touch', isPrimary: true }));
  const ghost = () => screen.querySelector('.box-ghost');

  // 1) 짧게 탭 → 선택
  const s1 = slot(1);
  const id1 = s1.dataset.id;
  touch('pointerdown', s1, center(s1));
  await wait(80);
  touch('pointerup', window, center(s1));
  await wait(150);
  checks.tapSelects = !ghost() && Boolean(screen.querySelector(`.box-slot.is-selected[data-id="${id1}"]`));

  // 2) 짧게 끌기 → 집지 않음
  const s2 = slot(2);
  const p2 = center(s2);
  touch('pointerdown', s2, p2);
  await wait(60);
  touch('pointermove', window, { x: p2.x, y: p2.y - 40 });
  await wait(LONG_PRESS_MS + 150);
  checks.shortDragNoLift = !ghost() && !s2.classList.contains('is-lifted');
  touch('pointercancel', window, { x: p2.x, y: p2.y - 40 });
  await wait(50);

  // 3) 길게 누르기 → 집음 → 다른 칸으로
  const from = slot(0);
  const fromId = from.dataset.id;
  const to = slot(3);
  const toId = to.dataset.id;
  touch('pointerdown', from, center(from));
  await wait(LONG_PRESS_MS / 2);
  const holding = from.classList.contains('is-holding') && !ghost();
  await wait(LONG_PRESS_MS / 2 + 120);
  checks.longPressLifts = holding && Boolean(ghost()) && screen.querySelector(`.box-slot[data-id="${fromId}"]`)?.classList.contains('is-lifted');
  // 집은 동안 손가락 스크롤은 막힌다
  const tm = new TouchEvent('touchmove', { bubbles: true, cancelable: true });
  screen.dispatchEvent(tm);
  checks.scrollBlockedWhileHeld = tm.defaultPrevented;
  touch('pointermove', window, center(to));
  await wait(60);
  touch('pointerup', window, center(to));
  await until(async () => (await store.load(0)).party[3] === fromId, 3000);
  const saved = await store.load(0);
  result.party = saved.party.slice(0, 4);
  checks.moved = saved.party[3] === fromId && saved.party[0] === toId && !ghost();
  // 집지 않았을 때는 touchmove 가 막히지 않는다 (스크롤 그대로)
  const tm2 = new TouchEvent('touchmove', { bubbles: true, cancelable: true });
  screen.dispatchEvent(tm2);
  checks.scrollFreeWhenIdle = !tm2.defaultPrevented;

  // 4) 마우스는 그대로 바로 끌기
  const m = slot(5);
  const mp = center(m);
  m.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: mp.x, clientY: mp.y, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse' }));
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: mp.x + 30, clientY: mp.y, buttons: 1, pointerId: 1, pointerType: 'mouse' }));
  await wait(30);
  checks.mouseDragImmediate = Boolean(ghost());
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: mp.x, clientY: mp.y, pointerId: 1, pointerType: 'mouse' }));
  await wait(200);
  return done();
})();
