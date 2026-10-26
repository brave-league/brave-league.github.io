// 레어코일·코코파스 + 천둥의돌 → 진화 표시 (2026-10-26 보고: 레어코일에 천둥의돌을 지녀도 진화 표시가 없었다)
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/magneton-thunderstone.png 1280 720 검증기록/probe/magneton-thunderstone.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { createStarterOwned } = await import('/src/app/career.ts');
    const ev = await import('/src/app/evolution.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const test = (key, item) => {
      const entry = byKey.get(key);
      const mon = { ...createStarterOwned(entry), item };
      const target = ev.evolutionTarget(entry, mon, byKey);
      return { name: entry.ko, item, target: target?.ko ?? null, notices: ev.activeNotices(entry, mon, byKey) };
    };
    info.magneton = test('0082', 'thunderstone');
    info.nosepass = test('0299', 'thunderstone');
    info.magnetonNoItem = test('0082', null);
    checks.magnetonToMagnezone = info.magneton.target === '자포코일' && info.magneton.notices.includes('evolve');
    checks.nosepassToProbopass = info.nosepass.target === '대코파스' && info.nosepass.notices.includes('evolve');
    checks.noItemNoEvolve = info.magnetonNoItem.target === null;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
