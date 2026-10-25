// 커리어 개체별 작전 저장 (2026-10-25): 포켓몬 목록 [작전] → 세 축 저장 → 세이브/빌드에 유지.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/career-tactics.png 1280 720 검증기록/probe/career-tactics.setup.js 350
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
  const { createStarterCareer, buildOfOwned } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 10, period: '낮', money: 50000 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(250);

  const byText = (selector, text) =>
    [...farm.querySelectorAll(selector)].find((node) => node.textContent?.trim() === text) ?? null;
  byText('.home-menu-button', '포켓몬')?.click();
  await wait(40);
  byText('.home-menu-row', '포켓몬 목록')?.click();
  const list = await until(() => document.querySelector('.pl-overlay'));
  await wait(200);

  const checks = {
    listOpen: Boolean(list),
    tacticsButton: Boolean(list?.querySelector('.pl-tactics-change')),
    summaryDefault: Boolean(list?.querySelector('.pl-tactics-summary')?.textContent?.includes('작전: 기본')),
  };

  // 작전 편집 → 세 축 고르기
  list?.querySelector('.pl-tactics-change')?.click();
  const editor = await until(() => document.querySelector('.pl-tactics-editor'));
  checks.editorOpen = Boolean(editor);
  editor?.querySelector('[data-tactic="range:close"]')?.click();
  editor?.querySelector('[data-tactic="moves:big"]')?.click();
  editor?.querySelector('[data-tactic="stance:careful"]')?.click();
  checks.buttonsPressed = Boolean(
    document.querySelector('[data-tactic="range:close"][aria-pressed="true"]') &&
      document.querySelector('[data-tactic="moves:big"][aria-pressed="true"]') &&
      document.querySelector('[data-tactic="stance:careful"][aria-pressed="true"]'),
  );
  document.querySelector('.pl-tactics-save')?.click();
  await until(() => !document.querySelector('.pl-tactics-editor'));
  await wait(150);

  const summary = document.querySelector('.pl-tactics-summary')?.textContent ?? '';
  checks.summarySaved = summary.includes('작전: 붙어서 · 큰 기술 · 신중');

  const saved = await store.load(0);
  const mon = saved?.owned[0];
  checks.savedToCareer =
    mon?.tactics?.range === 'close' && mon.tactics.moves === 'big' && mon.tactics.stance === 'careful';
  const entry = mon ? byKey.get(mon.speciesKey) : undefined;
  const built = mon && entry ? buildOfOwned(entry, mon) : null;
  checks.buildTactics =
    built?.tactics?.range === 'close' && built.tactics.moves === 'big' && built.tactics.stance === 'careful';
  const legacy = mon ? { ...mon, tactics: undefined } : null;
  const legacyBuild = legacy && entry ? buildOfOwned(entry, legacy) : null;
  checks.legacyDefault =
    legacyBuild?.tactics?.range === 'auto' &&
    legacyBuild.tactics.moves === 'auto' &&
    legacyBuild.tactics.stance === 'normal';

  // 다시 열어 [기본값으로]를 눌러도 취소하면 저장값이 남는지
  document.querySelector('.pl-overlay .pl-tactics-change')?.click();
  await until(() => document.querySelector('.pl-tactics-editor'));
  document.querySelector('.pl-tactics-reset')?.click();
  await wait(30);
  checks.resetButton = Boolean(document.querySelector('[data-tactic="range:auto"][aria-pressed="true"]'));
  [...document.querySelectorAll('.pl-picker-head button')]
    .find((button) => button.textContent?.trim() === '취소')
    ?.click();
  await until(() => !document.querySelector('.pl-tactics-editor'));
  await wait(120);
  const still = (await store.load(0))?.owned[0]?.tactics;
  checks.cancelKeepsSaved = still?.range === 'close' && still.moves === 'big' && still.stance === 'careful';

  // 캡처는 편집기가 열린 상태로 남긴다.
  document.querySelector('.pl-overlay .pl-tactics-change')?.click();
  await until(() => document.querySelector('.pl-tactics-editor'));
  await wait(60);

  return {
    editorAtEnd: Boolean(document.querySelector('.pl-tactics-editor')),
    pressedAtEnd: [...document.querySelectorAll('.pl-tactic-option[aria-pressed="true"]')].map(
      (node) => node.dataset.tactic,
    ),
    checks,
    failed: Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([name]) => name),
    summary,
    tactics: mon?.tactics ?? null,
  };
})();
