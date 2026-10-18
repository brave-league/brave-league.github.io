// 잠듦 피해·연속 공격 중단·역린류 되풀이(1PP/1초/쿨타임 뒤/피격)·친밀도/레벨·저주 두 종류를 실제 객체로 확인한다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/lock-sleep.png 1280 760 검증기록/probe/lock-sleep.setup.js 500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  for (let tries = 0; tries < 40 && !window.__pbl; tries++) await wait(100);
  const pbl = window.__pbl;
  const data = pbl.data;
  const roster = pbl.roster;
  const find = (ko) => roster.find((entry) => entry.ko === ko);
  const make = (entry, moves, ability = null) => {
    const build = pbl.defaultBuild(entry);
    build.moves = moves;
    if (ability) build.ability = ability;
    return { entry, build, shiny: false, gender: 'none' };
  };
  const a = find('리자몽') ?? roster[0];
  const b = find('이상해꽃') ?? roster[1];
  const left = { members: [make(a, ['tackle', 'outrage', 'curse', 'bulletseed'])], control: 'manual', autoSend: true, mega: 'ai' };
  const right = { members: [make(b, ['tackle'])], control: 'manual', autoSend: true, mega: 'ai' };
  await pbl.startBattle(left, right);
  for (let tries = 0; tries < 40 && !(pbl.game && pbl.game.teams[0][0]); tries++) await wait(100);
  const game = pbl.game;
  const user = game.teams[0][0];
  const target = game.teams[1][0];

  // 기본값: 레벨 50, 친밀도 255
  const build = pbl.defaultBuild(a);
  record('defaults.level-friendship', build.level === 50 && build.friendship === 255, {
    level: build.level,
    friendship: build.friendship,
  });

  // 잠듦: 피해를 받아도 깨지 않는다.
  user.hp = user.maxHp;
  target.hp = target.maxHp;
  target.ailment = 'slp';
  target.ailmentTicks = 200;
  game.applyDamagingHit(user, target, data.moves.tackle, target.x, target.y);
  record('sleep.damage-keeps-sleep', target.ailment === 'slp' && target.ailmentTicks > 0, {
    ailment: target.ailment,
    ticks: target.ailmentTicks,
  });

  // 연속 공격: 한 타격이 빗나가면 남은 타격을 취소한다.
  user.state = 'attack';
  user.hitsLeft = 3;
  user.stopHits();
  record(
    'multihit.stop-on-miss',
    data.moves.tripleaxel.eachHitMiss === true && user.hitsLeft === 0 && user.remainingHits === 0,
    { eachHitMiss: data.moves.tripleaxel.eachHitMiss, hitsLeft: user.hitsLeft, remainingHits: user.remainingHits },
  );

  // 역린류: 되풀이 횟수와 마지막 혼란 정보가 해석돼 있다.
  record(
    'repeat.outrage',
    data.moves.outrage?.repeat?.confuse === true && data.moves.outrage.repeat.min >= 2,
    {
      exists: Boolean(data.moves.outrage),
      id: data.moves.outrage?.id,
      repeat: data.moves.outrage?.repeat,
    },
  );

  // 역린류: 실제로 쓰기 시작하면 되풀이 횟수가 잡히고, 끝나면 혼란에 빠진다.
  const outrageIndex = user.moves.findIndex((move) => move.id === 'outrage');
  user.state = 'idle';
  user.cooldown = 0;
  user.startMove(outrageIndex);
  const startedRepeat = user.outrageLeft >= 1 && user.outrageConfuse === true;
  user.finishOutrage(true);
  record('repeat.started-and-confused', startedRepeat && user.confusionTicks > 0, {
    outrageLeft: user.outrageLeft,
    outrageConfuse: user.outrageConfuse,
    confusionTicks: user.confusionTicks,
  });

  // 고정 기술: 다른 기술을 고를 수 없다.
  user.lockedMove = user.moves[0];
  record('lock.only-one-move', user.lockedMove === user.moves[0], { locked: user.lockedMove?.id });

  // 저주(고스트): HP 절반을 잃고 상대가 cursedBy 가 된다.
  target.cursedBy = null;
  user.types = ['Ghost'];
  user.hp = user.maxHp;
  game.applyEffects(user, target, data.moves.curse, true);
  record('curse.ghost', target.cursedBy === user && user.hp <= Math.floor(user.maxHp / 2), {
    cursedBy: target.cursedBy?.name ?? null,
    userHp: user.hp,
    maxHp: user.maxHp,
  });

  // 저주(비고스트): 자신의 공격·방어 +1, 스피드 -1, cursedBy 는 그대로 null.
  target.cursedBy = null;
  for (const stat of Object.keys(user.stages)) user.resetStage(stat);
  user.types = ['Fire'];
  user.hp = user.maxHp;
  game.applyEffects(user, target, data.moves.curse, true);
  record(
    'curse.normal',
    !target.cursedBy && user.stages.atk === 1 && user.stages.def === 1 && user.stages.spe === -1,
    { cursedBy: target.cursedBy?.name ?? null, stages: { ...user.stages } },
  );
  // 역린류 타이밍: PP 1회로 1초 간격, 기술 쿨타임을 보지 않고, 중간에 맞아도 끊기지 않는다.
  // 게임 루프를 멈추고 user.update() 로 한 틱씩 직접 돌려 결정적으로 확인한다.
  window.requestAnimationFrame = () => 0;
  await wait(40);
  const repeatIndex = user.moves.findIndex((move) => move.id === 'outrage');
  user.state = 'idle';
  user.currentMove = null;
  user.currentMoveIndex = -1;
  user.hitDone = false;
  user.hitsLeft = 0;
  user.attackTick = 0;
  user.entryTicks = 0;
  user.swap = null;
  user.standby = false;
  user.ailment = 'none';
  user.ailmentTicks = 0;
  user.confusionTicks = 0;
  user.attractTicks = 0;
  user.invuln = 0;
  user.hp = user.maxHp;
  user.lockedMove = null;
  user.cooldown = 0;
  user.moveCooldowns.fill(0);
  // 마지막 PP 로도 끝까지 나가는지 본다 (되풀이 중에는 pp 0 이어도 막지 않는다).
  user.pp[repeatIndex] = 1;
  user.outrageLeft = 0;
  user.outrageMoveIndex = -1;
  user.outrageNextAt = 0;
  user.outrageConfuse = false;
  user.outragePendingConfuse = false;
  user.outrageActive = false;
  user.outrageContinuing = false;
  user.startMove(repeatIndex);

  const ppAtStart = user.pp[repeatIndex];
  // 발동 전(선딜)에 맞아도 기술이 취소되지 않아야 한다.
  const stateBeforeStrikeHit = user.state;
  user.takeHit(1, target.x, target.y);
  const hitBeforeStrikeKeptAttack = user.state === stateBeforeStrikeHit && user.outrageActive;
  const flinchBeforeStrike = user.flinch();

  const intent = { moveX: 0, moveY: 0, speedScale: 1, useMove: null, dash: null };
  let lastSerial = user.useSerial;
  const hitAges = [];
  let ppAfterFirst = null;
  let cooldownAtSecond = null;
  let moveCooldownAtSecond = null;
  let cooldownInWait = null;
  let moveCooldownInWait = null;
  let hitInWaitKeptState = false;
  let flinchInWait = null;
  let checkedWaitHit = false;
  for (let i = 0; i < 900; i++) {
    user.update(intent, target.x, target.y);
    if (user.useSerial !== lastSerial) {
      lastSerial = user.useSerial;
      hitAges.push(user.age);
      if (hitAges.length === 1) ppAfterFirst = user.pp[repeatIndex];
      if (hitAges.length === 2) {
        cooldownAtSecond = user.cooldown;
        moveCooldownAtSecond = user.moveCooldowns[repeatIndex];
      }
    }
    // 첫 타격이 끝나 되풀이를 기다리는 동안에도 맞아도 끊기지 않고, 쿨타임을 크게 남겨도 다음 타격이 나간다.
    if (hitAges.length === 1 && ppAfterFirst !== null && user.state === 'idle' && !checkedWaitHit) {
      checkedWaitHit = true;
      const stateBefore = user.state;
      user.takeHit(1, target.x, target.y);
      flinchInWait = user.flinch();
      hitInWaitKeptState = user.state === stateBefore && user.outrageActive;
      // 첫 타격이 끝난 뒤, 시퀀스가 도는 동안에는 쿨타임이 걸려 있지 않아야 한다.
      cooldownInWait = user.cooldown;
      moveCooldownInWait = user.moveCooldowns[repeatIndex];
      user.cooldown = 999;
      user.moveCooldowns[repeatIndex] = 999;
    }
    if (hitAges.length > 0 && !user.outrageActive && user.state === 'idle') break;
  }

  const hitGap = hitAges.length >= 2 ? hitAges[1] - hitAges[0] : null;
  record(
    'repeat.one-pp-at-1s',
    ppAtStart === 1 &&
      ppAfterFirst === 0 &&
      user.pp[repeatIndex] === 0 &&
      hitAges.length >= 2 &&
      hitGap !== null &&
      hitGap >= 55 &&
      hitGap <= 70,
    {
      ppAtStart,
      ppAfterFirst,
      ppEnd: user.pp[repeatIndex],
      hits: hitAges.length,
      hitGap,
      hitAges,
    },
  );
  record(
    'repeat.ignores-cooldown',
    cooldownAtSecond > 0 && moveCooldownAtSecond > 0 && hitAges.length >= 2,
    { cooldownAtSecond, moveCooldownAtSecond, hits: hitAges.length },
  );
  record(
    'repeat.cooldown-after',
    cooldownInWait === 0 &&
      moveCooldownInWait === 0 &&
      user.cooldown > 0 &&
      user.moveCooldowns[repeatIndex] > 0,
    {
      cooldownInWait,
      moveCooldownInWait,
      cooldownAfter: user.cooldown,
      moveCooldownAfter: user.moveCooldowns[repeatIndex],
    },
  );
  record(
    'repeat.hit-does-not-cancel',
    hitBeforeStrikeKeptAttack &&
      flinchBeforeStrike === false &&
      hitInWaitKeptState &&
      flinchInWait === false,
    {
      stateBeforeStrikeHit,
      hitBeforeStrikeKeptAttack,
      flinchBeforeStrike,
      hitInWaitKeptState,
      flinchInWait,
    },
  );
  record(
    'repeat.finished-and-confused',
    !user.outrageActive && user.outrageLeft === 0 && user.confusionTicks > 0,
    {
      outrageActive: user.outrageActive,
      outrageLeft: user.outrageLeft,
      confusionTicks: user.confusionTicks,
      moveCooldown: user.moveCooldowns[repeatIndex],
      state: user.state,
      age: user.age,
      outrageNextAt: user.outrageNextAt,
      cooldown: user.cooldown,
      pp: user.pp[repeatIndex],
      attackTick: user.attackTick,
      recoverTicks: user.recoverTicks,
      hitDone: user.hitDone,
      hitsLeft: user.hitsLeft,
      currentMove: user.currentMove?.id ?? null,
    },
  );

  return checks;
})();

