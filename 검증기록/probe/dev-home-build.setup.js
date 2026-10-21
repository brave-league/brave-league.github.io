// DEV 홈 UI 목장 설치/철거 검증 (울타리 fence_asset_pack + 바닥 floor_theme_pack, ×3, 96px 격자).
// 설치 버튼·판, 미리보기가 격자에 붙음, 소/중/대 세계 크기 288/576/768 (2026-10-20 규격 변경·새 지도 땅 3840×840, 옛 배치 옮기기), 겹침·땅 밖은 빨강·설치 안 됨,
// 클릭 설치·저장, 드래그는 시점 이동, 울타리 벽(안 포켓몬은 안에서만·밖 포켓몬은 못 들어감), 손으로는 넘김,
// 아래 울타리가 안 포켓몬 앞, 철거 모드·강조·되돌리기, Esc/우클릭으로 끝내기,
// 바닥 기본값 '없음', 울타리 아이콘 배경 투명, 바닥 변경 모드(노란 강조·클릭으로 바닥 교체·'없음'이면 걷어 냄·모드 유지).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-home-build.png 1280 760 검증기록/probe/dev-home-build.setup.js 600
(async () => {
  const KEYS = ['pbl-dev-home-v3', 'pbl-dev-home-view-v2', 'pbl-dev-home-facilities-v1', 'pbl-dev-home-facilities-size', 'pbl-dev-home-build-v1', 'pbl-dev-home-build-v2'];
  const previous = Object.fromEntries(KEYS.map((key) => [key, localStorage.getItem(key)]));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const GRID = 96;
  const FIELD = { left: 240, top: 240, right: 4080, bottom: 1080 };
  try {
    for (const key of KEYS) localStorage.removeItem(key);
    // 포켓몬 둘: A 는 지도 가운데(여기에 목장을 놓아 안에 가둔다), B 는 그 왼쪽 밖.
    localStorage.setItem(
      'pbl-dev-home-v3',
      JSON.stringify([
        { id: 'mon-a', key: '0025', x: 2160, y: 640 },
        { id: 'mon-b', key: '0001', x: 1500, y: 640 },
      ]),
    );
    document.querySelector('[data-dev-toggle]')?.click();
    document.querySelector('[data-dev="home"]')?.click();
    await wait(2500);

    const root = document.getElementById('dev-home-screen');
    const world = root.querySelector('[data-dev-home-world]');
    const k = () => root.getBoundingClientRect().width / 1280;
    const client = (p) => ({ clientX: root.getBoundingClientRect().left + p.x * k(), clientY: root.getBoundingClientRect().top + p.y * k() });
    const cam = () => {
      const m = new DOMMatrix(getComputedStyle(world).transform);
      return { zoom: m.a, tx: m.e, ty: m.f };
    };
    const toScreen = (w) => ({ x: w.x * cam().zoom + cam().tx, y: w.y * cam().zoom + cam().ty });
    const ptr = (target, type, p, button = 0) =>
      target.dispatchEvent(
        new PointerEvent(type, { ...client(p), pointerId: 21, button, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true, isPrimary: true }),
      );
    const hover = (w) => ptr(window, 'pointermove', toScreen(w));
    // 설치 판(왼쪽)에 가리지 않도록 세계 점 w 가 화면 (850, 420) 에 오게 지도를 끌어 옮긴다.
    const bringInto = async (w) => {
      const s0 = toScreen(w);
      const from = { x: 900, y: 600 };
      ptr(world, 'pointerdown', from);
      ptr(window, 'pointermove', { x: from.x + (850 - s0.x) / 2, y: from.y + (420 - s0.y) / 2 });
      ptr(window, 'pointermove', { x: from.x + (850 - s0.x), y: from.y + (420 - s0.y) });
      await wait(120);
      ptr(window, 'pointerup', { x: from.x + (850 - s0.x), y: from.y + (420 - s0.y) });
      await wait(250);
    };
    const clickAt = (w) => {
      const p = toScreen(w);
      ptr(world, 'pointerdown', p);
      ptr(window, 'pointerup', p);
    };
    const facilities = () => JSON.parse(localStorage.getItem('pbl-dev-home-facilities-v1') ?? '[]');
    const ghost = root.querySelector('[data-home-ghost]');
    const ghostRect = () => ({
      left: parseFloat(ghost.style.left),
      top: parseFloat(ghost.style.top),
      w: parseFloat(ghost.style.width),
    });
    const monEl = (id) => root.querySelector(`.dev-home-mon[data-id="${id}"]`);
    const monPos = (id) => ({ x: parseFloat(monEl(id).style.left), y: parseFloat(monEl(id).style.top) });

    // 1) 왼쪽 메뉴의 설치 버튼 → 판, 설치 모드
    const buildButton = root.querySelector('[data-dev-home="open-build"]');
    checks.buildButtonOnLeft = Boolean(buildButton) && buildButton.getBoundingClientRect().left < root.getBoundingClientRect().left + 500 * k();
    buildButton.click();
    await wait(100);
    const panel = root.querySelector('[data-home-build]');
    checks.panelOpens = Boolean(panel && !panel.hidden) && root.classList.contains('is-building');
    checks.panelLists = panel.querySelectorAll('[data-fence]').length === 12 && panel.querySelectorAll('[data-floor]').length === 29;
    // 처음 열면 바닥은 '없음'이 골라져 있고, 미리보기에도 바닥이 없다.
    checks.defaultFloorNone = panel.querySelector('[data-floor=""]').classList.contains('is-selected');
    hover({ x: 2170, y: 653 });
    await wait(30);
    checks.ghostHasNoFloorByDefault = ghost.querySelector('.home-ghost-floor').hidden;
    // 울타리 아이콘은 배경 없이(투명) 울타리 그림만 보인다.
    const fenceThumb = panel.querySelector('[data-fence="wood"] .home-build-thumb');
    result.fenceThumbBg = getComputedStyle(fenceThumb).backgroundColor;
    checks.fenceThumbTransparent = /rgba\(0, 0, 0, 0\)|transparent/.test(result.fenceThumbBg);
    // 규격 이름·칸 (2026-10-20): 소형 3칸 / 중형 6칸 / 대형 10칸
    result.sizeLabels = [...panel.querySelectorAll('[data-size]')].map((b) => b.textContent);
    checks.sizeLabels = JSON.stringify(result.sizeLabels) === JSON.stringify(['소형 목장3×3칸 · 안쪽 1×1', '중형 목장6×6칸 · 안쪽 4×4', '대형 목장8×8칸 · 안쪽 6×6']);
    panel.querySelector('[data-size="m"]').click();
    panel.querySelector('[data-fence="wood"]').click();
    panel.querySelector('[data-floor="lawn"]').click();

    // 2) 미리보기: 커서를 따라 96px 격자에 붙는다. 중형(옛 소형) = 576 세계 px.
    hover({ x: 2170, y: 653 });
    await wait(50);
    const g = ghostRect();
    result.ghost = g;
    checks.ghostVisible = !ghost.hidden && ghost.classList.contains('is-ok');
    checks.ghostOnGrid = (g.left - FIELD.left) % GRID === 0 && (g.top - FIELD.top) % GRID === 0;
    checks.mediumIs576 = g.w === 576;

    // 3) 클릭 = 설치 (A 가 안쪽에 들어간다)
    clickAt({ x: 2170, y: 653 });
    await wait(100);
    const small = facilities()[0];
    result.small = small;
    checks.placedAndSaved = facilities().length === 1 && small.size === 'm' && small.fence === 'wood' && small.floor === 'lawn';
    const smallRect = { left: FIELD.left + small.col * GRID, top: FIELD.top + small.row * GRID };
    smallRect.right = smallRect.left + 576;
    smallRect.bottom = smallRect.top + 576;
    const inner = { left: smallRect.left + GRID, top: smallRect.top + GRID, right: smallRect.right - GRID, bottom: smallRect.bottom - GRID };
    const inInner = (p) => p.x >= inner.left && p.x <= inner.right && p.y >= inner.top && p.y <= inner.bottom;
    const inRect = (p) => p.x > smallRect.left && p.x < smallRect.right && p.y > smallRect.top && p.y < smallRect.bottom;
    checks.monAInsidePen = inInner(monPos('mon-a'));

    // 4) 같은 자리 = 겹침 → 빨강, 클릭해도 안 놓인다.
    hover({ x: 2170, y: 653 });
    await wait(30);
    checks.overlapIsRed = ghost.classList.contains('is-bad');
    clickAt({ x: 2170, y: 653 });
    checks.overlapNotPlaced = facilities().length === 1;
    // 맞닿는 자리(오른쪽 바로 옆)는 놓을 수 있다.
    hover({ x: smallRect.right + 288, y: smallRect.top + 288 });
    await wait(30);
    checks.touchingIsOk = ghost.classList.contains('is-ok');

    // 5) 드래그는 시점 이동 (설치 안 됨)
    const before = cam();
    ptr(world, 'pointerdown', { x: 640, y: 360 });
    ptr(window, 'pointermove', { x: 600, y: 340 });
    ptr(window, 'pointermove', { x: 560, y: 320 });
    await wait(120);
    ptr(window, 'pointerup', { x: 560, y: 320 });
    await wait(300);
    checks.dragPansNotPlaces = Math.abs(cam().tx - before.tx + 80) < 1 && facilities().length === 1;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    await wait(80);

    // 6) 소형·대형: 288 / 768 세계 px, 다른 자리에 설치 (대형 8칸은 땅 세로 8칸에 꼭 맞는다)
    panel.querySelector('[data-size="s"]').click();
    panel.querySelector('[data-fence="stone"]').click();
    panel.querySelector('[data-floor="sand"]').click();
    await bringInto({ x: 900, y: 700 });
    hover({ x: 900, y: 700 });
    await wait(30);
    checks.smallIs288 = ghostRect().w === 288;
    clickAt({ x: 900, y: 700 });
    panel.querySelector('[data-size="l"]').click();
    panel.querySelector('[data-fence="iron"]').click();
    panel.querySelector('[data-floor="water"]').click();
    // 대형 자리(세계 x 3200)는 기본 시점 화면 밖이라 지도를 가로로 끌어 화면 안으로 가져온다.
    await bringInto({ x: 3200, y: 624 });
    hover({ x: 3200, y: 624 });
    await wait(30);
    checks.largeIs768 = ghostRect().w === 768 && ghost.classList.contains('is-ok');
    clickAt({ x: 3200, y: 624 });
    await wait(100);
    result.facilities = facilities();
    const large = facilities().find((f) => f.size === 'l');
    checks.largeFillsFieldHeight = Boolean(large) && large.row === 0 && 240 + (large.row + 8) * GRID <= FIELD.bottom;
    const largeFence = large && root.querySelector(`[data-facility="${large.id}"].home-facility-back`);
    checks.largeUses256 = Boolean(largeFence) && /\/fence\/iron\/fence_256\.png/.test(largeFence.src || '');
    checks.threeSizesPlaced = facilities().length === 3 && new Set(facilities().map((f) => f.size)).size === 3;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    await wait(80);

    // 7) 땅 밖으로 나가는 자리는 빨강 (지도 왼쪽 끝 숲 쪽)
    panel.querySelector('[data-size="s"]').click();
    hover({ x: 300, y: 640 });
    await wait(30);
    checks.outsideFieldIsRed = ghost.classList.contains('is-bad');

    // 8) 울타리 그리기 순서: 안의 A 는 위·옆 울타리보다 앞, 아래 울타리보다 뒤
    const parts = [...root.querySelectorAll(`[data-facility="${small.id}"]`)];
    const back = parts.find((el) => el.classList.contains('home-facility-back'));
    const front = parts.find((el) => el.classList.contains('home-facility-front'));
    const zA = Number(monEl('mon-a').style.zIndex);
    result.z = { back: Number(back.style.zIndex), mon: zA, front: Number(front.style.zIndex) };
    checks.fenceLayering = Number(back.style.zIndex) < zA && zA < Number(front.style.zIndex);
    checks.fencePixelated = getComputedStyle(back).imageRendering === 'pixelated';
    // 바닥은 울타리 모양 마스크로 잘려 울타리 밖으로 삐져나오지 않는다.
    const smallFloorImg = parts.find((el) => el.classList.contains('home-facility-floor'));
    const floorMask = smallFloorImg ? getComputedStyle(smallFloorImg).webkitMaskImage || getComputedStyle(smallFloorImg).maskImage : '';
    checks.floorMaskedToFence = /\/fence\/wood\/mask_192\.png/.test(floorMask);
    // 소형은 96px 그림(자료 192px 의 모서리·띠·모서리 칸)을 쓴다
    const smallPen = facilities().find((f) => f.size === 's');
    const smallFence = smallPen && root.querySelector(`[data-facility="${smallPen.id}"].home-facility-back`);
    checks.smallUses96 = Boolean(smallFence) && /\/fence\/stone\/fence_96\.png/.test(smallFence.src || getComputedStyle(smallFence).backgroundImage);
    const img96 = new Image();
    img96.src = '/assets/ui/home/floor/sand/floor_96.png';
    await img96.decode().catch(() => {});
    checks.smallArt96 = img96.naturalWidth === 96;
    // 옛 배치(판 표시 없음)는 옛 소형 6칸 → 중형, 옛 중형 10칸 → 대형, 옛 대형 16칸 → 대형으로 옮겨 읽는다
    {
      const F = await import('/src/ui/homeFacilities.ts');
      const savedNow = [localStorage.getItem('pbl-dev-home-facilities-v1'), localStorage.getItem('pbl-dev-home-facilities-size')];
      localStorage.setItem('pbl-dev-home-facilities-v1', JSON.stringify([
        { id: 'a', size: 's', fence: 'wood', floor: null, col: 0, row: 0 },
        { id: 'b', size: 'm', fence: 'wood', floor: null, col: 10, row: 0 },
        { id: 'c', size: 'l', fence: 'wood', floor: null, col: 22, row: 0 },
      ]));
      localStorage.removeItem('pbl-dev-home-facilities-size');
      result.legacy = F.loadFacilities().map((f) => f.id + f.size);
      checks.legacyMigrated = JSON.stringify(result.legacy) === JSON.stringify(['am', 'bl', 'cl']);
      localStorage.setItem('pbl-dev-home-facilities-size', '2');
      checks.newFormatKept = JSON.stringify(F.loadFacilities().map((f) => f.id + f.size)) === JSON.stringify(['as', 'bm', 'cl']);
      localStorage.setItem('pbl-dev-home-facilities-v1', savedNow[0]);
      if (savedNow[1] === null) localStorage.removeItem('pbl-dev-home-facilities-size');
      else localStorage.setItem('pbl-dev-home-facilities-size', savedNow[1]);
    }

    // 9) 철거 모드: 강조 → 클릭 철거 → 되돌리기
    panel.querySelector('[data-build-mode="remove"]').click();
    await wait(30);
    checks.removeMode = root.classList.contains('is-removing');
    hover({ x: smallRect.left + 300, y: smallRect.top + 300 });
    await wait(30);
    const highlight = root.querySelector('[data-home-highlight]');
    checks.removeHighlight = !highlight.hidden && highlight.dataset.facility === small.id;
    clickAt({ x: smallRect.left + 300, y: smallRect.top + 300 });
    await wait(50);
    const toast = root.querySelector('[data-home-toast]');
    checks.removed = facilities().length === 2 && !root.querySelector(`.home-facilities [data-facility="${small.id}"]`);
    checks.undoToast = !toast.hidden;
    toast.querySelector('[data-home-undo]').click();
    await wait(50);
    checks.undoRestores = facilities().length === 3 && Boolean(root.querySelector(`.home-facilities [data-facility="${small.id}"]`));

    // 9-1) 바닥 변경: 모드 → 바닥 고르기(모드 유지) → 목장 노란 강조 → 클릭으로 교체
    const smallFloor = () => root.querySelector(`.home-facilities .home-facility-floor[data-facility="${small.id}"]`);
    const smallSaved = () => facilities().find((f) => f.id === small.id);
    panel.querySelector('[data-build-mode="floor"]').click();
    panel.querySelector('[data-floor="ice"]').click();
    await wait(30);
    checks.floorModeKept = root.classList.contains('is-flooring') && panel.dataset.mode === 'floor';
    hover({ x: smallRect.left + 300, y: smallRect.top + 300 });
    await wait(30);
    checks.floorHighlightYellow = !highlight.hidden && highlight.classList.contains('is-floor') && highlight.dataset.facility === small.id;
    clickAt({ x: smallRect.left + 300, y: smallRect.top + 300 });
    await wait(50);
    checks.floorChanged = smallSaved()?.floor === 'ice' && Boolean(smallFloor()?.src.includes('/floor/ice/'));
    checks.floorChangeKeepsFence = smallSaved()?.fence === 'wood' && facilities().length === 3;
    // '없음'으로 바꾸면 바닥을 걷어 낸다.
    panel.querySelector('[data-floor=""]').click();
    clickAt({ x: smallRect.left + 300, y: smallRect.top + 300 });
    await wait(50);
    checks.floorRemoved = smallSaved()?.floor === null && !smallFloor();
    // 크기나 울타리를 고르면 설치 모드로 돌아간다.
    panel.querySelector('[data-size="s"]').click();
    checks.shapePickReturnsToBuild = root.classList.contains('is-building') && !root.classList.contains('is-flooring');
    // 캡처를 위해 바닥을 다시 깐다.
    panel.querySelector('[data-build-mode="floor"]').click();
    panel.querySelector('[data-floor="lawn"]').click();
    clickAt({ x: smallRect.left + 300, y: smallRect.top + 300 });
    await wait(50);

    // 10) Esc = 끝내기
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
    await wait(30);
    checks.escCloses = panel.hidden && !root.classList.contains('is-building') && !root.classList.contains('is-removing') && ghost.hidden;

    // 11) 손으로는 울타리를 넘긴다: B 를 목장 안쪽 한가운데로 → 안에 들어간다.
    const dragTo = async (id, w) => {
      const el = monEl(id);
      const r = el.getBoundingClientRect();
      const rr = root.getBoundingClientRect();
      const start = { x: (r.left + r.width / 2 - rr.left) / k(), y: (r.top + r.height / 2 - rr.top) / k() };
      ptr(el, 'pointerdown', start);
      ptr(window, 'pointermove', toScreen(w));
      await wait(30);
      ptr(window, 'pointerup', toScreen(w));
      await wait(50);
    };
    const innerCenter = { x: (inner.left + inner.right) / 2 + 60, y: (inner.top + inner.bottom) / 2 };
    await dragTo('mon-b', innerCenter);
    checks.handCrossesFence = inInner(monPos('mon-b'));
    // 울타리 띠 위(바깥쪽 가까이)에 놓으면 밖으로 밀린다.
    await dragTo('mon-b', { x: smallRect.left + 10, y: (smallRect.top + smallRect.bottom) / 2 });
    result.bandDrop = monPos('mon-b');
    checks.bandDropPushedOut = !inRect(monPos('mon-b')) && monPos('mon-b').x < smallRect.left;

    // 12) 벽: 4초 동안 A 는 안쪽에서만, B(바로 바깥)는 목장 사각형에 들어가지 않는다.
    let aLeft = false;
    let bEntered = false;
    for (let i = 0; i < 40; i++) {
      await wait(100);
      if (!inInner(monPos('mon-a'))) aLeft = true;
      if (inRect(monPos('mon-b'))) bEntered = true;
    }
    checks.insideStaysInside = !aLeft;
    checks.outsideCannotEnter = !bEntered;

    // 13) 우클릭으로도 끝내기
    buildButton.click();
    await wait(30);
    ptr(world, 'pointerdown', { x: 640, y: 360 }, 2);
    await wait(30);
    checks.rightClickCloses = panel.hidden && !root.classList.contains('is-building');

    // 캡처용: 기본 시점에서 설치 미리보기(초록)를 띄운 상태로 끝낸다.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    buildButton.click();
    panel.querySelector('[data-size="s"]').click();
    panel.querySelector('[data-fence="white_picket"]').click();
    panel.querySelector('[data-floor="fire"]').click();
    await wait(200);
    hover({ x: 1700, y: 700 });
  } finally {
    result.savedFacilities = localStorage.getItem('pbl-dev-home-facilities-v1');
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
