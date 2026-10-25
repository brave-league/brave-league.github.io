// 전투 튜토리얼 1: 인트로 대화창 (2026-10-25). 새 게스트 세이브 → 캐릭터/이름 → 파이리 → 목장 위 시험관 대화.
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

  const overlay = await until(() => document.querySelector('.tutorial-dialog-overlay'), 25000);
  checks.introShown = Boolean(overlay);
  if (!overlay) return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
  const line1 = overlay.querySelector('.tutorial-dialog-line')?.textContent ?? '';
  checks.firstLine = line1.includes('리그 지원자 테스터, 시험을 시작합니다.');
  checks.tag = overlay.querySelector('.tutorial-dialog-tag')?.textContent === '시험관';
  checks.tagSize = (() => {
    const tag = overlay.querySelector('.tutorial-dialog-tag');
    return tag ? getComputedStyle(tag).fontSize === '26px' : false;
  })();
  checks.image = overlay.querySelector('.tutorial-dialog-image')?.src.includes('ui/tutorial/elete.webp');
  checks.imageRight = (() => {
    const img = overlay.querySelector('.tutorial-dialog-image')?.getBoundingClientRect();
    const win = overlay.querySelector('.tutorial-dialog-window')?.getBoundingClientRect();
    return Boolean(img && win) && img.right <= win.right + 1;
  })();
  checks.imageAboveWindow = (() => {
    const img = overlay.querySelector('.tutorial-dialog-image')?.getBoundingClientRect();
    const win = overlay.querySelector('.tutorial-dialog-window')?.getBoundingClientRect();
    return Boolean(img && win) && img.top < win.top + 4;
  })();
  checks.imageBottomAtBorder = (() => {
    const img = overlay.querySelector('.tutorial-dialog-image')?.getBoundingClientRect();
    const win = overlay.querySelector('.tutorial-dialog-window')?.getBoundingClientRect();
    return Boolean(img && win) && Math.abs(img.bottom - win.top) <= 3;
  })();
  checks.imageNotClipped = (() => {
    const img = overlay.querySelector('.tutorial-dialog-image')?.getBoundingClientRect();
    return img ? img.top >= -1 && img.left >= -1 && img.right <= window.innerWidth + 1 : false;
  })();
  checks.imageSize3x = (() => {
    const img = overlay.querySelector('.tutorial-dialog-image')?.getBoundingClientRect();
    return img ? Math.round(img.width) === 504 && Math.round(img.height) === 504 : false;
  })();
  checks.windowHeight = (() => {
    const win = overlay.querySelector('.tutorial-dialog-window')?.getBoundingClientRect();
    return win ? Math.round(win.height) === Math.round(150 * 1.3) : false;
  })();
  checks.dialogAtBottom = (() => {
    const win = overlay.querySelector('.tutorial-dialog-window')?.getBoundingClientRect();
    return win ? win.bottom >= 700 : false;
  })();
  checks.imageContain = getComputedStyle(overlay.querySelector('.tutorial-dialog-image')).objectFit === 'contain';
  checks.nextTriangle = Boolean(overlay.querySelector('.tutorial-dialog-next'));
  checks.nextAnimates = (() => {
    const node = overlay.querySelector('.tutorial-dialog-next');
    return node ? getComputedStyle(node).animationName === 'tutorial-next-bob' : false;
  })();
  checks.windowWidth = (() => {
    const win = overlay.querySelector('.tutorial-dialog-window')?.getBoundingClientRect();
    return win ? Math.round(win.width) === Math.round(980 * 1.3) : false;
  })();
  checks.imageNoFrame = (() => {
    const img = overlay.querySelector('.tutorial-dialog-image');
    if (!img) return false;
    const style = getComputedStyle(img);
    return style.borderTopWidth === '0px' && style.backgroundColor === 'rgba(0, 0, 0, 0)';
  })();
  checks.lineSize = getComputedStyle(overlay.querySelector('.tutorial-dialog-line')).fontSize === '24px';
  checks.lineThin = (() => {
    const style = getComputedStyle(overlay.querySelector('.tutorial-dialog-line'));
    return style.fontFamily.includes('Galmuri9') && style.fontWeight === '400';
  })();
  const backdrop = document.querySelector('.tutorial-backdrop');
  checks.backdrop = Boolean(backdrop);
  checks.noFarm = !document.querySelector('#dev-home-screen');
  checks.backdropDark = Boolean(backdrop) && getComputedStyle(backdrop).filter.includes('brightness');
  // 1페이지 넘기기 → 2페이지
  overlay.click();
  await wait(120);
  const lines = [...overlay.querySelectorAll('.tutorial-dialog-line')].map((node) => node.textContent);
  checks.secondPage = lines.length === 2 && lines[0].includes('2년 단위로만 개최되니');
  overlay.click();
  await wait(120);
  const third = [...overlay.querySelectorAll('.tutorial-dialog-line')].map((node) => node.textContent);
  checks.thirdPage = third.some((line) => line.includes('배틀은 포켓몬들에게 맡기는'));
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key),
    lines,
  };
})();



