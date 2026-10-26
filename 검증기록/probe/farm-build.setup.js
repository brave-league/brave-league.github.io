// 상점 '시설' 탭 울타리 구매 · 가방 '시설' 탭 판매 · 홈 망치(건축 모드) 설치/이동/철거 (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/farm-build.png 1280 720 검증기록/probe/farm-build.setup.js 300
// 사진: 마지막은 설치 중(판은 숨고 위쪽 띠 + 미리보기). window.__shotPanel = true 면 판을 띄운 채 찍는다.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { canPlace, facilityRect } = await import('/src/ui/homeFacilities.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 20000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(800);
    const saved = async () => (await store.load(0));

    // 1) 상점 시설 탭에서 구매
    // 도구에는 시설 탭이 없다
    farm.onMenuSelect('shop', '도구');
    await until(() => document.querySelector('.shop-overlay'));
    await wait(100);
    checks.toolsHasNoFacilityTab = !document.querySelector('.shop-overlay [data-tab="facility"]') && document.querySelectorAll('.shop-overlay .shop-tab').length === 4;
    checks.toolsHasNoFences = !document.querySelector('.shop-overlay [data-item="fence_s"]');
    document.querySelector('[data-action="shop-close"]').click();
    await wait(200);
    // 상점 > 시설은 따로 열린다 (메뉴 칸 확인 + 열기)
    checks.menuHasFacility = Boolean(document.querySelector('.home-menu-item[data-menu="shop"] .home-menu-row[data-item="시설"]'));
    farm.onMenuSelect('shop', '시설');
    await until(() => document.querySelector('.shop-overlay'));
    await wait(100);
    info.shopTitle = document.querySelector('.shop-overlay .shop-title')?.textContent;
    checks.facilityShopTitle = info.shopTitle === '시설' && document.querySelectorAll('.shop-overlay .shop-tab').length === 0;
    info.shopItems = [...document.querySelectorAll('.shop-overlay [data-item]')].map((e) => e.dataset.item);
    checks.shopFacilityTab = JSON.stringify(info.shopItems) === JSON.stringify(['fence_s', 'fence_m', 'fence_l']);
    info.shopPrices = [...document.querySelectorAll('.shop-item-price')].map((e) => e.textContent);
    const buy = async (id) => { document.querySelector(`[data-buy="${id}"]`).click(); await until(() => !document.querySelector(`[data-buy="${id}"]`)?.disabled || true); await wait(250); };
    await buy('fence_s');
    await buy('fence_s');
    await buy('fence_m');
    let s1 = await saved();
    info.afterBuy = { money: s1.player.money, inv: s1.inventory };
    checks.bought = s1.player.money === 15000 && s1.inventory.fence_s === 2 && s1.inventory.fence_m === 1;
    info.ownedBadge = document.querySelector('[data-item="fence_s"] .shop-item-owned')?.textContent;
    document.querySelector('[data-action="shop-close"]').click();
    await wait(300);
    checks.farmKnowsOwned = farm.playerBuild.ownedOf('s') === 2 && farm.playerBuild.ownedOf('m') === 1;

    // 2) 망치 → 판
    const hammer = document.querySelector('[data-home-hammer]');
    checks.hammerShown = Boolean(hammer) && hammer.getBoundingClientRect().width > 20;
    info.hammerRect = hammer && (({ x, y, width, height }) => ({ x, y, width, height }))(hammer.getBoundingClientRect());
    hammer.click();
    await wait(150);
    const panel = document.querySelector('[data-player-build]');
    const bar = document.querySelector('[data-player-build-bar]');
    checks.panelOpens = !panel.hidden && bar.hidden;
    document.querySelector('[data-player-build] [data-size="s"]').click();
    document.querySelector('[data-player-build] [data-fence="stone"]')?.click();
    await wait(50);

    // 빈 땅 찾기 (화면 좌표)
    const findSpot = (size, others, avoid) => {
      for (let y = 300; y < 1000; y += 40) for (let x = 300; x < 1700; x += 40) {
        const p = { x, y };
        const world = farm.camera.screenToWorld(p);
        const cand = farm.buildCandidate(world);
        if (cand.size !== size) continue;
        if (farm.pointerOverUi(p)) continue;
        if (avoid && Math.abs(cand.col - avoid.col) < 6 && Math.abs(cand.row - avoid.row) < 6) continue;
        if (canPlace(cand, others)) return { p, cand };
      }
      return null;
    };

    // 3) 설치
    document.querySelector('[data-build-action="build"]').click();
    await wait(100);
    checks.panelHiddenWhileBuilding = panel.hidden && !bar.hidden && farm.buildMode === 'build';
    info.barText = bar.textContent;
    const spot = findSpot('s', farm.facilities);
    info.spot = spot && { p: spot.p, col: spot.cand.col, row: spot.cand.row };
    const before = farm.facilities.length;
    farm.buildClick(spot.p);
    await wait(400);
    let s2 = await saved();
    info.afterPlace = { placed: s2.facilities?.placed, inv: s2.inventory };
    checks.placed = farm.facilities.length === before + 1 && s2.facilities?.placed?.length === 1 && s2.inventory.fence_s === 1 && s2.facilities.placed[0].fence === 'stone';
    checks.stillBuilding = farm.buildMode === 'build' && panel.hidden;

    // 4) Esc → 판으로
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
    await wait(100);
    checks.escBackToPanel = !panel.hidden && bar.hidden && farm.buildMode === 'none';

    // 5) 이동
    document.querySelector('[data-build-action="move"]').click();
    await wait(50);
    checks.panelHiddenWhileMoving = panel.hidden && !bar.hidden;
    const placedFac = farm.facilities.find((f) => f.id === s2.facilities.placed[0].id);
    const r = facilityRect(placedFac);
    const center = farm.camera.worldToScreen ? farm.camera.worldToScreen({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }) : spot.p;
    farm.buildClick(center);
    checks.picked = farm.movingFacilityId === placedFac.id;
    const others = farm.facilities.filter((f) => f.id !== placedFac.id);
    const spot2 = findSpot('s', others, placedFac);
    farm.buildClick(spot2.p);
    await wait(400);
    let s3 = await saved();
    info.afterMove = s3.facilities?.placed;
    checks.moved = s3.facilities.placed[0].col === spot2.cand.col && s3.facilities.placed[0].row === spot2.cand.row && (s3.facilities.placed[0].col !== placedFac.col || s3.facilities.placed[0].row !== placedFac.row);

    // 미리 깔린 울타리는 집을 수 없다
    const preset = farm.facilities.find((f) => !farm.playerFacilityIds.has(f.id));
    if (preset) {
      const pr = facilityRect(preset);
      checks.presetNotPickable = farm.facilityAt({ x: (pr.left + pr.right) / 2, y: (pr.top + pr.bottom) / 2 }) === null;
    }
    info.presetCount = farm.facilities.length - farm.playerFacilityIds.size;
    farm.leaveBuildAction();

    // 6) 철거
    document.querySelector('[data-build-action="remove"]').click();
    await wait(50);
    const moved = farm.facilities.find((f) => f.id === placedFac.id);
    const mr = facilityRect(moved);
    farm.buildClick(farm.camera.worldToScreen({ x: (mr.left + mr.right) / 2, y: (mr.top + mr.bottom) / 2 }));
    await wait(400);
    let s4 = await saved();
    checks.removed = (s4.facilities?.placed?.length ?? 0) === 0 && s4.inventory.fence_s === 2 && !farm.facilities.some((f) => f.id === placedFac.id);
    checks.backToPanelWhenNoneLeft = !panel.hidden && farm.buildMode === 'none';
    checks.noUndoToast = document.querySelector('[data-home-toast]').hidden;
    checks.layoutUntouched = !JSON.stringify(farm.homeLayout.structures).includes(placedFac.id);

    // 7) 판 닫기 → 가방 시설 탭에서 판매
    document.querySelector('[data-action="build-close"]').click();
    await wait(50);
    checks.closed = panel.hidden && bar.hidden;
    farm.onMenuSelect('pokemon', '가방');
    await until(() => document.querySelector('[data-action="bag-close"]'));
    document.querySelector('.bag-screen [data-tab="facility"], [data-tab="facility"]').click();
    await wait(100);
    info.bagItems = [...document.querySelectorAll('[data-item]')].map((e) => e.dataset.item);
    checks.bagFacilityTab = info.bagItems.includes('fence_s') && info.bagItems.includes('fence_m');
    checks.bagNoHold = !document.querySelector('[data-hold="fence_s"]');
    document.querySelector('[data-sell="fence_s"]').click();
    const yes = await until(() => document.querySelector('[data-answer="yes"]'));
    yes.click();
    await wait(500);
    const s5 = await saved();
    checks.sold = s5.player.money === 15500 && s5.inventory.fence_s === 1;
    checks.farmCountAfterSell = farm.playerBuild.ownedOf('s') === 1;
    document.querySelector('[data-action="bag-close"]').click();
    await wait(300);

    // 사진
    hammer.click();
    await wait(100);
    if (!window.__shotPanel) {
      document.querySelector('[data-build-action="build"]').click();
      const s = findSpot('s', farm.facilities);
      farm.lastPointer = s.p;
      farm.updateBuildHover();
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
