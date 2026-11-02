// 2026-11-02 버그 제보: 제르네아스 AI 가 지오컨트롤을 쓰지 않는다 (파워풀허브 유무 상관없이).
// 지오컨트롤의 랭크 변화가 데이터에 잡히는지, AI 가 실제 배틀에서 쓰는지 본다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/geomancy-ai.png 1280 720 검증기록/probe/geomancy-ai.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const pbl = window.__pbl;
    const M = pbl.data.moves;
    const geo = M.geomancy;
    info.stages = geo.stages;
    info.usable = geo.usable;
    checks.stagesParsed =
      geo.usable && ['spa', 'spd', 'spe'].every((stat) => geo.stages.some((s) => s.target === 'self' && s.stat === stat && s.amount === 2));
    const xerneas = pbl.roster.find((e) => e.dataId === 'xerneas');
    const foeEntry = pbl.roster.find((e) => e.dataId === 'snorlax');
    const make = (entry, moveIds, item) => {
      const build = pbl.defaultBuild(entry);
      build.moves = moveIds;
      build.item = item;
      return { entry, build, shiny: false, gender: 'male' };
    };
    // 파워풀허브를 지닌 판과 지니지 않은 판에서, 지오컨트롤을 쓰는지 본다.
    for (const item of ['powerherb', null]) {
      const left = { members: [make(xerneas, ['geomancy', 'moonblast', 'focusblast', 'psyshock'], item)], control: 'ai', autoSend: true, mega: 'off', noSwitch: true };
      const right = { members: [make(foeEntry, ['tackle', 'rest', 'curse', 'bodyslam'], null)], control: 'ai', autoSend: true, mega: 'off', noSwitch: true };
      await pbl.startBattle(left, right, () => {});
      const game = await until(() => (pbl.game?.teams[0][0] && pbl.game.phase === 'fight' ? pbl.game : null), 20000);
      const user = game.fighters[0];
      const key = item ?? 'none';
      // 시전 대기: 허브가 있으면 보통 큰 변화기만큼, 없으면 그 배 (2026-11-02 허브 수정)
      const cast = user.chargeTicks(geo);
      const used = await until(() => (user.stages.spa >= 2 || user.currentMove?.id === 'geomancy' ? true : null), 40000);
      // 허브는 지오컨트롤을 시작할 때 소모된다
      const herbGone = await until(() => (user.item === null ? true : null), 3000);
      info[key] = { used: Boolean(used), cast, spa: user.stages.spa, spe: user.stages.spe, item: user.item };
      checks[`used_${key}`] = Boolean(used);
      if (item) checks.herbConsumed = Boolean(herbGone);
      info.casts = { ...(info.casts ?? {}), [key]: cast };
    }
    checks.herbHalvesCast = info.casts.powerherb > 0 && Math.abs(info.casts.none - info.casts.powerherb * 2) <= 1;
    const { moveDescription } = await import('/src/game/moveText.ts');
    info.desc = moveDescription(geo);
    checks.descHerb = /파워풀허브/.test(info.desc);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
