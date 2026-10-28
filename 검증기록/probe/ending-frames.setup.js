// 엔딩 크레딧 액자 모양 후보 3개 (2026-10-28, 사용자가 고른다): 금색 틀 · 나무 틀 · 폴라로이드.
// 같은 장면(마을 · 오로라 대사)을 storyCredits.ts sceneFrame 으로 그려 검은 화면에 나란히 (실제 크기의 0.48배).
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/ending-frames.png 1280 720 검증기록/probe/ending-frames.setup.js 1500
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const checks = {};
  const info = {};
  try {
    const { sceneFrame } = await import('/src/ui/story/storyCredits.ts');
    const board = document.createElement('div');
    board.style.cssText = 'position:fixed;inset:0;z-index:5000;background:#000;display:flex;align-items:center;justify-content:space-evenly;';
    const scene = {
      bg: '/assets/map/%EB%A7%88%EC%9D%84.png',
      portrait: '/assets/ui/story/characters/%EC%98%A4%EB%A1%9C%EB%9D%BC/%EA%B8%B0%EB%B3%B8.webp',
      name: '오로라',
      color: '',
      lines: ['하나, 축하해! 리그 트레이너가 됐다며!'],
    };
    const labels = { gold: '① 금색 틀', wood: '② 나무 틀', polaroid: '③ 폴라로이드' };
    for (const style of ['gold', 'wood', 'polaroid']) {
      const cell = document.createElement('div');
      cell.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:26px;';
      const holder = document.createElement('div');
      holder.style.cssText = 'width:410px;height:270px;display:flex;align-items:center;justify-content:center;';
      const frame = sceneFrame(scene, style, 0, 0.6);
      frame.style.transform = 'scale(0.48)';
      holder.append(frame);
      const label = document.createElement('p');
      label.textContent = labels[style];
      label.style.cssText = 'margin:0;color:#f4ead6;font:24px var(--font-ui);';
      cell.append(holder, label);
      board.append(cell);
    }
    document.body.append(board);
    await wait(1200);
    const frames = [...board.querySelectorAll('.story-credits-frame')];
    checks.three = frames.length === 3;
    checks.dialog = frames.every((f) => f.querySelector('.tutorial-dialog-window .tutorial-dialog-line')?.textContent.includes('축하해'));
    checks.portrait = frames.every((f) => f.querySelector('.tutorial-dialog-image')?.complete);
    checks.sepia = frames.every((f) => /sepia/.test(getComputedStyle(f.querySelector('.story-credits-shot')).filter));
    info.sizes = frames.map((f) => { const r = f.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
