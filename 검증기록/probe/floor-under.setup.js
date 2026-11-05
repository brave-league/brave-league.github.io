// 바닥 타일은 가구·시설(울타리 띠 포함) 아래에도 깔린다 · 이미 타일이 깔린 칸에는 깔지 않는다 (2026-11-05, src/app/decor.ts paintFloor)
// 실제 마우스와 같은 길(화면 좌표 → elementFromPoint 에 pointerdown → window pointerup → buildClick)로 칸을 누른다.
//  - 빈 땅 · 책상(2×2) 아래 · 매트 아래 · 울타리 띠 · 울타리 안: 모두 깔린다
//  - 같은 칸에 같은/다른 테마를 다시 깔면 막히고 안내가 뜬다 (보관함 개수도 그대로)
//  - 미리보기: 타일 있는 칸은 빨강, 없는 칸은 초록
//  - 옮기기: 울타리 띠로 옮길 수 있고, 타일 있는 칸으로는 못 옮긴다
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/floor-under.png 1280 720 검증기록/probe/floor-under.setup.js 400
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  await until(() => window.__pbl?.roster);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const { gridCellRect } = await import('/src/ui/homeFacilities.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const c = createStarterCareer('하나', byKey.get('0004'));
  c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
  c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
  c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 50000 };
  c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
  // 기본 시점 가운데 근처: 책상(8,3) · 매트(11,3) · 중형 울타리(16,2 ~ 21,7)
  c.decor = { owned: { 'floor:grass': 30, 'floor:fire': 5, f049: 1, f035: 1 }, placed: [], floors: {} };
  c.facilities = { ...(c.facilities ?? {}), placed: [...(c.facilities?.placed ?? []), { id: 'probe-pen', size: 'm', fence: 'wood', col: 16, row: 2 }] };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(c);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
  const farm = window.__pbl.farm;
  await wait(1500);
  for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(200); }
  for (const [item, col, row] of [['f049', 8, 3], ['f035', 11, 3]]) {
    const r = farm.onDecorChange({ kind: 'place', item, col, row }, farm.decorGrid());
    if (!('error' in r)) farm.decorView.setState(r.decor);
    info['place_' + item] = 'error' in r ? r.error : 'ok';
  }
  checks.setup = info.place_f049 === 'ok' && info.place_f035 === 'ok' && farm.decorGrid().fences.some((f) => f.col === 16 && f.row === 2);

  const rootRect = farmEl.getBoundingClientRect();
  const k = rootRect.width / 1280;
  const screenOf = (col, row) => {
    const r = gridCellRect(col, row);
    const s = farm.camera.worldToScreen({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 });
    return { x: rootRect.left + s.x * k, y: rootRect.top + s.y * k };
  };
  const clickCell = async (col, row) => {
    const p = screenOf(col, row);
    const target = document.elementFromPoint(p.x, p.y);
    target?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: p.x, clientY: p.y, pointerId: 7 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, clientX: p.x, clientY: p.y, pointerId: 7 }));
    await wait(150);
  };
  const saved = async () => (await store.load(0)).decor;
  const bar = () => document.querySelector('.player-build-bar-text')?.textContent ?? '';

  // 1) 깔기: 빈 땅 · 책상 아래 · 매트 아래 · 울타리 띠 · 울타리 안
  farm.startDecorTool({ kind: 'paint', theme: 'grass' });
  await wait(100);
  const cells = { empty: [5, 3], deskTopLeft: [8, 3], deskBottomRight: [9, 4], mat: [12, 4], fenceBand: [16, 4], fenceCorner: [21, 7], insidePen: [18, 4] };
  for (const [name, [col, row]] of Object.entries(cells)) {
    await clickCell(col, row);
    const d = await saved();
    info[name] = d.floors[`${col},${row}`] ?? null;
    checks[`laid_${name}`] = d.floors[`${col},${row}`] === 'grass';
  }
  const before = await saved();
  info.grassLeft = before.owned['floor:grass'];
  checks.countUsed = before.owned['floor:grass'] === 30 - Object.keys(cells).length;

  // 2) 이미 깔린 칸: 같은 테마·다른 테마 모두 막힌다 (보관함 개수 그대로, 안내)
  await clickCell(8, 3);
  const same = await saved();
  checks.sameThemeBlocked = same.owned['floor:grass'] === before.owned['floor:grass'] && /이미 바닥 타일이 깔린 칸/.test(bar());
  farm.startDecorTool({ kind: 'paint', theme: 'fire' });
  await wait(100);
  await clickCell(16, 4);
  const other = await saved();
  info.afterFire = other.floors['16,4'];
  checks.otherThemeBlocked = other.floors['16,4'] === 'grass' && other.owned['floor:fire'] === 5 && /이미 바닥 타일이 깔린 칸/.test(bar());

  // 3) 미리보기: 깔린 칸 빨강 · 빈 칸 초록
  const hoverAt = async (col, row) => {
    const p = screenOf(col, row);
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: p.x, clientY: p.y, pointerId: 8 }));
    await wait(80);
    return document.querySelector('.home-decor-ghost')?.className ?? '';
  };
  info.ghostTaken = await hoverAt(8, 3);
  info.ghostFree = await hoverAt(6, 6);
  checks.ghostRedOnTaken = /is-bad/.test(info.ghostTaken) && /is-ok/.test(info.ghostFree);

  // 4) 옮기기: 울타리 띠의 빈 칸으로 옮길 수 있고, 타일 있는 칸으로는 못 옮긴다
  farm.startDecorTool({ kind: 'move-floor' });
  await wait(100);
  await clickCell(5, 3); // 집기
  await clickCell(16, 6); // 울타리 띠(빈 칸)로
  let moved = await saved();
  checks.moveOntoFence = !moved.floors['5,3'] && moved.floors['16,6'] === 'grass';
  await clickCell(16, 6); // 다시 집기
  await clickCell(18, 4); // 이미 깔린 칸으로
  moved = await saved();
  checks.moveOntoTileBlocked = moved.floors['16,6'] === 'grass' && moved.floors['18,4'] === 'grass' && /이미 바닥 타일이 깔린 칸/.test(bar());
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
  await wait(300);

  return { checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name) };
})();
