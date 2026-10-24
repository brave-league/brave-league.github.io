// 탐험 UI (2026-10-24): 외출 > 탐험 3카드(숲/동굴/화산 그림), 파견, 정보창 뱃지, 메뉴 잠금.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/exploration.png 1280 720 검증기록/probe/exploration.setup.js 350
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
  for (const key of ['0001', '0004', '0007']) {
    const mon = createStarterOwned(byKey.get(key));
    career.owned.push(mon);
    career.party.push(mon.id);
  }
  career.player = { ...career.player, day: 3, period: '낮', money: 60000 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  await wait(50);
  menu
    .querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="탐험"]')
    .click();
  await until(() => document.querySelector('.explore-panel'));
  await wait(250);

  const cards = [...document.querySelectorAll('.explore-card')];
  checks.threeCards = cards.length === 3;
  checks.cardOrder = cards.map((card) => card.dataset.explore).join() === 'simple,normal,hard';
  checks.cardTitles = cards.map((card) => card.querySelector('.explore-card-title')?.textContent).join() ===
    '간단한 탐험,보통 탐험,어려운 탐험';
  checks.places = cards.map((card) => card.querySelector('.explore-card-place')?.textContent).join() === '숲,동굴,화산';
  checks.days = cards.map((card) => card.querySelector('.explore-card-days')?.textContent).join() === '1일,2일,3일';
  checks.art = cards.map((card) => getComputedStyle(card).backgroundImage).every((value) =>
    /\/assets\/ui\/exploration\/(forest|cave|volcano)\.png/.test(value),
  );
  checks.artReady = await Promise.all(
    ['forest', 'cave', 'volcano'].map(
      (name) => new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image.naturalWidth === 1536 && image.naturalHeight === 1024);
        image.onerror = () => resolve(false);
        image.src = `/assets/ui/exploration/${name}.png`;
      }),
    ),
  ).then((rows) => rows.every(Boolean));
  checks.daysUnderTitle = cards.every((card) => {
    const title = card.querySelector('.explore-card-title').getBoundingClientRect();
    const days = card.querySelector('.explore-card-days').getBoundingClientRect();
    return days.top >= title.bottom && days.top - title.bottom < 12;
  });
  checks.noNativeTitle = !document.querySelector('.explore-panel [title]');
  checks.rateHelp = cards[1].querySelector('.explore-help')?.dataset.tip === '일반 70% · 레어 22% · 유니크 8% · 알 10%';

  cards[1].click();
  await wait(150);
  checks.teamPhase = document.querySelector('.explore-title')?.textContent === '보통 탐험 · 포켓몬 선택';
  const rows = [...document.querySelectorAll('.explore-member')];
  checks.partyRows = rows.length === window.__pbl.career.party.length;
  checks.noArtWhileTeam = !document.querySelector('.explore-card');

  rows[0].click();
  await wait(500);
  const after = window.__pbl.career;
  const sent = after.owned.find((mon) => mon.id === career.owned[0].id);
  checks.sent = after.exploration?.monId === sent.id && after.exploration?.kind === 'normal';
  checks.returnDay = after.exploration?.departDay === 3 && after.exploration?.returnDay === 5;
  checks.fatigue = sent.fatigue === (career.owned[0].fatigue ?? 0) + 20;
  checks.saved = (await store.load(0))?.exploration?.monId === sent.id;
  checks.hubClosed = !document.querySelector('.explore-panel');

  menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  await wait(80);
  const locked = menu.querySelector('.home-menu-row[data-item="탐험"]');
  checks.lockedRow = locked?.classList.contains('is-exploring-locked') === true;
  checks.lockedTip = locked?.dataset.lockTip === '탐험 중인 포켓몬이 돌아오면 다시 보낼 수 있습니다.';
  checks.noLockTitle = !locked?.hasAttribute('title');
  locked?.click();
  const dialog = await until(() => document.querySelector('.sky-dialog-message'));
  checks.lockDialog = dialog?.textContent === '탐험 중인 포켓몬이 돌아와야 다시 보낼 수 있습니다.';
  document.querySelector('.sky-button.is-yes')?.click();
  await wait(100);

  const { ExplorationHub } = await import('/src/ui/explorationHub');
  const hub = new ExplorationHub({
    career: window.__pbl.career,
    byKey,
    onSend: async () => window.__pbl.career,
    onSave: async () => {},
    onClose: () => {},
  });
  hub.show();
  await wait(300);
  checks.finalCards = document.querySelectorAll('.explore-card').length === 3;
  return done();
})();
