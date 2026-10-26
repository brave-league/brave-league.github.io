// 스토리 생성기 배틀 스텝 'VS 화면 미리보기' (2026-10-26). 저장하지 않는다.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    document.querySelector('[data-dev-toggle]')?.click();
    await wait(200);
    document.querySelector('[data-dev="story"]')?.click();
    // 지난 시험이 남긴 임시 편집을 되살릴지 묻는 창이 뜨면 버린다 (이 시험용 브라우저 저장소만)
    const ask = await until(() => document.querySelector('.se-ask'), 3000);
    if (ask) [...ask.querySelectorAll('button')].find((b) => b.textContent === '버리기')?.click();
    const story = await until(() => [...document.querySelectorAll('.se-story')].find((node) => node.textContent.includes('tutorial-village')), 15000);
    story?.click();
    await wait(400);
    [...document.querySelectorAll('.se-step')].find((node) => /배틀/.test(node.querySelector('.se-step-kind')?.textContent ?? ''))?.click();
    await wait(400);
    info.errors = [];
    window.addEventListener('unhandledrejection', (e) => info.errors.push(String(e.reason?.stack ?? e.reason)));
    window.addEventListener('error', (e) => info.errors.push(String(e.message)));
    info.button = Boolean(document.querySelector('[data-vs-preview]'));
    info.sideHead = document.querySelector('.se-side-head')?.textContent;
    document.querySelector('[data-vs-preview]')?.click();
    const screen = await until(() => document.querySelector('.friendly-foe'), 10000);
    await wait(1500);
    checks.vsShown = Boolean(screen);
    info.foes = document.querySelectorAll('.friendly-foe').length;
    info.trainer = document.querySelector('.friendly-trainer.is-opponent')?.textContent;
    checks.opponentImage = Boolean(document.querySelector('.friendly-trainer.is-opponent img'));
    checks.editorHidden = document.querySelector('.story-editor')?.hidden === true;
    checks.closeButton = Boolean(document.querySelector('.se-vs-close'));
    // 출전 눌러도 시작 안 함
    document.querySelector('.friendly-card')?.click();
    await wait(150);
    document.querySelector('.friendly-foot .friendly-start')?.click();
    await wait(300);
    checks.noBattle = !window.__pbl.game || window.__pbl.game.over !== false;
    // 닫기 (스크린샷은 닫기 전 상태로 남기려고 잠깐 기다린 뒤)
    await wait(300);
    info.shotTaken = true;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
