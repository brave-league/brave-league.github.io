// 벽 파괴·능력치/HP/PP/회복 봉인·턴/반동 기술(2026-10-18) 검증.
// 1턴 = 10초(600틱)로 옮긴 새 효과들이 실제 판정에 들어가는지 본다.
// 실행:
//   npx electron scripts/shot-main.cjs 검증기록/probe/special-effects.png 1280 760 검증기록/probe/special-effects.setup.js 500
(async () => {
  for (let tries = 0; tries < 80 && !window.__pbl; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const pbl = window.__pbl;
  if (!pbl) return { boot: { pass: false, detail: 'window.__pbl 없음' } };

  const { FIELD } = await import('/src/game/field.ts');
  const { STATS } = await import('/src/game/stats.ts');
  const { hitInfo } = await import('/src/game/hit.ts');
  const { movePower } = await import('/src/game/data.ts');
  const move = (id) => pbl.data.moves[id];
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  const withRandom = (value, fn) => {
    const old = Math.random;
    Math.random = () => value;
    try {
      return fn();
    } finally {
      Math.random = old;
    }
  };

  const entry = (ko, moveIds) => {
    const who = pbl.roster.find((item) => item.ko === ko);
    const build = pbl.defaultBuild(who);
    build.moves = moveIds.slice();
    return { entry: who, build, shiny: false, gender: 'none' };
  };
  await pbl.startBattle(
    { members: [entry('히드런', ['tackle', 'earthquake', 'hypervoice'])], control: 'manual', autoSend: true, mega: 'select' },
    { members: [entry('픽시', ['tackle', 'moonblast'])], control: 'manual', autoSend: true, mega: 'select' },
  );
  const game = pbl.game;

  const setup = () => {
    game.reset();
    game.tick = 2000;
    const user = game.fighters[0];
    const target = game.fighters[1];
    user.hp = user.maxHp;
    target.hp = target.maxHp;
    // 상성 면역(예: 드래곤→페어리)에 걸려 효과가 통째로 건너뛰지 않게 양쪽을 노말로 둔다.
    user.types = ['Normal'];
    target.types = ['Normal'];
    user.x = 600;
    user.y = 500;
    target.x = 640;
    target.y = 500;
    user.ailment = null;
    target.ailment = null;
    user.ability = null;
    target.ability = null;
    for (const stat of ['atk', 'def', 'spa', 'spd', 'spe', 'accuracy', 'evasion']) {
      user.stages[stat] = 0;
      target.stages[stat] = 0;
    }
    for (const who of [user, target]) {
      who.healBlockTicks = 0;
      who.soundBlockTicks = 0;
      who.groundedTicks = 0;
      who.exposedTicks = 0;
      who.rageTicks = 0;
      who.timesHit = 0;
      who.lastMoveTick = -1;
      who.firstMoveTicks = 0;
      who.state = 'idle';
      who.hitsLeft = 0;
    }
    for (const side of [0, 1]) {
      FIELD.sides[side].reflect = 0;
      FIELD.sides[side].lightscreen = 0;
    }
    FIELD.gravity = 0;
    return { user, target };
  };
  const hit = (user, target, id, index = 0) =>
    game.applyDamagingHit(user, target, move(id), user.x, user.y, false, index);

  // 1. 벽 파괴: 리플렉터·빛의장막이 0 이 된다.
  {
    const { user, target } = setup();
    FIELD.sides[target.side].reflect = 600;
    FIELD.sides[target.side].lightscreen = 600;
    hit(user, target, 'brickbreak');
    record(
      'screen.brickbreak',
      FIELD.sides[target.side].reflect === 0 && FIELD.sides[target.side].lightscreen === 0,
      { reflect: FIELD.sides[target.side].reflect, lightscreen: FIELD.sides[target.side].lightscreen },
    );
  }

  // 2. 섀도스틸: 상대의 올라간 랭크를 공격 전에 훔친다.
  {
    const { user, target } = setup();
    target.types = ['Psychic']; // 고스트 기술이 통하는 타입 (노말은 면역)
    target.stages.atk = 2;
    target.stages.def = 1;
    hit(user, target, 'spectralthief');
    record(
      'spectralthief.steal',
      user.stages.atk === 2 && user.stages.def === 1 && target.stages.atk === 0 && target.stages.def === 0,
      { user: { atk: user.stages.atk, def: user.stages.def }, target: { atk: target.stages.atk, def: target.stages.def } },
    );
  }

  // 3. 사이코노이즈: 20초 회복 봉인.
  {
    const { user, target } = setup();
    hit(user, target, 'psychicnoise');
    const blocked = target.heal(100);
    record(
      'psychicnoise.heal-block',
      target.healBlockTicks === STATS.moveTurnTicks * 2 && blocked === 0,
      { ticks: target.healBlockTicks, healed: blocked },
    );
  }

  // 4. 지옥찌르기: 20초 소리 기술 봉인.
  {
    const { user, target } = setup();
    hit(user, target, 'throatchop');
    record(
      'throatchop.sound-block',
      target.soundBlockTicks === STATS.moveTurnTicks * 2 && !target.usableNow(move('hypervoice')),
      { ticks: target.soundBlockTicks, usable: target.usableNow(move('hypervoice')) },
    );
  }

  // 5. 섬뜩한주문: 마지막 기술의 PP -3.
  {
    const { user, target } = setup();
    target.moves = [move('tackle')];
    target.pp = [10];
    target.lastUsedMove = target.moves[0];
    hit(user, target, 'eeriespell');
    record('eeriespell.pp-3', target.pp[0] === 7, { pp: target.pp[0] });
  }

  // 6. 코어퍼니셔: 10초 안에 움직였으면 특성 봉인, 오래됐으면 아님.
  {
    const recent = setup();
    recent.target.lastMoveTick = game.tick - 100;
    hit(recent.user, recent.target, 'coreenforcer');
    const recentSuppressed = recent.target.abilitySuppressed;
    const old = setup();
    old.target.lastMoveTick = game.tick - 1800;
    hit(old.user, old.target, 'coreenforcer');
    record('coreenforcer.suppress', recentSuppressed === true && old.target.abilitySuppressed === false, {
      tick: game.tick,
      recent: recentSuppressed,
      recentTick: recent.target.lastMoveTick,
      old: old.target.abilitySuppressed,
      oldTick: old.target.lastMoveTick,
    });
  }

  // 7. 사우전드애로: 비행 타입에 맞고 10초 지면에 묶인다.
  {
    const { user, target } = setup();
    target.types = ['Flying'];
    target.ability = 'levitate';
    const before = target.hp;
    hit(user, target, 'thousandarrows');
    const groundAfter = hitInfo(user, target, move('earthquake'));
    record(
      'thousandarrows.ground',
      target.hp < before && target.groundedTicks === STATS.moveTurnTicks && groundAfter.immune === false,
      { dealt: before - target.hp, ticks: target.groundedTicks, grounded: target.grounded, immune: groundAfter.immune },
    );
  }

  // 8. G의힘: 방어 -1, 중력 중 위력 1.5배.
  {
    const { user, target } = setup();
    const basePower = hitInfo(user, target, move('gravapple')).power;
    FIELD.gravity = 600;
    const gravityPower = hitInfo(user, target, move('gravapple')).power;
    hit(user, target, 'gravapple');
    record(
      'gravapple.def-gravity',
      target.stages.def === -1 && Math.abs(gravityPower - basePower * 1.5) < 0.001,
      { def: target.stages.def, basePower, gravityPower },
    );
  }

  // 9. 힘흡수: 상대 실효 공격만큼 회복 + 공격 -1.
  {
    const { user, target } = setup();
    user.hp = Math.floor(user.maxHp / 2);
    const before = user.hp;
    const atk = target.stat('atk');
    game.applyEffects(user, target, move('strengthsap'), true);
    record(
      'strengthsap.heal-atk',
      user.hp > before && target.stages.atk === -1,
      { healed: user.hp - before, atk, targetAtkStage: target.stages.atk },
    );
  }

  // 10. 잠깨움뺨치기·정신차리기: 상태에 따라 2배, 맞은 뒤 상태 회복.
  {
    const { user, target } = setup();
    const normal = hitInfo(user, target, move('wakeupslap')).power;
    target.ailment = 'slp';
    const boosted = hitInfo(user, target, move('wakeupslap')).power;
    hit(user, target, 'wakeupslap');
    const woke = target.ailment;
    const saltsNormal = hitInfo(user, target, move('smellingsalts')).power;
    target.ailment = 'par';
    const saltsBoosted = hitInfo(user, target, move('smellingsalts')).power;
    hit(user, target, 'smellingsalts');
    record(
      'status-boost.cures',
      boosted === normal * 2 && woke === null && saltsBoosted === saltsNormal * 2 && target.ailment === null,
      { wake: { normal, boosted, after: woke }, salts: { normal: saltsNormal, boosted: saltsBoosted, after: target.ailment } },
    );
  }

  // 11. 물거품아리아(화상)·휘적휘적포(얼음/흡수/화상) 회복.
  {
    const { user, target } = setup();
    target.ailment = 'brn';
    hit(user, target, 'sparklingaria');
    const afterBurn = target.ailment;
    const mg = setup();
    mg.user.hp = Math.floor(mg.user.maxHp / 2);
    const beforeMg = mg.user.hp;
    mg.target.ailment = 'frz';
    withRandom(0, () => hit(mg.user, mg.target, 'matchagotcha'));
    record('cure-moves.burn-freeze', afterBurn === null && mg.target.ailment === 'brn' && mg.user.hp > beforeMg, {
      afterBurn,
      matchaAilment: mg.target.ailment,
      matchaHeal: mg.user.hp - beforeMg,
    });
  }

  // 12. 스케일샷: 마지막 타격 뒤 방어 -1, 스피드 +1.
  {
    const { user, target } = setup();
    user.state = 'attack';
    user.hitsLeft = 0;
    const before = { state: user.state, remaining: user.remainingHits, alive: user.alive };
    hit(user, target, 'scaleshot', 1);
    record('scaleshot.after-last', user.stages.def === -1 && user.stages.spe === 1, {
      before,
      def: user.stages.def,
      spe: user.stages.spe,
      state: user.state,
      remaining: user.remainingHits,
    });
  }

  // 13. 3연화살: 50% 방어 -1, 30% 풀죽음 (난수를 0 으로 고정).
  {
    const { user, target } = setup();
    withRandom(0, () => hit(user, target, 'triplearrows'));
    record('triplearrows.secondary', target.stages.def === -1 && target.state === 'hurt', {
      def: target.stages.def,
      state: target.state,
    });
  }

  // 14. 땅고르기: 스피드 -1.
  {
    const { user, target } = setup();
    hit(user, target, 'bulldoze');
    record('bulldoze.speed', target.stages.spe === -1, { spe: target.stages.spe });
  }

  // 15. 트라이어택(마비)·페이탈클로(잠) (난수를 0 으로 고정).
  {
    const tri = setup();
    withRandom(0, () => hit(tri.user, tri.target, 'triattack'));
    const triAilment = tri.target.ailment;
    const claw = setup();
    withRandom(0, () => hit(claw.user, claw.target, 'direclaw'));
    record('triattack-direclaw.ailment', triAilment === 'par' && claw.target.ailment === 'slp', {
      tri: triAilment,
      direclaw: claw.target.ailment,
    });
  }

  // 16. 변덕레이저: 2배 난수가 위력에 그대로 곱해진다.
  {
    const { user, target } = setup();
    const one = hitInfo(user, target, move('ficklebeam'), false, 0, 1).power;
    const two = hitInfo(user, target, move('ficklebeam'), false, 0, 2).power;
    record('ficklebeam.double-roll', Math.abs(two - one * 2) < 0.001, { one, two });
  }

  // 17. 거대해머: 쓴 뒤 10초 동안 다시 고를 수 없다.
  {
    const { user, target } = setup();
    user.moves = [move('gigatonhammer')];
    user.pp = [5];
    user.moveCooldowns = [0];
    withRandom(0.99, () => game.resolveStrike(user, move('gigatonhammer'), 0, true));
    record('gigatonhammer.lock', user.moveCooldowns[0] >= STATS.moveTurnTicks, {
      cooldown: user.moveCooldowns[0],
    });
  }

  // 18. 로켓박치기(등장 10초 안 방어 +1)·메테오빔(특수공격 +1).
  {
    const skull = setup();
    skull.user.moves = [move('skullbash')];
    skull.user.pp = [5];
    skull.user.moveCooldowns = [0];
    skull.user.firstMoveTicks = STATS.moveTurnTicks;
    withRandom(0.99, () => game.resolveStrike(skull.user, move('skullbash'), 0, true));
    const meteor = setup();
    meteor.user.moves = [move('meteorbeam')];
    meteor.user.pp = [5];
    meteor.user.moveCooldowns = [0];
    withRandom(0.99, () => game.resolveStrike(meteor.user, move('meteorbeam'), 0, true));
    record('charge-boosts.skullbash-meteorbeam', skull.user.stages.def === 1 && meteor.user.stages.spa === 1, {
      skullDef: skull.user.stages.def,
      meteorSpa: meteor.user.stages.spa,
    });
  }

  // 19. 분노: 10초 동안 맞으면 공격 +1. 분노의주먹: 맞은 횟수 × 50.
  {
    const { user, target } = setup();
    user.moves = [move('rage')];
    user.pp = [5];
    user.moveCooldowns = [0];
    withRandom(0.99, () => game.resolveStrike(user, move('rage'), 0, true));
    const rageTicks = user.rageTicks;
    hit(target, user, 'tackle');
    const rageAtk = user.stages.atk;
    user.timesHit = 3;
    const fistPower = movePower(move('ragefist'), user, target);
    record('rage-ragefist', rageTicks === STATS.moveTurnTicks && rageAtk === 1 && fistPower === 200, {
      rageTicks,
      rageAtk,
      fistPower,
    });
  }

  // 20. 대검돌격: 10초 동안 받는 피해 2배·확정 명중.
  {
    const { user, target } = setup();
    user.moves = [move('glaiverush')];
    user.pp = [5];
    user.moveCooldowns = [0];
    withRandom(0.99, () => game.resolveStrike(user, move('glaiverush'), 0, true));
    const exposed = user.exposedTicks;
    const savedExposed = user.exposedTicks;
    user.exposedTicks = 0;
    const normal = hitInfo(target, user, move('megapunch')).modifier;
    user.exposedTicks = savedExposed;
    const doubled = hitInfo(target, user, move('megapunch')).modifier;
    // megapunch 는 명중률이 낮아도 대검돌격 중에는 반드시 맞는다.
    const sure = game.rollAccuracy(target, user, move('megapunch'));
    record('glaiverush.exposed', exposed === STATS.moveTurnTicks && doubled > normal && sure === true, {
      exposed,
      normal,
      doubled,
      sure,
    });
  }

  // 21. 소란피기: 30초 동안 아무도 잠들지 못한다.
  {
    const { user, target } = setup();
    user.moves = [move('uproar')];
    user.pp = [10];
    user.moveCooldowns = [0];
    user.startMove(0);
    const ticks = user.uproarTicks;
    const slept = game.tryAilment(target, 'slp', null);
    record('uproar.no-sleep', ticks === STATS.moveTurnTicks * 3 && slept === false, {
      ticks,
      slept,
    });
  }

  // 22. 더블 전용 표시와 고양이돈받기 미구현 표시, 구현한 기술의 딱지 해제.
  {
    record(
      'tags.doubles-unimplemented',
      move('waterpledge').doublesOnly === true &&
        move('flameburst').doublesOnly === true &&
        move('pollenpuff').doublesOnly === true &&
        move('snipeshot').doublesOnly === true &&
        move('payday').usable === false &&
        move('brickbreak').partial === false &&
        move('psychicnoise').partial === false &&
        move('gigatonhammer').partial === false &&
        move('matchagotcha').drain === 0.5 &&
        move('matchagotcha').ailments.some(({ ailment, chance }) => ailment === 'brn' && chance === 0.2),
      {
        pledge: move('waterpledge').doublesOnly,
        flameburst: move('flameburst').doublesOnly,
        pollenpuff: move('pollenpuff').doublesOnly,
        snipeshot: move('snipeshot').doublesOnly,
        paydayUsable: move('payday').usable,
        brickbreakPartial: move('brickbreak').partial,
        psychicnoisePartial: move('psychicnoise').partial,
        gigatonPartial: move('gigatonhammer').partial,
        matchaDrain: move('matchagotcha').drain,
        matchaAilments: move('matchagotcha').ailments,
      },
    );
  }

  return { checks };
})();
