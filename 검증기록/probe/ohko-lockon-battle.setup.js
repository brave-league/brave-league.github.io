// 일격기 피해 · 록온 명중 판정을 실제 배틀 객체로 검증한다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/ohko-lockon-battle.png 1400 900 검증기록/probe/ohko-lockon-battle.setup.js 500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  for (let tries = 0; tries < 40 && !window.__pbl; tries++) await wait(100);
  const pbl = window.__pbl;
  const roster = pbl.roster;
  const data = pbl.data;
  const find = (id) => roster.find((entry) => entry.dataId === id);
  const make = (entry, moves, ability = null) => {
    const build = pbl.defaultBuild(entry);
    build.moves = moves;
    if (ability) build.ability = ability;
    return { entry, build, shiny: false, gender: 'none' };
  };
  const kingler = find('kingler');
  const machamp = find('machamp');
  const lapras = find('lapras');
  if (!kingler || !machamp || !lapras) return { setup: { pass: false, detail: 'roster' } };

  const left = {
    members: [make(kingler, ['guillotine', 'sheercold', 'thunder', 'tackle'], 'hypercutter')],
    control: 'manual',
    autoSend: true,
    mega: 'auto',
  };
  const right = {
    members: [make(machamp, ['tackle'], 'guts')],
    control: 'manual',
    autoSend: true,
    mega: 'auto',
  };
  await pbl.startBattle(left, right);
  for (let tries = 0; tries < 40 && !(pbl.game && pbl.game.teams[0][0]); tries++) await wait(100);
  const game = pbl.game;
  const user = game.teams[0][0];
  const target = game.teams[1][0];
  record('battle.started', Boolean(user && target), {
    phase: game.phase,
    user: user?.moves.map((move) => move.id),
    target: target?.moves.map((move) => move.id),
  });

  // 1) 일격기: 맞으면 상대의 남은 HP 가 전부 사라진다.
  target.hp = target.maxHp;
  game.applyDamagingHit(user, target, data.moves.guillotine, user.x, user.y, false, 0);
  record('battle.ohko-damage', target.hp === 0, {
    hp: target.hp,
    maxHp: target.maxHp,
    types: target.types,
  });

  // 2) 절대영도는 얼음타입에게 통하지 않는다.
  target.hp = target.maxHp;
  target.types = ['Ice'];
  game.applyDamagingHit(user, target, data.moves.sheercold, user.x, user.y, false, 0);
  record('battle.sheercold-ice', target.hp === target.maxHp, {
    hp: target.hp,
    maxHp: target.maxHp,
    types: target.types,
  });

  // 3) 록온: 다음 기술 하나를 확정 명중으로 만들고 바로 소모된다.
  target.types = ['Fighting'];
  target.hp = target.maxHp;
  const oldRandom = Math.random;
  Math.random = () => 0.99; // 70% 기술이 빗나갈 값
  user.lockOnTicks = 600;
  user.lockOnTarget = target;
  const lockedHit = game.rollAccuracy(user, target, data.moves.thunder);
  const afterLock = user.lockOnTicks;
  const nextHit = game.rollAccuracy(user, target, data.moves.thunder);
  Math.random = oldRandom;
  record('battle.lockon-hit', lockedHit && afterLock === 0 && !nextHit, {
    lockedHit,
    afterLock,
    nextHit,
  });

  // 4) 록온은 일격기의 명중률도 확정으로 만든다 (다만 레벨·타입 제한은 그대로).
  user.lockOnTicks = 600;
  user.lockOnTarget = target;
  Math.random = () => 0.99;
  const lockedOhko = game.rollAccuracy(user, target, data.moves.guillotine);
  Math.random = oldRandom;
  record('battle.lockon-ohko', lockedOhko && user.lockOnTicks === 0, {
    lockedOhko,
    lockOnTicks: user.lockOnTicks,
  });

  return checks;
})();
