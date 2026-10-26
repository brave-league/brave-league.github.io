// 구르기 (2026-10-26 보고: 되풀이 간격이 너무 짧아 너무 강하다)
// → 되풀이가 1초(60틱)가 아니라 구애스카프 보유자가 같은 기술을 다시 쓰는 간격, 타격마다 PP 1.
// 배틀을 틱 단위로 직접 돌려 꼬마돌(구르기만)의 PP 가 줄어드는 틱을 잰다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/rollout-pace.png 1280 720 검증기록/probe/rollout-pace.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { defaultBuild } = await import('/src/game/build.ts');
    const { DATA, moveCooldown } = await import('/src/game/data.ts');
    const { STATS } = await import('/src/game/stats.ts');
    const { moveDescription } = await import('/src/game/moveText.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const pick = (key, moves) => {
      const build = defaultBuild(byKey.get(key));
      build.moves = moves;
      build.level = 50;
      return { entry: byKey.get(key), build, shiny: false, gender: 'male' };
    };
    await window.__pbl.startBattle(
      { members: [pick('0074', ['rollout'])], control: 'ai', autoSend: true, mega: 'auto' },
      { members: [pick('0208', ['growl'])], control: 'ai', autoSend: true, mega: 'auto' },
      () => {},
    );
    const game = window.__pbl.game;
    const me = game.fighters[0];
    info.rolloutCooldown = moveCooldown(DATA.moves.rollout);
    info.scarfGap = { common: STATS.cooldown, half: Math.round(moveCooldown(DATA.moves.rollout) * STATS.lockCooldownScale) };
    const startPp = me.pp[0];
    const hits = [];
    let last = me.pp[0];
    for (let t = 0; t < 3000 && !game.over; t++) {
      game.step();
      if (me.pp[0] !== last) {
        hits.push({ tick: game.tick, pp: me.pp[0], outrage: me.outrageActive });
        last = me.pp[0];
      }
      if (hits.length >= 7) break;
    }
    const gaps = hits.slice(1).map((h, i) => h.tick - hits[i].tick);
    info.startPp = startPp;
    info.hits = hits;
    info.gaps = gaps;
    // 첫 5타는 한 시퀀스: 타격마다 PP 1
    checks.ppPerHit = hits.length >= 5 && hits.slice(0, 5).every((h, i) => h.pp === startPp - (i + 1));
    // 시퀀스 안의 간격이 예전(60틱)보다 길고, 구애스카프 간격(공통 쿨타임 72틱×0.8 이상 + 동작) 이상
    const inSeq = gaps.slice(0, 4);
    checks.slowerThanBefore = inSeq.length === 4 && inSeq.every((g) => g > 60);
    checks.atLeastScarfGap = inSeq.every((g) => g >= Math.min(info.scarfGap.half, Math.round(STATS.cooldown * 0.8)));
    info.desc = moveDescription(DATA.moves.rollout);
    checks.descMentionsPace = /구애스카프/.test(info.desc) && /PP/.test(info.desc);

    // PP 가 2 남았을 때 시작하면 2타 뒤 멈춘다 (새 배틀)
    game.over = true;
    await window.__pbl.startBattle(
      { members: [pick('0074', ['rollout'])], control: 'ai', autoSend: true, mega: 'auto' },
      { members: [pick('0208', ['growl'])], control: 'ai', autoSend: true, mega: 'auto' },
      () => {},
    );
    const game2 = window.__pbl.game;
    const me2 = game2.fighters[0];
    me2.pp[0] = 2;
    const before2 = game2.tick;
    let lastPp = 2;
    const later = [];
    for (let t = 0; t < 1500 && !game2.over; t++) {
      game2.step();
      if (me2.pp[0] !== lastPp) { later.push({ tick: game2.tick - before2, pp: me2.pp[0], outrage: me2.outrageActive }); lastPp = me2.pp[0]; }
      if (later.length >= 2 && me2.state !== 'attack') break;
    }
    info.lowPp = { later, outrageActive: me2.outrageActive, outrageLeft: me2.outrageLeft, moves: me2.moves.map((m) => m.id) };
    // 2타로 PP 가 0 이 되면 남은 되풀이 없이 끝난다 (그 뒤는 발버둥)
    checks.stopsAtZeroPp = later[0]?.pp === 1 && later[1]?.pp === 0 && !me2.outrageActive && me2.outrageLeft === 0 && me2.moves[0].id === 'struggle';
    game2.over = true;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
