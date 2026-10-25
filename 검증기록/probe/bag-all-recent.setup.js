// 가방 기본 화면: 모두 탭 + 최신순, 큰 패널, 설명 전체 표시 (2026-10-25).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/bag-all-recent.png 1280 720 검증기록/probe/bag-all-recent.setup.js 350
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
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 10, period: '낮', money: 50000 };
  career.inventory = { tatsugirinite: 1, blacksludge: 2, aguavberry: 3, milk: 5 };
  career.inventoryOrder = ['tatsugirinite', 'blacksludge', 'aguavberry', 'milk'];
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
  await wait(60);
  menu
    .querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="가방"]')
    .click();
  await until(() => document.querySelector('.bag-panel'));
  await wait(180);
  const panel = document.querySelector('.bag-panel');
  const first = document.querySelector('.bag-item');
  const desc = first?.querySelector('.bag-item-desc');
  const descStyle = desc ? getComputedStyle(desc) : null;
  const panelBox = panel?.getBoundingClientRect();
  const checks = {
    defaultAll: document.querySelector('.bag-tab.is-active')?.dataset.tab === 'all',
    tabs: document.querySelectorAll('.bag-tab').length === 7,
    recent: document.querySelector('.bag-sort.is-active')?.dataset.sort === 'recent',
    latestFirst: first?.dataset.item === 'tatsugirinite',
    panelWide: Boolean(panelBox && panelBox.width >= 1180),
    descFull: descStyle?.whiteSpace === 'normal' && descStyle?.textOverflow === 'clip',
    descText: (desc?.textContent?.length ?? 0) > 60,
    noHorizontalClip: desc ? desc.scrollWidth <= desc.clientWidth + 1 : false,
    allItems: document.querySelectorAll('.bag-item').length === 4,
  };
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
    panel: panelBox ? { width: Math.round(panelBox.width), height: Math.round(panelBox.height) } : null,
    first: first?.dataset.item ?? null,
  };
})();
