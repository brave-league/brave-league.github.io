// 2026-10-26 버그 목록 일괄 검증:
//  가방 사용 팝업·레벨 · 입원/탐험 경기·박스 차단 · 1마리 출전 · 입원 중 부상 유지 · 경기일 센터 잠금
//  · 도구 빼기 · 진화의 돌 진화 표시/소모 · 배틀 뒤 맵 그대로
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/bugfix-1026.png 1280 720 검증기록/probe/bugfix-1026.setup.js 400
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 20; t++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  const checks = {};
  const info = {};
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const { moveMon } = await import('/src/app/boxStorage.ts');
    const { hospitalizeAtCenter, tickHospital } = await import('/src/app/center.ts');
    const { equipInventoryItem } = await import('/src/app/inventory.ts');
    const { evolutionTarget, evolveOwned } = await import('/src/app/evolution.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));

    // ── 순수 규칙 ──
    {
      const c = createStarterCareer('t', byKey.get('0004'));
      const a = createStarterOwned(byKey.get('0001'));
      const b = createStarterOwned(byKey.get('0007'));
      a.exploring = true;
      b.hospitalTurns = 2;
      c.owned.push(a, b);
      c.party.push(a.id, b.id);
      const boxA = moveMon(c, { area: 'ranch', index: 1 }, { area: 'box', box: 0, index: 0 });
      const boxB = moveMon(c, { area: 'ranch', index: 2 }, { area: 'box', box: 0, index: 0 });
      const boxOk = moveMon(c, { area: 'ranch', index: 0 }, { area: 'box', box: 0, index: 0 });
      checks.boxBlocksExploring = /탐험중/.test(boxA.error ?? '');
      checks.boxBlocksHospital = /입원중/.test(boxB.error ?? '');
      checks.boxAllowsNormal = !boxOk.error;
      // 입원: 부상은 퇴원할 때 사라진다
      const hurt = createStarterCareer('t', byKey.get('0004'));
      hurt.owned[0].injuries = ['leg'];
      let h = hospitalizeAtCenter(hurt, hurt.owned[0].id);
      checks.injuryKeptOnAdmit = h.owned[0].injuries?.length === 1 && h.owned[0].hospitalTurns > 0;
      let guard = 0;
      while ((h.owned[0].hospitalTurns ?? 0) > 1 && guard++ < 10) {
        h = tickHospital(h, () => 0.99);
        if ((h.owned[0].hospitalTurns ?? 0) > 0 && !(h.owned[0].injuries?.length === 1)) checks.injuryKeptWhileHospital = false;
      }
      checks.injuryKeptWhileHospital ??= h.owned[0].injuries?.length === 1;
      h = tickHospital(h, () => 0.99);
      checks.injuryClearedOnDischarge = (h.owned[0].hospitalTurns ?? 0) === 0 && (h.owned[0].injuries ?? []).length === 0;
      // 진화의 돌
      const p = createStarterCareer('t', byKey.get('0025'));
      p.inventory = { thunderstone: 1 };
      p.inventoryOrder = ['thunderstone'];
      const eq = equipInventoryItem(p, 'thunderstone', p.owned[0].id);
      const pika = eq.owned[0];
      checks.stoneShowsEvolve = evolutionTarget(byKey.get('0025'), pika, byKey)?.dataId === 'raichu';
      checks.stoneNoticeFresh = pika.notices?.evolve?.snoozed === false;
      const evolved = evolveOwned(eq, byKey, pika.id);
      checks.stoneEvolvesAndConsumed = evolved?.to.dataId === 'raichu' && evolved.mon.item === null;
      const eevee = createStarterOwned(byKey.get('0133'));
      checks.eeveeFire = evolutionTarget(byKey.get('0133'), { ...eevee, item: 'firestone' }, byKey)?.dataId === 'flareon';
      const kirlia = createStarterOwned(byKey.get('0281'));
      checks.dawnStoneGender =
        evolutionTarget(byKey.get('0281'), { ...kirlia, gender: 'female', item: 'dawnstone' }, byKey)?.dataId !== 'gallade' &&
        evolutionTarget(byKey.get('0281'), { ...kirlia, gender: 'male', item: 'dawnstone' }, byKey)?.dataId === 'gallade';
    }

    // ── 게임 화면: 봄 1주차 토요일 낮 (친선전 날) ──
    const career = createStarterCareer('게스트', byKey.get('0004'));
    const starter = career.owned[0];
    starter.fatigue = 40;
    starter.item = 'leftovers';
    const hosp = createStarterOwned(byKey.get('0001'));
    hosp.hospitalTurns = 3;
    const explorer = createStarterOwned(byKey.get('0007'));
    explorer.exploring = true;
    career.owned.push(hosp, explorer);
    career.party.push(hosp.id, explorer.id);
    career.exploration = { kind: 'simple', monId: explorer.id, season: 1, departDay: 6, returnDay: 7 };
    career.player = { ...career.player, season: 1, day: 6, period: '낮', money: 5000 };
    career.flags = { ...career.flags, tutorialDone: true, ['friendlySquad:1']: [starter.id, hosp.id, explorer.id].join(',') };
    career.inventory = { milk: 1 };
    career.inventoryOrder = ['milk'];
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(career);
    try { localStorage.removeItem('pbl.map'); } catch {}
    document.querySelector('[data-action="guest"]').click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(900);
    // 뉴스 등 팝업이 있으면 닫는다
    for (let i = 0; i < 5; i++) {
      const close = document.querySelector('.news-popup [data-action="close"], .news-close, .home-match-notice-ok');
      if (!close) break;
      close.click();
      await wait(300);
    }
    const menu = farm.querySelector('.home-menu');

    // 경기일: 운영 > 포켓몬센터 잠금
    menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
    await wait(80);
    const centerRow = menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬센터"]');
    checks.centerRowLocked = centerRow?.classList.contains('is-exploring-locked') === true;
    centerRow?.click();
    await wait(400);
    checks.centerBlockedOnMatchDay = Boolean(document.querySelector('.home-match-notice')) && !document.querySelector('.center-panel');
    document.querySelector('.home-match-notice-ok')?.click();
    await wait(300);

    // 가방: 튼튼밀크 사용 → 레벨 표시 · 결과 팝업
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
    await wait(60);
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="가방"]').click();
    await until(() => document.querySelector('.bag-panel'));
    document.querySelector('[data-tab="consumable"]')?.click();
    await wait(150);
    document.querySelector('[data-use="milk"]')?.click();
    await until(() => document.querySelector('.consumable-overlay'));
    checks.useListShowsLevel = /Lv\.\d+/.test(document.querySelector(`.consumable-target[data-mon="${starter.id}"] .consumable-target-level`)?.textContent ?? '');
    document.querySelector(`.consumable-target[data-mon="${starter.id}"]`)?.click();
    const alert = await until(() => document.querySelector('.sky-dialog.is-alert'), 3000);
    info.alert = alert?.textContent;
    checks.useShowsPopup = Boolean(alert) && /튼튼밀크/.test(alert.textContent) && Boolean(alert.querySelector('.sky-dialog-icon img'));
    alert?.querySelector('[data-answer="ok"]')?.click();
    await wait(200);
    checks.popupClosed = !document.querySelector('.sky-dialog.is-alert');
    document.querySelector('.bag-close, [data-action="bag-close"]')?.click();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    await wait(300);
    if (document.querySelector('.bag-overlay')) document.querySelector('.bag-overlay').click();
    await wait(200);

    // 포켓몬 목록: 도구 빼기
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
    await wait(60);
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬 목록"]')?.click();
    const unequip = await until(() => document.querySelector(`.pl-unequip[data-unequip="${starter.id}"]:not([hidden])`), 5000);
    unequip?.click();
    await wait(500);
    const afterUnequip = window.__pbl.career;
    checks.unequipWorks = afterUnequip.owned.find((m) => m.id === starter.id)?.item === null && (afterUnequip.inventory?.leftovers ?? 0) === 1;
    checks.unequipSaved = (await store.load(0))?.owned?.find((m) => m.id === starter.id)?.item === null;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    await wait(300);
    document.querySelector('.pl-close, [data-action="pl-close"], [data-action="close"]')?.click();
    await wait(300);

    // 친선전: 입원·탐험 카드는 막히고 1마리로 출전
    document.querySelector('.home-match')?.click();
    const friendly = await until(() => document.querySelector('.friendly-screen, .friendly-content'), 15000);
    await wait(600);
    const card = (id) => document.querySelector(`.friendly-card[data-id="${id}"]`);
    checks.hospCardBlocked = card(hosp.id)?.classList.contains('is-blocked') === true;
    checks.exploreCardBlocked = card(explorer.id)?.classList.contains('is-blocked') === true;
    card(hosp.id)?.click();
    card(explorer.id)?.click();
    card(starter.id)?.click();
    await wait(200);
    const start = document.querySelector('.friendly-start');
    info.startText = start?.textContent;
    checks.oneMonStartEnabled = Boolean(start) && !start.disabled;
    start?.click();
    const game = await until(() => (window.__pbl?.game?.fighters ? window.__pbl.game : null), 30000);
    checks.battleStarted = Boolean(game);
    if (game) {
      const left = game.fighters.filter((f) => f.side === 0 || f.team === 0);
      info.playerSide = left.length;
      let n = 0;
      while (!game.over && n++ < 400000) game.step();
      info.over = game.over;
      info.winner = game.winnerSide;
      const result = await until(() => document.querySelector('.sky-scene.is-result, .friendly-result, [class*="result"]:not([hidden])'), 20000);
      info.resultClass = result?.className ?? null;
      info.visibleTop = document.elementFromPoint(640, 360)?.className ?? null;
      const mapKey = () => window.__pbl.renderer?.map?.key ?? window.__pbl.renderer?.currentMap?.key ?? null;
      info.mapDuringResult = mapKey();
      await wait(800);
      info.mapStill = mapKey();
      checks.mapUnchangedDuringResult = info.mapDuringResult !== null && info.mapDuringResult === info.mapStill;
      // 친선전은 3판 2선이라 한 판이 끝나면 결과 창 또는 친선전 화면(다음 판)으로 돌아온다
      checks.afterBattleReturns = Boolean(result) || Boolean(await until(() => document.querySelector('.friendly-meta'), 15000));

    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
