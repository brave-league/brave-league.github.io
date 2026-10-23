// 첫 시작: 남주/여주 선택 → 예 → 이름 입력 → 이름 확인(예/아니오) → 스타팅 → 목장 (2026-10-23).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/character-select.png 1280 720 검증기록/probe/character-select.setup.js 300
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
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  await new LocalCareerStore(guestDbName()).delete(0).catch(() => {});
  document.querySelector('[data-action="guest"]')?.click();
  const screen = await until(() => document.querySelector('.character-select'));
  const checks = {};
  checks.shown = Boolean(screen);
  document.querySelector('.character-choice.is-male')?.click();
  await wait(150);
  checks.confirmTitle = document.querySelector('.character-title')?.textContent === '이쪽을 선택하시겠습니까?';
  checks.confirmImage = document.querySelector('.character-confirm-figure img')?.src.includes('male-full');
  document.querySelector('.character-answer.is-no')?.click();
  await wait(100);
  checks.back = document.querySelector('.character-title')?.textContent === '당신은 어느 쪽?';

  document.querySelector('.character-choice.is-male')?.click();
  await wait(100);
  document.querySelector('.character-answer.is-yes')?.click();
  await wait(150);
  checks.nameTitle = document.querySelector('.character-title')?.textContent === '당신의 이름은?';
  const input = document.querySelector('.character-name-input');
  checks.nameInput = Boolean(input);
  if (!input) return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
  input.value = '테스터';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('.character-name-next')?.click();
  await wait(150);
  checks.nameConfirm =
    document.querySelector('.character-title')?.textContent === '이 이름이 맞습니까?' &&
    document.querySelector('.character-name-display')?.textContent === '테스터';
  document.querySelector('.character-answer.is-no')?.click();
  await wait(100);
  checks.nameBack = document.querySelector('.character-name-input')?.value === '테스터';
  document.querySelector('.character-name-next')?.click();
  await wait(100);
  document.querySelector('.character-answer.is-yes')?.click();
  await wait(140);
  checks.curtain = window.__pbl.curtain.state().visible;

  const starter = await until(() => document.querySelector('.starter-screen'));
  checks.starter = Boolean(starter);
  if (!starter) return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
  document.querySelector('.starter-grid .starter-card')?.click();
  await wait(150);
  document.querySelector('.sky-dialog [data-answer="yes"]')?.click();
  const go = await until(() => document.querySelector('.starter-go'));
  checks.reveal = Boolean(go);
  go?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 25000);
  checks.farm = Boolean(farm);
  const homeSprite = await until(() => document.querySelector('.dev-home-mon-sheet'), 3000);
  checks.homeSprite = Boolean(homeSprite);
  checks.portrait = window.__pbl.career?.player?.portrait === 'male';
  checks.playerName = window.__pbl.career?.player?.name === '테스터';
  return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key), portrait: window.__pbl.career?.player?.portrait, name: window.__pbl.career?.player?.name };
})();
