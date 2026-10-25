// 전투 튜토리얼 중간 연출 캡처: ?tutstop=explain | practice (2026-10-25).
(async () => {
  const stop = new URLSearchParams(location.search).get('tutstop') ?? 'end';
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
  await until(() => document.querySelector('.tutorial-dialog-overlay'), 25000);
  document.querySelector('.tutorial-dialog-overlay')?.click();
  await wait(120);
  document.querySelector('.tutorial-dialog-overlay')?.click();
  await wait(150);
  document.querySelector('.tutorial-dialog-overlay')?.click();
  await wait(150);
  const screen = await until(() => document.querySelector('.friendly-screen'), 10000);
  await wait(300);
  [...screen.querySelectorAll('.friendly-card')].slice(0, 3).forEach((card) => card.click());
  await wait(250);
  screen.querySelector('.friendly-tactics')?.click();
  const dialog = await until(() => document.querySelector('.tactics-dialog'));
  dialog?.querySelector('[data-tactic="range:close"]')?.click();
  dialog?.querySelector('.tactics-dialog-save')?.click();
  await until(() => !document.querySelector('.tactics-dialog'));
  await wait(200);
  screen.querySelector('.friendly-start')?.click();
  const game = await until(() => (window.__pbl?.game?.fighters ? window.__pbl.game : null), 25000);
  checks.battleStarted = Boolean(game);

  const explain = await until(() => document.querySelector('.tutorial-dialog-overlay'), 22000);
  checks.explainShown = Boolean(explain);
  if (stop === 'explain') {
    return { stop, checks, explainText: explain?.textContent?.slice(0, 120) };
  }
  for (let i = 0; i < 3; i++) {
    document.querySelector('.tutorial-dialog-overlay')?.click();
    await wait(120);
  }
  const hint = await until(() => document.querySelector('.tutorial-hint:not([hidden])'), 10000);
  checks.practiceHint = Boolean(hint) && hint.textContent.includes('꼬부기');
  checks.practiceText = hint?.textContent ?? null;
  if (stop === 'practice') {
    return { stop, checks };
  }
  const benchIndex = game.teams[0].findIndex((mon) => mon !== game.fighters[0] && mon.entry.key === '0007');
  game.requestSwitch(0, Math.max(benchIndex, 1), true);
  await until(() => game.fighters[0].entry.key === '0007' || game.over, 8000);
  await wait(200);
  const visibleHint = [...document.querySelectorAll('.tutorial-hint')].find((node) => !node.hidden);
  checks.freeHint = visibleHint?.textContent.includes('자유롭게') ?? false;
  await wait(2800);
  game.surrender();
  await until(() => {
    const node = document.querySelector('.tutorial-dialog-overlay.is-dark');
    return node?.textContent.includes('이것으로 시험을 마치겠습니다') ? node : null;
  }, 30000);
  checks.resultShown = true;
  for (let i = 0; i < 3; i++) {
    document.querySelector('.tutorial-dialog-overlay')?.click();
    await wait(150);
  }
  const popup = await until(() => document.querySelector('.promotion-popup-overlay'), 15000);
  checks.popupShown = Boolean(popup);
  return { stop, checks };
})();


