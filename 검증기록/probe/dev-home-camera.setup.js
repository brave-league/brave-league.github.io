// DEV 홈 UI 카메라 검증 (2026-10-20 새 지도): 4320×1320 사계절 지도(가운데 3840×840 만 땅, 둘레 240px 숲은 벽),
// 줌 0.72 고정(휠 줌 없음)·세로 고정(위·아래 나무 띠가 각 1/3 = 80px 만 보임)·가로로만 끌기·경계, 포켓몬 드래그는 시점을 안 움직임,
// 포켓몬 들고 가장자리 자동 이동, 숲(벽)에 막힘, 키보드 이동, 계절 → 지도 그림, v2(3840 지도) 배치 이전.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-home-camera.png 1280 760 검증기록/probe/dev-home-camera.setup.js 800
(async () => {
  const KEYS = ['pbl-dev-home-v1', 'pbl-dev-home-v2', 'pbl-dev-home-v3', 'pbl-dev-home-view-v2', 'pbl-dev-home-hud-v1', 'pbl-dev-home-facilities-v1'];
  const FIELD = { left: 240, top: 240, right: 4080, bottom: 1080 };
  const ZOOM = 0.72;
  const previous = Object.fromEntries(KEYS.map((key) => [key, localStorage.getItem(key)]));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
  try {
    // v2(3840×2160 지도 시절) 배치 하나: 예전 지도 가운데(1920,1080) + 숲 둘레 240 = (2160,1320) → 새 땅 아래 끝(1080)에 붙잡힌다.
    for (const key of KEYS) localStorage.removeItem(key);
    localStorage.setItem('pbl-dev-home-v2', JSON.stringify([{ id: 'legacy-1', key: '0025', x: 1920, y: 1080 }]));
    // 예전(세로가 움직이던) 저장 시점: 세로는 무시하고 가운데로 돌아온다
    localStorage.setItem('pbl-dev-home-view-v2', JSON.stringify({ x: 2160, y: 1800, zoom: 0.5 }));

    document.querySelector('[data-dev-toggle]')?.click();
    document.querySelector('[data-dev="home"]')?.click();
    await wait(2500);

    const root = document.getElementById('dev-home-screen');
    const world = root.querySelector('[data-dev-home-world]');
    const canvas = root.querySelector('[data-dev-home-bg]');
    const rootRect = () => root.getBoundingClientRect();
    const k = () => rootRect().width / 1280;
    const client = (p) => ({ clientX: rootRect().left + p.x * k(), clientY: rootRect().top + p.y * k() });
    const cam = () => {
      const m = new DOMMatrix(getComputedStyle(world).transform);
      return { zoom: m.a, tx: m.e, ty: m.f };
    };
    const worldAt = (p) => {
      const c = cam();
      return { x: (p.x - c.tx) / c.zoom, y: (p.y - c.ty) / c.zoom };
    };
    const wheel = (p, deltaY) =>
      world.dispatchEvent(new WheelEvent('wheel', { ...client(p), deltaY, bubbles: true, cancelable: true }));
    const ptr = (target, type, p, extra = {}) =>
      target.dispatchEvent(
        new PointerEvent(type, { ...client(p), pointerId: 11, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true, isPrimary: true, ...extra }),
      );
    const covers = (c) => c.tx <= 0.5 && c.tx + 4320 * c.zoom >= 1279.5;

    // 1) 세계 4320×1320, 줌 0.72, 세로 가운데(660) — 위·아래 나무 띠가 각 80px 만 보인다
    result.worldSize = [world.offsetWidth, world.offsetHeight];
    checks.worldSize = world.offsetWidth === 4320 && world.offsetHeight === 1320;
    const c0 = cam();
    result.defaultCam = { zoom: round(c0.zoom, 4), tx: round(c0.tx), ty: round(c0.ty) };
    checks.zoomFixed072 = Math.abs(c0.zoom - ZOOM) < 1e-6;
    const top = worldAt({ x: 640, y: 0 }).y;
    const bottom = worldAt({ x: 640, y: 720 }).y;
    result.visibleY = [round(top), round(bottom)];
    checks.treesThirdVisible = Math.abs(top - (240 - 80)) < 5 && Math.abs(bottom - (1080 + 80)) < 5;
    checks.savedViewYIgnored = Math.abs(worldAt({ x: 640, y: 360 }).y - 660) < 1;
    result.season = canvas.dataset.season;

    // 2) v2 배치 이전: x 는 2160, y 는 새 땅 아래 끝(1080)
    const mon = root.querySelector('.dev-home-mon');
    result.migrated = mon ? [parseFloat(mon.style.left), parseFloat(mon.style.top)].map((v) => round(v)) : null;
    checks.legacyMigrated = Boolean(mon) && Math.abs(parseFloat(mon.style.left) - 2160) < 40 && parseFloat(mon.style.top) <= FIELD.bottom + 0.01 && parseFloat(mon.style.top) > FIELD.bottom - 40;
    const monCenter = () => {
      const r = mon.getBoundingClientRect();
      return { x: (r.left + r.width / 2 - rootRect().left) / k(), y: (r.top + r.height / 2 - rootRect().top) / k() };
    };

    // 3) 포켓몬 화면 배율: 세계 속 크기는 예전과 같고(기준 줌 2/3 에서 2.55) 줌 0.72 라 약 2.75
    const sheet = [...mon.querySelectorAll('.dev-home-mon-sheet')].find((img) => img.offsetWidth > 0);
    result.onScreenSpriteScale = sheet ? round(sheet.getBoundingClientRect().width / k() / sheet.naturalWidth, 3) : null;
    checks.spriteScale = Math.abs((result.onScreenSpriteScale ?? 0) - 2.55 * (ZOOM / (2 / 3))) < 0.06;

    // 4) 휠은 줌을 바꾸지 않는다 (위·아래 모두)
    wheel({ x: 640, y: 360 }, -300);
    await wait(400);
    wheel({ x: 640, y: 360 }, 300);
    wheel({ x: 300, y: 220 }, 300);
    await wait(600);
    checks.wheelNoZoom = Math.abs(cam().zoom - ZOOM) < 1e-6 && Math.abs(cam().tx - c0.tx) < 0.5 && Math.abs(cam().ty - c0.ty) < 0.5;

    // 5) 빈 땅 드래그: 가로만 따라가고 세로는 그대로
    const before = cam();
    ptr(world, 'pointerdown', { x: 600, y: 400 });
    ptr(window, 'pointermove', { x: 560, y: 380 });
    ptr(window, 'pointermove', { x: 500, y: 300 });
    await wait(150);
    ptr(window, 'pointerup', { x: 500, y: 300 });
    await wait(300);
    const panned = cam();
    result.panDelta = [round(panned.tx - before.tx), round(panned.ty - before.ty)];
    checks.panHorizontalOnly = Math.abs(panned.tx - before.tx + 100) < 1 && Math.abs(panned.ty - before.ty) < 0.01;

    // 6) 경계: 끝까지 끌어도 지도 밖이 보이지 않는다 (왼쪽 끝 tx=0, 오른쪽 끝 tx=1280-4320×0.72)
    ptr(world, 'pointerdown', { x: 100, y: 100 });
    ptr(window, 'pointermove', { x: 1200, y: 700 });
    await wait(150);
    ptr(window, 'pointerup', { x: 1200, y: 700 });
    await wait(400);
    const leftEdge = cam();
    ptr(world, 'pointerdown', { x: 1200, y: 100 });
    for (let i = 0; i < 4; i++) {
      ptr(window, 'pointermove', { x: 100, y: 600 });
      await wait(40);
      ptr(window, 'pointerup', { x: 100, y: 600 });
      ptr(world, 'pointerdown', { x: 1200, y: 100 });
    }
    ptr(window, 'pointerup', { x: 1200, y: 100 });
    await wait(400);
    const rightEdge = cam();
    result.edges = { left: round(leftEdge.tx), right: round(rightEdge.tx), ty: round(rightEdge.ty) };
    checks.panClampedLeft = Math.abs(leftEdge.tx) < 0.5 && Math.abs(leftEdge.ty - c0.ty) < 0.01;
    checks.panClampedRight = Math.abs(rightEdge.tx - (1280 - 4320 * ZOOM)) < 0.5 && Math.abs(rightEdge.ty - c0.ty) < 0.01 && covers(rightEdge);

    // 7) 포켓몬 드래그는 시점을 움직이지 않고 포켓몬만 옮긴다.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    await wait(100);
    checks.spaceResets = Math.abs(cam().tx - c0.tx) < 0.5 && Math.abs(cam().ty - c0.ty) < 0.5;
    const camBeforeMonDrag = cam();
    const m0 = monCenter();
    ptr(mon, 'pointerdown', m0);
    ptr(window, 'pointermove', { x: m0.x + 120, y: m0.y - 60 });
    await wait(60);
    const m1 = monCenter();
    result.monDrag = { m0, m1, pos: [parseFloat(mon.style.left), parseFloat(mon.style.top)] };
    checks.monDragMovesMon = Math.abs(m1.x - (m0.x + 120)) < 2 && Math.abs(m1.y - (m0.y - 60)) < 2;
    checks.monDragKeepsCamera = Math.abs(cam().tx - camBeforeMonDrag.tx) < 0.5 && Math.abs(cam().ty - camBeforeMonDrag.ty) < 0.5;

    // 8) 들고 화면 오른쪽 끝으로 → 지도가 오른쪽으로 흐른다(세로는 그대로)
    ptr(window, 'pointermove', { x: 1275, y: 360 });
    await wait(600);
    const flowed = cam();
    result.edgeFlow = round(camBeforeMonDrag.tx - flowed.tx);
    checks.edgeAutoScroll = camBeforeMonDrag.tx - flowed.tx > 50 && Math.abs(flowed.ty - c0.ty) < 0.01;
    const m2 = monCenter();
    checks.monStaysUnderPointer = Math.abs(m2.x - 1275) < 3 && Math.abs(m2.y - 360) < 3;
    ptr(window, 'pointerup', { x: 1275, y: 360 });
    await wait(50);

    // 9) 숲은 벽: 왼쪽 위 구석으로 끌면 땅 경계 (240,240) 에서, 아래로 끌면 1080 에서 멈춘다
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    await wait(100);
    const w0 = monCenter();
    ptr(mon, 'pointerdown', w0);
    ptr(window, 'pointermove', { x: 4, y: 4 });
    await wait(3500);
    result.wallStop = [parseFloat(mon.style.left), parseFloat(mon.style.top)].map((v) => round(v));
    checks.cameraReachedLeft = Math.abs(cam().tx) < 0.5 && Math.abs(cam().ty - c0.ty) < 0.01;
    checks.monStoppedAtWall = Math.abs(parseFloat(mon.style.left) - FIELD.left) < 0.5 && Math.abs(parseFloat(mon.style.top) - FIELD.top) < 0.5;
    ptr(window, 'pointermove', { x: 300, y: 716 });
    await wait(200);
    checks.monStoppedAtBottom = Math.abs(parseFloat(mon.style.top) - FIELD.bottom) < 0.5;
    ptr(window, 'pointerup', { x: 300, y: 716 });
    let leftField = false;
    for (let i = 0; i < 40; i++) {
      await wait(100);
      const x = parseFloat(mon.style.left);
      const y = parseFloat(mon.style.top);
      if (x < FIELD.left - 0.01 || x > FIELD.right + 0.01 || y < FIELD.top - 0.01 || y > FIELD.bottom + 0.01) leftField = true;
    }
    checks.walkStaysInField = !leftField;

    // 10) 키보드: D 는 오른쪽, S 는 세로라 움직이지 않는다
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    await wait(50);
    const k0 = cam();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true }));
    await wait(300);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', bubbles: true }));
    checks.keyboardPans = k0.tx - cam().tx > 50;
    const k1 = cam();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', bubbles: true }));
    await wait(300);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS', bubbles: true }));
    checks.keyboardNoVertical = Math.abs(cam().ty - k1.ty) < 0.01;

    // 11) HUD 는 화면에 고정
    const hud = root.querySelector('.pobre-hud');
    const hudBefore = hud.getBoundingClientRect();
    ptr(world, 'pointerdown', { x: 600, y: 400 });
    ptr(window, 'pointermove', { x: 400, y: 300 });
    await wait(120);
    ptr(window, 'pointerup', { x: 400, y: 300 });
    const hudAfter = hud.getBoundingClientRect();
    checks.hudFixedOnScreen = Math.abs(hudBefore.left - hudAfter.left) < 0.5 && Math.abs(hudBefore.top - hudAfter.top) < 0.5;

    // 12) HUD 계절을 바꾸면 지도 그림이 바뀐다 (그림은 4320×1320)
    document.querySelector('[data-pobre-gear]')?.click();
    const seasonField = document.querySelector('[data-pobre-settings] [data-field="season"]');
    const seasons = { 봄: 'spring', 여름: 'summer', 가을: 'autumn', 겨울: 'winter' };
    result.seasonSwitch = {};
    for (const [ko] of Object.entries(seasons)) {
      seasonField.value = ko;
      seasonField.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(1200);
      result.seasonSwitch[ko] = canvas.dataset.season;
    }
    checks.seasonChangesMap = Object.entries(seasons).every(([ko, file]) => result.seasonSwitch[ko] === file);
    const art = new Image();
    art.src = '/assets/ui/home/winter.png';
    await art.decode().catch(() => {});
    checks.mapArt4320x1320 = art.naturalWidth === 4320 && art.naturalHeight === 1320;
    document.querySelector('[data-pobre-gear]')?.click();

    // 13) 저장
    const savedView = JSON.parse(localStorage.getItem('pbl-dev-home-view-v2') ?? 'null');
    const savedMons = JSON.parse(localStorage.getItem('pbl-dev-home-v3') ?? '[]');
    checks.savedMonsInField = savedMons.length > 0 && savedMons.every((m) => m.x >= FIELD.left && m.x <= FIELD.right && m.y >= FIELD.top && m.y <= FIELD.bottom);
    result.savedView = savedView;
    checks.viewSaved = Boolean(savedView && Math.abs(savedView.zoom - ZOOM) < 1e-6 && Math.abs(savedView.y - 660) < 0.01);

    // 캡처용 끝 상태: 가을 지도, 기본 시점
    seasonField.value = '가을';
    seasonField.dispatchEvent(new Event('input', { bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    await wait(1200);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  }
  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
