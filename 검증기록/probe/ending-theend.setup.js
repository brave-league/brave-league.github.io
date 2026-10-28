// 엔딩 크레딧 맨 끝 큰 글자 THE END (2026-10-28) 모양 캡처: 액자·포켓몬·글자 장면 없이 THE END 만 재생하고 다 나타난 순간에 멈춘다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/ending-theend.png 1280 720 검증기록/probe/ending-theend.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const checks = {};
  const info = {};
  try {
    const { playCredits } = await import('/src/ui/story/storyCredits.ts');
    void playCredits({ scenes: [], frame: 'polaroid', holdMs: 3500, walkers: [], sections: [], textMs: 1500, endText: 'THE END', endMs: 3500 });
    // 그림 부분 뒤 0.7초 + THE END 앞 0.6초 + 나타남 1.2초
    await wait(700 + 600 + 1500);
    const end = document.querySelector('.story-credits-end');
    const rect = end?.getBoundingClientRect();
    info.end = end && { text: end.textContent, opacity: getComputedStyle(end).opacity, size: getComputedStyle(end).fontSize, cx: Math.round(rect.left + rect.width / 2), cy: Math.round(rect.top + rect.height / 2) };
    checks.shown = Boolean(end) && Number(info.end.opacity) > 0.95;
    checks.centered = Boolean(rect) && Math.abs(info.end.cx - 640) < 30 && Math.abs(info.end.cy - 360) < 30;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
