// 카지노 그림 받기 실패 찾기 (2026-10-26): 카지노 판 → 투기장에서 깨진 <img>·CSS 배경·실패한 요청을 모은다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/casino-images.png 1280 720 검증기록/probe/casino-images.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 20; t++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  const checks = {};
  const info = { broken: [], bg: [] };
  const failedRequests = [];
  window.addEventListener('error', (event) => {
    const target = event.target;
    if (target && target !== window && (target.src || target.href)) failedRequests.push(target.src || target.href);
  }, true);
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, money: 3000, rank: '슈퍼', period: '낮', day: 3, season: 1 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
  await wait(600);
  const menu = farmEl.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  (await until(() => menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="카지노"]'))).click();
  const lobby = await until(() => document.querySelector('.sky-scene.is-casino'));
  const scan = async (label) => {
    await wait(1500);
    for (const img of document.querySelectorAll('img')) {
      if (!img.isConnected || img.closest('[hidden]')) continue;
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) info.broken.push(`${label}: ${img.getAttribute('src')}`);
    }
    for (const node of document.querySelectorAll('*')) {
      const bg = getComputedStyle(node).backgroundImage;
      if (!bg || bg === 'none') continue;
      for (const m of bg.matchAll(/url\("?([^")]+)"?\)/g)) {
        const url = m[1];
        if (url.startsWith('data:')) continue;
        const ok = await new Promise((res) => { const im = new Image(); im.onload = () => res(true); im.onerror = () => res(false); im.src = url; });
        if (!ok) info.bg.push(`${label}: ${url}`);
      }
    }
  };
  await scan('lobby');
  lobby?.querySelector('[data-casino="arena"]')?.click();
  await until(() => document.querySelector('.arena-screen'));
  await scan('arena');
  info.failedRequests = [...new Set(failedRequests)];
  info.broken = [...new Set(info.broken)];
  info.bg = [...new Set(info.bg)];
  checks.noBrokenImages = info.broken.length === 0 && info.bg.length === 0 && info.failedRequests.length === 0;
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
