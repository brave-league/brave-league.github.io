// 목장 꾸미기 (2026-10-27, 자료/계획/가구시스템.txt + 사용자 지시: 사서 보관함 → 가진 것만 놓기 · 이동 · 상점 가구/시설 타일 · 가축 울타리 변경)
// - 건축 판 탭 · 안 산 가구는 못 놓음 · [구매] · 책상 위 인형 · 겹치기 금지 · 매트 위 의자 · 책상 옮기면 위 인형도 · 타일 깔기/옮기기/걷기(보관함)
// - 트로피 · 트로피 소급 · 상점 > 가구(분류 탭)·시설(바닥 타일 ×10) · 운영 > 목장 [울타리변경] → 가축 울타리 재질
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/decor.png 1280 720 검증기록/probe/decor.setup.js 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const decor = await import('/src/app/decor.ts');
    const cat = await import('/src/app/furnitureCatalog.ts');
    const { gridCellRect } = await import('/src/ui/homeFacilities.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 50000 };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const withTrophy = decor.awardTrophy(c, 'junior');
    checks.trophyOwned = withTrophy.decor.owned.trophy_junior === 1;
    checks.catalog = cat.FURNITURE.length === 163 /* 2026-10-30 온라인 리그 시즌 보상 4개 */ && cat.furnitureDef('f049')?.name === '낡은책상' && cat.furnitureDef('f101')?.name === '피카츄인형';
    const hyper = { ...withTrophy, player: { ...withTrophy.player, rank: '하이퍼' } };
    const back = decor.backfillTrophies(hyper, '하이퍼');
    checks.backfill = back.added.join() === 'super' && back.career.decor.owned.trophy_junior === 1;
    checks.backfillOnce = decor.backfillTrophies(back.career, '하이퍼').added.length === 0;
    checks.backfillChampion = decor.backfillTrophies(c, '챔피언').added.join() === 'junior,super,hyper,master,brave';
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(withTrophy);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(1500);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(200); }

    farmEl.querySelector('[data-home-hammer]').click();
    await wait(300);
    checks.tabs = [...farmEl.querySelectorAll('[data-build-tab]')].map((t) => t.textContent).join() === '울타리,바닥,가구';
    farmEl.querySelector('[data-build-tab="decor"]').click();
    await wait(200);
    // 2026-10-31: 가구는 '보유중'이 기본이라, 이 검사는 매트 분류로 돌아간 뒤에 본다.
    farmEl.querySelector('.player-build-cat[data-category="매트"]')?.click();
    await wait(150);
    const matCard = farmEl.querySelector('.player-build-furn[data-item="f035"]');
    checks.unownedGray = Boolean(matCard?.classList.contains('is-unowned')) && /×0/.test(matCard?.textContent ?? '');
    checks.placeDisabled = farmEl.querySelector('[data-decor-action="place"]')?.disabled === true;
    info.buttons = [...farmEl.querySelectorAll('.player-build-actions button')].map((b) => b.textContent).join();
    checks.decorButtons = info.buttons === '놓기,이동,철거,구매';

    const at = (col, row, w = 1, h = 1) => { const r = gridCellRect(col, row, w, h); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; };
    const act = (tool, col, row, w, h) => { farm.startDecorTool(tool); farm.decorClick(at(col, row, w, h)); };
    const saved = async () => await store.load(0);
    const C = 20, R = 3;
    act({ kind: 'place', item: 'f049' }, C, R, 2, 2);
    let s = await saved();
    checks.notOwnedBlocked = !s.decor?.placed?.length && /\[구매\]/.test(document.querySelector('.player-build-bar-text')?.textContent ?? '');
    farm.decorBuy('f049'); // 6000
    farm.decorBuy('f101'); // 3000
    farm.decorBuy('f035'); // 4000
    farm.decorBuy('f032'); // 2000
    s = await saved();
    checks.bought = s.player.money === 35000 && s.decor.owned.f049 === 1 && s.decor.owned.f035 === 1;
    act({ kind: 'place', item: 'f049' }, C, R, 2, 2);
    act({ kind: 'place', item: 'f101' }, C + 1, R + 1);
    act({ kind: 'place', item: 'f032' }, C, R);
    s = await saved();
    checks.deskAndDoll = s.decor.placed.some((p) => p.item === 'f049') && s.decor.placed.some((p) => p.item === 'f101');
    checks.chairBlocked = !s.decor.placed.some((p) => p.item === 'f032') && s.decor.owned.f032 === 1;
    act({ kind: 'place', item: 'f035' }, C + 3, R, 3, 3);
    act({ kind: 'place', item: 'f032' }, C + 4, R + 1);
    s = await saved();
    checks.chairOnMat = s.decor.placed.some((p) => p.item === 'f032' && p.col === C + 4) && s.player.money === 35000;
    farm.startDecorTool({ kind: 'move' });
    farm.decorClick(at(C, R));
    info.moveBar = document.querySelector('.player-build-bar-text')?.textContent;
    farm.decorClick(at(C, R + 4, 2, 2));
    s = await saved();
    const desk = s.decor.placed.find((p) => p.item === 'f049');
    const doll = s.decor.placed.find((p) => p.item === 'f101');
    info.moved = { desk, doll };
    checks.moveDeskWithDoll = desk.col === C && desk.row === R + 4 && doll.col === C + 1 && doll.row === R + 5 && /옮길 자리/.test(info.moveBar ?? '');
    act({ kind: 'paint', theme: 'wood_planks' }, C - 1, R);
    s = await saved();
    checks.tileNeedsOwn = !Object.keys(s.decor.floors).length;
    farm.decorBuy('floor:wood_planks');
    farm.decorBuy('floor:wood_planks');
    act({ kind: 'paint', theme: 'wood_planks' }, C - 1, R);
    act({ kind: 'paint', theme: 'wood_planks' }, C - 1, R + 1);
    s = await saved();
    checks.tilesLaid = s.decor.floors[`${C - 1},${R}`] === 'wood_planks' && !s.decor.owned['floor:wood_planks'] && s.player.money === 34800;
    farm.startDecorTool({ kind: 'move-floor' });
    farm.decorClick(at(C - 1, R));
    farm.decorClick(at(C - 2, R));
    s = await saved();
    checks.tileMoved = s.decor.floors[`${C - 2},${R}`] === 'wood_planks' && !s.decor.floors[`${C - 1},${R}`];
    act({ kind: 'erase' }, C - 2, R);
    s = await saved();
    checks.eraseToStorage = s.decor.owned['floor:wood_planks'] === 1 && !s.decor.floors[`${C - 2},${R}`];
    const z = (item) => Number(farmEl.querySelector(`.home-decor-item[data-item="${item}"]`)?.style.zIndex);
    checks.layers = z('f035') === 2 && z('f101') === z('f049') + 1 && z('f049') > 10;
    checks.obstacles = farm.decorView.obstacles().length === 2;
    act({ kind: 'place', item: 'trophy_junior' }, C - 4, R, 1, 2);
    s = await saved();
    checks.trophyPlaced = s.decor.placed.some((p) => p.item === 'trophy_junior');
    farm.startDecorTool({ kind: 'remove' });
    farm.decorClick(at(C, R + 4));
    s = await saved();
    checks.removeDeskWithDoll = s.decor.owned.f049 === 1 && s.decor.owned.f101 === 1;
    farm.leaveBuildAction();
    farm.setBuildOpen(false);
    await wait(200);

    farm.onMenuSelect('shop', '가구');
    const shop = await until(() => document.querySelector('.shop-overlay'), 8000);
    info.shopTabs = [...(shop?.querySelectorAll('.shop-tab') ?? [])].map((t) => t.textContent).join();
    checks.shopFurnitureTabs = info.shopTabs === '매트,의자,책상,쿠션,포스터,화분,인형,큰 인형,장식품';
    shop.querySelector('.shop-buy[data-buy="f087"]')?.click();
    await wait(500);
    s = await saved();
    checks.shopBuyFurniture = s.decor.owned.f087 === 1 && s.player.money === 34300;
    shop.querySelector('[data-action="shop-close"]').click();
    await wait(300);
    farm.onMenuSelect('shop', '시설');
    const fac = await until(() => document.querySelector('.shop-overlay'), 8000);
    checks.shopTiles = fac.querySelectorAll('.shop-item.is-decor').length === 28;
    fac.querySelector('.shop-buy[data-buy="floor:fire"][data-count="10"]')?.click();
    await wait(500);
    s = await saved();
    checks.shopBuyTiles = s.decor.owned['floor:fire'] === 10 && s.player.money === 33300;
    fac.querySelector('[data-action="shop-close"]').click();
    await wait(300);

    farm.onMenuSelect('manage', '목장');
    const fenceBtn = await until(() => document.querySelector('[data-action="ranch-fence-open"]'), 8000);
    checks.fenceButton = Boolean(fenceBtn);
    fenceBtn?.click();
    await wait(200);
    checks.fenceGrid = document.querySelectorAll('.hatchery-fence').length === 12;
    document.querySelector('.hatchery-fence[data-fence="stone"]')?.click();
    await wait(600);
    s = await saved();
    info.pen = farmEl.querySelector('.home-facility-back')?.getAttribute('src');
    checks.penFence = s.ranch?.fence === 'stone' && /fence\/stone\//.test(info.pen ?? '');
    document.querySelector('[data-action="hatchery-close"]')?.click();
    await wait(400);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
