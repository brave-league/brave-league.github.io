// 화면 확인용: 프리배틀 승리 결과 창을 연 채로 끝난다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/battle-result.png 1280 760 검증기록/probe/battle-result.setup.js 500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0001'));
  for (const key of ['0004', '0007']) career.owned.push(createStarterOwned(byKey.get(key)));
  career.party = career.owned.map((mon) => mon.id);
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  farm.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
  await until(() => farm.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]'));
  farm.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]').click();
  await until(() => document.querySelectorAll('.sky-choice[data-tier]').length === 9);
  document.querySelector('.sky-choice[data-tier="intermediate-1"]').click();
  await until(() => document.querySelectorAll('.sky-mon-card').length === 3);
  [...document.querySelectorAll('.sky-mon-card')][0].click();
  await wait(50);
  [...document.querySelectorAll('.sky-mon-card')][1].click();
  await wait(50);
  document.querySelector('[data-action="start"]').click();
  const game = await until(() => (window.__pbl.game?.teams?.[0]?.length === 2 ? window.__pbl.game : null), 20000);
  game.over = true;
  game.winnerSide = 0;
  game.overTicks = 9999;
  const panel = await until(() => document.querySelector('.sky-scene.is-result'), 8000);
  return { leftOpen: Boolean(panel), text: panel?.textContent?.slice(0, 120) };
})();
