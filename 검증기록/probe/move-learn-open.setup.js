// 화면 확인용: 기술 배우기/교체 창을 연 채로 끝난다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/move-learn-open.png 1280 760 검증기록/probe/move-learn-open.setup.js 500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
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
  const DATA = window.__pbl.data;
  const ppOf = (id) => DATA.moves[id]?.pp ?? 0;
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const a = career.owned[0];
  a.moves = ['scratch', 'growl', 'ember', 'smokescreen'];
  a.pp = a.moves.map(ppOf);
  a.pendingMoves = ['flamethrower', 'earthquake'];
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  const bubble = await until(() => farm.querySelector('.home-learn-bubble'));
  bubble.click();
  const panel = await until(() => document.querySelector('.sky-scene.is-learn'));
  return { leftOpen: Boolean(panel), text: panel?.textContent?.slice(0, 100) };
})();
