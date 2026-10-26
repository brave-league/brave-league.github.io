// 부상이 배틀에서 제대로 적용되는지 (2026-10-26): 같은 포켓몬을 부상 없음 / 팔·다리·허리 부상으로 세워 실제 능력치·최대 HP 를 잰다.
// 기대: 팔 = 공격 -2랭크(×0.5), 다리 = 스피드 -2랭크(×0.5), 허리 = 최대 HP ×0.8. 랭크 변화와도 합쳐진다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/injury-battle.png 1280 720 검증기록/probe/injury-battle.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { defaultBuild } = await import('/src/game/build.ts');
    const { injuryStages, injuryHpScale } = await import('/src/app/fatigue.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const make = (injuries) => {
      const entry = byKey.get('0006');
      const build = defaultBuild(entry);
      build.level = 50;
      const owned = { injuries };
      return { entry, build, shiny: false, gender: 'male', injuryStages: injuryStages(owned), injuryHpScale: injuryHpScale(owned) };
    };
    const foe = () => ({ ...make([]), entry: byKey.get('0113'), build: { ...defaultBuild(byKey.get('0113')), level: 50 } });
    const measure = async (injuries) => {
      await window.__pbl.startBattle(
        { members: [make(injuries)], control: 'ai', autoSend: true, mega: 'auto' },
        { members: [foe()], control: 'ai', autoSend: true, mega: 'auto' },
        () => {},
      );
      const game = window.__pbl.game;
      const me = game.fighters[0];
      const out = { atk: me.stat('atk'), spe: me.stat('spe'), def: me.stat('def'), spa: me.stat('spa'), maxHp: me.maxHp, hp: me.hp, stages: { ...me.injuryStages } };
      // 랭크 +1 이 붙었을 때도 합쳐지는지 (부상 -2 + 1 = -1 → ×2/3)
      me.stages.atk = 1;
      out.atkPlus1 = me.stat('atk');
      me.stages.atk = 0;
      game.over = true;
      return out;
    };
    const healthy = await measure([]);
    const hurt = await measure(['arm', 'leg', 'waist']);
    info.healthy = healthy;
    info.hurt = hurt;
    const ratio = (a, b) => Math.round((a / b) * 100) / 100;
    info.ratios = { atk: ratio(hurt.atk, healthy.atk), spe: ratio(hurt.spe, healthy.spe), def: ratio(hurt.def, healthy.def), maxHp: ratio(hurt.maxHp, healthy.maxHp), atkPlus1: ratio(hurt.atkPlus1, healthy.atk) };
    checks.armHalvesAttack = Math.abs(info.ratios.atk - 0.5) <= 0.02;
    checks.legHalvesSpeed = Math.abs(info.ratios.spe - 0.5) <= 0.02;
    checks.untouchedDefense = info.ratios.def === 1;
    checks.waistHp80 = Math.abs(info.ratios.maxHp - 0.8) <= 0.01 && hurt.hp === hurt.maxHp;
    checks.stacksWithBoost = Math.abs(info.ratios.atkPlus1 - 0.67) <= 0.02;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
