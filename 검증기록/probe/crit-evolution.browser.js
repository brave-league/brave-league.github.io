// 가라르파오리 → 창파나이트: 한 판 안에서 급소 3번 (2026-10-29). 개발 서버 http://127.0.0.1:5173/?skipLogin=1 콘솔에서 fetch→eval.
// 1) 배틀: 대파 지닌 Lv.100 가라르파오리 vs 3마리 — 급소 수가 상대가 쓰러져도 판 끝까지 쌓이고, 세이브 개체 id 가 배틀 포켓몬까지 온다.
// 2) 세이브: 2번이면 그대로, 3번이면 critEvolveReady + 진화 알림 → 창파나이트로 진화하면 표시 지움. 그냥 파오리는 해당 없음.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 300 && !window.__pbl?.startBattle; i++) await wait(100);
  const pbl = window.__pbl;
  const checks = {};
  const byKo = (ko) => pbl.roster.find((e) => e.ko === ko);
  const pick = (ko, moves, extra = {}) => {
    const entry = byKo(ko);
    const build = pbl.defaultBuild(entry);
    if (moves) build.moves = moves;
    return { entry, build, shiny: false, gender: 'none', ...extra };
  };
  const fdPick = pick('가라르파오리', ['leafblade', 'brickbreak', 'nightslash', 'slash'], { ownedId: 'test-owned-1' });
  fdPick.build.item = 'leek';
  fdPick.build.level = 100;
  await pbl.startBattle(
    { members: [fdPick], control: 'ai', autoSend: true, mega: 'ai' },
    { members: [pick('꼬렛', null), pick('구구', null), pick('캐터피', null)], control: 'ai', autoSend: true, mega: 'ai' },
  );
  const game = pbl.game;
  const me = game.teams[0][0];
  const atFaint = [];
  let downs = 0;
  for (let t = 0; t < 20000 && !game.over; t++) {
    game.step();
    const now = game.teams[1].filter((m) => !m.alive).length;
    if (now !== downs) { atFaint.push(me.critsLanded); downs = now; }
  }
  checks.ownedIdReachesBattle = me.ownedId === 'test-owned-1';
  checks.critsNotResetOnFoeFaint = atFaint.every((v, i) => i === 0 || v >= atFaint[i - 1]) && me.critsLanded >= atFaint[0];

  const evo = await import('/src/app/evolution.ts');
  const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
  const byKey = new Map(pbl.roster.map((e) => [e.key, e]));
  const galar = pbl.roster.find((e) => e.dataId === 'farfetchdgalar');
  const plain = pbl.roster.find((e) => e.dataId === 'farfetchd');
  const c0 = createStarterCareer('하나', byKey.get('0004'), new Date(), 'female');
  const fd = { ...createWildOwned(galar, 30), id: 'fd-1' };
  const fdPlain = { ...createWildOwned(plain, 30), id: 'fd-plain' };
  const career = { ...c0, owned: [...c0.owned, fd, fdPlain] };
  checks.noEvolveBefore = evo.evolutionTarget(galar, fd, byKey) === null;
  checks.twoCritsNothing = evo.recordCritEvolution(career, byKey, new Map([['fd-1', 2]])) === career;
  const three = evo.recordCritEvolution(career, byKey, new Map([['fd-1', 3], ['fd-plain', 5]]));
  const fd3 = three.owned.find((m) => m.id === 'fd-1');
  const plain3 = three.owned.find((m) => m.id === 'fd-plain');
  checks.threeCritsReady = fd3.critEvolveReady === true && evo.activeNotices(galar, fd3, byKey).includes('evolve');
  checks.targetSirfetchd = evo.evolutionTarget(galar, fd3, byKey)?.dataId === 'sirfetchd';
  checks.plainFarfetchdUnaffected = !plain3.critEvolveReady && evo.evolutionTarget(plain, plain3, byKey) === null;
  const after = evo.evolveOwned(three, byKey, 'fd-1')?.career.owned.find((m) => m.id === 'fd-1');
  checks.evolvesAndClears = byKey.get(after?.speciesKey)?.dataId === 'sirfetchd' && after.critEvolveReady === undefined;
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), atFaint, total: me.critsLanded };
})();
