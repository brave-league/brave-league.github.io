// 기술머신 사용 창: 기술 고르기·교체할 기술 칸에 마우스를 올리면 기술 설명 툴팁 (2026-10-26)
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/tm-tooltip.png 1280 720 검증기록/probe/tm-tooltip.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { ConsumablePanel } = await import('/src/ui/consumablePanel.ts');
    const c = createStarterCareer('하나', byKey.get('0004'));
    const mon = c.owned[0];
    mon.moves = ['scratch', 'growl', 'ember', 'smokescreen'];
    mon.pp = [35, 40, 25, 20];
    c.inventory = { movemc: 1 };
    const panel = new ConsumablePanel({ itemId: 'movemc', career: c, byKey, use: async () => c, onDone: () => {}, onClose: () => {} });
    document.body.append(panel.root);
    await wait(100);
    panel.root.querySelector(`[data-mon="${mon.id}"]`).click();
    const moveBtn = await until(() => panel.root.querySelector('.consumable-move'));
    info.moveCount = panel.root.querySelectorAll('.consumable-move').length;
    moveBtn.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(80);
    const tip = document.querySelector('.move-tip');
    info.tip = tip?.textContent;
    checks.tipOnTmMove = Boolean(tip) && !tip.hidden && tip.textContent.includes(window.__pbl ? (await import('/src/game/data.ts')).DATA.moves[moveBtn.dataset.move].ko : '');
    const body = document.body.getBoundingClientRect();
    const r = tip.getBoundingClientRect();
    checks.tipInside = r.left >= body.left && r.right <= body.right && r.top >= body.top && r.bottom <= body.bottom;
    checks.tipAbovePanel = Number(getComputedStyle(tip).zIndex) > Number(getComputedStyle(panel.root).zIndex);
    moveBtn.dispatchEvent(new MouseEvent('mouseleave'));
    await wait(50);
    checks.tipHides = tip.hidden;
    // 4칸이라 교체 단계로
    moveBtn.click();
    const current = await until(() => panel.root.querySelector('.consumable-current'));
    checks.tipClosedAfterClick = tip.hidden;
    current.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(80);
    checks.tipOnReplace = !tip.hidden && tip.textContent.includes('할퀴기');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
