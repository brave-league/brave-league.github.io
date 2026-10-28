// 폼 체인지 도구 아이콘 14개가 게임에서 보이는지 (2026-10-28): itemIconEl 로 그려 그림이 실제로 읽혔는지 보고 한 판에 캡처
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/form-item-icons.png 1280 720 검증기록/probe/form-item-icons.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const checks = {};
  const info = {};
  try {
    for (let t = 0; t < 400 && !window.__pbl?.roster; t++) await wait(50);
    const { itemIconEl } = await import('/src/assets/itemIcon.ts');
    const { DATA } = await import('/src/game/data.ts');
    const ids = ['dousedrive', 'shockdrive', 'burndrive', 'chilldrive', 'rotomcatalog', 'gracidea', 'meteorite', 'prisonbottle', 'revealglass', 'oricorionectar', 'scrollofdarkness', 'scrollofwaters', 'redorb', 'blueorb'];
    const board = document.createElement('div');
    board.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#f3ead8;display:grid;grid-template-columns:repeat(7,1fr);gap:18px;padding:60px 40px;font:600 18px sans-serif;color:#2a2340';
    for (const id of ids) {
      const cell = document.createElement('div');
      cell.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px;background:#fff;border-radius:14px;padding:16px 6px';
      const icon = itemIconEl(id);
      icon.style.transform = 'scale(2)';
      icon.style.margin = '20px';
      const name = document.createElement('span');
      name.textContent = DATA.items[id]?.ko ?? id;
      cell.append(icon, name);
      board.append(cell);
    }
    document.body.append(board);
    await wait(1500);
    info.loaded = ids.map((id, i) => {
      const img = board.children[i].querySelector('img');
      return `${id}:${img ? img.naturalWidth : 'no-img'}`;
    });
    checks.allIconsLoaded = ids.every((_, i) => (board.children[i].querySelector('img')?.naturalWidth ?? 0) === 40);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
