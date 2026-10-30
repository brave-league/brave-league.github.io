// 지금 딜량이 원작에 비해 어느 정도인지 (2026-10-30 사용자: 회복기·지속 데미지를 그 비율만큼 올리려고).
// 원작 1턴 = 이 게임의 turnTicks(300틱 = 5초, 상태이상·지속 피해 간격). 원작에서는 한 턴에 서로 한 번씩 친다.
// 이 게임 한 방 = 원작 한 방 × damageScale. 그래서 '원작 대비 딜량' = (5초 동안 맞힌 공격 수) × damageScale.
// 화면 없이 Game.step()(60틱/초) AI 대 AI 로 돌려, 각 쪽이 살아 있는 동안 HP 가 깎인 횟수(= 맞은 공격, 지속 피해 틱은 뺌)를 센다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/damage-vs-original.png 1280 760 검증기록/probe/damage-vs-original.setup.js 100
(async () => {
  const result = {};
  const { STATS } = await import('/src/game/stats.ts');
  const { Game } = await import('/src/game/game.ts');
  const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
  const { createWildOwned, buildOfOwned } = await import('/src/app/career.ts');
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await new Promise((r) => setTimeout(r, 50));
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const fighter = async (key, level) => {
    const entry = byKey.get(key);
    const mon = createWildOwned(entry, level);
    return { entry, sprites: await loadSpriteSet(entry), shiny: false, gender: mon.gender, build: buildOfOwned(entry, mon), mega: null };
  };
  const TURN = STATS.turnTicks;
  const duel = async (a, b, level) => {
    const game = new Game([await fighter(a, level), await fighter(b, level)], () => {});
    const mons = () => [game.teams[0][0], game.teams[1][0]];
    let last = mons().map((m) => m.hp);
    let hits = [0, 0];
    let alive = [0, 0];
    let ticks = 0;
    while (!game.over && ticks < 6000) {
      game.step();
      ticks++;
      const now = mons();
      now.forEach((m, i) => {
        if (m.hp > 0) alive[i]++;
        // 지속 피해(상태이상·씨뿌리기 등)는 turnTicks 마다 한 번이라 그 틱의 깎임은 빼기 어렵다 → 상태이상이 없을 때만 센다
        if (m.hp < last[i] && !m.ailment && !m.seededBy) hits[1 - i]++;
      });
      last = now.map((m) => m.hp);
    }
    return { ticks, hits, alive };
  };
  const pairs = [
    ['0025', '0025'], ['0006', '0009'], ['0003', '0006'], ['0445', '0445'], ['0248', '0149'],
    ['0094', '0065'], ['0068', '0130'], ['0143', '0112'], ['0282', '0376'], ['0373', '0350'],
  ];
  const rows = [];
  let hitSum = 0;
  let turnSum = 0;
  let secSum = 0;
  for (const [a, b] of pairs) {
    for (let g = 0; g < 3; g++) {
      const r = await duel(a, b, 50);
      // 각 쪽: 상대가 살아 있던 시간 동안 맞힌 수 / 원작 턴 수
      const turnsA = r.alive[1] / TURN;
      const turnsB = r.alive[0] / TURN;
      hitSum += r.hits[0] + r.hits[1];
      turnSum += turnsA + turnsB;
      secSum += r.ticks / 60;
      rows.push(`${a}v${b}: ${(r.ticks / 60).toFixed(1)}s hits ${r.hits.join('/')}`);
    }
  }
  const hitsPerTurn = hitSum / turnSum;
  result.rows = rows;
  result.damageScale = STATS.damageScale;
  result.healScale = STATS.healScale;
  result.turnSeconds = TURN / 60;
  result.hitsPerTurn = Number(hitsPerTurn.toFixed(2));
  result.ratioToOriginal = Number((hitsPerTurn * STATS.damageScale).toFixed(2));
  result.avgSeconds = Number((secSum / rows.length).toFixed(1));
  result.avgTurns = Number((secSum / rows.length / (TURN / 60)).toFixed(1));
  return { checks: { ran: rows.length > 0 }, result, failed: [] };
})();
