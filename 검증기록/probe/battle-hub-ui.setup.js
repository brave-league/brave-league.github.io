// 배틀 카드 팝업 UI (2026-10-23): 프리배틀/타이틀매치를 참고 그림처럼 큰 그림+가운데 이름 카드로.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/battle-hub-ui.png 1280 720 검증기록/probe/battle-hub-ui.setup.js 300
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
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 3, period: '낮', money: 60000 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  farm.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
  await until(() => document.querySelector('.battle-hub-panel'));
  await wait(200);

  const cards = [...document.querySelectorAll('.art-choice-card')];
  checks.cards = cards.length === 2;
  checks.labels = cards.map((card) => card.querySelector('.art-choice-label')?.textContent).join() === '프리배틀,타이틀매치';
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
  checks.noDescriptions = cards.every((card) => card.children.length === 2);
  checks.icons = cards.every((card) => Boolean(card.querySelector('.art-choice-label .turn-hourglass')));
  const panelBox = document.querySelector('.battle-hub-panel').getBoundingClientRect();
  checks.panelFits = panelBox.top >= 0 && panelBox.bottom <= window.innerHeight + 1;
  checks.upgradeButton = Boolean(document.querySelector('[data-action="battle-upgrade"]'));

  document.querySelector('[data-action="battle-upgrade"]').click();
  await wait(100);
  checks.upgradeOpens = Boolean(document.querySelector('.upgrade-panel')) && document.querySelector('.battle-hub-title')?.textContent === '배틀 업그레이드';
  checks.upgradeOnlyExp = document.querySelectorAll('.upgrade-cat').length === 1 && document.querySelector('.upgrade-cat strong')?.textContent === '효율적인 싸움';
  document.querySelector('[data-action="battle-back"]').click();
  await wait(100);
  checks.backToCards = document.querySelectorAll('.art-choice-card').length === 2;
  document.querySelector('[data-action="battle-close"]').click();
  await wait(100);
  checks.closed = !document.querySelector('.battle-hub-overlay') && Boolean(document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  return done();
})();
