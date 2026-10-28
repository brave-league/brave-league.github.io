// 홍보 영상: 실시간 배틀 (리자몽 vs 갸라도스 등, 둘 다 AI). 기술 이펙트가 잘 보이는 기술로.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let t = 0; t < 200 && !window.__pbl?.startBattle; t++) await wait(50);
  const pbl = window.__pbl;
  const byKo = (ko) => pbl.roster.find((e) => e.ko === ko && e.key === e.no);
  const pick = (ko, moves, item = null) => {
    const entry = byKo(ko);
    const build = pbl.defaultBuild(entry);
    build.level = 60;
    build.moves = moves;
    build.item = item;
    return { entry, build, shiny: false, gender: 'none' };
  };
  const team = (members) => ({ members, control: 'ai', autoSend: true, mega: 'auto' });
  await pbl.startBattle(
    team([pick('리자몽', ['flamethrower', 'airslash', 'dragonpulse', 'heatwave']), pick('루카리오', ['aurasphere', 'flashcannon', 'closecombat', 'dragonpulse'])]),
    team([pick('갸라도스', ['waterfall', 'icefang', 'hurricane', 'thunderbolt']), pick('님피아', ['moonblast', 'hypervoice', 'shadowball', 'calmmind'])]),
  );
  await wait(2500);
  return { ok: true, fighters: pbl.game.fighters.map((f) => f.entry.ko) };
})();
