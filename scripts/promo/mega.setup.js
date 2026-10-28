// 홍보 영상: 메가진화 (메가리자몽X). 배틀이 시작되고 잠시 뒤 메가진화를 걸고 바로 찍기 시작한다.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let t = 0; t < 200 && !window.__pbl?.startBattle; t++) await wait(50);
  const pbl = window.__pbl;
  const byKo = (ko) => pbl.roster.find((e) => e.ko === ko && e.key === e.no);
  const pick = (ko, moves, item = null) => {
    const entry = byKo(ko);
    const build = pbl.defaultBuild(entry);
    build.level = 70;
    build.moves = moves;
    build.item = item;
    return { entry, build, shiny: false, gender: 'none' };
  };
  await pbl.startBattle(
    { members: [pick('리자몽', ['flareblitz', 'dragonclaw', 'thunderpunch', 'earthquake'], 'charizarditex')], control: 'ai', autoSend: true, mega: 'select' },
    { members: [pick('한카리아스', ['dragonclaw', 'earthquake', 'stoneedge', 'firefang'])], control: 'ai', autoSend: true, mega: 'select' },
  );
  await wait(1800);
  pbl.game.requestMega(0);
  await wait(150);
  return { ok: true };
})();
