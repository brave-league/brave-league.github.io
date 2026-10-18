// 대타출동 인형 그래픽·이동 잠금(2026-10-18) 검증.
// 자료/move_VFX/0300/Substitute.png (107×30, 5방향)을 public/assets/sprite/substitute.png 로 복사한 뒤,
//  - subHp > 0 이면 인형 그림을 쓰고
//  - 제자리에서 상대를 바라보며 이동·대쉬·넉백이 막히고
//  - 기술은 그대로 쓸 수 있고
//  - HP가 0이 되면 원래 모습·이동으로 돌아오는지 본다.
// 실행:
//   npx electron scripts/shot-main.cjs 검증기록/probe/substitute.png 1280 760 검증기록/probe/substitute.setup.js 500
(async () => {
  for (let tries = 0; tries < 80 && !window.__pbl; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const pbl = window.__pbl;
  if (!pbl) return { boot: { pass: false, detail: 'window.__pbl 없음' } };

  const { STATS } = await import('/src/game/stats.ts');
  const { dirFromVector } = await import('/src/game/pokemon.ts');
  const { substituteFrame, substituteImage } = await import('/src/assets/substitute.ts');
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
    return { entry, build, shiny: extra.shiny ?? false, gender: extra.gender ?? 'none' };
  };
  const idleIntent = (moveX = 0, moveY = 0, extra = {}) => ({
    moveX,
    moveY,
    speedScale: 1,
    useMove: null,
    dash: null,
    ...extra,
  });
  const start = async () => {
    await pbl.startBattle(
      {
        members: [member('캥카', ['substitute', 'moonblast', 'tackle', 'protect'], { build: { ability: 'scrappy' } })],
        control: 'manual',
        autoSend: true,
        mega: 'select',
      },
      {
        members: [member('픽시', ['tackle', 'moonblast', 'protect', 'rest'])],
        control: 'manual',
        autoSend: true,
        mega: 'select',
      },
    );
    const game = pbl.game;
    const user = game.fighters[0];
    const target = game.fighters[1];
    user.x = 600;
    user.y = 500;
    target.x = 800;
    target.y = 500;
    user.state = 'idle';
    user.swap = null;
    user.cooldown = 0;
    user.entryTicks = 0;
    user.ailment = null;
    user.knockX = 0;
    user.knockY = 0;
    target.ailment = null;
    target.swap = null;
    return { game, user, target };
  };

  // 1. 그래픽 시트와 5방향 → 8방향 매핑.
  {
    for (let tries = 0; tries < 40 && !substituteImage(); tries++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const image = substituteImage();
    const dirs = Array.from({ length: 8 }, (_, dir) => substituteFrame(dir));
    record(
      'sprite.sheet',
      Boolean(image) && image.naturalWidth === 107 && image.naturalHeight === 30 && dirs.length === 8,
      {
        loaded: Boolean(image),
        width: image?.naturalWidth ?? 0,
        height: image?.naturalHeight ?? 0,
        dirs,
      },
    );
    record(
      'sprite.directions',
      dirs[0].x === 3 &&
        dirs[1].x === 20 &&
        dirs[2].x === 42 &&
        dirs[3].x === 64 &&
        dirs[4].x === 84 &&
        dirs[5].x === 64 &&
        dirs[6].x === 42 &&
        dirs[7].x === 20 &&
        dirs[1].flip &&
        dirs[2].flip &&
        dirs[3].flip &&
        !dirs[5].flip &&
        !dirs[6].flip &&
        !dirs[7].flip,
      { dirs },
    );
  }

  // 2. 대타 사용: HP 1/4 을 내고 subHp 가 그만큼 생긴다.
  const { game, user, target } = await start();
  const hpBefore = user.hp;
  const cost = Math.max(1, Math.floor(user.maxHp * STATS.substituteCost));
  game.resolveStrike(user, move('substitute'), 0, true);
  record(
    'substitute.creates',
    user.subHp === cost && user.hp === hpBefore - cost && user.immobile,
    { subHp: user.subHp, cost, hp: user.hp, hpBefore, immobile: user.immobile },
  );

  // 3. 이동·대쉬 잠금, 상대를 바라봄.
  {
    const x = user.x;
    const y = user.y;
    user.state = 'idle';
    for (let i = 0; i < 30; i++) user.update(idleIntent(1, 0), target.x, target.y);
    const walked = Math.hypot(user.x - x, user.y - y);
    const facing = dirFromVector(target.x - user.x, target.y - user.y);
    user.state = 'idle';
    user.update(idleIntent(0, 0, { dash: { dx: 1, dy: 0 } }), target.x, target.y);
    record(
      'substitute.immobile',
      walked < 0.001 && user.state !== 'dash' && user.dir === facing,
      { walked, state: user.state, dir: user.dir, facing },
    );
  }

  // 4. 넉백으로 밀리지 않는다.
  {
    const x = user.x;
    user.knockX = 12;
    user.knockY = -4;
    user.update(idleIntent(), target.x, target.y);
    record('substitute.no-knockback', Math.abs(user.x - x) < 0.001, { from: x, to: user.x, knockX: user.knockX });
    user.knockX = 0;
    user.knockY = 0;
  }

  // 5. 기술은 제자리에서 그대로 쓸 수 있다.
  {
    user.state = 'idle';
    user.cooldown = 0;
    const index = user.moves.findIndex((m) => m.id === 'moonblast');
    user.moveCooldowns[index] = 0;
    user.pp[index] = Math.max(1, user.pp[index]);
    user.update(idleIntent(0, 0, { useMove: index }), target.x, target.y);
    record('substitute.can-use-move', user.state === 'attack' && user.currentMove?.id === 'moonblast', {
      state: user.state,
      move: user.currentMove?.id ?? null,
      index,
      moves: user.moves.map((m) => m.id),
      pp: user.pp[index],
      cooldowns: user.moveCooldowns[index],
      usable: index >= 0 ? user.usableNow(user.moves[index]) : false,
      locking: user.lockedMove?.id ?? null,
    });
    user.endMove();
    user.state = 'idle';
  }

  // 6. 대타 HP 0 → 원래 모습·이동으로 복귀.
  {
    user.subHp = 1;
    user.state = 'idle';
    target.x = user.x + 40;
    target.y = user.y;
    game.applyDamagingHit(target, user, move('tackle'), target.x, target.y, false, 0);
    const broken = user.subHp === 0 && !user.immobile;
    user.state = 'idle';
    user.cooldown = 0;
    user.knockX = 0;
    user.knockY = 0;
    user.hurtTimer = 0;
    user.entryTicks = 0;
    const x = user.x;
    target.x = user.x + 300;
    for (let i = 0; i < 30; i++) user.update(idleIntent(1, 0), target.x, target.y);
    record('substitute.breaks-and-moves', broken && user.x > x, {
      subHp: user.subHp,
      immobile: user.immobile,
      from: x,
      to: user.x,
    });
  }

  // 7. 교체하면 대타가 사라진다.
  {
    const again = await start();
    again.game.resolveStrike(again.user, move('substitute'), 0, true);
    const before = again.user.subHp;
    again.user.leaveField(again.game.tick);
    record('substitute.switch-clears', before > 0 && again.user.subHp === 0, {
      before,
      after: again.user.subHp,
    });
  }

  // 8. 기절하면 대타가 사라진다.
  {
    const faint = await start();
    faint.game.resolveStrike(faint.user, move('substitute'), 0, true);
    const before = faint.user.subHp;
    faint.user.faint();
    record('substitute.faint-clears', before > 0 && faint.user.subHp === 0, {
      before,
      after: faint.user.subHp,
    });
  }

  // 9. 화면 확인용: 새 배틀에서 대타를 쓰고 그대로 둔다.
  {
    const shot = await start();
    shot.game.resolveStrike(shot.user, move('substitute'), 0, true);
    shot.user.state = 'idle';
    shot.target.x = shot.user.x + 220;
    shot.target.y = shot.user.y;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  return { checks };
})();
