// 2026-11-03 작전의 '시작 기술': AI 가 첫 시전에 정한 기술을 쓰고, 그 뒤로는 평소대로 고르는지 본다.
// 리자몽(할퀴기·용의숨결·불꽃세례·울음소리)에게 시작 기술 = 할퀴기를 준다. 작전이 없으면 잠만보 상대로는 보통 울음소리부터 쓴다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/opener-ai.png 1280 720 검증기록/probe/opener-ai.setup.js 300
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
    const charizard = pbl.roster.find((e) => e.dataId === 'charizard');
    const foeEntry = pbl.roster.find((e) => e.dataId === 'snorlax');
    const moves = ['scratch', 'dragonbreath', 'ember', 'growl'];
    const make = (entry, moveIds, opener) => {
      const build = pbl.defaultBuild(entry);
      build.moves = moveIds;
      build.tactics = { ...build.tactics, opener };
      return { entry, build, shiny: false, gender: 'male' };
    };
    /** 한 판을 돌려 처음 시전한 기술 몇 개를 적는다 */
    const run = async (opener) => {
      const left = { members: [make(charizard, moves, opener)], control: 'ai', autoSend: true, mega: 'off', noSwitch: true };
      const right = { members: [make(foeEntry, ['tackle', 'rest', 'curse', 'bodyslam'], null)], control: 'ai', autoSend: true, mega: 'off', noSwitch: true };
      await pbl.startBattle(left, right, () => {});
      const game = await until(() => (pbl.game?.teams[0][0] && pbl.game.phase === 'fight' ? pbl.game : null), 20000);
      const user = game.fighters[0];
      const used = [];
      const start = user.startMove.bind(user);
      user.startMove = (index) => {
        used.push(user.moves[index].id);
        return start(index);
      };
      await until(() => (used.length >= 4 ? true : null), 40000);
      return { used: used.slice(0, 4), pending: user.openerPending };
    };
    const withOpener = await run('scratch');
    const without = await run(null);
    // 배우지 않은 기술을 시작 기술로 둔 경우: 무시하고 평소대로
    const unknown = await run('hyperbeam');
    info.withOpener = withOpener;
    info.without = without;
    info.unknown = unknown;
    checks.firstIsOpener = withOpener.used[0] === 'scratch';
    checks.openerOnlyOnce = withOpener.pending === false && withOpener.used.length >= 4;
    checks.noOpenerNormal = without.used[0] !== 'scratch';
    checks.unknownIgnored = unknown.used[0] !== 'hyperbeam' && unknown.used.length > 0;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
