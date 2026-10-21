// 모바일 조작 대응 검증 (2026-10-21, src/ui/dragScroll.ts · touchInput.ts · devHomeScreen.ts 집기 · index.html)
//  1) 문서: viewport 확대 막기, html overscroll-behavior none · touch-action manipulation
//  2) 길게 누르기 메뉴(contextmenu) 막힘, 입력칸은 그대로
//  3) 끌어서 스크롤(마우스): 타이틀 매치 목록을 눌러 위로 끌면 내려가고, 끌고 놓은 카드는 눌리지 않음 / 그냥 누르면 열림
//     손가락(touch)은 브라우저 기본 스크롤에 맡긴다 (우리 끌기는 움직이지 않음)
//  4) 턴 모래시계 팝업: 마우스는 올리기, 손가락은 탭으로 열고 다른 곳을 누르면 닫힘
//  5) 사파리 지도: 두 손가락을 모으면 축소(집기)
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/mobile-input.png 1280 760 검증기록/probe/mobile-input.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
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
  const pe = (type, target, x, y, extra = {}) =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 1, pointerType: 'mouse', isPrimary: true, ...extra }));

  // ── 1) 문서 ──
  const meta = document.querySelector('meta[name="viewport"]').content;
  const html = getComputedStyle(document.documentElement);
  checks.viewport = meta.includes('user-scalable=no') && meta.includes('maximum-scale=1');
  checks.htmlTouch = html.overscrollBehaviorY === 'none' && html.touchAction === 'manipulation';

  // ── 2) contextmenu ──
  const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  document.body.dispatchEvent(ctx);
  const input = document.createElement('input');
  document.body.append(input);
  const ctxInput = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  input.dispatchEvent(ctxInput);
  input.remove();
  checks.noContextMenu = ctx.defaultPrevented && !ctxInput.defaultPrevented;

  // 세이브 → 목장
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(createStarterCareer('게스트', byKey.get('0001')));
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await wait(400);

  // ── 3) 끌어서 스크롤 ──
  farmEl.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
  (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="타이틀 매치"]'))).click();
  const list = await until(() => document.querySelector('.title-screen .title-list'));
  await wait(300);
  const card = list.querySelector('.title-card');
  const r = card.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  pe('pointerdown', card, x, y);
  for (let i = 1; i <= 8; i++) {
    pe('pointermove', card, x, y - i * 30);
    await wait(16);
  }
  pe('pointerup', card, x, y - 240);
  card.click(); // 브라우저가 뒤이어 보내는 click 을 흉내 (끌고 놓았으니 삼켜져야 한다)
  await wait(100);
  result.scrollTop = list.scrollTop;
  checks.dragScrolls = list.scrollTop > 150;
  checks.dragNoClick = !document.querySelector('.title-detail') && Boolean(document.querySelector('.title-list'));
  // 손가락은 우리 끌기가 움직이지 않는다 (브라우저 기본 스크롤)
  const before = list.scrollTop;
  pe('pointerdown', card, x, y, { pointerType: 'touch', pointerId: 5 });
  pe('pointermove', card, x, y + 200, { pointerType: 'touch', pointerId: 5 });
  pe('pointerup', card, x, y + 200, { pointerType: 'touch', pointerId: 5 });
  checks.touchLeftToBrowser = list.scrollTop === before;
  // 그냥 누르면 열린다
  const target = [...list.querySelectorAll('.title-card')].find((c) => c.getBoundingClientRect().top > list.getBoundingClientRect().top + 10);
  target.click();
  const detail = await until(() => document.querySelector('.title-detail'), 2000);
  checks.plainClickOpens = Boolean(detail);

  // ── 4) 모래시계 팝업 ──
  const wrap = detail.querySelector('[data-turn-cost]');
  const shown = () => wrap.classList.contains('is-open');
  wrap.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
  const mouseOpen = shown();
  wrap.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  checks.mouseHover = mouseOpen && !shown();
  // 손가락: enter→up(탭) 하면 열리고, leave 가 와도 그대로, 다른 곳을 누르면 닫힘
  wrap.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
  wrap.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true }));
  wrap.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'touch' }));
  await wait(50);
  const tapOpen = shown();
  document.querySelector('.title-pick').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
  await wait(50);
  checks.touchTap = tapOpen && !shown();
  document.querySelector('.title-screen [data-action="exit"]').click();
  await until(() => !document.querySelector('.title-screen') && !farmEl.hidden, 8000);
  await wait(300);

  // ── 5) 사파리 집기 ──
  farmEl.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="사파리존"]'))).click();
  (await until(() => document.querySelector('.safari-card[data-map="map_01"] [data-action="enter"]'))).click();
  const sfEl = await until(() => document.querySelector('#safari-screen:not([hidden])'));
  checks.safariShown = Boolean(sfEl);
  if (!sfEl) return done();
  await wait(800);
  const sf = window.__pbl.safari;
  const world = sfEl.querySelector('[data-dev-home-world]');
  const rect = sfEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height * 0.55;
  const zoom0 = sf.camera.zoom;
  const touch = (type, target, id, px, py) => pe(type, target, px, py, { pointerType: 'touch', pointerId: id, isPrimary: id === 11 });
  // 지도 빈 곳 (포켓몬 위가 아닌 곳)을 찾아 두 손가락을 벌린 채 놓고 모은다
  touch('pointerdown', world, 11, cx - 220, cy);
  touch('pointerdown', world, 12, cx + 220, cy);
  for (let i = 1; i <= 10; i++) {
    touch('pointermove', window, 11, cx - 220 + i * 15, cy);
    touch('pointermove', window, 12, cx + 220 - i * 15, cy);
    await wait(16);
  }
  touch('pointerup', window, 11, cx - 70, cy);
  touch('pointerup', window, 12, cx + 70, cy);
  await wait(700);
  result.pinchZoom = [zoom0, sf.camera.zoom];
  checks.pinchZoomsOut = sf.camera.zoom < zoom0 - 0.05;
  checks.pinchEnded = !sf.pinch && sf.touches.size === 0 && !sf.pan;
  return done();
})();
