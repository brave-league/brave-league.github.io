// 회복형 운영이 쓸 만한지 (2026-10-30 사용자: 회복형은 블래키·어써러셔·누오 같은 탱탱한 포켓몬이 쓴다).
// 회복형 포켓몬 하나를 배치만 바꿔 일반 공격형 8마리(Lv.50 야생 기본 기술)와 붙인다 → 배치별 승률.
//  - atk4: 공격 4개 (기본 작전) = 비교 기준
//  - stall: 공격 1 + 맹독 + 방어류 + 회복기 (회복기 우선 작전) = 본가식 회복형
//  - stall2: 공격 2 + 맹독 + 회복기 (회복기 우선)
//  - stallAuto: stall 배치를 기본 작전으로 (작전 효과 비교)
// 양쪽 자리를 바꿔 가며, 상대마다 window.__spGames 판 (기본 8). 100초 넘으면 무승부(0.5).
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/stall-pool.png 1280 760 검증기록/probe/stall-pool.setup.js 100
(async () => {
  const result = {};
  const { Game } = await import('/src/game/game.ts');
  const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
  const { createWildOwned, buildOfOwned } = await import('/src/app/career.ts');
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 1500));
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const sprites = new Map();
  const HEAL = { range: 'auto', moves: 'heal', stance: 'normal' };
  const STALLERS = [
    { key: '0197', name: '블래키', atk4: ['foulplay', 'darkpulse', 'shadowball', 'quickattack'], stall: ['foulplay', 'toxic', 'protect', 'moonlight'], stall2: ['foulplay', 'darkpulse', 'toxic', 'moonlight'] },
    { key: '0977', name: '어써러셔', atk4: ['liquidation', 'earthquake', 'crunch', 'aquatail'], stall: ['liquidation', 'toxic', 'protect', 'recover'], stall2: ['liquidation', 'earthquake', 'toxic', 'recover'] },
    { key: '0195', name: '누오', atk4: ['earthquake', 'scald', 'aquatail', 'rockslide'], stall: ['scald', 'toxic', 'protect', 'recover'], stall2: ['earthquake', 'scald', 'toxic', 'recover'] },
  ];
  const FOES = ['0445', '0130', '0065', '0094', '0068', '0006', '0248', '0373'];
  const GAMES = Number(window.__spGames ?? 8);
  const build = async (key, moves, tactics) => {
    const entry = byKey.get(key);
    const mon = createWildOwned(entry, 50);
    if (moves) {
      mon.moves = [...moves];
      mon.pp = [];
    }
    mon.item = null;
    if (tactics) mon.tactics = tactics;
    mon.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    mon.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    if (!sprites.has(key)) sprites.set(key, await loadSpriteSet(entry));
    return { entry, sprites: sprites.get(key), shiny: false, gender: mon.gender, build: buildOfOwned(entry, mon), mega: null };
  };
  const SETS = [
    ['atk4', (s) => s.atk4, null],
    ['stall', (s) => s.stall, HEAL],
    ['stall2', (s) => s.stall2, HEAL],
    ['stallAuto', (s) => s.stall, null],
  ];
  result.table = {};
  try {
    for (const staller of STALLERS) {
      for (const [setName, movesOf, tactics] of SETS) {
        let sum = 0;
        let n = 0;
        let secs = 0;
        for (const foe of FOES) {
          for (let g = 0; g < GAMES; g++) {
            const me = await build(staller.key, movesOf(staller), tactics);
            const them = await build(foe, null, null);
            const left = g % 2 === 0;
            const game = new Game(left ? [me, them] : [them, me], () => {});
            let ticks = 0;
            while (!game.over && ticks < 6000) {
              game.step();
              ticks++;
            }
            const side = left ? 0 : 1;
            sum += !game.over || game.winnerSide === null ? 0.5 : game.winnerSide === side ? 1 : 0;
            secs += ticks / 60;
            n++;
          }
        }
        result.table[`${staller.name}|${setName}`] = { win: Math.round((sum / n) * 100), n, avgSec: Number((secs / n).toFixed(1)) };
      }
    }
  } catch (error) {
    result.error = String(error?.stack ?? error);
  }
  return { checks: { ran: Object.keys(result.table).length > 0 }, result, failed: [] };
})();
