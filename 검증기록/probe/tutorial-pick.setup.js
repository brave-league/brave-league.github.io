// 전투 튜토리얼 2: VS 선택·작전 강제 (2026-10-25).
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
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
  // 인트로 2페이지 통과
  await until(() => document.querySelector('.tutorial-dialog-overlay'), 25000);
  document.querySelector('.tutorial-dialog-overlay')?.click();
  await wait(120);
  // 인트로 종료→VS 전환 사이에 dev 화면이 노출되는 프레임이 없는지 샘플링
  let uncoveredFrame = false;
  let sampling = true;
  const sample = () => {
    if (!sampling) return;
    if (!document.querySelector('.tutorial-backdrop') && !document.querySelector('.friendly-screen')) uncoveredFrame = true;
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
  document.querySelector('.tutorial-dialog-overlay')?.click();
  await wait(150);
  document.querySelector('.tutorial-dialog-overlay')?.click();
  await wait(150);

  const screen = await until(() => document.querySelector('.friendly-screen'), 10000);
  checks.vsShown = Boolean(screen);
  checks.noReward = !document.querySelector('.friendly-reward');
  sampling = false;
  await wait(120);
  checks.noUncoveredFrame = !uncoveredFrame;
  checks.noBackdropLeft = !document.querySelector('.tutorial-backdrop');
  if (!screen) return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
  await wait(350);
  checks.title = screen.innerText.includes('리그 자격 시험') && screen.innerText.includes('3v3 단판');
  checks.hintPick = document.querySelector('.tutorial-hint')?.textContent.includes('3마리');
  checks.noSquad = !screen.querySelector('.friendly-ghost');
  checks.noSeries = !screen.querySelector('.friendly-series');
  checks.tacticsButtons = screen.querySelectorAll('.friendly-tactics').length === 6;
  checks.foeCards = screen.querySelectorAll('.friendly-foe').length === 3;
  checks.startDisabled = screen.querySelector('.friendly-start')?.disabled === true;

  // 3마리 선택 (작전은 선택 사항 — 출전은 바로 가능)
  const cards = [...screen.querySelectorAll('.friendly-card')];
  cards.slice(0, 3).forEach((card) => card.click());
  await wait(250);
  checks.selected3 = screen.querySelectorAll('.friendly-card.is-picked').length === 3;
  checks.hintOptionalTactics = document.querySelector('.tutorial-hint')?.textContent.includes('작전을 설정해 줄 수도 있습니다');
  checks.startEnabledNoTactics = screen.querySelector('.friendly-start')?.disabled === false;
  // 작전 설정 (선택 사항이지만 동작 확인)
  screen.querySelector('.friendly-tactics')?.click();
  const dialog = await until(() => document.querySelector('.tactics-dialog'));
  checks.tacticsDialog = Boolean(dialog);
  await wait(200);
  checks.hintHiddenDuringTactics = document.querySelector('.tutorial-hint')?.hidden === true;
  dialog?.querySelector('[data-tactic="range:close"]')?.click();
  dialog?.querySelector('[data-tactic="moves:big"]')?.click();
  dialog?.querySelector('.tactics-dialog-save')?.click();
  await until(() => !document.querySelector('.tactics-dialog'));
  await wait(200);
  checks.startStillEnabled = screen.querySelector('.friendly-start')?.disabled === false;
  checks.noFarm = !document.querySelector('#dev-home-screen');
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key),
  };
})();




