// 은색병뚜껑(10,000G)·금색병뚜껑(60,000G) 소모품 (2026-10-28): 상점에 없음 · 탐험 후보 · 가방에서 사용
// 은색 = 고른 능력치 하나 V (이미 V 는 못 고름) · 금색 = 모두 V (모두 V 면 못 씀)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/bottlecaps.png 1280 720 검증기록/probe/bottlecaps.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const { DATA } = await import('/src/game/data.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const prices = await (await fetch('/assets/data/item_prices.json')).json();
    const grades = await (await fetch('/assets/data/item_grades.json')).json();
    checks.data = DATA.items.bottlecap?.kind === 'consumable' && DATA.items.goldbottlecap?.kind === 'consumable' && prices.bottlecap === 10000 && prices.goldbottlecap === 60000;
    info.grades = [grades.bottlecap, grades.goldbottlecap];
    // 탐험 보상 후보에 두 병뚜껑이 들어 있는지 (여러 번 굴린다)
    const ex = await import('/src/app/exploration.ts');
    const c0 = createStarterCareer('하나', byKey.get('0004'));
    const seen = new Set();
    for (let i = 0; i < 4000; i++) {
      const state = { kind: 'hard', monId: c0.owned[0].id, season: 1, departDay: 1, returnDay: 1 };
      const career = { ...c0, explorations: [state] };
      const r = ex.resolveExploration(career, grades, byKey, Math.random, 0, state);
      if (r?.result?.itemId) seen.add(r.result.itemId);
      if (seen.has('bottlecap') && seen.has('goldbottlecap')) break;
    }
    info.seenCount = seen.size;
    checks.explorationDrops = seen.has('bottlecap') && seen.has('goldbottlecap');

    const c = createStarterCareer('하나', byKey.get('0004'));
    const charm = c.owned[0];
    charm.ivs = { hp: 31, atk: 12, def: 31, spa: 5, spd: 31, spe: 31 };
    const full = createStarterOwned(byKey.get('0001'));
    full.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    const low = createStarterOwned(byKey.get('0007'));
    low.ivs = { hp: 1, atk: 2, def: 3, spa: 4, spd: 5, spe: 6 };
    c.owned.push(full, low);
    c.party.push(full.id, low.id);
    c.inventory = { bottlecap: 2, goldbottlecap: 1 };
    c.inventoryOrder = ['bottlecap', 'goldbottlecap'];
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 500000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(1000);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    let saved = await store.load(0);
    checks.notDropped = saved.inventory.bottlecap === 2 && saved.inventory.goldbottlecap === 1;

    // 상점(도구): 어느 탭에도 없다
    farm.onMenuSelect('shop', '도구');
    const shop = await until(() => document.querySelector('.shop-overlay'), 8000);
    const found = [];
    for (const tab of [...shop.querySelectorAll('.shop-tab')]) {
      tab.click();
      await wait(120);
      if (document.querySelector('.shop-overlay [data-buy="bottlecap"], .shop-overlay [data-buy="goldbottlecap"]')) found.push(tab.textContent);
    }
    info.shopTabs = [...shop.querySelectorAll('.shop-tab')].map((t) => t.textContent);
    checks.notInShop = found.length === 0 && info.shopTabs.length > 0;
    document.querySelector('.shop-overlay [data-action="shop-close"]')?.click();
    await wait(300);

    // 가방 → 은색병뚜껑
    const menu = farmEl.querySelector('.home-menu');
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
    await wait(80);
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="가방"]').click();
    await until(() => document.querySelector('.bag-panel'));
    await wait(200);
    document.querySelector('.bag-use[data-use="bottlecap"]').click();
    await until(() => document.querySelector('.consumable-target'));
    checks.fullDisabled = document.querySelector(`.consumable-target[data-mon="${full.id}"]`)?.disabled === true;
    checks.noStepper = !document.querySelector('.consumable-use');
    document.querySelector(`.consumable-target[data-mon="${charm.id}"]`).click();
    await until(() => document.querySelector('[data-stat]'));
    const st = (k) => document.querySelector(`[data-stat="${k}"]`);
    checks.vLocked = st('hp').disabled && st('def').disabled && !st('atk').disabled && !st('spa').disabled;
    st('spa').click();
    await until(() => !document.querySelector('.consumable-overlay'), 5000);
    await wait(400);
    saved = await store.load(0);
    const ch = saved.owned.find((m) => m.id === charm.id);
    checks.silverOne = ch.ivs.spa === 31 && ch.ivs.atk === 12 && saved.inventory.bottlecap === 1;
    info.silverMsg = document.querySelector('.sky-dialog-message')?.textContent;
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(300);

    // 금색병뚜껑 → 모두 V
    document.querySelector('.bag-use[data-use="goldbottlecap"]').click();
    await until(() => document.querySelector('.consumable-target'));
    checks.goldFullDisabled = document.querySelector(`.consumable-target[data-mon="${full.id}"]`)?.disabled === true;
    document.querySelector(`.consumable-target[data-mon="${low.id}"]`).click();
    await until(() => !document.querySelector('.consumable-overlay'), 5000);
    await wait(400);
    saved = await store.load(0);
    const lw = saved.owned.find((m) => m.id === low.id);
    checks.goldAll = Object.values(lw.ivs).every((v) => v === 31) && !saved.inventory.goldbottlecap;
    info.goldMsg = document.querySelector('.sky-dialog-message')?.textContent;
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(300);
    // 사진: 은색병뚜껑 능력치 고르기
    document.querySelector('.bag-use[data-use="bottlecap"]').click();
    await until(() => document.querySelector('.consumable-target'));
    document.querySelector(`.consumable-target[data-mon="${charm.id}"]`).click();
    await until(() => document.querySelector('[data-stat]'));
    await wait(300);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
