// 레벨업 기술 배우기 창: 기술 칸이 가득 차 잊을 기술을 고를 때 마우스를 올리면 기술 설명 툴팁 (2026-10-26)
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/learn-tooltip.png 1280 720 검증기록/probe/learn-tooltip.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { createStarterOwned } = await import('/src/app/career.ts');
    const { MoveLearnPanel } = await import('/src/ui/moveLearnPanel.ts');
    const entry = byKey.get('0004');
    const mon = createStarterOwned(entry);
    mon.moves = ['scratch', 'growl', 'ember', 'smokescreen'];
    mon.pp = [35, 40, 25, 20];
    mon.pendingMoves = ['dragonbreath'];
    const panel = new MoveLearnPanel({ mon, entry, onLearn: async () => mon, onDiscard: async () => mon, onClose: () => {} });
    panel.show();
    const pick = await until(() => document.querySelector('.sky-move-pick[data-move="ember"]'));
    checks.replaceListShown = Boolean(pick);
    pick.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(80);
    const tip = document.querySelector('.move-tip');
    info.tip = tip?.textContent;
    checks.tipShown = Boolean(tip) && !tip.hidden && tip.textContent.includes('불꽃세례');
    const body = document.body.getBoundingClientRect();
    const r = tip.getBoundingClientRect();
    checks.tipInside = r.left >= body.left && r.right <= body.right && r.top >= body.top && r.bottom <= body.bottom;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    checks.tipOnTop = Boolean(top?.closest('.move-tip')) || getComputedStyle(tip).pointerEvents === 'none';
    checks.tipAboveScene = Number(getComputedStyle(tip).zIndex) > Number(getComputedStyle(document.querySelector('.sky-scene-backdrop')).zIndex || 0);
    pick.dispatchEvent(new MouseEvent('mouseleave'));
    await wait(50);
    checks.tipHides = tip.hidden;
    // 사진용
    pick.dispatchEvent(new MouseEvent('mouseenter'));
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
