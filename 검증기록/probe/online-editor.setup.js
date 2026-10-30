// 개발자 모드 '온라인 리그' 탭 (2026-10-30, src/ui/onlineLeagueEditor.ts · vite.config.ts /__dev/online-league)
// 규정 체크·금지 도구·보상 구간을 바꿔 [저장] → 게임 파일에 들어갔는지 → 원래대로 되돌린다.
// 실행: npx electron scripts/shot-main.cjs <png> 1280 720 검증기록/probe/online-editor.setup.js 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const v = await fn();
      if (v) return v;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const info = {};
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  await until(() => window.__pbl?.roster);
  const original = await (await fetch('/assets/data/online_league.json', { cache: 'no-store' })).json();
  const post = (body) => fetch('/__dev/online-league', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  try {
    await window.__pbl.toggleDevTools();
    const dev = await until(() => window.__pbl.devTools);
    const tab = [...document.querySelectorAll('.dev-tabs .segment')].find((b) => b.textContent === '온라인 리그');
    checks.tabExists = Boolean(tab);
    tab.click();
    const editor = dev.onlineEditor;
    await editor.refresh();
    const root = editor.root;
    checks.shown = !root.hidden && dev.titleEditor.root.hidden;
    checks.listsSeason = root.querySelectorAll('.dev-online-row').length === original.seasons.length && Boolean(root.querySelector('.dev-online-row.is-active'));
    // 규정: 전설 금지 + 같은 도구 금지
    for (const field of ['banLegendary', 'itemClause']) {
      const box = root.querySelector(`input[data-field="${field}"]`);
      box.checked = true;
      box.dispatchEvent(new Event('change'));
    }
    info.preview = root.querySelector('.dev-online-rules-preview')?.textContent;
    // 넷을 다 막으면 "전설·환상·울트라비스트·패러독스 금지" 로 묶여 나온다
    checks.preview = /전설[^ ]* 금지/.test(info.preview ?? '') && /같은 도구 금지/.test(info.preview ?? '');
    // 금지 도구: 검색해서 고르기
    const pick = root.querySelector('input[data-field="banned-item"]');
    pick.focus();
    pick.value = '구애스카프';
    pick.dispatchEvent(new Event('input'));
    await wait(150);
    // 목록 칸은 pointerdown 으로 고른다 (memberEditor picker)
    const option = [...root.querySelectorAll('.dev-pick-item')].find((o) => o.textContent?.includes('구애스카프'));
    option?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    await wait(150);
    info.chips = [...root.querySelectorAll('.dev-online-chip')].map((c) => c.dataset.item);
    checks.bannedItem = info.chips.includes('choicescarf');
    // 가구 여러 개 (2026-10-30): 1위 구간에 트로피가 있어도 견고라스 동상을 더 넣을 수 있다
    const firstBracket = () => root.querySelector('.dev-online-bracket[data-bracket="0"]');
    const furnPick = firstBracket().querySelector('input[data-field="reward-furniture"]');
    furnPick.focus();
    furnPick.value = '견고라스';
    furnPick.dispatchEvent(new Event('input'));
    await wait(150);
    [...root.querySelectorAll('.dev-pick-item')].find((o) => o.textContent?.includes('견고라스'))?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    await wait(150);
    info.firstFurniture = editor.data.seasons[0].rewards[0].furniture;
    checks.multiFurniture = info.firstFurniture.length >= 2 && info.firstFurniture.some((f) => f.id === 'online_statue') && firstBracket().querySelectorAll('.dev-online-prize-item.is-furniture').length === info.firstFurniture.length;
    // 점수 구간 추가
    const before = editor.data.seasons[0].rewards.length;
    root.querySelector('[data-action="reward-add-rating"]').click();
    await wait(100);
    checks.bracketAdded = editor.data.seasons[0].rewards.length === before + 1;
    // 다음 설정 예약
    root.querySelector('[data-action="online-add"]').click();
    await wait(100);
    checks.addedNext = editor.data.seasons.length === original.seasons.length + 1;
    checks.dirty = editor.dirty;
    checks.saved = await editor.save();
    const file = await (await fetch('/assets/data/online_league.json', { cache: 'no-store' })).json();
    info.file = { seasons: file.seasons.length, rules: file.seasons[0].rules };
    checks.fileWritten = file.seasons.length === original.seasons.length + 1 && file.seasons[0].rules.banLegendary === true && file.seasons[0].rules.itemClause === true;
    checks.fileBanned = file.seasons[0].rules.bannedItems.includes('choicescarf');
    checks.fileMultiFurniture = file.seasons[0].rewards[0].furniture.some((f) => f.id === 'online_statue');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  } finally {
    const restored = await post(original);
    checks.restored = restored.ok === true;
  }
  return done();
})();
