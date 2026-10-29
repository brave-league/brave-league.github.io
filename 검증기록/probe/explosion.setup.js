// 자폭기(자폭·대폭발·미스트버스트·깜짝헤드)가 자신의 기절 때문에 기술을 못 내지 않는지 확인한다.
// 2026-10-29: 파동형 자폭기는 터지는 순간 폭발 범위 안이면 바로 맞히고 그다음 기절한다 (퍼지는 사이 상대 공격에
// 먼저 쓰러져 파동이 지워지던 문제). 범위 밖·무적이면 예전처럼 파동이 퍼지며 닿을 때 맞는다.
// 실행:
//   npx electron scripts/shot-main.cjs 검증기록/probe/explosion.png 1280 760 검증기록/probe/explosion.setup.js 500
(async () => {
  const pbl = window.__pbl;
  const { data } = pbl;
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
    team(['히드런', '피카츄', '이상해꽃'], ['selfdestruct', 'explosion', 'mistyexplosion', 'mindblown']),
    team(['픽시', '히드런', '이상해꽃'], ['counter', 'refresh', 'psychup', 'painsplit']),
  );
  const game = pbl.game;
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };

  const setup = ({ userHp = 1, gap = 120, far = false } = {}) => {
    game.reset();
    const user = game.fighters[0];
    const target = game.fighters[1];
    user.hp = Math.max(1, Math.floor(user.maxHp * userHp));
    target.hp = target.maxHp;
    user.x = 600;
    user.y = 500;
    target.x = far ? user.x + 2000 : user.x + gap;
    target.y = user.y;
    return { user, target };
  };

  // 파동형 자폭기: 쏘는 순간에는 살아 있고, 파동이 끝날 때(맞거나 사라질 때) 기절해야 한다.
  const waveCase = (id, { far = false } = {}) => {
    const { user, target } = setup({ far });
    const targetBefore = target.hp;
    game.resolveStrike(user, moves[id], 0, true);
    const afterCast = { userAlive: user.alive, targetHp: target.hp, waves: game.waves.length };
    for (let i = 0; i < 400 && game.waves.length > 0; i++) game.stepWaves();
    const afterWave = { userAlive: user.alive, targetHp: target.hp };
    game.checkFaints();
    return { targetBefore, afterCast, afterWave, target };
  };

  const selfdestruct = waveCase('selfdestruct');
  record(
    'selfdestruct.cast-hits-then-faints',
    !selfdestruct.afterCast.userAlive && selfdestruct.afterCast.targetHp < selfdestruct.targetBefore,
    selfdestruct.afterCast,
  );
  record(
    'selfdestruct.hits-then-faints',
    !selfdestruct.afterWave.userAlive && selfdestruct.afterWave.targetHp < selfdestruct.targetBefore,
    { ...selfdestruct.afterWave, dealt: selfdestruct.targetBefore - selfdestruct.afterWave.targetHp },
  );

  const explosion = waveCase('explosion');
  record(
    'explosion.hits-then-faints',
    !explosion.afterWave.userAlive && explosion.afterWave.targetHp < explosion.targetBefore,
    { ...explosion.afterWave, dealt: explosion.targetBefore - explosion.afterWave.targetHp },
  );

  const misty = waveCase('mistyexplosion');
  record(
    'mistyexplosion.hits-then-faints',
    !misty.afterWave.userAlive && misty.afterWave.targetHp < misty.targetBefore,
    { ...misty.afterWave, dealt: misty.targetBefore - misty.afterWave.targetHp },
  );

  // 상대가 파동 범위 밖이어도 자폭한 쪽은 기절해야 한다 (원작과 같다).
  const missed = waveCase('selfdestruct', { far: true });
  record(
    'selfdestruct.expires-faints',
    !missed.afterWave.userAlive && missed.afterWave.targetHp === missed.targetBefore,
    { ...missed.afterWave, dealt: missed.targetBefore - missed.afterWave.targetHp },
  );

  // 터지는 순간 상대가 무적(회피 중)이면 바로 맞지 않고, 파동이 퍼지는 동안 무적이 풀리면 그때 맞고 기절한다.
  {
    const { user, target } = setup({ gap: 120 });
    const targetBefore = target.hp;
    target.invuln = 3;
    game.resolveStrike(user, moves.explosion, 0, true);
    const afterCast = { userAlive: user.alive, targetHp: target.hp, waves: game.waves.length };
    for (let i = 0; i < 400 && game.waves.length > 0; i++) {
      if (target.invuln > 0) target.invuln--;
      game.stepWaves();
    }
    const afterWave = { userAlive: user.alive, targetHp: target.hp };
    game.checkFaints();
    record(
      'explosion.invuln-waits-then-hits',
      afterCast.userAlive && afterCast.targetHp === targetBefore && afterCast.waves === 1 && !afterWave.userAlive && afterWave.targetHp < targetBefore,
      { afterCast, afterWave },
    );
  }

  // 투사체형(깜짝헤드): 명중할 때까지 살아 있다가, 명중 뒤 최대 HP 의 1/2 을 잃는다.
  {
    const { user, target } = setup({ gap: 120 });
    const targetBefore = target.hp;
    const hpBefore = user.hp;
    game.resolveStrike(user, moves.mindblown, 0, true);
    const afterCast = { userAlive: user.alive, targetHp: target.hp, projectiles: game.projectiles.length };
    for (let i = 0; i < 400 && game.projectiles.length > 0; i++) game.stepProjectiles();
    const afterHit = { userAlive: user.alive, hp: user.hp, targetHp: target.hp };
    game.checkFaints();
    record(
      'mindblown.cast-alive',
      afterCast.userAlive && afterCast.projectiles === 1,
      afterCast,
    );
    record(
      'mindblown.hits-then-half-hp',
      afterHit.userAlive &&
        afterHit.targetHp < targetBefore &&
        afterHit.hp === hpBefore - Math.ceil(user.maxHp / 2),
      { ...afterHit, hpBefore, dealt: targetBefore - afterHit.targetHp },
    );
  }

  // 깜짝헤드를 HP 가 적을 때 쓰면, 명중 뒤 자신도 기절해야 한다 (기술은 그대로 들어간다).
  {
    const { user, target } = setup({ userHp: 0.3, gap: 120 });
    const targetBefore = target.hp;
    game.resolveStrike(user, moves.mindblown, 0, true);
    for (let i = 0; i < 400 && game.projectiles.length > 0; i++) game.stepProjectiles();
    const afterHit = { userAlive: user.alive, targetHp: target.hp };
    game.checkFaints();
    record(
      'mindblown.low-hp-still-hits',
      !afterHit.userAlive && afterHit.targetHp < targetBefore,
      { ...afterHit, dealt: targetBefore - afterHit.targetHp },
    );
  }

  // 자폭 기술이 아닌 일반 기술은 자신을 다치게 하지 않는다 (대조군).
  {
    const { user, target } = setup();
    const hpBefore = user.hp;
    game.resolveStrike(user, moves.thunderbolt, 0, true);
    for (let i = 0; i < 400 && game.projectiles.length > 0; i++) game.stepProjectiles();
    record(
      'control.no-self-damage',
      user.alive && user.hp === hpBefore && target.hp < target.maxHp,
      { userAlive: user.alive, hp: user.hp, hpBefore, dealt: target.maxHp - target.hp, target: target.name },
    );
  }

  // 1500틱을 실제로 돌려 예외가 없는지.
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
