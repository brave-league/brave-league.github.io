// 자폭기를 쓰자마자 상대 체력은 그대로인 채 기절하던 문제 재현·확인 (2026-10-29 제보, 1대1).
// 개발 서버 http://127.0.0.1:5173/?skipLogin=1 콘솔에서 fetch→eval. 실제 AI 배틀을 짝마다 20판 돌린다 (자폭할 쪽 HP 20% 로 시작).
// 고치기 전: 꼬마돌→리자몽 12번 중 0번, 또가스→개굴닌자 15번 중 1번만 피해가 들어갔다
//   — 파동이 퍼지는 몇 틱 사이 자신이 상대 공격에 먼저 쓰러져 checkFaints 가 파동을 지웠다.
// 고친 뒤: 모든 짝에서 cast === landed === damageThenFaintOrder (피해 → 기절 순서).
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 300 && !window.__pbl?.startBattle; i++) await wait(100);
  const pbl = window.__pbl;
  const entryKo = (ko) => pbl.roster.find((e) => e.ko === ko);
  const team = (ko, moves) => {
    const entry = entryKo(ko);
    const build = pbl.defaultBuild(entry);
    if (moves) build.moves = moves.slice();
    return { members: [{ entry, build, shiny: false, gender: 'none' }], control: 'ai', autoSend: true, mega: 'ai' };
  };
  const pairs = [
    ['꼬마돌', ['explosion', 'tackle'], '리자몽'],
    ['또가스', ['explosion', 'sludgebomb'], '개굴닌자'],
    ['또가스', ['explosion', 'sludgebomb'], '루카리오'],
    ['꼬마돌', ['explosion', 'tackle'], '피카츄'],
    ['찌리리공', ['selfdestruct', 'thunderbolt'], '한카리아스'],
  ];
  const out = {};
  for (const [uko, umoves, fko] of pairs) {
    await pbl.startBattle(team(uko, umoves), team(fko, null));
    const game = pbl.game;
    const s = { cast: 0, landed: 0, erasedNoDamage: 0, damageThenFaintOrder: 0 };
    for (let run = 0; run < 20; run++) {
      game.reset();
      const user = game.fighters[0];
      user.hp = Math.max(1, Math.floor(user.maxHp * 0.2));
      let seen = false;
      let landed = false;
      const order = [];
      const fire = game.fireWave.bind(game);
      game.fireWave = (...a) => { if (a[2]?.selfDamage >= 1 && a[0] === user) seen = true; return fire(...a); };
      const hit = game.applyDamagingHit.bind(game);
      game.applyDamagingHit = (...a) => { if (a[2]?.selfDamage >= 1) { landed = true; order.push(`hit:${user.alive}`); } return hit(...a); };
      const pay = game.paySelfDamage.bind(game);
      game.paySelfDamage = (...a) => { if (a[1]?.selfDamage >= 1) order.push('faint'); return pay(...a); };
      for (let t = 0; t < 6000 && !game.over; t++) game.step();
      delete game.fireWave;
      delete game.applyDamagingHit;
      delete game.paySelfDamage;
      if (seen) s.cast++;
      if (landed) s.landed++;
      if (seen && !landed) s.erasedNoDamage++;
      if (order[0] === 'hit:true' && order[1] === 'faint') s.damageThenFaintOrder++;
    }
    out[`${uko}→${fko}`] = s;
  }
  const failed = Object.entries(out).filter(([, s]) => s.erasedNoDamage > 0 || s.damageThenFaintOrder !== s.cast).map(([k]) => k);
  return { out, failed };
})();
