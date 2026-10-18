// 지속시간 '영구' · 교체 모션 중 시전 금지 · 시작 거리 2배 검증.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/permanent-swap-gap.png 1400 900 검증기록/probe/permanent-swap-gap.setup.js 800
// 이 프로브는 지속시간을 저장하지 않는다. 값을 직접 바꿨다가 원래 값으로 되돌린다.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  for (let tries = 0; tries < 40 && !window.__pbl; tries++) await wait(100);
  const pbl = window.__pbl;
  const durations = await import('/src/game/durations.ts');

  // 1) 저장 표식(-1)과 게임 안의 영구 틱 값이 서로 오가는지
  record(
    'normalize.scalar',
    durations.normalizeDuration('weatherTicks', -1) === durations.PERMANENT_TICKS,
    durations.normalizeDuration('weatherTicks', -1),
  );
  record(
    'normalize.range',
    Array.isArray(durations.normalizeDuration('sleepTicks', -1)) &&
      durations.normalizeDuration('sleepTicks', -1)[0] === durations.PERMANENT_TICKS &&
      durations.normalizeDuration('sleepTicks', -1)[1] === durations.PERMANENT_TICKS,
    durations.normalizeDuration('sleepTicks', -1),
  );
  record(
    'serialize.scalar',
    durations.serializeDuration(durations.PERMANENT_TICKS) === -1,
    durations.serializeDuration(durations.PERMANENT_TICKS),
  );
  record(
    'serialize.range',
    durations.serializeDuration([durations.PERMANENT_TICKS, durations.PERMANENT_TICKS]) === -1,
    durations.serializeDuration([durations.PERMANENT_TICKS, durations.PERMANENT_TICKS]),
  );

  // 2) 패널의 영구 체크 표시 (저장은 하지 않는다)
  const beforeWeather = durations.durationValue('weatherTicks');
  durations.setDuration('weatherTicks', durations.PERMANENT_TICKS);
  const open = document.querySelector('.btn-dev');
  open?.click();
  for (let tries = 0; tries < 40 && !document.querySelector('.dev-tabs'); tries++) await wait(100);
  [...document.querySelectorAll('.dev-tabs button')]
    .find((button) => button.textContent === '지속시간')
    ?.click();
  await wait(100);
  const weatherRow = [...document.querySelectorAll('.dev-duration-row')].find(
    (row) => row.querySelector('.dev-duration-label')?.textContent === '날씨',
  );
  const box = weatherRow?.querySelector('.dev-duration-permanent-box');
  const number = weatherRow?.querySelector('input.num');
  record(
    'panel.permanent',
    Boolean(weatherRow) && box?.checked === true && number?.disabled === true,
    {
      checked: box?.checked ?? null,
      disabled: number?.disabled ?? null,
      rows: document.querySelectorAll('.dev-duration-row').length,
    },
  );
  record(
    'stats.permanent',
    durations.isPermanentDuration(durations.durationValue('weatherTicks')),
    durations.durationValue('weatherTicks'),
  );
  // 원래 값으로 되돌린다 (저장하지 않았으므로 파일은 그대로다).
  durations.setDuration('weatherTicks', beforeWeather);

  // 3) 시작 거리 2배 + 교체 연출 중 기술 시작 차단
  const roster = pbl.roster;
  const find = (id) => roster.find((entry) => entry.dataId === id);
  const make = (entry) => ({ entry, build: pbl.defaultBuild(entry), shiny: false, gender: 'none' });
  const leftEntry = find('charizard');
  const rightEntry = find('blastoise');
  if (!leftEntry || !rightEntry) return checks;
  await pbl.startBattle(
    { members: [make(leftEntry)], control: 'manual', autoSend: true, mega: 'auto' },
    { members: [make(rightEntry)], control: 'manual', autoSend: true, mega: 'auto' },
  );
  for (let tries = 0; tries < 40 && !(pbl.game && pbl.game.fighters[0]); tries++) await wait(100);
  const game = pbl.game;
  const startGap = Math.abs(game.startPos[1][0] - game.startPos[0][0]);
  record('start.gap', startGap === 920, { startGap, startPos: game.startPos });

  const user = game.fighters[0];
  const target = game.fighters[1];
  // 개전 방출 연출이 실제로 걸려 있는지
  record('swap.release', user.swapping === true, {
    swap: user.swap,
    state: user.state,
  });

  // 교체 연출 중에는 같은 지시를 줘도 기술을 시작하지 않아야 한다.
  user.swap = { kind: 'release', tick: 0, wait: 0 };
  user.state = 'idle';
  user.entryTicks = 0;
  user.cooldown = 0;
  user.moveCooldowns = user.moveCooldowns.map(() => 0);
  user.pp[0] = Math.max(1, user.pp[0]);
  user.update(
    { moveX: 0, moveY: 0, speedScale: 1, useMove: 0, dash: null },
    target.x,
    target.y,
  );
  const blocked = user.state !== 'attack';
  // 연출을 지우면 같은 지시로 기술을 시작한다 (막는 조건이 연출뿐인지 확인).
  user.swap = null;
  user.state = 'idle';
  user.update(
    { moveX: 0, moveY: 0, speedScale: 1, useMove: 0, dash: null },
    target.x,
    target.y,
  );
  const allowed = user.state === 'attack';
  user.cancelMove();
  record('swap.blocks-attack', blocked && allowed, {
    blockedState: blocked ? 'not-attack' : user.state,
    allowed,
  });

  return checks;
})();
