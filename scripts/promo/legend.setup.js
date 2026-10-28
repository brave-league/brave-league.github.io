// 홍보 영상: 전설의 폼 체인지 배틀 — 주홍구슬 원시그란돈(끝의대지) vs 녹슨검 자시안(검왕).
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let t = 0; t < 200 && !window.__pbl?.startBattle; t++) await wait(50);
  const pbl = window.__pbl;
  const byKo = (ko) => pbl.roster.find((e) => e.ko === ko && e.key === e.no);
  const pick = (ko, moves, item = null) => {
    const entry = byKo(ko);
    const build = pbl.defaultBuild(entry);
    build.level = 80;
    build.moves = moves;
    build.item = item;
    return { entry, build, shiny: false, gender: 'none' };
  };
  await pbl.startBattle(
    { members: [pick('그란돈', ['precipiceblades', 'eruption', 'stoneedge', 'firepunch'], 'redorb')], control: 'ai', autoSend: true, mega: 'auto' },
    { members: [pick('자시안', ['behemothblade', 'playrough', 'closecombat', 'swordsdance'], 'rustedsword')], control: 'ai', autoSend: true, mega: 'auto' },
  );
  await wait(2600);
  return { ok: true, fighters: pbl.game.fighters.map((f) => f.entry.ko) };
})();
