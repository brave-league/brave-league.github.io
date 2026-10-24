// 새로 구현한 변화기(잠자기·잠꼬대·대타출동·도발·앙코르·순풍·트릭룸·빛의장막·리플렉터·신비의부적·흑안개)와
// 몸무게(무게 기술·헤비메탈/라이트메탈·바디퍼지)를 한 판에서 직접 확인한다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/new-moves.png 1280 760 검증기록/probe/new-moves.setup.js 800
(async () => {
  const pbl = window.__pbl;
  const { data, stats, field } = pbl;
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

  const leftNames = ['히드런', '피카츄', '이상해꽃'];
  const rightNames = ['픽시', '히드런', '이상해꽃'];
  await pbl.startBattle(
    team(leftNames, ['rest', 'substitute', 'trickroom', 'haze']),
    team(rightNames, ['reflect', 'lightscreen', 'safeguard', 'tailwind']),
  );
  const game = pbl.game;
  const [heavy, light, mid] = game.teams[0];
  const [targetLight, targetHeavy, targetMid] = game.teams[1];
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  const resetField = () => {
    for (const side of field.sides) {
      side.reflect = 0;
      side.lightscreen = 0;
      side.safeguard = 0;
      side.tailwind = 0;
    }
    field.trickRoom = 0;
  };

  // ---- 몸무게 자료 ----
  const weights = {
    heatran: data.weights.heatran,
    kangaskhanMega: data.weights.kangaskhanmega,
    falinksMega: data.weights.falinksmega,
    heatranMega: data.weights.heatranmega,
    delphoxMega: data.weights.delphoxmega,
    clefableMega: data.weights.clefablemega,
    feraligatrMega: data.weights.feraligatrmega,
    slowbroMega: data.weights.slowbromega,
    floetteEternal: data.weights.floetteeternal,
  };
  record('weights.loaded', data.weights.heatran === 430 && data.weights.heatranmega === 570, weights);
  record('weights.pokemon', heavy.weightKg === 430 && light.weightKg === 6, {
    heatran: heavy.weightKg,
    pikachu: light.weightKg,
  });

  // ---- 무게 기술의 위력 ----
  const power = (user, target, id) => pbl.hitInfo(user, target, moves[id]).power;
  record(
    'weight.heavyslam',
    power(heavy, targetLight, 'heavyslam') === 120 && power(light, targetLight, 'heavyslam') === 40,
    {
      heatran: power(heavy, targetLight, 'heavyslam'),
      pikachu: power(light, targetLight, 'heavyslam'),
      heatcrash: power(heavy, targetLight, 'heatcrash'),
    },
  );
  record(
    'weight.grassknot',
    power(mid, targetHeavy, 'grassknot') === 120 && power(mid, targetLight, 'grassknot') === 60,
    {
      vsHeatran: power(mid, targetHeavy, 'grassknot'),
      vsClefable: power(mid, targetLight, 'grassknot'),
      lowkickVsHeatran: power(mid, targetHeavy, 'lowkick'),
    },
  );

  // ---- 헤비메탈·라이트메탈·바디퍼지 ----
  game.setAbility(heavy, 'heavymetal');
  game.setAbility(light, 'lightmetal');
  record('ability.heavymetal', heavy.weightKg === 860, heavy.weightKg);
  record('ability.lightmetal', light.weightKg === 3, light.weightKg);
  const beforeAutotomize = heavy.weightKg;
  game.applyEffects(heavy, targetLight, moves.autotomize, true);
  record(
    'move.autotomize',
    Math.abs(heavy.weightKg - beforeAutotomize / 2) < 0.01,
    { before: beforeAutotomize, after: heavy.weightKg, weightScale: heavy.weightScale },
  );
  heavy.weightScale = 1;
  // 바디퍼지가 올린 스피드 랭크는 뒤의 트릭룸 시험에 영향을 주므로 되돌린다.
  for (const stat of Object.keys(heavy.stages)) heavy.resetStage(stat);
  game.setAbility(heavy, 'flashfire');
  game.setAbility(light, 'static');


  // ---- 잠자기 ----
  resetField();
  mid.hp = Math.floor(mid.maxHp / 3);
  const restBefore = mid.hp;
  game.applyEffects(mid, targetMid, moves.rest, true);
  record(
    'move.rest',
    mid.hp === mid.maxHp && mid.ailment === 'slp' && mid.ailmentTicks === stats.restTicks,
    { before: restBefore, hp: mid.hp, maxHp: mid.maxHp, ailment: mid.ailment, ticks: mid.ailmentTicks },
  );
  mid.ailment = null;
  mid.ailmentTicks = 0;

  // ---- 대타출동과 피해 흡수 ----
  resetField();
  mid.hp = mid.maxHp;
  mid.subHp = 0;
  const subHpBefore = mid.hp;
  game.applyEffects(mid, targetMid, moves.substitute, true);
  const subCreated = Math.floor(mid.maxHp * stats.substituteCost);
  const subHp = mid.subHp;
  game.applyDamagingHit(targetMid, mid, moves.tackle, targetMid.x, targetMid.y, false, 0);
  record(
    'move.substitute',
    subHp === subCreated && mid.hp === subHpBefore - subCreated && mid.subHp < subHp,
    { cost: subCreated, subBefore: subHp, subAfter: mid.subHp, hp: mid.hp },
  );
  mid.subHp = 0;

  // ---- 도발 ----
  resetField();
  targetLight.tauntTicks = 0;
  game.applyEffects(heavy, targetLight, moves.taunt, true);
  record(
    'move.taunt',
    targetLight.tauntTicks > 0 &&
      targetLight.usableNow(moves.reflect) === false &&
      targetLight.usableNow(moves.tackle) === true,
    {
      ticks: targetLight.tauntTicks,
      statusBlocked: !targetLight.usableNow(moves.reflect),
      attackAllowed: targetLight.usableNow(moves.tackle),
    },
  );

  // ---- 앙코르 ----
  resetField();
  targetLight.tauntTicks = 0;
  targetLight.encoreTicks = 0;
  targetLight.encoreMove = null;
  targetLight.lastUsedMove = moves.reflect;
  const encoreIndex = targetLight.moves.findIndex((move) => move.id === moves.reflect.id);
  targetLight.moveCooldowns[encoreIndex] = 1000;
  game.applyEffects(heavy, targetLight, moves.encore, true);
  const encoreCooldown = targetLight.moveCooldowns[encoreIndex];
  const encoreOtherBlocked = targetLight.usableNow(moves.taunt) === false;
  targetLight.moveCooldowns[encoreIndex] = 0;
  const encoreAllowed = targetLight.usableNow(moves.reflect) === true;
  record(
    'move.encore',
    targetLight.encoreMove?.id === moves.reflect.id &&
      targetLight.encoreTicks === 300 &&
      encoreCooldown === 500 &&
      encoreOtherBlocked &&
      encoreAllowed,
    {
      move: targetLight.encoreMove?.id ?? null,
      ticks: targetLight.encoreTicks,
      cooldown: encoreCooldown,
      otherBlocked: encoreOtherBlocked,
      allowed: encoreAllowed,
    },
  );
  targetLight.encoreMove = null;
  targetLight.encoreTicks = 0;

  // ---- 리플렉터·빛의장막 (피해 배율) ----
  resetField();
  const physicalBefore = pbl.hitInfo(light, heavy, moves.tackle).modifier;
  game.applyEffects(heavy, targetLight, moves.reflect, true);
  const physicalAfter = pbl.hitInfo(light, heavy, moves.tackle).modifier;
  const specialBefore = pbl.hitInfo(mid, heavy, moves.watergun).modifier;
  game.applyEffects(heavy, targetLight, moves.lightscreen, true);
  const specialAfter = pbl.hitInfo(mid, heavy, moves.watergun).modifier;
  record(
    'move.screens',
    Math.abs(physicalAfter / physicalBefore - 0.5) < 0.001 &&
      Math.abs(specialAfter / specialBefore - 0.5) < 0.001 &&
      field.sides[0].reflect === stats.screenTicks,
    {
      reflectTicks: field.sides[0].reflect,
      physical: [physicalBefore, physicalAfter],
      special: [specialBefore, specialAfter],
    },
  );

  // ---- 신비의부적 ----
  resetField();
  game.applyEffects(heavy, targetLight, moves.safeguard, true);
  record(
    'move.safeguard',
    heavy.canGetAilment('par', targetLight) === false && heavy.canGetAilment('par', heavy) === true,
    {
      ticks: field.sides[0].safeguard,
      foeParalysis: heavy.canGetAilment('par', targetLight),
      selfParalysis: heavy.canGetAilment('par', heavy),
    },
  );

  // ---- 순풍 ----
  resetField();
  const speBefore = heavy.stat('spe');
  game.applyEffects(heavy, targetLight, moves.tailwind, true);
  const speAfter = heavy.stat('spe');
  record('move.tailwind', speAfter === Math.floor(speBefore * 2), {
    ticks: field.sides[0].tailwind,
    before: speBefore,
    after: speAfter,
  });

  // ---- 트릭룸 ----
  // (지금 필드에 나와 있는 두 마리로 견준다. 벤치 포켓몬은 서로를 모르므로 비교할 수 없다.)
  resetField();
  const slowMon = heavy.stat('spe') <= targetLight.stat('spe') ? heavy : targetLight;
  const fastMon = slowMon === heavy ? targetLight : heavy;
  const slowBefore = slowMon.windupTicks(moves.tackle);
  const fastBefore = fastMon.windupTicks(moves.tackle);
  game.applyEffects(heavy, targetLight, moves.trickroom, true);
  const slowAfter = slowMon.windupTicks(moves.tackle);
  const fastAfter = fastMon.windupTicks(moves.tackle);
  record(
    'move.trickroom',
    slowAfter <= slowBefore && fastAfter > fastBefore && slowAfter < fastAfter && field.trickRoom > 0,
    {
      ticks: field.trickRoom,
      slow: [slowMon.name, slowBefore, slowAfter],
      fast: [fastMon.name, fastBefore, fastAfter],
    },
  );

  // ---- 흑안개 ----
  resetField();
  heavy.stages.atk = 2;
  heavy.stages.spe = 1;
  targetLight.stages.def = -2;
  game.applyEffects(heavy, targetLight, moves.haze, true);
  record(
    'move.haze',
    Object.values(heavy.stages).every((stage) => stage === 0) &&
      Object.values(targetLight.stages).every((stage) => stage === 0),
    { heavy: { ...heavy.stages }, target: { ...targetLight.stages } },
  );

  // ---- 잠꼬대 ----
  resetField();
  const talker = mid;
  talker.ailment = null;
  talker.ailmentTicks = 0;
  const failedWhenAwake = !talker.usableNow(moves.sleeptalk);
  // 고른 기술이 반드시 잠자기가 되도록 기술 목록을 하나로 바꿔 둔다 (나중에 되돌린다).
  const savedMoves = talker.moves;
  const savedPp = talker.pp;
  talker.moves = [moves.rest];
  talker.pp = [5];
  talker.hp = 1;
  talker.ailment = 'slp';
  talker.ailmentTicks = 120;
  game.resolveStrike(talker, moves.sleeptalk, 0, true);
  const talked = talker.hp === talker.maxHp && talker.ailment === 'slp' && talker.ailmentTicks === stats.restTicks;
  talker.moves = savedMoves;
  talker.pp = savedPp;
  talker.ailment = null;
  record('move.sleeptalk', failedWhenAwake && talked, { failedWhenAwake, talked, hp: talker.hp });

  // ---- 한 판을 실제로 돌려 예외가 없는지 ----
  resetField();
  let simError = null;
  game.reset();
  try {
    for (let i = 0; i < 1500; i++) game.step();
  } catch (error) {
    simError = `${error?.name ?? 'Error'}: ${error?.message ?? error}\n${error?.stack ?? ''}`;
  }
  record('battle.1500ticks', simError === null, { tick: game.tick, error: simError });
  const seen = game.teams.map((members) => members.map((member) => [...member.seenMoves]));
  const seenIds = seen.flat(2);
  record(
    'battle.newMovesUsed',
    ['trickroom', 'haze', 'reflect', 'lightscreen', 'safeguard', 'tailwind', 'rest', 'substitute'].some((id) =>
      seenIds.includes(id),
    ),
    { seen },
  );

  return JSON.stringify({ checks, weights }, null, 2);
})();
