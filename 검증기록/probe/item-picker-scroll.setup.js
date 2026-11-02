// 2026-11-02 버그 제보: 포켓몬 목록 [도구를 건네준다] 창에서 도구가 많으면 화면 밖으로 넘어가고 스크롤도 안 된다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/item-picker-scroll.png 1280 720 검증기록/probe/item-picker-scroll.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 20; t++) {
      const value = await fn();
      if (value) return value;
      await wait(20);
    }
    return null;
  };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
    const career = createStarterCareer('게스트', byKey.get('0004'));
    career.player = { ...career.player, day: 10, period: '낮', money: 50000 };
    // 지닐 수 있는 도구를 60가지 넣는다
    const items = Object.entries(window.__pbl.data.items)
      .filter(([, v]) => v.kind === 'held' || v.kind === 'berry')
      .slice(0, 60)
      .map(([id]) => id);
    career.inventory = Object.fromEntries(items.map((id) => [id, 1]));
    career.inventoryOrder = items;
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(career);
    document.querySelector('[data-action="guest"]')?.click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
    await wait(200);
    const menu = farm.querySelector('.home-menu');
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
    await wait(60);
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬 목록"]').click();
    const equip = await until(() => document.querySelector('.pl-equip'));
    equip.click();
    const list = await until(() => document.querySelector('.pl-picker-list'));
    await wait(200);
    const panel = document.querySelector('.pl-picker').getBoundingClientRect();
    const vh = window.innerHeight;
    info.panel = { top: panel.top, bottom: panel.bottom, vh };
    info.list = { scrollHeight: list.scrollHeight, clientHeight: list.clientHeight, rows: list.children.length };
    checks.panelInsideScreen = panel.top >= 0 && panel.bottom <= vh + 1;
    checks.listScrolls = list.scrollHeight > list.clientHeight + 10;
    list.scrollTop = 400;
    checks.scrollMoves = list.scrollTop > 0;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
