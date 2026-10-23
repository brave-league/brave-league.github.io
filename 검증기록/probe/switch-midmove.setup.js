// 기술 시전 중 드래그 교체 검증 (2026-10-22).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/switch-midmove.png 1280 760 검증기록/probe/switch-midmove.setup.js 600
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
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
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('교체검증', byKey.get('0001'));
  for (const key of ['0004', '0007']) career.owned.push(createStarterOwned(byKey.get(key)));
  career.party = career.owned.map((mon) => mon.id);
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  await wait(300);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
  await wait(80);
  menu.querySelector('.home-menu-item[data-menu="battle"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]')?.click();
  await until(() => document.querySelectorAll('.sky-choice[data-tier]').length === 9);
  document.querySelector('.sky-choice[data-tier="beginner-1"]').click();
  await until(() => document.querySelectorAll('.sky-mon-card').length === 3);
  const cards = [...document.querySelectorAll('.sky-mon-card')];
  cards[0].click();
  await wait(40);
  cards[1].click();
  await wait(40);
  document.querySelector('[data-action="start"]')?.click();
  const game = await until(() => (window.__pbl.game?.teams?.[0]?.length === 2 ? window.__pbl.game : null), 25000);
  checks.battleStarted = Boolean(game);
  if (!game) return done();
  await wait(500);
  // 개전 교체 쿨타임을 건너뛰고, 양쪽 HP 를 채워 실험 중 쓰러지지 않게 한다.
  game.switchCooldown[0] = 0;
  game.fighters[0].hp = game.fighters[0].maxHp;
  game.fighters[1].hp = game.fighters[1].maxHp;
  const bench = game.teams[0].findIndex((mon, index) => mon.alive && index !== game.shownIndex(0));
  checks.bench = bench >= 0;
  if (bench < 0) return done();
  const startIndex = game.shownIndex(0);

  // AI 는 기본값(false)으로 기술 중 교체를 거절해야 한다 (기존 동작 보존).
  const during = await until(() => (game.fighters[0].state === 'attack' ? game.fighters[0].state : null), 20000);
  checks.attackObserved = during === 'attack';
  if (during === 'attack') checks.aiStillBlocked = game.requestSwitch(0, bench, false) === false;

  // 진짜 공격 중이 될 때까지 기다렸다가, 왼쪽 팀 줄 아이콘을 필드로 끌어다 놓는다.
  const attackAgain = await until(() => (game.fighters[0].state === 'attack' ? true : null), 20000);
  checks.attackForDrag = Boolean(attackAgain);
  if (!attackAgain) return done();
  game.switchCooldown[0] = 0;
  game.fighters[0].hp = game.fighters[0].maxHp;
  const slots = [...document.querySelectorAll('#team-left .strip-slot')];
  const slot = slots[bench];
  const slotRect = slot?.getBoundingClientRect();
  const field = document.querySelector('#field canvas');
  const fieldRect = field?.getBoundingClientRect();
  checks.slotFound = Boolean(slotRect && fieldRect);
  if (!slot || !slotRect || !field) return done();
  const startX = slotRect.left + slotRect.width / 2;
  const startY = slotRect.top + slotRect.height / 2;
  const dropX = fieldRect.left + fieldRect.width / 2;
  const dropY = fieldRect.top + fieldRect.height / 2;
  slot.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, button: 0, clientX: startX, clientY: startY }));
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: startX + 30, clientY: startY }));
  await wait(30);
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: dropX, clientY: dropY }));
  await wait(30);
  result.dropOk = field.classList.contains('drop-ok');
  result.stateBeforeDrop = game.fighters[0].state;
  checks.dropOk = result.dropOk && result.stateBeforeDrop === 'attack';
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, button: 0, clientX: dropX, clientY: dropY }));
  const switched = await until(() => (game.shownIndex(0) === bench ? true : null), 5000);
  result.after = { shown: game.shownIndex(0), start: startIndex, bench };
  checks.switched = Boolean(switched);
  checks.switchedToBench = game.shownIndex(0) === bench;
  checks.benchActive = game.fighters[0] === game.teams[0][bench];
  return done();
})();
