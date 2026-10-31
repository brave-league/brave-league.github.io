// 2026-10-31 사용자 요청 세 가지:
//  1) 포켓몬 고르는 순서 = 박스 화면 목장 칸 순서(즐겨찾기 먼저) — 탐험·연구소·도구 사용도 (career.ts ranchOrder)
//     + 포켓몬 목록 [▲][▼]로 순서 바꾸기 (career.ts moveInRanch, 즐겨찾기 묶음은 넘지 않는다)
//  2) 연구소 성격: '고집 (공격 업, 특공 다운)' — 업은 빨강, 다운은 파랑. 결과 창에도
//  3) 바닥 타일 위에도 울타리 설치 (homeDecor.ts blocksFence 는 가구만 막는다)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/order-nature-fence.png 1280 720 검증기록/probe/order-nature-fence.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  const q = (sel) => document.querySelector(sel);
  const qa = (sel) => [...document.querySelectorAll(sel)];
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const career = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = career.createStarterCareer('하나', byKey.get('0004'));
    const charm = c.owned[0];
    charm.nature = 'adamant';
    const [p7, p1, p25] = ['0007', '0001', '0025'].map((k) => career.createStarterOwned(byKey.get(k)));
    p25.nature = 'hardy';
    p1.favorite = true;
    c.owned.push(p7, p1, p25);
    // 잡은 순서(owned)와 다른 목장 순서
    c.party = [p25.id, charm.id, p7.id, p1.id];
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 5000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    c.decor = { owned: {}, placed: [], floors: { '20,3': 'wood_planks', '21,3': 'wood_planks' } };

    // 1) 순서 (모듈)
    const expected = [p1.id, p25.id, charm.id, p7.id];
    checks.ranchOrder = career.ranchOrder(c).map((m) => m.id).join() === expected.join();
    checks.cantCrossFavorite = career.moveInRanch(c, p25.id, -1) === null && career.moveInRanch(c, p1.id, 1) === null;
    const moved = career.moveInRanch(c, p7.id, -1);
    checks.moveSwapsTwo = moved?.party.join() === [p25.id, p7.id, charm.id, p1.id].join();

    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    q('[data-action="guest"]').click();
    await until(() => q('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(1200);
    for (let i = 0; i < 6; i++) { q('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }

    // 3) 타일 위 울타리: (19,2) 소형 3×3 울타리의 띠가 (20,3)·(21,3) 타일을 덮는다
    checks.fenceOverTile = farm.decorView.blocksFence({ col: 19, row: 2, w: 3, h: 3 }) === false && farm.fenceFits({ size: 's', col: 19, row: 2 }, []) === true;

    // 1) 포켓몬 목록 순서 + [▲][▼]
    farm.onMenuSelect('pokemon', '포켓몬 목록');
    await until(() => qa('.pl-card').length === 4, 8000);
    info.listOrder = qa('.pl-card').map((card) => card.dataset.mon);
    checks.listOrder = info.listOrder.join() === expected.join();
    qa('.pl-card').find((card) => card.dataset.mon === p7.id).click();
    await wait(100);
    checks.arrowsOnSelected = qa('.pl-card-order').length === 1 && q('.pl-card.is-selected [data-action="pl-move-down"]')?.disabled === true;
    q('.pl-card.is-selected [data-action="pl-move-up"]').click();
    await until(() => qa('.pl-card')[2]?.dataset.mon === p7.id, 4000);
    const saved1 = await store.load(0);
    info.savedParty = saved1.party;
    checks.reorderSaved = saved1.party.join() === [p25.id, p7.id, charm.id, p1.id].join() && qa('.pl-card').map((x) => x.dataset.mon).join() === [p1.id, p25.id, p7.id, charm.id].join();
    q('[data-action="pl-close"]').click();
    await wait(300);

    // 1) 연구소도 같은 순서 + 2) 성격 설명
    farm.onMenuSelect('training', '연구소');
    await until(() => q('[data-lab="nature"]'), 8000);
    q('[data-lab="nature"]').click();
    await until(() => qa('.explore-team [data-mon]').length === 4, 8000);
    info.labOrder = qa('.explore-team [data-mon]').map((row) => row.dataset.mon);
    checks.labOrder = info.labOrder.join() === [p1.id, p25.id, p7.id, charm.id].join();
    const charmRow = q(`[data-mon="${charm.id}"]`);
    info.charmLine = charmRow?.textContent;
    checks.natureLine = /고집 \(공격 업, 특공 다운\)/.test(info.charmLine ?? '')
      && getComputedStyle(charmRow.querySelector('.lab-stat-up')).color === 'rgb(224, 71, 58)'
      && getComputedStyle(charmRow.querySelector('.lab-stat-down')).color === 'rgb(47, 127, 216)';
    checks.neutralLine = /노력 \(변화 없음\)/.test(q(`[data-mon="${p25.id}"]`)?.textContent ?? '');
    charmRow.click();
    (await until(() => q('.sky-dialog [data-answer="yes"]'), 4000)).click();
    const result = await until(() => q('.sky-dialog.is-alert .sky-dialog-message'), 6000);
    info.natureResult = result?.textContent;
    checks.natureResult = /성격이 바뀌었다!/.test(info.natureResult ?? '') && /고집 \(공격 업, 특공 다운\)→ .+ \(/.test(info.natureResult ?? '') && Boolean(result?.querySelector('.lab-stat-up, .lab-nature-effect'));
    await wait(300);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
