// 포켓몬센터 카드 UI (2026-10-23): 회복/입원 카드(그림+가운데 이름) → 포켓몬 고르기 2단계.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/center-ui.png 1280 720 검증기록/probe/center-ui.setup.js 300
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
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const bulba = createStarterOwned(byKey.get('0001'));
  career.owned.push(bulba);
  career.party.push(bulba.id);
  career.player = { ...career.player, day: 3, period: '낮', money: 60000 };
  career.owned[0].fatigue = 50;
  career.owned[1].fatigue = 10;
  career.owned[1].injuries = ['leg'];
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(50);
  menu
    .querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬센터"]')
    .click();
  await until(() => document.querySelector('.center-panel'));
  await wait(200);

  const cards = [...document.querySelectorAll('.art-choice-card')];
  checks.servicesCards = cards.length === 2;
  checks.cardLabels = cards.map((card) => card.querySelector('.art-choice-label')?.textContent).join() === '회복,입원';
  checks.labelCentered = cards.every((card) => {
    const label = card.querySelector('.art-choice-label');
    const cardBox = card.getBoundingClientRect();
    const labelBox = label.getBoundingClientRect();
    return (
      getComputedStyle(label).textAlign === 'center' &&
      Math.abs(labelBox.left + labelBox.width / 2 - (cardBox.left + cardBox.width / 2)) < 2
    );
  });
  checks.squareFigure = cards.every((card) => {
    const box = card.querySelector('.art-choice-figure').getBoundingClientRect();
    return box.width > 250 && Math.abs(box.width - box.height) < 2;
  });
  checks.servicesNoRows = document.querySelectorAll('.center-row').length === 0;
  checks.healIcon = Boolean(cards[0].querySelector('.art-choice-label .turn-hourglass'));
  checks.hospitalNoIcon = !cards[1].querySelector('.art-choice-label .turn-hourglass');
  checks.cardSubs =
    cards.map((card) => card.querySelector('.art-choice-sub')?.textContent).join('|') ===
    '포켓몬의 피로도를 회복합니다.|포켓몬의 부상을 치료합니다.';

  cards[0].click();
  await wait(100);
  checks.healDetail =
    document.querySelector('.center-title')?.textContent === '회복' &&
    Boolean(document.querySelector('.center-title .turn-hourglass')) &&
    document.querySelectorAll('.center-row').length === 2 &&
    Boolean(document.querySelector('.center-service-card'));
  const day0 = window.__pbl.career.player.day;
  const period0 = window.__pbl.career.player.period;
  document.querySelector(`.center-row[data-mon="${career.owned[0].id}"]`).click();
  await wait(150);
  document.querySelector('[data-action="center-heal-selected"]').click();
  await wait(3250);
  document.querySelector('[data-action="center-heal-done"]')?.click();
  await wait(900);
  await wait(500);
  checks.healFatigue = window.__pbl.career.owned[0].fatigue === 0;
  checks.homeFatigue = window.__pbl.farm?.mons?.find((mon) => mon.owned.id === career.owned[0].id)?.owned.fatigue === 0;
  checks.healTurn = window.__pbl.career.player.day === day0 && window.__pbl.career.player.period === '황혼' && period0 === '낮';
  checks.healNotice = document.querySelector('.center-notice')?.textContent?.includes('1턴') === true;

  document.querySelector('[data-action="center-back"]').click();
  await wait(100);
  checks.backToCards = document.querySelectorAll('.art-choice-card').length === 2;

  document.querySelector('[data-action="center-hospital"]').click();
  await wait(100);
  checks.hospitalDetail = document.querySelector('.center-title')?.textContent === '입원';
  const hurtRow = document.querySelector(`.center-row[data-mon="${career.owned[1].id}"]`);
  checks.hurtEnabled = Boolean(hurtRow) && !hurtRow.querySelector('[data-action="hospital"]').disabled;
  hurtRow.querySelector('[data-action="hospital"]').click();
  await wait(500);
  const after = window.__pbl.career.owned.find((mon) => mon.id === career.owned[1].id);
  checks.hospitalTurns = after.hospitalTurns === 3;
  checks.injuriesCleared = after.injuries.length === 0;
  checks.hospitalNoTurn = window.__pbl.career.player.day === day0 && window.__pbl.career.player.period === '황혼';
  return done();
})();
