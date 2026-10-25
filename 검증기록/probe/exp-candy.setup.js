// 경험사탕 XS/S/M · 탐험 확정 보상 · 결과창 '레벨 업!' · 목장 생산물 아이콘·설명 (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/exp-candy.png 1280 720 검증기록/probe/exp-candy.setup.js 400
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 20; t++) {
      const value = await fn();
      if (value) return value;
      await wait(20);
    }
    return null;
  };
  const checks = {};
  const info = {};
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) });
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { resolveExploration, explorationRateText } = await import('/src/app/exploration.ts');
    const { BattleResultScreen } = await import('/src/ui/battleResultScreen.ts');
    const { ExplorationReturnPopup } = await import('/src/ui/explorationReturnPopup.ts');
    const { DATA } = await import('/src/game/data.ts');
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
    const career = createStarterCareer('게스트', byKey.get('0004'));
    const starter = career.owned[0];
    career.player = { ...career.player, day: 10, period: '낮', money: 10000 };
    career.inventory = { expcandyxs: 3, expcandys: 1, expcandym: 1 };
    career.inventoryOrder = ['expcandyxs', 'expcandys', 'expcandym'];
    career.ranch = { animals: [{ id: 'a1', kind: 'miltank', boughtDay: 1 }] , ...(career.ranch ?? {}) };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(career);

    // 데이터
    checks.itemsLoaded = ['expcandyxs', 'expcandys', 'expcandym'].every((id) => DATA.items[id]?.kind === 'consumable');
    info.desc = DATA.items.expcandys?.koDesc;
    checks.descText = DATA.items.expcandym?.koDesc === '포켓몬에게 사용하면 경험치 3,000을 얻을 수 있다.';

    document.querySelector('[data-action="guest"]')?.click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(300);
    const menu = farm.querySelector('.home-menu');

    // 가방 → 경험사탕S 사용
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
    await wait(60);
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="가방"]').click();
    await until(() => document.querySelector('.bag-panel'));
    document.querySelector('[data-tab="consumable"]')?.click();
    await wait(200);
    checks.bagRows = document.querySelectorAll('.bag-item').length === 3;
    const iconOk = await until(() => {
      const img = document.querySelector('.bag-item img[src*="expcandys"]');
      return img && img.complete && img.naturalWidth > 0 ? img : null;
    }, 4000);
    checks.bagIcon = Boolean(iconOk);
    const beforeLv = window.__pbl.career.owned[0].level;
    const beforeExp = window.__pbl.career.owned[0].exp;
    document.querySelector('[data-use="expcandys"]')?.click();
    await until(() => document.querySelector('.consumable-overlay'));
    document.querySelector(`.consumable-target[data-mon="${starter.id}"]`)?.click();
    await wait(500);
    const after = window.__pbl.career.owned[0];
    info.candy = { beforeLv, afterLv: after.level, beforeExp, afterExp: after.exp };
    checks.candyUsed = (window.__pbl.career.inventory?.expcandys ?? 0) === 0;
    checks.expGained = after.exp - beforeExp === 800;
    checks.leveled = after.level > beforeLv;
    info.message = document.querySelector('.bag-notice, .bag-message, [class*="notice"]')?.textContent ?? '';
    checks.messageLevelUp = /레벨 업!/.test(document.body.innerText);
    checks.saved = (await store.load(0))?.owned?.[0]?.exp === after.exp;
    document.querySelector('.bag-close, [data-action="bag-close"]')?.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(200);

    // 탐험 확정 보상
    const grades = {};
    for (const [kind, id, qty] of [['simple', 'expcandyxs', 3], ['normal', 'expcandys', 1], ['hard', 'expcandym', 1]]) {
      const base = { ...window.__pbl.career, inventory: {}, exploration: { kind, monId: starter.id, season: window.__pbl.career.player.season, departDay: 1, returnDay: 2 } };
      const res = resolveExploration(base, grades, byKey, () => 0.5);
      checks[`explore_${kind}`] = res?.career.inventory?.[id] === qty && res?.result.candyId === id && res.result.candyQty === qty && Object.keys(res.career.inventory).length >= 2;
      checks[`tip_${kind}`] = explorationRateText(base, kind).startsWith(`확정: ${DATA.items[id].ko} ${qty}개`);
    }
    info.tip = explorationRateText(window.__pbl.career, 'simple');
    const popup = new ExplorationReturnPopup({ monName: '파이리', portrait: null, kind: 'simple', itemId: 'leftovers', grade: 'normal', candyId: 'expcandyxs', candyQty: 3, egg: false, early: false, onClose: () => {} });
    popup.show();
    await wait(200);
    checks.popupCandy = document.querySelector('.explore-return-candy strong')?.textContent === '경험사탕XS ×3';
    document.querySelector('.explore-return-done')?.click();
    await wait(200);

    // 결과창 레벨 업!
    const row = (up) => ({ id: 'x', speciesKey: '0004', name: '파이리', shiny: false, gender: 'male', beforeLevel: 5, afterLevel: up ? 7 : 5, beforeExp: 0, afterExp: up ? 300 : 10, gain: up ? 300 : 10, levelCap: 20, capRank: '주니어', newMoves: [], pendingMoves: [] });
    const result = new BattleResultScreen({ win: true, draw: false, wilds: [], rows: [row(true), { ...row(false), id: 'y' }], totalGain: 310, byKey, onConfirm: () => {} });
    result.show();
    await wait(300);
    const badges = document.querySelectorAll('.sky-result-levelup');
    checks.levelUpBadgeOnlyOnLeveled = badges.length === 1 && badges[0].textContent === '레벨 업!';
    result.close();
    await wait(150);

    // 목장 탭: 생산물 아이콘 + 설명
    menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
    await wait(60);
    menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="목장"]')?.click();
    await until(() => document.querySelector('.hatchery-ranch-card'));
    await wait(400);
    const cards = [...document.querySelectorAll('.hatchery-ranch-card')];
    info.ranch = cards.map((card) => ({
      name: card.querySelector('.hatchery-ranch-product-name')?.textContent,
      icon: card.querySelector('.hatchery-ranch-product-icon img')?.getAttribute('src'),
      desc: card.querySelector('.hatchery-ranch-product-desc')?.textContent,
    }));
    checks.ranchIcons = cards.length === 3 && cards.every((card) => card.querySelector('.hatchery-ranch-product-icon img'));
    checks.ranchIconLeftOfText = cards.every((card) => {
      const icon = card.querySelector('.hatchery-ranch-product-icon')?.getBoundingClientRect();
      const name = card.querySelector('.hatchery-ranch-product-name')?.getBoundingClientRect();
      return icon && name && icon.right <= name.left + 1;
    });
    checks.ranchDescBelow = cards.every((card) => {
      const line = card.querySelector('.hatchery-ranch-product-line')?.getBoundingClientRect();
      const desc = card.querySelector('.hatchery-ranch-product-desc')?.getBoundingClientRect();
      return line && desc && desc.top >= line.bottom - 1 && desc.height > 0;
    });
    // 버튼이 카드 밖으로 밀려나지 않는다
    checks.ranchButtonInside = cards.every((card) => {
      const box = card.getBoundingClientRect();
      const button = card.querySelector('.hatchery-ranch-buy')?.getBoundingClientRect();
      return button && button.bottom <= box.bottom + 1;
    });
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
