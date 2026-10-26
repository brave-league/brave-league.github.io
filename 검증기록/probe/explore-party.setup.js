// 탐험 업그레이드 '동료 모집' (수분 보충 자리, 2026-10-26): 동시에 보낼 수 있는 탐험 1 → 2 → 3.
// 산 수분 보충은 불러올 때 돈을 돌려준다. 여러 탐험: 목장에서 빠짐 · 초상화 아이콘 여러 개 · 날이 바뀌면 각자 귀환 팝업.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/explore-party.png 1280 720 검증기록/probe/explore-party.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const ex = await import('/src/app/exploration.ts');
    const up = await import('/src/app/explorationUpgrades.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    const extra = ['0001', '0007', '0025'].map((key) => createStarterOwned(byKey.get(key)));
    for (const mon of extra) { c.owned.push(mon); c.party.push(mon.id); }
    // 예전 세이브: 수분 보충 2단계를 샀다 (5,000 + 10,000)
    c.explorationUpgrades = { device: 0, quick: 0, water: 2, smell: 0 };
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 20000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };

    // 규칙 함수
    const cats = up.EXPLORATION_UPGRADE_CATEGORIES.map((cat) => cat.id);
    info.categories = cats;
    const party = up.EXPLORATION_UPGRADE_CATEGORIES.find((cat) => cat.id === 'party');
    checks.partyReplacesWater = JSON.stringify(cats) === JSON.stringify(['device', 'quick', 'party', 'smell']) && party.ko === '동료 모집' && party.desc === '탐험에 보낼 수 있는 포켓몬의 수를 늘립니다.';
    checks.partyLevels = JSON.stringify(party.levels.map((l) => [l.level, l.effect, l.price])) === JSON.stringify([[0, '기본값', 0], [1, '탐험 가능 포켓몬 수 +1', 10000], [2, '탐험 가능 포켓몬 수 +2', 20000]]);
    checks.capacity = up.explorationCapacity(c) === 1 && up.explorationCapacity({ ...c, explorationUpgrades: { ...c.explorationUpgrades, party: 2 } }) === 3;
    checks.fatigueFixed20 = up.explorationFatigueCost(c) === 20;
    // 예전 세이브의 탐험 하나도 읽는다
    const legacy = { ...c, exploration: { kind: 'simple', monId: extra[0].id, season: 1, departDay: 3, returnDay: 4 } };
    checks.legacyRead = ex.explorationsOf(legacy).length === 1 && ex.isExploring(legacy, extra[0].id);

    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(900);
    // 환불 알림
    const refundMsg = await until(() => document.querySelector('.sky-dialog-message'), 5000);
    info.refundMsg = refundMsg?.textContent;
    let saved = await store.load(0);
    checks.waterRefunded = saved.player.money === 35000 && saved.explorationUpgrades.water === 0 && /15,000G/.test(info.refundMsg ?? '');
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(300);

    // 동료 모집 1단계 구매 (탐험 화면 업그레이드)
    farm.onMenuSelect('outing', '탐험');
    (await until(() => document.querySelector('[data-action="explore-upgrade-open"]'))).click();
    await wait(200);
    (await until(() => document.querySelector('[data-upgrade-cat="party"]'))).click();
    await wait(100);
    (await until(() => { const b = document.querySelector('[data-action="upgrade-buy"]'); return b && !b.disabled ? b : null; })).click();
    await wait(500);
    saved = await store.load(0);
    checks.boughtParty = saved.explorationUpgrades.party === 1 && saved.player.money === 25000;
    document.querySelector('[data-action="explore-close"]')?.click();
    await wait(300);

    // 2마리 보내기 (실제 화면, 두 번)
    const send = async (monId) => {
      farm.onMenuSelect('outing', '탐험');
      (await until(() => document.querySelector('[data-explore="simple"]'))).click();
      (await until(() => document.querySelector(`.explore-member[data-mon="${monId}"]`))).click();
      (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 2000))?.click();
      await until(async () => (await store.load(0)).explorations?.some((s) => s.monId === monId), 8000);
      await wait(300);
      document.querySelector('[data-action="explore-close"]')?.click();
      await wait(400);
    };
    await send(extra[0].id);
    const menuLocked1 = farmEl.querySelector('.home-menu-row[data-item="탐험"]')?.classList.contains('is-exploring-locked');
    await send(extra[1].id);
    saved = await store.load(0);
    info.explorations = saved.explorations;
    checks.twoAtOnce = saved.explorations?.length === 2 && !saved.exploration;
    checks.menuOpenAfterFirst = menuLocked1 === false;
    checks.menuLockedWhenFull = farmEl.querySelector('.home-menu-row[data-item="탐험"]')?.classList.contains('is-exploring-locked') === true;
    const onMap = farm.mons.map((m) => m.owned?.id);
    checks.bothHidden = !onMap.includes(extra[0].id) && !onMap.includes(extra[1].id) && onMap.length === 2;
    const icons = [...farmEl.querySelectorAll('[data-alert="explore"]')];
    checks.twoIcons = icons.length === 2 && icons.every((b) => !b.hidden);
    icons[1]?.click();
    const msg = await until(() => document.querySelector('.sky-dialog-message'), 4000);
    info.popup = msg?.textContent;
    checks.popupPerMon = /꼬부기/.test(info.popup ?? '');
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(200);

    // 귀환: 규칙 함수로 다음 날 (둘 다 간단 탐험 1일)
    const { loadItemGrades } = await import('/src/app/itemPrices.ts');
    const next = { ...saved, player: { ...saved.player, day: saved.player.day + 1 } };
    const back = ex.resolveExplorations(next, await loadItemGrades(), byKey, Math.random, 0);
    info.returned = back?.results.map((r) => r.monName);
    checks.bothReturn = back?.results.length === 2 && ex.explorationsOf(back.career).length === 0 && back.career.owned.every((m) => !m.exploring);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
