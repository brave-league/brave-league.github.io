// 날짜 전환 연출 검증 (2026-10-22, src/ui/dayTransition.ts).
// 검은 페이드 + 중앙 두 줄("여름" / "5일")이 뜨는 순간을 캡처한다.
// 실행: $env:PBL_SHOW_LOGIN='1'; & ".\node_modules\electron\dist\electron.exe" scripts/shot-main.cjs "검증기록/probe/day-transition.png" 1280 720 "검증기록/probe/day-transition.setup.js" 1200
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };

  await until(() => window.__pbl);
  const { runDayTransition } = await import('/src/ui/dayTransition.ts');
  let workStarted = false;
  let workDone = false;
  void runDayTransition('여름', 5, async () => {
    workStarted = true;
    await wait(4000);
    workDone = true;
  });

  const overlay = await until(() => document.querySelector('.day-transition.is-shown'));
  checks.overlay = Boolean(overlay);
  if (!overlay) return done();
  await wait(700);
  const style = getComputedStyle(overlay);
  checks.opaque = Number(style.opacity) >= 0.98;
  checks.fadeInDuration = style.transitionDuration === '0.56s';
  checks.black = style.backgroundColor === 'rgb(0, 0, 0)';
  checks.fixed = style.position === 'fixed';
  checks.aboveCurtain = Number(style.zIndex) >= 2000;
  checks.coversViewport =
    Math.round(overlay.getBoundingClientRect().width) >= window.innerWidth &&
    Math.round(overlay.getBoundingClientRect().height) >= window.innerHeight;
  const text = overlay.querySelector('.day-transition-text');
  checks.textCentered =
    Boolean(text) &&
    Math.abs(text.getBoundingClientRect().left + text.getBoundingClientRect().width / 2 - window.innerWidth / 2) < 4;
  const season = overlay.querySelector('.day-transition-season');
  const day = overlay.querySelector('.day-transition-day');
  checks.seasonLine = season?.textContent === '여름';
  checks.dayLine = day?.textContent === '5일';
  checks.twoLines = Boolean(season) && Boolean(day);
  checks.white = getComputedStyle(text).color === 'rgb(255, 255, 255)';
  checks.dayBigger = Number.parseFloat(getComputedStyle(day).fontSize) > Number.parseFloat(getComputedStyle(season).fontSize);
  checks.workStarted = workStarted;
  checks.workPending = !workDone;
  result.text = `${season?.textContent ?? '?'} / ${day?.textContent ?? '?'}`;
  return done();
})();
