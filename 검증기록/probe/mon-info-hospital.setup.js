// 포켓몬 정보창 입원중 태그 (2026-10-25).
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/mon-info-hospital.png 1280 720 검증기록/probe/mon-info-hospital.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  for (let i = 0; i < 300 && !window.__pbl; i++) await wait(30);
  const { createStarterOwned } = await import('/src/app/career.ts');
  const { MonInfoPanel } = await import('/src/ui/monInfoPanel.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const entry = byKey.get('0001');
  const mon = createStarterOwned(entry);
  mon.hospitalTurns = 2;
  const panel = new MonInfoPanel(document.body);
  panel.open(entry, mon);
  await wait(150);
  const tag = panel.root.querySelector('.mi-hospital');
  const check = (value) => Boolean(value);
  const checks = {
    open: panel.isOpen,
    tag: check(tag),
    text: tag?.textContent === '입원중',
    titleHasTag: check(panel.root.querySelector('.mi-title .mi-hospital')),
    visible: tag ? getComputedStyle(tag).display !== 'none' : false,
  };
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
  };
})();
