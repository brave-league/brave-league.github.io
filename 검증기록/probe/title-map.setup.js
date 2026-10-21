// 타이틀 매치 맵 · 목록 레벨 검증 (2026-10-21, titleMatchData.ts map · titleMatchEditor.ts '맵' · main.ts startTitleMatch/finishTitleMatch)
//  - 편집기에 '맵' 칸(지금 고른 맵 + 맵 목록), 고르면 데이터에 map 이 들어감
//  - spring_01 에 맵을 정해 저장(개발 서버) → 그 매치 배틀은 그 맵, 끝나면 원래 고른 맵으로 돌아옴
//  - 목록 카드 얼굴 밑에 경기 레벨 'Lv.n'
//  - 끝에 원래 파일로 되돌린다
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/title-map.png 1280 760 검증기록/probe/title-map.setup.js 400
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
  const post = (body) => fetch('/__dev/title-matches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  const original = await (await fetch('/assets/data/title_matches.json', { cache: 'no-store' })).json();
  try {
    await until(() => window.__pbl?.roster);
    const maps = await import('/src/game/maps.ts');
    const list = maps.mapList();
    const before = maps.currentMap().key;
    const target = list.find((m) => m.key !== before) ?? list[0];
    result.maps = { before, target: target.key, count: list.length };

    // ── 편집기 '맵' 칸 ──
    const { TitleMatchEditor } = await import('/src/ui/titleMatchEditor.ts');
    const editor = new TitleMatchEditor({ roster: () => window.__pbl.roster });
    document.body.append(editor.root);
    await editor.refresh();
    editor.root.querySelector('.dev-title-row[data-match="spring_01"]').click();
    const mapSelect = editor.root.querySelector('select[data-field="map"]');
    checks.editorMapField = Boolean(mapSelect) && mapSelect.value === '' && mapSelect.options.length === list.length + 1 && mapSelect.options[0].textContent === '(지금 고른 맵)';
    mapSelect.value = target.key;
    mapSelect.dispatchEvent(new Event('change'));
    checks.editorSetsMap = editor.data.matches.find((m) => m.id === 'spring_01').map === target.key && editor.dirty;
    const saved = await editor.save();
    const file = await (await fetch('/assets/data/title_matches.json', { cache: 'no-store' })).json();
    checks.savedMap = saved && file.matches.find((m) => m.id === 'spring_01').map === target.key && !('map' in file.matches.find((m) => m.id === 'spring_02'));
    editor.root.remove();

    // ── 게임: 세이브 → 목장 → 타이틀 매치 ──
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(createStarterCareer('게스트', byKey.get('0001')));
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
    if (!farmEl) throw new Error('목장 없음');
    await wait(400);
    farmEl.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
    (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="타이틀 매치"]'))).click();
    const card = await until(() => document.querySelector('.title-card[data-match="spring_03"]'));
    // 목록 얼굴 밑 레벨
    const lvs = [...card.querySelectorAll('.title-mon-lv')].map((n) => n.textContent);
    result.levels = lvs;
    checks.listLevels = lvs.length === 3 && lvs.every((t) => t === 'Lv.8');
    const lvBox = card.querySelector('.title-mon-lv').getBoundingClientRect();
    const iconBox = card.querySelector('.title-mon-icon').getBoundingClientRect();
    checks.levelUnderIcon = lvBox.top >= iconBox.bottom - 1 && Math.abs((lvBox.left + lvBox.right) / 2 - (iconBox.left + iconBox.right) / 2) < 3;
    // spring_01 경기
    document.querySelector('.title-card[data-match="spring_01"]').click();
    await until(() => document.querySelector('.title-detail'));
    document.querySelector('.title-mon').click();
    await wait(50);
    document.querySelector('.title-detail [data-action="start"]').click();
    const game = await until(() => (window.__pbl.game?.teams?.[1]?.length >= 1 && !document.querySelector('.title-screen') ? window.__pbl.game : null), 20000);
    result.battleMap = maps.currentMap().key;
    checks.battleUsesMatchMap = Boolean(game) && maps.currentMap().key === target.key;
    game.over = true;
    game.winnerSide = 1;
    game.overTicks = 9999;
    await until(() => document.querySelector('.sky-scene.is-result'), 8000);
    result.afterMap = maps.currentMap().key;
    checks.mapRestored = maps.currentMap().key === before;
  } catch (error) {
    result.error = String(error);
  } finally {
    const restored = await post(original);
    checks.restored = restored.ok === true && !('map' in restored.settings.matches.find((m) => m.id === 'spring_01'));
  }
  result.checks = checks;
  result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  return result;
})();
