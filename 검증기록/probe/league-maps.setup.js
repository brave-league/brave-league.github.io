// 개발자 모드 리그 설정: 리그별 맵 선택 검증 (2026-10-23).
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/league-maps.png 1280 760 검증기록/probe/league-maps.setup.js 400
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 12000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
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
  await until(() => window.__pbl?.roster);
  const original = await (await fetch('/assets/data/leagues.json', { cache: 'no-store' })).json();
  const originalMaps = { junior: '', super: '', hyper: '', master: '', brave: '', ...(original.maps ?? {}) };
  await window.__pbl.toggleDevTools();
  const dev = await until(() => window.__pbl.devTools);
  const tab = [...document.querySelectorAll('.dev-tabs .segment')].find((button) => button.textContent === '리그 설정');
  checks.tab = Boolean(tab);
  tab?.click();
  const editor = dev.leagueEditor;
  await editor.refresh();
  const root = editor.root;
  const selects = [...root.querySelectorAll('[data-map-league]')];
  result.leagueIds = selects.map((select) => select.dataset.mapLeague);
  checks.fiveSelects = selects.length === 5 && result.leagueIds.join(',') === 'junior,super,hyper,master,brave';
  const options = [...(selects[0]?.options ?? [])];
  result.options = options.map((option) => option.textContent);
  checks.hasDefault = options[0]?.value === '' && options[0]?.textContent.includes('기본');
  checks.hasMaps = options.length >= 2;
  const pick = options.find((option) => option.value)?.value ?? '';
  checks.pickable = Boolean(pick);
  selects[0].value = pick;
  selects[0].dispatchEvent(new Event('change', { bubbles: true }));
  checks.dirty = editor.dirty;
  await editor.save();
  const saved = (await (await fetch('/assets/data/leagues.json', { cache: 'no-store' })).json());
  checks.saved = saved.maps?.junior === pick;
  // 원래 값으로 되돌려 저장 (파일을 건드리지 않는다)
  editor.data.maps = { ...originalMaps };
  await editor.save();
  const restored = (await (await fetch('/assets/data/leagues.json', { cache: 'no-store' })).json());
  checks.restored = JSON.stringify({ ...originalMaps, ...(restored.maps ?? {}) }) === JSON.stringify(originalMaps);
  // 캡처용: 저장하지 않은 선택 상태로 둔다
  selects[0].value = pick;
  selects[0].dispatchEvent(new Event('change', { bubbles: true }));
  await wait(300);
  return done();
})();
