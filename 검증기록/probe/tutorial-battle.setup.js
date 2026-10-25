// 전투 튜토리얼 3: 배틀 설명·교체 실습 → 결과 71점 → 승급 팝업 (2026-10-25).
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 25000) => {
    for (let i = 0; i < ms / 50; i++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  await new LocalCareerStore(guestDbName()).delete(0).catch(() => {});
  document.querySelector('[data-action="guest"]')?.click();
  await until(() => document.querySelector('.character-select'));
  document.querySelector('.character-choice.is-male')?.click();
  await wait(150);
  document.querySelector('.character-answer.is-yes')?.click();
  await wait(150);
  const input = await until(() => document.querySelector('.character-name-input'));
  if (input) {
    input.value = '테스터';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  document.querySelector('.character-name-next')?.click();
  await wait(150);
  document.querySelector('.character-answer.is-yes')?.click();
  await until(() => document.querySelector('.starter-screen'));
  document.querySelector('.starter-card[data-key="0004"]')?.click();
  await wait(150);
  document.querySelector('.sky-dialog [data-answer="yes"]')?.click();
  await until(() => document.querySelector('.starter-go'), 15000);
  document.querySelector('.starter-go')?.click();
  // 인트로 통과
  await until(() => document.querySelector('.tutorial-dialog-overlay'), 25000);
  document.querySelector('.tutorial-dialog-overlay')?.click();
  await wait(120);
  document.querySelector('.tutorial-dialog-overlay')?.click();
  await wait(150);
  document.querySelector('.tutorial-dialog-overlay')?.click();
  await wait(150);
  // 선택 + 작전
  const screen = await until(() => document.querySelector('.friendly-screen'), 10000);
  await wait(300);
  const midSave = await new LocalCareerStore(guestDbName()).load(0);
  checks.rentalsNotSaved = midSave?.owned.length === 1 && midSave.party.length === 1;
  [...screen.querySelectorAll('.friendly-card')].slice(0, 3).forEach((card) => card.click());
  await wait(250);
  screen.querySelector('.friendly-tactics')?.click();
  const dialog = await until(() => document.querySelector('.tactics-dialog'));
  dialog?.querySelector('[data-tactic="range:close"]')?.click();
  dialog?.querySelector('.tactics-dialog-save')?.click();
  await until(() => !document.querySelector('.tactics-dialog'));
  await wait(200);
  // 출전
  screen.querySelector('.friendly-start')?.click();
  const game = await until(() => (window.__pbl?.game?.fighters ? window.__pbl.game : null), 25000);
  checks.battleStarted = Boolean(game);
  if (!game) return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
  // 교체 가능해질 때까지 배틀이 보이다가, 그때 설명이 뜬다 (2026-10-25)
  const readyAt = Date.now();
  const explain = await until(() => document.querySelector('.tutorial-dialog-overlay'), 22000);
  checks.explainShown = Boolean(explain);
  checks.noLoadingCurtain = window.__pbl.curtain.state().visible === false;
  checks.explainAfterCooldown = Date.now() - readyAt >= 8000;
  checks.cooldownReadyAtExplain = game.switchCooldown[0] === 0;
  const before = game.fighters[0].entry.key;
  await wait(500);
  checks.frozenDuringExplain = game.fighters[0].entry.key === before;
  const firstLine = explain?.querySelector('.tutorial-dialog-line')?.textContent ?? '';
  checks.explainFirst = firstLine.includes('교체할 수 있습니다');
  // 3페이지 통과
  for (let i = 0; i < 3; i++) {
    document.querySelector('.tutorial-dialog-overlay')?.click();
    await wait(120);
  }
  // 교체 실습 안내
  const hint = await until(() => document.querySelector('.tutorial-hint:not([hidden])'));
  checks.practiceHint = Boolean(hint) && hint.textContent.includes('꼬부기') && hint.textContent.includes('끌어다 놓아');
  checks.examinerLeadCountersFirstPick = game.teams[0][0]?.entry.key === '0004' && game.fighters[1]?.entry.key === '0007';
  checks.cooldownReady = game.switchCooldown[0] === 0;
  const benchIndex = game.teams[0].findIndex((mon) => mon !== game.fighters[0] && mon.entry.key === '0007');
  checks.counterInBench = benchIndex >= 0;
  // 교체 (키보드 2/3 와 같은 경로)
  game.requestSwitch(0, Math.max(benchIndex, 1), true);
  const switched = await until(() => game.fighters[0].entry.key === '0007' || game.over, 8000);
  checks.practiceSwitched = Boolean(switched) && game.fighters[0].entry.key === '0007';
  const tickBefore = game.tick;
  await wait(500);
  checks.resumedAfterSwitch = game.tick > tickBefore + 10;
  checks.noTutorialHint = ![...document.querySelectorAll('.tutorial-hint')].some((node) => !node.hidden);
  checks.cdTextStroke = getComputedStyle(document.querySelector('#team-left .strip-cd-text')).webkitTextStrokeWidth === '3px';
  // 종료: 항복으로 빨리 끝낸다 (결과는 승패 무관 71점 고정)
  game.surrender();
  const resultDialog = await until(() => {
    const node = document.querySelector('.tutorial-dialog-overlay.is-dark');
    return node?.textContent.includes('이것으로 시험을 마치겠습니다') ? node : null;
  }, 30000);
  checks.resultShown = Boolean(resultDialog);
  for (let i = 0; i < 3; i++) {
    document.querySelector('.tutorial-dialog-overlay')?.click();
    await wait(150);
  }
  const popup = await until(() => document.querySelector('.promotion-popup-overlay'), 15000);
  checks.popupShown = Boolean(popup);
  checks.popupTitle = popup?.querySelector('.promotion-popup-title')?.textContent === '주니어 트레이너로 승급했다!';
  const save = await new LocalCareerStore(guestDbName()).load(0);
  checks.savedDone = Boolean(save?.flags.tutorialDone);
  checks.rentalsReturned = save?.owned.length === 1 && save.owned[0].speciesKey === '0004' && save.party.length === 1;
  const mons = [...document.querySelectorAll('#dev-home-screen .dev-home-mon')];
  checks.farmOneMon = mons.length === 1;
  checks.tutorialUiGone = !document.querySelector('.tutorial-dialog-overlay') && !document.querySelector('.tutorial-hint');
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key),
  };
})();




