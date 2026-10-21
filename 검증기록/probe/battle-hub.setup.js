// 화면 확인용: 배틀 > 프리배틀 로비 첫 화면(난이도, 2026-10-21 허브는 홈 메뉴로 옮김). 실행은 battle-team.setup.js 와 같다.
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
  const { createStarterCareer } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(createStarterCareer('게스트', byKey.get('0001')));
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  farm.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
  await until(() => farm.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]'));
  farm.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]').click();
  const hub = await until(() => document.querySelector('.sky-scene'));
  return { leftOpen: Boolean(hub), text: hub?.textContent };
})();
