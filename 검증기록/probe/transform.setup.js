// 변신 기술·괴짜 특성 개편(2026-10-18) 검증.
// 자료/data/변신.json 기준: 모습·폼·타입·특성·능력치·기술·랭크·급소 상태·피격 횟수·몸무게·성별·이로치 복사,
// HP·레벨·도구·친밀도·상태이상 유지, 교체·기절 시 원래 메타몽으로 복귀.
// 실행:
//   npx electron scripts/shot-main.cjs 검증기록/probe/transform.png 1280 760 검증기록/probe/transform.setup.js 500
(async () => {
  for (let tries = 0; tries < 80 && !window.__pbl; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const pbl = window.__pbl;
  if (!pbl) return { boot: { pass: false, detail: 'window.__pbl 없음' } };

  const { STRUGGLE_ID } = await import('/src/game/data.ts');
  const move = (id) => pbl.data.moves[id];
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  const entryKo = (ko) => {
    const found = pbl.roster.find((item) => item.ko === ko);
    if (!found) throw new Error(`${ko} 없음`);
    return found;
  };
  const member = (ko, moves, extra = {}) => {
    const entry = entryKo(ko);
    const build = pbl.defaultBuild(entry);
    build.moves = moves.slice();
    for (const [key, value] of Object.entries(extra.build ?? {})) build[key] = value;
    return {
      entry,
      build,
      shiny: extra.shiny ?? false,
      gender: extra.gender ?? 'none',
    };
  };

  // ---- 1. 변신 기술 ----
  const userEntry = entryKo('픽시');
  const targetEntry = entryKo('캥카');
  const userMember = member('픽시', ['transform', 'tackle', 'moonblast', 'protect'], {
    build: { ability: 'limber', item: 'choicescarf', level: 50 },
    shiny: false,
    gender: 'male',
  });
  const targetMember = member('캥카', ['earthquake', 'crunch', 'protect', 'rest'], {
    build: { ability: 'scrappy', item: 'leftovers', level: 45 },
    shiny: true,
    gender: 'female',
  });
  await pbl.startBattle(
    { members: [userMember, member('피카츄', ['tackle'])], control: 'manual', autoSend: true, mega: 'select' },
    { members: [targetMember], control: 'manual', autoSend: true, mega: 'select' },
  );
  const game = pbl.game;
  const user = game.fighters[0];
  const target = game.fighters[1];
  const original = {
    name: user.name,
    entry: user.entry,
    types: [...user.types],
    ability: user.ability,
    stats: { ...user.stats },
    moves: user.moves.map((m) => m.id),
    pp: [...user.pp],
    maxHp: user.maxHp,
    hp: user.hp,
    level: user.level,
    item: user.item,
    gender: user.gender,
    shiny: user.shiny,
    weight: user.weightKg,
  };
  user.hp = Math.floor(user.maxHp * 0.7);
  const hpBefore = user.hp;
  // 복사되는 상태들
  target.stages.atk = 2;
  target.stages.def = -1;
  target.stages.accuracy = 1;
  target.critBoost = 2;
  target.critBoostTicks = 400;
  target.sureCritTicks = 400;
  target.timesHit = 4;
  target.weightScale = 0.5;
  target.abilitySuppressed = true;
  // 변신 직후 처리되는 상태들
  const transformMove = move('transform');
  user.disabledMove = move('tackle');
  user.disabledTicks = 400;
  user.tormentTicks = 400;
  user.lockedMove = transformMove; // 구애스카프로 변신에 잠긴 상태
  user.encoreMove = transformMove;
  user.encoreTicks = 400;
  user.x = 600;
  user.y = 500;
  target.x = 640;
  target.y = 500;
  const transformed = game.resolveStrike(user, transformMove, 0, true);
  const targetStagesBefore = { ...target.stages };
  const afterTransform = {
    transformed: user.transformed,
    name: user.name,
    types: [...user.types],
    ability: user.ability,
    stats: { ...user.stats },
    moves: user.moves.map((m) => m.id),
    pp: [...user.pp],
    stages: { ...user.stages },
    critBoost: user.critBoost,
    sureCritTicks: user.sureCritTicks,
    timesHit: user.timesHit,
    gender: user.gender,
    shiny: user.shiny,
    weight: user.weightKg,
    level: user.level,
    item: user.item,
    hp: user.hp,
    maxHp: user.maxHp,
    disabledMove: user.disabledMove?.id ?? null,
    disabledTicks: user.disabledTicks,
    tormentTicks: user.tormentTicks,
    lockedMove: user.lockedMove?.id ?? null,
    struggling: user.struggling,
    struggleId: user.moves[0]?.id ?? null,
  };
  record('transform.activates', user.transformed && afterTransform.transformed, {
    userTransformed: user.transformed,
    afterTransform: afterTransform.transformed,
  });
  record(
    'transform.form-types-ability',
    afterTransform.name === target.name &&
      user.entry.key === target.entry.key &&
      user.sprites === target.sprites &&
      user.ownSprites === target.ownSprites &&
      user.types.join() === target.types.join() &&
      user.baseTypes.join() === target.baseTypes.join() &&
      user.ability === target.ability &&
      user.abilitySuppressed === false,
    {
      name: afterTransform.name,
      entry: user.entry.key,
      targetEntry: target.entry.key,
      types: afterTransform.types,
      ability: afterTransform.ability,
      targetAbility: target.ability,
      suppressed: user.abilitySuppressed,
    },
  );
  // 앙코르가 가리키던 기술이 없어 발버둥으로 바뀐 경우, 복사해 둔 기술 목록은 스냅샷에서 본다.
  const copiedMoves = user.encoreStruggleSnapshot?.moves.map((m) => m.id) ?? user.moves.map((m) => m.id);
  const copiedPp = user.encoreStruggleSnapshot?.pp ?? user.pp;
  record(
    'transform.stats-moves',
    ['atk', 'def', 'spa', 'spd', 'spe'].every((stat) => afterTransform.stats[stat] === target.stats[stat]) &&
      afterTransform.hp === hpBefore &&
      afterTransform.maxHp === original.maxHp &&
      afterTransform.level === original.level &&
      afterTransform.item === original.item &&
      copiedMoves.join() === target.moves.map((m) => m.id).join() &&
      copiedPp.every((pp) => pp === 5),
    {
      stats: afterTransform.stats,
      targetStats: target.stats,
      hp: afterTransform.hp,
      maxHp: afterTransform.maxHp,
      level: afterTransform.level,
      item: afterTransform.item,
      moves: copiedMoves,
      targetMoves: target.moves.map((m) => m.id),
      pp: copiedPp,
      forcedStruggle: afterTransform.moves,
    },
  );
  record(
    'transform.boosts-crit-hits',
    ['atk', 'def', 'accuracy'].every((stat) => afterTransform.stages[stat] === target.stages[stat]) &&
      afterTransform.critBoost === target.critBoost &&
      afterTransform.sureCritTicks === target.sureCritTicks &&
      afterTransform.timesHit === target.timesHit,
    {
      stages: afterTransform.stages,
      targetStages: targetStagesBefore,
      crit: afterTransform.critBoost,
      sureCrit: afterTransform.sureCritTicks,
      timesHit: afterTransform.timesHit,
    },
  );
  record(
    'transform.gender-shiny-weight',
    afterTransform.gender === target.gender &&
      afterTransform.shiny === target.shiny &&
      Math.abs(afterTransform.weight - target.weightKg) < 0.001,
    {
      gender: afterTransform.gender,
      shiny: afterTransform.shiny,
      weight: afterTransform.weight,
      targetWeight: target.weightKg,
    },
  );
  record(
    'transform.disable-clear-torment-keep',
    afterTransform.disabledMove === null &&
      afterTransform.disabledTicks === 0 &&
      afterTransform.tormentTicks > 0 &&
      afterTransform.lockedMove === null,
    {
      disabled: afterTransform.disabledMove,
      disabledTicks: afterTransform.disabledTicks,
      torment: afterTransform.tormentTicks,
      locked: afterTransform.lockedMove,
    },
  );
  record(
    'transform.encore-struggle',
    afterTransform.struggling === true && afterTransform.struggleId === STRUGGLE_ID && user.usableNow(user.moves[0]),
    { struggling: afterTransform.struggling, move: afterTransform.struggleId },
  );

  // 앙코르가 끝나면 복사 기술 목록이 돌아온다.
  user.encoreTicks = 1;
  game.step();
  record(
    'encore.restores-moves',
    user.encoreTicks === 0 && user.moves.map((m) => m.id).join() === target.moves.map((m) => m.id).join(),
    { encoreTicks: user.encoreTicks, moves: user.moves.map((m) => m.id) },
  );

  // 교체해 나가면 원래 메타몽으로 돌아온다.
  user.leaveField(game.tick);
  record(
    'transform.restores-on-leave',
    !user.transformed &&
      user.name === original.name &&
      user.entry.key === original.entry.key &&
      user.types.join() === original.types.join() &&
      user.ability === original.ability &&
      user.moves.map((m) => m.id).join() === original.moves.join() &&
      user.pp.join() === original.pp.join() &&
      user.gender === original.gender &&
      user.shiny === original.shiny &&
      user.maxHp === original.maxHp,
    {
      name: user.name,
      types: user.types,
      ability: user.ability,
      moves: user.moves.map((m) => m.id),
      pp: user.pp,
      gender: user.gender,
      shiny: user.shiny,
    },
  );

  // ---- 2. 괴짜 특성 ----
  const imposterUser = member('픽시', ['tackle', 'moonblast', 'protect', 'rest'], {
    build: { ability: 'imposter', item: null, level: 50 },
    shiny: false,
    gender: 'male',
  });
  const imposterTarget = member('캥카', ['earthquake', 'crunch', 'protect', 'rest'], {
    build: { ability: 'scrappy', item: null, level: 45 },
    shiny: true,
    gender: 'female',
  });
  await pbl.startBattle(
    { members: [imposterUser], control: 'manual', autoSend: true, mega: 'select' },
    { members: [imposterTarget], control: 'manual', autoSend: true, mega: 'select' },
  );
  const g2 = pbl.game;
  const ditto = g2.fighters[0];
  const foe = g2.fighters[1];
  record(
    'imposter.auto-on-entry',
    ditto.transformed === true &&
      ditto.name === foe.name &&
      ditto.types.join() === foe.types.join() &&
      ditto.moves.map((m) => m.id).join() === foe.moves.map((m) => m.id).join(),
    {
      transformed: ditto.transformed,
      name: ditto.name,
      ability: ditto.ability,
      types: ditto.types,
      moves: ditto.moves.map((m) => m.id),
    },
  );

  // ---- 3. 변신 실패 조건 (수동 호출) ----
  const failGame = g2;
  const failUser = g2.fighters[0];
  // 이미 변신한 상태에서는 다시 변신하지 않는다.
  const already = failGame.imposter(failUser, foe);
  // 새로 시작한 판에서 조건별 실패를 본다.
  await pbl.startBattle(
    { members: [member('픽시', ['tackle'], { build: { ability: null } })], control: 'manual', autoSend: true, mega: 'select' },
    { members: [member('캥카', ['tackle'])], control: 'manual', autoSend: true, mega: 'select' },
  );
  const g3 = pbl.game;
  const u3 = g3.fighters[0];
  const f3 = g3.fighters[1];
  u3.ability = 'imposter';
  f3.subHp = 50;
  const subFail = g3.imposter(u3, f3);
  f3.subHp = 0;
  f3.invuln = 60;
  const invulnFail = g3.imposter(u3, f3);
  f3.invuln = 0;
  f3.ability = 'goodasgold';
  const goldFail = g3.imposter(u3, f3);
  f3.ability = 'scrappy';
  f3.startGuard({ kind: 'status' }, 60);
  const guardFail = g3.imposter(u3, f3);
  f3.endGuard();
  f3.transformSnapshot = {};
  const transformedFail = g3.imposter(u3, f3);
  f3.transformSnapshot = null;
  u3.disguise = f3;
  const illusionFail = g3.imposter(u3, f3);
  u3.disguise = null;
  u3.abilitySuppressed = true;
  const suppressedFail = g3.imposter(u3, f3);
  u3.abilitySuppressed = false;
  const success = g3.imposter(u3, f3);
  record(
    'transform.failure-conditions',
    already === false &&
      subFail === false &&
      invulnFail === false &&
      goldFail === false &&
      guardFail === false &&
      transformedFail === false &&
      illusionFail === false &&
      suppressedFail === false &&
      success === true,
    {
      already,
      subFail,
      invulnFail,
      goldFail,
      guardFail,
      transformedFail,
      illusionFail,
      suppressedFail,
      success,
    },
  );

  // 기절하면 원래 모습으로 돌아간다.
  const transformedName = u3.name;
  u3.faint();
  record(
    'transform.restores-on-faint',
    u3.name === '픽시' && u3.transformed === false,
    { transformedName, name: u3.name, transformed: u3.transformed },
  );

  return { checks };
})();
