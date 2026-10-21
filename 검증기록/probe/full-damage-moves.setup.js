// 최대 HP 비례 대가를 내는 공격기 4개(철제광선·클로로블라스트·깜짝헤드·발버둥)는 피해 배율(0.19)을 받지 않고
// 원작 그대로의 피해를 주는지(src/game/fullDamage.ts · hit.ts), 대가와 일반 반동은 그대로인지 본다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/full-damage-moves.png 1280 760 검증기록/probe/full-damage-moves.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const pbl = window.__pbl;
  const { hitInfo } = await import('/src/game/hit.ts');
  const { DATA } = await import('/src/game/data.ts');
  const { STATS } = await import('/src/game/stats.ts');
  const { moveDescription } = await import('/src/game/moveText.ts');
  const mk = (id) => {
    const entry = pbl.roster.find((e) => e.dataId === id);
    return { entry, build: pbl.defaultBuild(entry), shiny: false, gender: 'male' };
  };
  // 불꽃 타입이 노말 타입 기술을 써도 자속이 붙지 않게 (발버둥/몸통박치기 비교) 파이리 → 이상해씨
  await pbl.startBattle(
    { members: [mk('charmander')], control: 'manual', autoSend: true, mega: 'select' },
    { members: [mk('bulbasaur')], control: 'manual', autoSend: true, mega: 'select' },
  );
  await wait(800);
  const game = pbl.game;
  game.step = () => {};
  const [user, target] = game.fighters;
  const mod = (id) => hitInfo(user, target, DATA.moves[id]).modifier;
  const want = 1 / STATS.damageScale;
  // 같은 타입·분류의 보통 기술과 짝지어 modifier 비율을 본다 (위력 차는 modifier 에 없다)
  const pairs = [
    ['steelbeam', 'flashcannon'],
    ['chloroblast', 'energyball'],
    ['mindblown', 'flamethrower'],
    ['struggle', 'tackle'],
  ];
  result.ratios = pairs.map(([full, normal]) => [full, Math.round((mod(full) / mod(normal)) * 1000) / 1000]);
  checks.fullDamage = result.ratios.every(([, r]) => Math.abs(r - want) < 0.01);
  // 일반 반동기는 그대로 (배율 1, 반동 비율 1/3)
  checks.recoilMoveScaled = Math.abs(mod('doubleedge') / mod('tackle') - 1) < 1e-6 && Math.abs(DATA.moves.doubleedge.recoil - 0.33) < 0.01;
  // 대가는 원작 그대로: 철제광선 최대 HP 50%, 발버둥 25%
  const cost = (id) => {
    user.hp = user.maxHp;
    game.paySelfDamage(user, DATA.moves[id]);
    return user.maxHp - user.hp;
  };
  result.costs = { steelbeam: [cost('steelbeam'), Math.ceil(user.maxHp * 0.5)], struggle: [cost('struggle'), Math.ceil(user.maxHp * 0.25)] };
  checks.costUnchanged = result.costs.steelbeam[0] === result.costs.steelbeam[1] && result.costs.struggle[0] === result.costs.struggle[1];
  user.hp = user.maxHp;
  // 설명 문구
  checks.description = ['steelbeam', 'chloroblast', 'mindblown', 'struggle'].every((id) => moveDescription(DATA.moves[id]).includes('원작 그대로의 피해'));
  checks.otherDescription = !moveDescription(DATA.moves.doubleedge).includes('원작 그대로의 피해');
  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
