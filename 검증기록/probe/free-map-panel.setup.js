(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 12000) => {
    for (let i = 0; i < ms / 20; i++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  await until(() => window.__pbl);
  document.querySelector('.btn-dev')?.click();
  await until(() => document.querySelector('.dev'));
  const tabs = [...document.querySelectorAll('.dev-tabs .segment')];
  const freeTab = tabs.find((tab) => tab.textContent === '프리배틀');
  const checks = { tab: Boolean(freeTab) };
  freeTab?.click();
  await wait(500);
  checks.panel = Boolean(document.querySelector('.free-map-panel'));
  const items = [...document.querySelectorAll('.free-map-item')];
  checks.items = items.length > 1;
  items[0]?.click();
  await wait(200);
  items[1]?.click();
  await wait(500);
  checks.selected = document.querySelectorAll('.free-map-item.is-selected').length === 2;
  const keys = [...document.querySelectorAll('.free-map-item.is-selected')].map((el) => el.dataset.map);
  checks.count = document.querySelector('.free-map-count')?.textContent === '2개 선택';
  const { pickFreeBattleMap } = await import('/src/game/freeBattleMaps.ts');
  const picked = [];
  for (let i = 0; i < 20; i++) picked.push((await pickFreeBattleMap())?.key);
  checks.random = new Set(picked).size >= 2 && picked.every((key) => keys.includes(key));
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), keys, picked: [...new Set(picked)] };
})();