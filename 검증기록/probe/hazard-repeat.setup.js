// 2026-11-13 제보: 스텔스록 같은 겹치지 않는 설치기를 이미 깔려 있는데 또 쓴다.
// 무장조(스텔스록·끈적끈적네트 + 공격기)로 여러 판을 돌려, 시전을 시작할 때 이미 깔려 있던 설치기를 또 쓴 횟수를 센다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/hazard-repeat.png 1280 720 검증기록/probe/hazard-repeat.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const pbl = window.__pbl;
    const find = (id) => pbl.roster.find((e) => e.dataId === id);
    const make = (entry, moveIds, tactics = {}) => {
      const build = pbl.defaultBuild(entry);
      build.moves = moveIds;
      build.item = null;
      build.tactics = { ...build.tactics, ...tactics };
      return { entry, build, shiny: false, gender: 'male' };
    };
    /** 한 판: casts 번 시전할 동안, 이미 깔린 설치기를 또 쓴 횟수 */
    const run = async (name, leftMembers, rightMembers, casts = 10) => {
      await pbl.startBattle(
        { members: leftMembers, control: 'ai', autoSend: true, mega: 'off', noSwitch: true },
        { members: rightMembers, control: 'ai', autoSend: true, mega: 'off', noSwitch: true },
        () => {},
      );
      const game = await until(() => (pbl.game?.teams[0][0] && pbl.game.phase === 'fight' ? pbl.game : null), 20000);
      const used = [];
      let repeats = 0;
      const hook = (user) => {
        if (user.__hooked) return;
        user.__hooked = true;
        const start = user.startMove.bind(user);
        user.startMove = (index) => {
          const move = user.moves[index];
          const kind = move.switch?.hazard;
          const set = game.hazards[1];
          const already = kind === 'stealthrock' || kind === 'stickyweb' ? Boolean(set[kind]) : false;
          used.push(move.id + (already ? '(이미)' : ''));
          if (already) repeats++;
          return start(index);
        };
      };
      await until(() => {
        for (const mon of game.teams[0]) hook(mon);
        return used.length >= casts || game.phase !== 'fight' ? true : null;
      }, 60000);
      return { name, used, repeats };
    };
    const skarm = (tactics, moves = ['stealthrock', 'stickyweb', 'peck', 'roost']) => make(find('skarmory'), moves, tactics);
    const foes = () => [make(find('snorlax'), ['tackle', 'rest']), make(find('espeon'), ['confusion', 'swift'])];
    const ghostFoes = () => [make(find('gengar'), ['shadowball', 'hypnosis']), make(find('espeon'), ['confusion', 'swift'])];
    const runs = [];
    runs.push(await run('기본', [skarm({})], foes()));
    runs.push(await run('설치기 우선', [skarm({ moves: 'setup' })], foes()));
    runs.push(await run('시작기술 스텔스록', [skarm({ opener: 'stealthrock' })], foes()));
    // 공격기가 통하지 않는 상대 (노말기만 → 고스트)
    runs.push(await run('공격기 안 통함', [skarm({}, ['stealthrock', 'stickyweb', 'tackle', 'roost'])], ghostFoes()));
    // 같은 편 두 마리가 둘 다 시작기술 스텔스록 (첫째가 깔고 쓰러진 뒤 둘째가 나옴)
    const weak = make(find('skarmory'), ['stealthrock', 'peck'], { opener: 'stealthrock' });
    weak.build.level = 5;
    runs.push(await run('둘째도 시작기술', [weak, skarm({ opener: 'stealthrock' })], foes(), 6));
    info.runs = runs;
    for (const r of runs) checks[`noRepeat:${r.name}`] = r.repeats === 0;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
