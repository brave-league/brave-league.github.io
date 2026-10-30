// 지속 피해·지속 회복·회복기 균형 (2026-10-30, 사용자: 딜량이 바뀐 만큼 회복기·맹독 같은 지속 데미지를 다시 보자).
// stats.ts 주석의 예전 방식 그대로: 같은 포켓몬끼리(Lv.50) 붙여, A 는 4번째 칸에 그 효과 기술(또는 먹다남은음식),
// B 는 4번째 칸에 보통 공격(박치기)을 넣고 승률을 잰다. 예전 목표는 '55% 안팎'(쓸 만하지만 압도적이지 않게).
// 값 묶음: 지금 값(게임이 읽은 STATS 그대로) / 원작 값. 화면 없이 Game.step()(60틱/초), 100초 넘으면 무승부(0.5).
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/residual-balance.png 1280 760 검증기록/probe/residual-balance.setup.js 100
(async () => {
  const result = {};
  const { STATS } = await import('/src/game/stats.ts');
  const { Game } = await import('/src/game/game.ts');
  const { TACTIC_TUNING } = await import('/src/game/tactics.ts');
  const tuningBefore = { ...TACTIC_TUNING };
  const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
  const { createWildOwned, buildOfOwned } = await import('/src/app/career.ts');
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 1500)); // durations.json(개발자 설정 덮어쓰기)이 STATS 에 들어갈 때까지
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const sprites = new Map();
  const spriteOf = async (entry) => {
    if (!sprites.has(entry.key)) sprites.set(entry.key, await loadSpriteSet(entry));
    return sprites.get(entry.key);
  };
  // 효과에 면역이 없는 타입으로 (풀 = 씨뿌리기, 불꽃 = 화상, 독·강철 = 독)
  const SPECIES = [
    { key: '0143', attacks: ['bodyslam', 'crunch', 'earthquake'] },
    { key: '0009', attacks: ['surf', 'icebeam', 'crunch'] },
    { key: '0026', attacks: ['thunderbolt', 'quickattack', 'brickbreak'] },
  ];
  const CONTROL = 'headbutt';
  const EFFECTS = [
    // 기준: 양쪽 다 박치기 (50% 안팎이어야 측정이 믿을 만하다)
    { id: 'baseline', move: CONTROL },
    { id: 'burn', move: 'willowisp' },
    { id: 'poison', move: 'poisongas' },
    { id: 'toxic', move: 'toxic' },
    { id: 'leech', move: 'leechseed' },
    { id: 'salt', move: 'saltcure' },
    { id: 'aquaring', move: 'aquaring' },
    { id: 'recover', move: 'recover' },
    { id: 'leftovers', item: 'leftovers' },
    { id: 'trap', move: 'firespin' },
    // 조합 (2026-10-30 사용자: 맹독은 걸어 두고 회복기로 버티는 기술) — A 는 공격 2개 + 두 기술, B 는 공격 4개
    { id: 'toxic+recover', moves: ['toxic', 'recover'] },
    { id: 'poison+recover', moves: ['poisongas', 'recover'] },
    { id: 'recover2', moves: ['recover', CONTROL] },
    { id: 'leech+recover', moves: ['leechseed', 'recover'] },
    { id: 'burn+recover', moves: ['willowisp', 'recover'] },
    { id: 'aquaring+recover', moves: ['aquaring', 'recover'] },
    // 본가 회복형처럼 방어를 섞는다 (2026-10-30 사용자) — 방어로 막는 동안 지속 피해가 쌓인다
    { id: 'protect+recover', moves: ['protect', 'recover'] },
    { id: 'toxic+protect', moves: ['toxic', 'protect'] },
    { id: 'toxic+protect+recover', moves: ['toxic', 'protect', 'recover'] },
    { id: 'leech+protect+recover', moves: ['leechseed', 'protect', 'recover'] },
    { id: 'burn+protect+recover', moves: ['willowisp', 'protect', 'recover'] },
  ];
  const KEYS = ['burnDamage', 'poisonDamage', 'toxicDamage', 'leechDamage', 'saltDamage', 'regenScale', 'leftoversHeal', 'healScale', 'trapDamage'];
  const current = Object.fromEntries(KEYS.map((k) => [k, STATS[k]]));
  const SETS = {
    current,
    // 원작: 화상 1/16 · 독 1/8 · 맹독 1/16씩 · 씨뿌리기 1/8 · 소금절이 1/8 · 아쿠아링 1/16 · 먹다남은음식 1/16 · HP회복 50% (구속은 지금 값 그대로 비교)
    original: { ...current, burnDamage: 1 / 16, poisonDamage: 1 / 8, toxicDamage: 1 / 16, leechDamage: 1 / 8, saltDamage: 1 / 8, regenScale: 1, leftoversHeal: 1 / 16, healScale: 1 },
  };
  // 사본 앞에 window.__rbConfig = { sets: { 이름: { 키: 값 } }, effects: ['leftovers', …] } 를 붙이면 그 값 묶음·효과만 잰다
  // (값 묶음은 원작 값 위에 덮는다. turnTicks 도 바꿀 수 있다)
  const config = window.__rbConfig;
  if (config?.sets) {
    for (const key of Object.keys(SETS)) delete SETS[key];
    for (const [name, values] of Object.entries(config.sets)) SETS[name] = { ...current, turnTicks: STATS.turnTicks, ...values };
  }
  if (config?.effects) EFFECTS.splice(0, EFFECTS.length, ...EFFECTS.filter((e) => config.effects.includes(e.id)));
  const turnTicksBefore = STATS.turnTicks;
  const GAMES_PER_SPECIES = Number(window.__rbGames ?? 10);
  // A 쪽 작전 (window.__rbConfig.aTactics, 예: { range: 'auto', moves: 'heal', stance: 'normal' } = 회복 우선)
  const fighter = async (spec, fourth, item, tactics = null) => {
    const entry = byKey.get(spec.key);
    const mon = createWildOwned(entry, 50);
    // fourth 가 배열이면 그 기술들이 뒤쪽 칸을 차지한다 (조합)
    mon.moves = Array.isArray(fourth) ? [...spec.attacks.slice(0, 4 - fourth.length), ...fourth] : [...spec.attacks, fourth];
    mon.pp = [];
    mon.item = item ?? null;
    if (tactics) mon.tactics = tactics;
    mon.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    mon.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    return { entry, sprites: await spriteOf(entry), shiny: false, gender: mon.gender, build: buildOfOwned(entry, mon), mega: null };
  };
  const play = async (effect, spec, aLeft) => {
    const a = await fighter(spec, effect.moves ?? effect.move ?? CONTROL, effect.item, config?.aTactics ?? null);
    const b = await fighter(spec, CONTROL, null);
    const game = new Game(aLeft ? [a, b] : [b, a], () => {});
    let ticks = 0;
    while (!game.over && ticks < 6000) {
      game.step();
      ticks++;
    }
    const aSide = aLeft ? 0 : 1;
    const score = !game.over || game.winnerSide === null ? 0.5 : game.winnerSide === aSide ? 1 : 0;
    return { score, seconds: ticks / 60 };
  };
  result.turnSeconds = STATS.turnTicks / 60;
  result.damageScale = STATS.damageScale;
  result.current = current;
  result.table = {};
  try {
    for (const [setName, values] of Object.entries(SETS)) {
      // 값 묶음의 tactic 은 AI 작전 수치(TACTIC_TUNING)에 덮는다
      const { tactic, ...stats } = values;
      Object.assign(TACTIC_TUNING, tuningBefore, tactic ?? {});
      Object.assign(STATS, stats);
      for (const effect of EFFECTS) {
        let sum = 0;
        let n = 0;
        let secs = 0;
        for (const spec of SPECIES) {
          for (let g = 0; g < GAMES_PER_SPECIES; g++) {
            const r = await play(effect, spec, g % 2 === 0);
            sum += r.score;
            secs += r.seconds;
            n++;
          }
        }
        result.table[`${effect.id}|${setName}`] = { win: Math.round((sum / n) * 100), n, avgSec: Number((secs / n).toFixed(1)) };
      }
    }
  } catch (error) {
    result.error = String(error?.stack ?? error);
  } finally {
    Object.assign(STATS, current, { turnTicks: turnTicksBefore });
    Object.assign(TACTIC_TUNING, tuningBefore);
  }
  return { checks: { ran: Object.keys(result.table).length > 0 }, result, failed: [] };
})();
