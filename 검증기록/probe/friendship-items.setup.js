// 친밀도·소모품·메가 (2026-10-24): 정보창 수치, 밀크/털/TM 사용, 메가 친밀도 게이트.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendship-items.png 1280 720 검증기록/probe/friendship-items.setup.js 350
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
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const { adjustFriendship, canMegaWithFriendship, FRIENDSHIP_LOSS, FRIENDSHIP_WIN } = await import('/src/app/friendship.ts');
  const { applyBattleResult } = await import('/src/app/freeBattle.ts');
  const { itemDescription } = await import('/src/game/items.ts');
  const { MonInfoPanel } = await import('/src/ui/monInfoPanel.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const starter = career.owned[0];
  starter.fatigue = 40;
  starter.friendship = 0;
  career.player = { ...career.player, day: 10, period: '낮', money: 10000 };
  career.inventory = { milk: 1, pluffyfur: 1, movemc: 1 };
  career.inventoryOrder = ['milk', 'pluffyfur', 'movemc'];
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);

  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
  await wait(50);
  menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="가방"]').click();
  await until(() => document.querySelector('.bag-panel'));
  document.querySelector('[data-tab="consumable"]')?.click();
  await wait(200);
  checks.consumableTab = document.querySelector('[data-tab="consumable"]')?.classList.contains('is-active') === true;
  checks.rows = document.querySelectorAll('.bag-item').length === 3;

  document.querySelector('[data-use="milk"]')?.click();
  await until(() => document.querySelector('.consumable-overlay'));
  document.querySelector('.consumable-target[data-mon="' + starter.id + '"]')?.click();
  await wait(450);
  checks.milkUsed = (window.__pbl.career.inventory?.milk ?? 0) === 0;
  checks.fatigue = window.__pbl.career.owned[0]?.fatigue === 20;

  document.querySelector('[data-use="pluffyfur"]')?.click();
  await until(() => document.querySelector('.consumable-overlay'));
  document.querySelector('.consumable-target[data-mon="' + starter.id + '"]')?.click();
  await wait(450);
  checks.furUsed = (window.__pbl.career.inventory?.pluffyfur ?? 0) === 0;
  checks.friendship20 = window.__pbl.career.owned[0]?.friendship === 20;

  document.querySelector('[data-use="movemc"]')?.click();
  await until(() => document.querySelector('.consumable-overlay'));
  document.querySelector('.consumable-target[data-mon="' + starter.id + '"]')?.click();
  await until(() => document.querySelector('.consumable-move'));
  const move = document.querySelector('.consumable-move');
  const moveId = move?.dataset.move ?? '';
  move?.click();
  await wait(180);
  if (document.querySelector('.consumable-replace')) document.querySelector('.consumable-current[data-index="0"]')?.click();
  await wait(500);
  const learned = window.__pbl.career.owned[0]?.moves ?? [];
  checks.tmUsed = (window.__pbl.career.inventory?.movemc ?? 0) === 0;
  checks.tmLearned = Boolean(moveId) && learned.includes(moveId);
  checks.saved = (await store.load(0))?.owned?.[0]?.moves?.includes(moveId) === true;
  result.moveId = moveId;

  const panel = new MonInfoPanel(document.body);
  panel.open(byKey.get(window.__pbl.career.owned[0].speciesKey), window.__pbl.career.owned[0]);
  checks.infoFriendship = document.querySelector('.mi-friendship')?.textContent === '친밀도 20';
  panel.close();

  const win = adjustFriendship(window.__pbl.career, [starter.id], FRIENDSHIP_WIN);
  const loss = adjustFriendship(win, [starter.id], -FRIENDSHIP_LOSS);
  checks.adjustWin = win.owned[0]?.friendship === 30;
  checks.adjustLoss = loss.owned[0]?.friendship === 25;
  const battleWin = applyBattleResult(loss, byKey, [starter.id], [], true);
  const battleLoss = applyBattleResult(battleWin.career, byKey, [starter.id], [], false);
  const battleDraw = applyBattleResult(battleLoss.career, byKey, [starter.id], [], false, 1, 0);
  checks.battleFriendship =
    battleWin.career.owned[0]?.friendship === 35 &&
    battleLoss.career.owned[0]?.friendship === 30 &&
    battleDraw.career.owned[0]?.friendship === 30;
  checks.megaGate = !canMegaWithFriendship(199) && canMegaWithFriendship(200);
  checks.megaText = ['charizarditex', 'venusaurite'].every((id) =>
    (itemDescription(id) ?? '').includes('친밀도가 200 이상'),
  );
  return done();
})();