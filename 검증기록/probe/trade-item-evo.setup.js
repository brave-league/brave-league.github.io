// 통신교환 도구 진화를 '지니면 진화'로 (2026-10-26). 예리한손톱·예리한이빨은 밤(히스이 포푸니는 낮·황혼)에만.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/trade-item-evo.png 1280 720 검증기록/probe/trade-item-evo.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { rows: [] };
  try {
    await until(() => window.__pbl?.roster);
    const { createStarterOwned } = await import('/src/app/career.ts');
    const ev = await import('/src/app/evolution.ts');
    const { isEvolutionItem } = await import('/src/app/itemPrices.ts');
    const roster = window.__pbl.roster;
    const byKey = new Map(roster.map((e) => [e.key, e]));
    const byData = (id) => roster.find((e) => e.dataId === id);
    const test = (fromId, item, toId, period = '낮') => {
      ev.setEvolutionPeriod(period);
      const entry = byData(fromId);
      if (!entry) return { fromId, missing: true };
      const mon = { ...createStarterOwned(entry), item };
      const target = ev.evolutionTarget(entry, mon, byKey);
      const ok = target?.dataId === toId;
      info.rows.push(`${entry.ko} + ${item} (${period}) → ${target?.ko ?? '없음'}${ok ? '' : ' ✗'}`);
      return ok;
    };
    const cases = [
      ['onix', 'metalcoat', 'steelix'], ['scyther', 'metalcoat', 'scizor'], ['seadra', 'dragonscale', 'kingdra'],
      ['porygon', 'upgrade', 'porygon2'], ['porygon2', 'dubiousdisc', 'porygonz'], ['rhydon', 'protector', 'rhyperior'],
      ['electabuzz', 'electirizer', 'electivire'], ['magmar', 'magmarizer', 'magmortar'], ['dusclops', 'reapercloth', 'dusknoir'],
      ['poliwhirl', 'kingsrock', 'politoed'], ['slowpoke', 'kingsrock', 'slowking'],
      ['slowpokegalar', 'galaricacuff', 'slowbrogalar'], ['slowpokegalar', 'galaricawreath', 'slowkinggalar'],
      ['magneton', 'thunderstone', 'magnezone'],
    ];
    const missing = [];
    let all = true;
    for (const [from, item, to] of cases) {
      const r = test(from, item, to);
      if (r && r.missing) missing.push(from);
      else if (!r) all = false;
    }
    info.missing = missing;
    checks.heldItemEvolutions = all;
    // 시간대 조건
    checks.sneaselNightOnly = test('sneasel', 'razorclaw', 'weavile', '밤') && !test('sneasel', 'razorclaw', 'weavile', '낮');
    checks.gligarNightOnly = test('gligar', 'razorfang', 'gliscor', '밤') && !test('gligar', 'razorfang', 'gliscor', '황혼');
    const hisui = byData('sneaselhisui');
    if (hisui) checks.hisuiSneaselDay = test('sneaselhisui', 'razorclaw', 'sneasler', '낮') && !test('sneaselhisui', 'razorclaw', 'sneasler', '밤');
    // 기존 진화가 깨지지 않음
    checks.oldStillWorks = test('pikachu', 'thunderstone', 'raichu') && test('kadabra', 'linkingcord', 'alakazam');
    checks.shopTab = ['dragonscale', 'upgrade', 'protector', 'reapercloth'].every(isEvolutionItem) && !isEvolutionItem('kingsrock');
    ev.setEvolutionPeriod('낮');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
