// 2026-10-31 제보: 잠든 포켓몬이 잠꼬대를 아예 쓰지 않는다.
// 실제 배틀 루프에서 잠든 쪽이 기술을 시작하는지, AI 가 잠꼬대를 고르는지, 잠꼬대 효과 자체는 도는지 확인한다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/sleep-talk.png 1280 720 검증기록/probe/sleep-talk.setup.js 800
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
    const data = pbl.data;
    const roster = pbl.roster;
    const ai = await import('/src/game/ai.ts');
    const find = (ko) => roster.find((entry) => entry.ko === ko);
    const make = (entry, moves) => {
      const build = pbl.defaultBuild(entry);
      build.moves = moves;
      return { entry, build, shiny: false, gender: 'none' };
    };
    const a = find('리자몽') ?? roster[0];
    const b = find('이상해꽃') ?? roster[1];
    const left = {
      members: [make(a, ['sleeptalk', 'tackle', 'growl', 'ember'])],
      control: 'ai',
      autoSend: true,
      mega: 'ai',
      noSwitch: true,
    };
    const right = {
      members: [make(b, ['growl', 'tackle', 'ember', 'sleeptalk'])],
      control: 'ai',
      autoSend: true,
      mega: 'ai',
      noSwitch: true,
    };
    await pbl.startBattle(left, right, () => {});
    const game = await until(() => (pbl.game?.teams[0][0] ? pbl.game : null), 15000);
    const user = game.teams[0][0];
    const foe = game.teams[1][0];

    // 화면의 자동 진행을 멈추고 한 틱씩 직접 돌린다.
    window.requestAnimationFrame = () => 0;
    await wait(150);
    // 교체 연출·등장 딜레이가 끝난 뒤부터 잰다 (그동안에는 다른 기술처럼 시작하지 않는 것이 맞다).
    for (let i = 0; i < 180 && (user.swapping || user.entryTicks > 0); i++) game.step();

    const stIndex = user.moves.findIndex((move) => move.id === 'sleeptalk');
    const tackleIndex = user.moves.findIndex((move) => move.id === 'tackle');

    // 잠꼬대 해석과 '잠들었을 때만 쓸 수 있다'는 규칙은 정상이다.
    checks.parsed = data.moves.sleeptalk?.sleepTalk === true;
    info.moveIds = user.moves.map((move) => move.id);
    info.sleepTalkFlag = user.moves[stIndex]?.sleepTalk === true;
    info.ailmentBefore = user.ailment;
    info.usableAwakeResult = user.usableNow(user.moves[stIndex]);
    checks.usableAwake = user.usableNow(user.moves[stIndex]) === false;
    user.ailment = 'slp';
    user.ailmentTicks = 3000;
    checks.usableAsleep = user.usableNow(user.moves[stIndex]) === true;
    info.stIndex = stIndex;
    info.ailment = user.ailment;

    // 실제 배틀: 잠든 뒤 첫 틱에 AI 가 무엇을 고르는지, 그 뒤 기술이 시작되는지 본다.
    // 공격 피해가 잠꼬대 점수보다 작아지도록 HP 를 크게 두어, AI 가 고를 수 있으면 반드시 잠꼬대를 고르게 한다.
    user.maxHp = 100000;
    user.hp = 100000;
    foe.maxHp = 100000;
    foe.hp = 100000;
    user.pp = user.pp.map((pp, i) => (i === stIndex ? 99 : i === tackleIndex ? 5 : 0));
    foe.pp = foe.pp.map(() => 0);
    user.state = 'idle';
    user.cooldown = 0;
    user.moveCooldowns.fill(0);
    user.entryTicks = 0;
    const sleepTalkPpBefore = user.pp[stIndex];
    const tacklePpBefore = user.pp[tackleIndex];
    const firstIntent = ai.decide(user, foe);
    info.firstIntent = firstIntent.useMove;
    checks.aiPicksSleepTalk = firstIntent.useMove === stIndex;

    user.update(firstIntent, foe.x, foe.y);
    info.stateAfterOneTick = user.state;
    checks.startsWhileAsleep = user.state === 'attack' && user.currentMove?.id === 'sleeptalk';

    let usesWhileAsleep = 0;
    let sleepTalkUses = 0;
    let otherUsesWhileAsleep = 0;
    const usedMoves = [];
    for (let i = 0; i < 1000; i++) {
      const serial = user.useSerial;
      const wasAsleep = user.ailment === 'slp';
      game.step();
      if (user.useSerial !== serial) {
        if (wasAsleep) {
          usesWhileAsleep++;
          usedMoves.push(user.currentMove?.id ?? null);
          if (user.currentMove?.id === 'sleeptalk') sleepTalkUses++;
          else otherUsesWhileAsleep++;
        }
      }
    }
    info.usesWhileAsleep = usesWhileAsleep;
    info.sleepTalkUses = sleepTalkUses;
    info.otherUsesWhileAsleep = otherUsesWhileAsleep;
    info.usedMoves = usedMoves;
    info.sleepTalkPpBefore = sleepTalkPpBefore;
    info.sleepTalkPpAfter = user.pp[stIndex];
    info.tacklePpBefore = tacklePpBefore;
    info.tacklePpAfter = user.pp[tackleIndex];
    info.stateAtEnd = user.state;
    info.ailmentAtEnd = user.ailment;
    checks.sleepTalkUsed = sleepTalkUses > 0 && otherUsesWhileAsleep === 0;
    checks.onlySleepTalkPpUsed = user.pp[stIndex] < sleepTalkPpBefore && user.pp[tackleIndex] === tacklePpBefore;

    // 효과 자체: 잠든 채로 기술 시작을 직접 걸면 잠꼬대가 다른 기술을 골라 낸다.
    // (게임 루프가 이 시작을 해 주지 못한다는 것이 위의 원인이다.)
    user.state = 'idle';
    user.currentMove = null;
    user.currentMoveIndex = -1;
    user.hitDone = false;
    user.hitsLeft = 0;
    user.attackTick = 0;
    user.entryTicks = 0;
    user.ailment = 'slp';
    user.ailmentTicks = 3000;
    user.cooldown = 0;
    user.moveCooldowns.fill(0);
    user.pp[stIndex] = 5;
    user.pp[tackleIndex] = 5;
    const foeHpBefore = foe.hp;
    const forcedTacklePpBefore = user.pp[tackleIndex];
    // 실제 전투에서 이미 tackle 이 lastMoveUsed 로 남아 있으므로 지우고 새 타격을 기다린다.
    game.lastMoveUsed = null;
    user.startMove(stIndex);
    const startedState = user.state;
    for (let i = 0; i < 90 && game.lastMoveUsed?.id !== 'tackle'; i++) {
      game.step();
    }
    info.forced = {
      startedState,
      lastMoveUsed: game.lastMoveUsed?.id ?? null,
      foeDamage: foeHpBefore - foe.hp,
      tacklePpBefore: forcedTacklePpBefore,
      tacklePpAfter: user.pp[tackleIndex],
      sleepTalkPp: user.pp[stIndex],
    };
    checks.forcedEngineWorks =
      startedState === 'attack' &&
      game.lastMoveUsed?.id === 'tackle' &&
      foe.hp < foeHpBefore &&
      user.pp[tackleIndex] === forcedTacklePpBefore;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return {
    checks,
    info,
    failed: Object.entries(checks)
      .filter(([, value]) => !value)
      .map(([key]) => key),
  };
})();
