// 목장 꾸미기 (2026-10-27, 자료/계획/가구시스템.txt): 바닥 타일 · 가구 · 책상 위 물건 · 철거 · 트로피
// - 건축 판 탭(울타리/바닥/가구) · 가구 놓기(보관함 없으면 값 냄) · 책상 위 작은 인형 · 겹치기 금지 · 매트 위 의자
// - 바닥 타일 칸당 100G · 울타리 안쪽 · 띠 위 금지 · 책상 철거하면 위 물건도 보관함 · 가구는 포켓몬 장애물 · 트로피(1·2위, 브레이브 1위)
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
    // 트로피: 주니어 2위 → 받음 · 브레이브 2위 → 규칙상 main 이 주지 않음 (여기선 함수만)
    const withTrophy = decor.awardTrophy(c, 'junior');
    checks.trophyOwned = withTrophy.decor.owned.trophy_junior === 1;
    // 트로피 기능 전 세이브: 하이퍼 등급 → 주니어·슈퍼 트로피, 이미 가진 주니어는 더 주지 않음, 두 번째는 그대로
    const hyper = { ...withTrophy, player: { ...withTrophy.player, rank: '하이퍼' } };
    const back = decor.backfillTrophies(hyper, '하이퍼');
    info.backfill = back.added;
    checks.backfill = back.added.join() === 'super' && back.career.decor.owned.trophy_junior === 1 && back.career.decor.owned.trophy_super === 1;
    checks.backfillOnce = decor.backfillTrophies(back.career, '하이퍼').added.length === 0;
    const champ = decor.backfillTrophies(c, '챔피언');
    checks.backfillChampion = champ.added.join() === 'junior,super,hyper,master,brave';
    checks.catalog = cat.FURNITURE.length === 159 && cat.furnitureDef('f049')?.name === '낡은책상' && cat.furnitureDef('f101')?.name === '피카츄인형';
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(withTrophy);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(1500);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(200); }

    // 판 탭
    farmEl.querySelector('[data-home-hammer]').click();
    await wait(300);
    const tabs = [...farmEl.querySelectorAll('[data-build-tab]')].map((t) => t.textContent);
    checks.tabs = tabs.join() === '울타리,바닥,가구';
    farmEl.querySelector('[data-build-tab="decor"]').click();
    await wait(200);
    checks.trophyTab = Boolean(farmEl.querySelector('[data-category="트로피"]'));

    // 지도 한가운데 근처 빈 칸에 놓는다 (세계 좌표로 바로 클릭)
    const at = (col, row, w = 1, h = 1) => { const r = gridCellRect(col, row, w, h); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; };
    const act = (tool, col, row, w, h) => { farm.startDecorTool(tool); farm.decorClick(at(col, row, w, h)); };
    const saved = async () => (await store.load(0));
    const C = 20, R = 3;
    act({ kind: 'place', item: 'f049' }, C, R, 2, 2); // 낡은책상 2×2 6000G
    let s = await saved();
    checks.deskPlaced = s.decor.placed.some((p) => p.item === 'f049' && p.col === C && p.row === R) && s.player.money === 44000;
    act({ kind: 'place', item: 'f101' }, C + 1, R + 1); // 피카츄인형 책상 위
    s = await saved();
    checks.dollOnDesk = s.decor.placed.some((p) => p.item === 'f101') && s.player.money === 41000;
    act({ kind: 'place', item: 'f032' }, C, R); // 의자를 책상에 겹쳐 → 안 됨
    s = await saved();
    checks.chairBlocked = !s.decor.placed.some((p) => p.item === 'f032') && s.player.money === 41000;
    info.bar = document.querySelector('.player-build-bar-text')?.textContent;
    checks.blockNotice = /겹칩니다/.test(info.bar ?? '');
    act({ kind: 'place', item: 'f035' }, C + 3, R, 3, 3); // 번개매트 3×3
    act({ kind: 'place', item: 'f032' }, C + 4, R + 1); // 매트 위 의자
    s = await saved();
    checks.chairOnMat = s.decor.placed.some((p) => p.item === 'f032' && p.col === C + 4) && s.player.money === 41000 - 4000 - 2000;
    act({ kind: 'paint', theme: 'wood_planks' }, C - 1, R);
    act({ kind: 'paint', theme: 'wood_planks' }, C - 1, R + 1);
    s = await saved();
    checks.floorPaid = s.decor.floors[`${C - 1},${R}`] === 'wood_planks' && s.player.money === 35000 - 200;
    checks.floorRendered = farmEl.querySelectorAll('.home-decor-floor').length === 2 && farmEl.querySelectorAll('.home-decor-item').length === 4;
    // 장애물: 책상은 막고, 매트는 막지 않는다
    const obs = farm.decorView.obstacles();
    info.obstacles = obs.length;
    checks.obstacles = obs.length === 2; // 책상 · 의자 (매트·책상 위 인형 제외)
    // 층: 매트(2) < 책상(세로) < 인형(책상 + 1)
    const z = (item) => Number(farmEl.querySelector(`.home-decor-item[data-item="${item}"]`)?.style.zIndex);
    info.z = { mat: z('f035'), desk: z('f049'), doll: z('f101'), floor: getComputedStyle(farmEl.querySelector('.home-decor-floor')).zIndex };
    checks.layers = z('f035') === 2 && z('f101') === z('f049') + 1 && z('f049') > 10;
    // 트로피를 땅에 (보관함 → 값 없음)
    act({ kind: 'place', item: 'trophy_junior' }, C - 3, R, 1, 2);
    s = await saved();
    checks.trophyPlaced = s.decor.placed.some((p) => p.item === 'trophy_junior') && !s.decor.owned.trophy_junior && s.player.money === 34800;
    // 책상 철거 → 인형도 보관함
    farm.startDecorTool({ kind: 'remove' });
    farm.decorClick(at(C, R));
    s = await saved();
    checks.removeDeskWithDoll = !s.decor.placed.some((p) => p.item === 'f049' || p.item === 'f101') && s.decor.owned.f049 === 1 && s.decor.owned.f101 === 1;
    // 보관함에서 다시 놓으면 값을 내지 않는다
    act({ kind: 'place', item: 'f049' }, C, R + 4, 2, 2);
    s = await saved();
    checks.reuseOwned = s.player.money === 34800 && !s.decor.owned.f049;
    farm.leaveBuildAction?.();
    farm.setBuildOpen?.(false);
    await wait(300);
    // 캡처용 시점
    const r = gridCellRect(C, R);
    window.__pbl.farm.camera?.setView?.({ x: r.left - 300, y: r.top - 200 });
    await wait(800);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
