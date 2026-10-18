// 새로 구현한 기술(HP 비례 피해·가변 위력·카운터·상태이상/랭크/HP 변화기)을 한 판에서 직접 확인한다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/simple-moves.png 1280 760 검증기록/probe/simple-moves.setup.js 800
(async () => {
  const pbl = window.__pbl;
  const { data, stats } = pbl;
  const moves = data.moves;
  const roster = pbl.roster;
  const entryKo = (ko) => {
    const entry = roster.find((item) => item.ko === ko);
    if (!entry) throw new Error(`${ko} 를 목록에서 찾지 못했습니다`);
    return entry;
  };
  const team = (names, moveIds) => ({
    members: names.map((ko) => {
      const entry = entryKo(ko);
      const build = pbl.defaultBuild(entry);
      build.moves = moveIds.slice();
      return { entry, build, shiny: false, gender: 'none' };
    }),
    control: 'ai',
    autoSend: true,
    mega: 'ai',
  });

  await pbl.startBattle(
    team(['히드런', '피카츄', '이상해꽃'], ['superfang', 'endeavor', 'finalgambit', 'psywave']),
    team(['픽시', '히드런', '이상해꽃'], ['counter', 'refresh', 'psychup', 'painsplit']),
  );
  const game = pbl.game;
  const user = game.fighters[0];
  const target = game.fighters[1];
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  const reset = (who) => {
    who.hp = who.maxHp;
    who.ailment = null;
    who.ailmentTicks = 0;
    who.confusionTicks = 0;
    who.subHp = 0;
    who.guardTicks = 0;
    who.guard = null;
    who.lastTaken = null;
    who.counterTicks = 0;
    for (const stat of Object.keys(who.stages)) who.resetStage(stat);
  };
  const power = (a, b, id) => pbl.hitInfo(a, b, moves[id]).power;
  const hit = (a, b, id) => game.applyDamagingHit(a, b, moves[id], b.x, b.y);

  // ---- 해석 ----
  const parsed = (id) => moves[id];
  record(
    'parse.damageKind',
    parsed('superfang').damageKind === 'halfTargetHp' &&
      parsed('endeavor').damageKind === 'endeavor' &&
      parsed('finalgambit').damageKind === 'userHp' &&
      parsed('psywave').damageKind === 'psywave',
    {
      superfang: parsed('superfang').damageKind,
      endeavor: parsed('endeavor').damageKind,
      finalgambit: parsed('finalgambit').damageKind,
      psywave: parsed('psywave').damageKind,
    },
  );
  record(
    'parse.counter',
    parsed('counter').counter?.kind === 'physical' &&
      parsed('counter').counter?.multiplier === 2 &&
      parsed('mirrorcoat').counter?.kind === 'special' &&
      parsed('metalburst').counter?.multiplier === 1.5 &&
      parsed('comeuppance').counter?.multiplier === 1.5,
    {
      counter: parsed('counter').counter,
      mirrorcoat: parsed('mirrorcoat').counter,
      metalburst: parsed('metalburst').counter,
      comeuppance: parsed('comeuppance').counter,
    },
  );
  record(
    'parse.statusMoves',
    parsed('refresh').cureStatus?.length === 3 &&
      parsed('takeheart').cureStatus === 'all' &&
      parsed('takeheart').stages.length === 2 &&
      parsed('psychup').copyStages &&
      parsed('topsyturvy').invertStages &&
      parsed('painsplit').painSplit &&
      parsed('clearsmog').clearStages,
    {
      refresh: parsed('refresh').cureStatus,
      takeheart: { cure: parsed('takeheart').cureStatus, stages: parsed('takeheart').stages },
      psychup: parsed('psychup').copyStages,
      topsyturvy: parsed('topsyturvy').invertStages,
      painsplit: parsed('painsplit').painSplit,
      clearsmog: parsed('clearsmog').clearStages,
    },
  );

  // ---- 설명 문구 ----
  const { moveDescription } = await import('/src/game/moveText.ts');
  const text = (id) => moveDescription(moves[id]);
  record(
    'text.newMoves',
    text('superfang').includes('절반') &&
      text('counter').includes('2배') &&
      text('refresh').includes('화상') &&
      text('painsplit').includes('평균') &&
      text('clearsmog').includes('되돌린다') &&
      text('reversal').includes('적을수록'),
    {
      superfang: text('superfang'),
      counter: text('counter'),
      refresh: text('refresh'),
      reversal: text('reversal'),
    },
  );
  let textError = null;
  const emptyDescriptions = [];
  try {
    for (const [id, move] of Object.entries(moves)) {
      if (!moveDescription(move)) emptyDescriptions.push(id);
    }
  } catch (error) {
    textError = `${error?.name ?? 'Error'}: ${error?.message ?? error}`;
  }
  record('text.allMoves', textError === null && emptyDescriptions.length === 0, {
    error: textError,
    empty: emptyDescriptions.slice(0, 5),
    count: Object.keys(moves).length,
  });

  // ---- 가변 위력 ----
  reset(user);
  reset(target);
  const reversalFull = power(user, target, 'reversal');
  user.hp = 1;
  const reversalLow = power(user, target, 'reversal');
  record('power.lowHp', reversalFull === 20 && reversalLow === 200, {
    full: reversalFull,
    low: reversalLow,
    flail: power(user, target, 'flail'),
  });

  reset(user);
  reset(target);
  user.stages.spe = 6;
  target.stages.spe = -6;
  const electroFast = power(user, target, 'electroball');
  reset(user);
  reset(target);
  user.stages.spe = -6;
  target.stages.spe = 6;
  const electroSlow = power(user, target, 'electroball');
  record('power.speedRatio', electroFast === 150 && electroSlow === 40, {
    fast: electroFast,
    slow: electroSlow,
  });

  reset(user);
  reset(target);
  user.stages.spe = -6;
  target.stages.spe = 6;
  const gyroSlow = power(user, target, 'gyroball');
  reset(user);
  reset(target);
  user.stages.spe = 6;
  target.stages.spe = -6;
  const gyroFast = power(user, target, 'gyroball');
  record('power.slowRatio', gyroSlow === 150 && gyroFast <= 10, {
    slow: gyroSlow,
    fast: gyroFast,
  });

  reset(user);
  reset(target);
  const crushFull = power(user, target, 'crushgrip');
  target.hp = Math.max(1, Math.floor(target.maxHp * 0.1));
  const crushLow = power(user, target, 'crushgrip');
  record('power.targetHp', crushFull === 120 && crushLow <= 12 && power(user, target, 'hardpress') <= 10, {
    full: crushFull,
    low: crushLow,
    hardpress: power(user, target, 'hardpress'),
  });

  // ---- HP 로 정해지는 피해 ----
  reset(user);
  reset(target);
  const halfBefore = target.hp;
  hit(user, target, 'superfang');
  record('damage.superfang', halfBefore - target.hp === Math.floor(halfBefore / 2), {
    before: halfBefore,
    after: target.hp,
  });

  reset(user);
  reset(target);
  user.hp = 40;
  target.hp = target.maxHp;
  hit(user, target, 'endeavor');
  record('damage.endeavor', target.hp === user.hp, { user: user.hp, target: target.hp });

  reset(user);
  reset(target);
  const psyBefore = target.hp;
  hit(user, target, 'psywave');
  const psyDealt = psyBefore - target.hp;
  const psyMin = Math.max(1, Math.round(user.level * 0.5 * stats.damageScale));
  const psyMax = Math.max(1, Math.round(user.level * 1.5 * stats.damageScale));
  record('damage.psywave', psyDealt >= psyMin && psyDealt <= psyMax, {
    dealt: psyDealt,
    range: [psyMin, psyMax],
  });

  // ---- 카운터 계열 ----
  reset(user);
  reset(target);
  user.lastTaken = { damage: 50, physical: true };
  user.counterTicks = stats.counterTicks;
  const counterBefore = target.hp;
  hit(user, target, 'counter');
  const consumed = user.counterTicks === 0 && user.lastTaken === null;
  const secondBefore = target.hp;
  hit(user, target, 'counter');
  record('counter.physical', counterBefore - target.hp === 100 && consumed && target.hp === secondBefore, {
    before: counterBefore,
    after: target.hp,
    consumed,
    secondUntouched: target.hp === secondBefore,
  });

  reset(user);
  reset(target);
  user.lastTaken = { damage: 50, physical: false };
  user.counterTicks = stats.counterTicks;
  const counterWrongBefore = target.hp;
  hit(user, target, 'counter');
  const wrongUntouched = target.hp === counterWrongBefore;
  const mirrorBefore = target.hp;
  hit(user, target, 'mirrorcoat');
  record('counter.category', wrongUntouched && mirrorBefore - target.hp === 100, {
    wrongKindUntouched: wrongUntouched,
    mirror: mirrorBefore - target.hp,
  });

  reset(user);
  reset(target);
  user.lastTaken = { damage: 50, physical: true };
  user.counterTicks = 0;
  const staleBefore = target.hp;
  hit(user, target, 'counter');
  record('counter.stale', target.hp === staleBefore, { hp: target.hp });

  reset(user);
  reset(target);
  user.lastTaken = { damage: 50, physical: true };
  user.counterTicks = stats.counterTicks;
  const metalBefore = target.hp;
  hit(user, target, 'metalburst');
  record('counter.metalburst', metalBefore - target.hp === 75, {
    dealt: metalBefore - target.hp,
  });

  // ---- 상태이상·랭크·HP ----
  reset(user);
  user.ailment = 'brn';
  game.applyEffects(user, target, moves.refresh, true);
  const burnCured = user.ailment === null;
  user.ailment = 'tox';
  game.applyEffects(user, target, moves.refresh, true);
  record('status.refresh', burnCured && user.ailment === null, {
    burnCured,
    toxCured: user.ailment === null,
  });

  reset(user);
  user.ailment = 'par';
  game.applyEffects(user, target, moves.takeheart, true);
  record('status.takeheart', user.ailment === null && user.stages.spa === 1 && user.stages.spd === 1, {
    ailment: user.ailment,
    spa: user.stages.spa,
    spd: user.stages.spd,
  });

  reset(user);
  reset(target);
  target.stages.atk = 2;
  target.stages.spa = -1;
  game.applyEffects(user, target, moves.psychup, true);
  record('rank.psychup', user.stages.atk === 2 && user.stages.spa === -1, { ...user.stages });

  reset(user);
  reset(target);
  target.subHp = 10;
  target.stages.atk = 2;
  game.applyEffects(user, target, moves.psychup, true);
  record('rank.substitute', target.stages.atk === 2 && user.stages.atk === 0, {
    target: target.stages.atk,
    user: user.stages.atk,
  });

  reset(target);
  target.stages.atk = 2;
  target.stages.def = -1;
  game.applyEffects(user, target, moves.topsyturvy, true);
  record('rank.topsyturvy', target.stages.atk === -2 && target.stages.def === 1, { ...target.stages });

  reset(user);
  reset(target);
  user.hp = 40;
  target.hp = 120;
  game.applyEffects(user, target, moves.painsplit, true);
  const half = Math.floor((40 + 120) / 2);
  record(
    'hp.painsplit',
    user.hp === Math.min(user.maxHp, half) && target.hp === Math.min(target.maxHp, half),
    { user: [user.hp, user.maxHp], target: [target.hp, target.maxHp], half },
  );

  reset(user);
  reset(target);
  target.stages.atk = 2;
  target.stages.spd = -1;
  const smogBefore = target.hp;
  hit(user, target, 'clearsmog');
  record(
    'stages.clearsmog',
    target.hp < smogBefore && target.stages.atk === 0 && target.stages.spd === 0,
    { damage: smogBefore - target.hp, atk: target.stages.atk, spd: target.stages.spd },
  );

  // ---- 목숨걸기 (자신이 쓰러지는 기술이라 마지막에 확인한다) ----
  const fgUser = game.fighters[0];
  const fgTarget = game.fighters[1];
  reset(fgUser);
  reset(fgTarget);
  fgUser.hp = 120;
  fgUser.x = fgTarget.x - 100;
  fgUser.y = fgTarget.y;
  const fgBefore = fgTarget.hp;
  game.resolveStrike(fgUser, moves.finalgambit, 0, true);
  record('damage.finalgambit', !fgUser.alive && fgBefore - fgTarget.hp === 120, {
    userAlive: fgUser.alive,
    dealt: fgBefore - fgTarget.hp,
  });

  // ---- 한 판을 실제로 돌려 예외가 없는지 ----
  let simError = null;
  game.reset();
  try {
    for (let i = 0; i < 1500; i++) game.step();
  } catch (error) {
    simError = `${error?.name ?? 'Error'}: ${error?.message ?? error}\n${error?.stack ?? ''}`;
  }
  record('battle.1500ticks', simError === null, { tick: game.tick, error: simError });

  return JSON.stringify({ checks }, null, 2);
})();
