// 2026-10-26 원인: .tutorial-fade CSS 가 스토리 모듈과 함께 늦게 불려 막이 투명했다 → main.ts 정적 import + 인라인 모양.
// 스타터 '다음으로' → 시험(배틀 튜토리얼) 사이에 개발 배틀 시뮬레이터 화면이 비치는지 프레임마다 검사 (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/starter-flash.png 1280 720 검증기록/probe/starter-flash.setup.js 800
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
  const info = { leaks: [], timeline: [] };
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  await until(() => window.__pbl);
  await new LocalCareerStore(guestDbName()).delete(0).catch(() => {});
  document.querySelector('[data-action="guest"]')?.click();
  await until(() => document.querySelector('.character-select'));
  document.querySelector('.character-choice.is-male')?.click();
  await wait(150);
  document.querySelector('.character-answer.is-yes')?.click();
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
  await wait(500);
  // 화면 가운데·네 귀퉁이에서 맨 위에 보이는 것이 '덮개(불투명)'인지 본다
  const points = [[640, 360], [60, 60], [1220, 60], [60, 660], [1220, 660]];
  const opaqueCover = (node) => {
    for (let cur = node; cur && cur !== document.documentElement; cur = cur.parentElement) {
      const style = getComputedStyle(cur);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  const describe = (node) => {
    const parts = [];
    for (let cur = node; cur && cur !== document.body && parts.length < 4; cur = cur.parentElement) {
      parts.push(cur.tagName.toLowerCase() + (cur.id ? `#${cur.id}` : '') + (cur.className && typeof cur.className === 'string' ? `.${cur.className.trim().split(/\s+/).join('.')}` : ''));
    }
    return parts.join(' < ');
  };
  const veilOpacity = () => Math.max(0, ...[...document.querySelectorAll('.tutorial-fade, .story-veil, .screen-veil, .loading-veil, [class*="veil"]')].map((node) => {
    const style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return 0;
    const rect = node.getBoundingClientRect();
    if (rect.width < 1000 || rect.height < 600) return 0;
    return Number(style.opacity);
  }));
  let sampling = true;
  let frames = 0;
  const sample = () => {
    if (!sampling) return;
    frames++;
    const veil = veilOpacity();
    const center = describe(document.elementFromPoint(640, 360)) + ` | v${veil.toFixed(2)}`;
    if (info.timeline.length === 0 || info.timeline[info.timeline.length - 1].c !== center) info.timeline.push({ t: Math.round(performance.now() - t0), c: center });
    if (veil < 0.98) {
      const tops = points.map(([x, y]) => describe(document.elementFromPoint(x, y)));
      const bad = tops.filter((t) => /#stage|#game|#field|dev-panel|#hud|#app\b|^body|^html|canvas/.test(t) && !/story|tutorial|starter|login|character|friendly/.test(t));
      if (bad.length) info.leaks.push({ t: Math.round(performance.now() - t0), veil, tops });
    }
    requestAnimationFrame(sample);
  };
  const t0 = performance.now();
  requestAnimationFrame(sample);
  const timer = setInterval(() => sample.call(null), 8);
  document.querySelector('.starter-go')?.click();
  // 첫 대사가 뜨고 대사를 넘겨 배틀 고르기 화면이 뜰 때까지
  for (let i = 0; i < 120 && !document.querySelector('.friendly-start'); i++) {
    const overlay = document.querySelector('.story-dialog-overlay:not([hidden])');
    if (overlay) { overlay.click(); await wait(60); overlay.click(); }
    await wait(200);
  }
  // 출전 3마리 고르고 [출전] → 배틀 시작까지도 본다
  await wait(600);
  for (const card of [...document.querySelectorAll('.friendly-card')].slice(0, 3)) { card.click(); await wait(80); }
  document.querySelector('.friendly-start')?.click();
  await until(() => window.__pbl?.game?.fighters && document.querySelector('#stage:not([hidden])'), 15000);
  await wait(2500);
  sampling = false;
  clearInterval(timer);
  info.frames = frames;
  info.leakCount = info.leaks.length;
  info.leaks = info.leaks.slice(0, 12);
  info.timeline = info.timeline.slice(0, 80);
  // 고르기 화면(friendly)이 뜨기 전까지 개발 시뮬레이터(선택 화면 .select-* · #stage)가 맨 위에 보인 적이 없어야 한다
  const pickAt = info.timeline.findIndex((entry) => /friendly/.test(entry.c));
  checks.reachedPick = pickAt >= 0;
  const before = info.timeline.slice(0, pickAt < 0 ? undefined : pickAt);
  info.devShown = before.filter((entry) => /select-|#stage|#game/.test(entry.c) && Number(entry.c.split('| v')[1]) < 0.98);
  checks.noDevSimulatorBeforePick = info.devShown.length === 0;
  checks.battleStartedAfterPick = info.timeline.slice(pickAt).some((entry) => /#stage/.test(entry.c));
  delete info.leaks;
  return { checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
})();
