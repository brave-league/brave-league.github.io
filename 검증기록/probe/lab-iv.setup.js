// 훈련 > 연구소 '개체값 상승' 10,000G: 포켓몬 → 능력치(V 는 못 고름) → 확인 → 그 개체값 31 (2026-10-28)
// + 없앤 은색병뚜껑(bottlecap)은 세이브를 열 때 가방·지닌 도구에서 빠진다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/lab-iv.png 1280 720 검증기록/probe/lab-iv.setup.js 300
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
    const c = createStarterCareer('하나', byKey.get('0004'));
    const charm = c.owned[0];
    charm.ivs = { hp: 31, atk: 12, def: 31, spa: 5, spd: 31, spe: 31 };
    charm.item = 'bottlecap';
    const full = createStarterOwned(byKey.get('0001'));
    full.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    c.owned.push(full);
    c.party.push(full.id);
    c.inventory = { bottlecap: 2, oranberry: 1 };
    c.inventoryOrder = ['bottlecap', 'oranberry'];
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 25000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    checks.bottlecapGoneFromData = DATA.items.bottlecap === undefined && DATA.items.goldbottlecap !== undefined;
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(1000);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    let saved = await store.load(0);
    checks.bagCleaned = saved.inventory.bottlecap === undefined && saved.inventory.oranberry === 1 && !saved.inventoryOrder.includes('bottlecap');
    checks.heldCleaned = saved.owned.find((m) => m.id === charm.id).item === null;

    farm.onMenuSelect('training', '연구소');
    const cards = await until(() => (document.querySelectorAll('[data-lab]').length === 3 ? [...document.querySelectorAll('[data-lab]')] : null));
    info.cards = cards?.map((card) => [card.dataset.lab, card.querySelector('.explore-card-title')?.textContent, card.querySelector('.explore-card-days')?.textContent]);
    checks.threeCards = JSON.stringify(info.cards?.[2]) === JSON.stringify(['iv', '개체값 상승', '10,000G']);
    const url = getComputedStyle(cards[2]).getPropertyValue('--explore-art').match(/url\("?(.*?)"?\)/)?.[1];
    checks.ivImage = await new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img.naturalWidth > 0); img.onerror = () => resolve(false); img.src = url; });
    cards[2].click();
    await until(() => document.querySelector(`[data-mon="${charm.id}"]`));
    checks.allVBlocked = document.querySelector(`[data-mon="${full.id}"]`)?.disabled === true;
    info.fullReason = document.querySelector(`[data-mon="${full.id}"] em`)?.textContent;
    document.querySelector(`[data-mon="${charm.id}"]`).click();
    await until(() => document.querySelector('[data-stat]'));
    const stat = (k) => document.querySelector(`[data-stat="${k}"]`);
    checks.vDisabled = stat('hp').disabled && stat('def').disabled && !stat('atk').disabled && !stat('spa').disabled;
    stat('atk').click();
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 4000)).click();
    const result = await until(() => document.querySelector('.sky-dialog.is-alert .sky-dialog-message'), 6000);
    info.result = result?.textContent;
    saved = await store.load(0);
    const after = saved.owned.find((m) => m.id === charm.id);
    checks.atkMaxed = after.ivs.atk === 31 && after.ivs.spa === 5 && after.ivs.hp === 31;
    checks.paid = saved.player.money === 15000;
    checks.turnSame = saved.player.day === 3 && saved.player.period === '낮';
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(300);
    checks.backToList = Boolean(document.querySelector(`[data-mon="${charm.id}"]`));
    // 두 번째: 돈 10,000 이상 남았으니 특공도 → 그 뒤 돈 부족
    document.querySelector(`[data-mon="${charm.id}"]`).click();
    await until(() => document.querySelector('[data-stat]'));
    checks.atkNowV = stat('atk').disabled && /V/.test(stat('atk').textContent);
    stat('spa').click();
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 4000)).click();
    await until(() => document.querySelector('.sky-dialog.is-alert'), 6000);
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(300);
    saved = await store.load(0);
    checks.secondUse = saved.owned.find((m) => m.id === charm.id).ivs.spa === 31 && saved.player.money === 5000;
    document.querySelector(`[data-mon="${charm.id}"]`).click();
    await until(() => document.querySelector('[data-stat]'));
    info.poor = document.querySelector(`[data-mon="${charm.id}"]`)?.querySelector('em')?.textContent;
    checks.poorBlocked = document.querySelector(`[data-mon="${charm.id}"]`)?.disabled === true || [...document.querySelectorAll('[data-stat]')].every((b) => b.disabled);
    // 사진: 능력치 고르기 화면
    if (!document.querySelector('[data-stat]')) {
      const back = await import('/src/app/lab.ts');
      info.libOk = typeof back.useLab;
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
