// 기절 직후(내보낼 포켓몬을 고르는 중) 항복하면 배틀이 끝나지 않고 갇히던 문제 (2026-10-26 보고)
// 직접 조작·자동 선출 끔 팀으로 배틀 → 내 포켓몬을 쓰러뜨려 replace 단계 → 항복 → 결과(onFinish)까지 가는지.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/faint-surrender.png 1280 720 검증기록/probe/faint-surrender.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 20; t++) { const v = await fn(); if (v) return v; await wait(20); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    const { defaultBuild } = await import('/src/game/build.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const pick = (key) => ({ entry: byKey.get(key), build: defaultBuild(byKey.get(key)), shiny: false, gender: 'male' });
    let finished = 0;
    await window.__pbl.startBattle(
      { members: [pick('0004'), pick('0007'), pick('0001')], control: 'manual', autoSend: false, mega: 'manual' },
      { members: [pick('0025'), pick('0133')], control: 'ai', autoSend: true, mega: 'auto' },
      () => { finished++; },
    );
    const game = window.__pbl.game;
    await wait(1500);
    // 내 포켓몬을 쓰러뜨린다 → 다음 포켓몬을 고르는 replace 단계
    game.fighters[0].hp = 0;
    const replacing = await until(() => game.phase === 'replace' && game.pending[0], 8000);
    checks.enteredReplace = Boolean(replacing);
    await wait(300);
    // 실제 버튼으로 항복
    const button = await until(() => { const b = document.querySelector('.battle-surrender'); return b && !b.hidden ? b : null; }, 4000);
    checks.surrenderShownDuringReplace = Boolean(button);
    button?.click();
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 4000))?.click();
    await wait(100);
    checks.over = game.over && game.winnerSide === 1;
    checks.leftReplace = game.phase === 'fight';
    await until(() => finished > 0, 8000);
    checks.onFinishCalled = finished === 1;
    info.state = { phase: game.phase, over: game.over, finished: game.finished, overTicks: game.overTicks };
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
