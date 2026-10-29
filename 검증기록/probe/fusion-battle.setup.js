// 합체한 모습으로 배틀 (2026-10-29): 백마·흑마 탄 버드렉스 vs 블랙·화이트큐레무 (둘 다 AI).
// 그림(걸음 한 장으로 지은 모션)이 뜨는지 · 특성(혼연일체·터보블레이즈·테라볼티지)이 붙는지 · 전용기를 쓰는지 · 오류 없음.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/fusion-battle.png 1280 720 검증기록/probe/fusion-battle.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const errors = [];
  const origErr = console.error;
  console.error = (...a) => { errors.push(a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 300)); origErr(...a); };
  for (let t = 0; t < 200 && !window.__pbl?.startBattle; t++) await wait(50);
  const pbl = window.__pbl;
  const byKey = (key) => pbl.roster.find((e) => e.key === key);
  const pick = (key, moves) => {
    const entry = byKey(key);
    const build = pbl.defaultBuild(entry);
    build.level = 70;
    build.moves = moves;
    build.item = null;
    return { entry, build, shiny: false, gender: 'none' };
  };
  const team = (members) => ({ members, control: 'ai', autoSend: true, mega: 'auto' });
  await pbl.startBattle(
    team([pick('0898-0001', ['glaciallance', 'highhorsepower', 'trickroom', 'psychic']), pick('0898-0002', ['astralbarrage', 'psyshock', 'nastyplot', 'gigadrain'])]),
    team([pick('0646-0001', ['fusionbolt', 'freezeshock', 'dragonclaw', 'icebeam']), pick('0646-0002', ['fusionflare', 'iceburn', 'dracometeor', 'earthpower'])]),
  );
  await wait(3500);
  const g = pbl.game;
  const fighters = g.fighters.map((f) => f && { key: f.entry.key, ko: f.entry.ko, ability: f.ability, hp: f.hp });
  const squads = g.squads?.map((s) => s.members?.map((m) => `${m.entry?.key}:${m.ability ?? m.build?.ability ?? ''}`)) ?? null;
  return { fighters, squads, abilities: g.fighters.map((f) => f?.ability), errors: errors.slice(0, 8) };
})();
