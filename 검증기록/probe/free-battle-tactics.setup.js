// 프리배틀 출전 선택: 카드 오른쪽 [작전] 버튼·작전 저장 (2026-10-25).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/free-battle-tactics.png 1280 760 검증기록/probe/free-battle-tactics.setup.js 500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 12000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0001'));
  for (const key of ['0004', '0007']) career.owned.push(createStarterOwned(byKey.get(key)));
  career.party = career.owned.map((mon) => mon.id);
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  if (!farm) return { checks: { farmShown: false }, failed: ['farmShown'] };
  const battleButton = await until(() => farm.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button'));
  battleButton?.click();
  const hub = await until(() => document.querySelector('.battle-hub-overlay'), 6000);
  checks.battleHub = Boolean(hub);
  const free = hub?.querySelector('.art-choice-card[data-action="free"]') ?? null;
  checks.freeCard = Boolean(free);
  free?.click();
  await until(() => document.querySelector('.sky-choice[data-tier]'), 6000);
  const tier = [...document.querySelectorAll('.sky-choice[data-tier]')].find((button) => !button.disabled);
  checks.tier = Boolean(tier);
  tier?.click();
  const cards = await until(() => {
    const list = [...document.querySelectorAll('.sky-mon-card')];
    return list.length === 3 ? list : null;
  });
  checks.teamScreen = Boolean(cards);
  if (!cards) return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name) };

  const buttons = cards.map((card) => card.querySelector('.tactics-open'));
  checks.buttons = buttons.every(Boolean) && buttons.length === 3;
  checks.insideCard = buttons.every((button) => Boolean(button.closest('.sky-mon-card')));
  const boxes = cards.map((card, index) => {
    const a = card.getBoundingClientRect();
    const b = buttons[index]?.getBoundingClientRect();
    const info = card.querySelector('.sky-mon-info')?.getBoundingClientRect();
    return {
      cardRight: a.right,
      infoRight: info?.right ?? 0,
      buttonLeft: b?.left ?? 0,
      buttonRight: b?.right ?? 0,
    };
  });
  checks.rightEnd = boxes.every((box) => box.buttonRight <= box.cardRight - 4 && box.buttonLeft > box.cardRight - 70);
  checks.noTextOverlap = boxes.every((box) => box.infoRight <= box.buttonLeft + 1);

  // 카드를 눌러 출전 선택하는 기존 동작 유지 (div role=button)
  cards[0].click();
  await wait(50);
  checks.cardStillSelects = document.querySelectorAll('.sky-mon-card.is-selected').length === 1;

  const first = buttons[0];
  first.click();
  const dialog = await until(() => document.querySelector('.tactics-dialog'));
  checks.dialogOpens = Boolean(dialog);
  dialog?.querySelector('[data-tactic="range:far"]')?.click();
  dialog?.querySelector('[data-tactic="moves:quick"]')?.click();
  dialog?.querySelector('[data-tactic="stance:careful"]')?.click();
  dialog?.querySelector('.tactics-dialog-save')?.click();
  await until(() => !document.querySelector('.tactics-dialog'));
  await wait(150);

  const saved = await store.load(0);
  const mon = saved?.owned[0];
  checks.saved = mon?.tactics?.range === 'far' && mon.tactics.moves === 'quick' && mon.tactics.stance === 'careful';
  checks.buttonId = first.dataset.tacticsFor === cards[0].dataset.id;
  checks.cardTextIntact = cards.every((card) => card.querySelector('.sky-mon-name')?.textContent?.trim());
  checks.noBleed = saved.owned.slice(1).every((entry) => !entry.tactics);

  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
    boxes,
    tier: tier?.dataset.tier,
    firstCard: cards[0]?.querySelector('.sky-mon-name')?.textContent,
    firstId: cards[0]?.dataset.id,
    savedOwned: saved?.owned.map((entry) => ({ id: entry.id, tactics: entry.tactics })),
    titles: buttons.map((button) => button.title),
    firstTitle: first.title,
  };
})();
