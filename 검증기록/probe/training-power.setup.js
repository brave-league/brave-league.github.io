// 파워 시리즈를 지닌 채 훈련 → 해당 능력치 노력치 +8 자동 (나눠 넣는 점수와 별도, 한도 252/510, 실패해도) (2026-10-27)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/training-power.png 1280 720 검증기록/probe/training-power.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const t = await import('/src/app/training.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const entry = byKey.get('0004');
    const c = createStarterCareer('하나', entry);
    const zero = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const mon = c.owned[0];
    const run = (item, evs, plan) => {
      const career = { ...c, owned: [{ ...mon, item, evs: { ...evs } }] };
      return t.applyTraining(career, mon.id, { ...zero, ...plan }, entry).evsAfter;
    };
    // 실패(5점)를 스피드에 → 파워웨이트면 HP +8 따로
    let a = run('powerweight', zero, { spe: 5 });
    info.weight = a;
    checks.weightHp = a.hp === 8 && a.spe === 5;
    a = run('poweranklet', zero, { spe: 10 });
    checks.ankletSameStat = a.spe === 18;
    a = run('powerbracer', zero, {});
    checks.noPlanStillApplies = a.atk === 8;
    a = run('powerlens', { ...zero, spa: 248 }, {});
    checks.statCap = a.spa === 252;
    a = run('powerbelt', { ...zero, hp: 252, atk: 252, spe: 3 }, {});
    checks.totalCap = a.def === 3 && a.hp + a.atk + a.def + a.spe === 510;
    a = run('leftovers', zero, { hp: 10 });
    checks.otherItemNone = a.hp === 10 && Object.values(a).reduce((x, y) => x + y) === 10;
    // 나눠 넣기 한도는 보너스를 뺀 자리에서: 248 + 8(보너스, 4만 들어감) → 공격에 더 못 넣음
    const m2 = { ...mon, item: 'powerbracer', evs: { ...zero, atk: 248 } };
    const withP = t.evsWithPower(m2);
    checks.roomAfterBonus = withP.atk === 252 && t.roomFor(withP, t.emptyPlan(), 'atk') === 0;
    checks.bonusInfo = JSON.stringify(t.powerBonus(m2)) === JSON.stringify({ item: 'powerbracer', stat: 'atk', points: 4 });
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
