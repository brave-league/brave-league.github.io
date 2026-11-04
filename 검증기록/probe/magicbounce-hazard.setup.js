// 2026-11-05 매직미러가 설치기도 되돌린다 (스텔스록·압정 → 건 쪽 발밑에 깔림), AI 는 매직미러 상대에게 설치기를 고르지 않는다.
// 무장조(스텔스록·압정·쪼기·날개쉬기, 시작 기술 = 스텔스록/압정) vs 에브이(특성 매직미러/싱크로) + 벤치 1.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/magicbounce-hazard.png 1280 720 검증기록/probe/magicbounce-hazard.setup.js 300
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
    const make = (entry, moveIds, opener, ability) => {
      const build = pbl.defaultBuild(entry);
      build.moves = moveIds;
      if (ability) build.ability = ability;
      build.tactics = { ...build.tactics, opener };
      return { entry, build, shiny: false, gender: 'male' };
    };
    const setter = ['stealthrock', 'spikes', 'peck', 'roost'];
    /** 한 판: 시작 기술 하나를 쓴 뒤 양쪽 설치기 상태 */
    const run = async (opener, ability, casts = 1) => {
      const left = { members: [make(find('skarmory'), setter, opener)], control: 'ai', autoSend: true, mega: 'off', noSwitch: true };
      const right = {
        members: [make(find('espeon'), ['calmmind', 'morningsun', 'confusion', 'swift'], null, ability), make(find('snorlax'), ['tackle'], null)],
        control: 'ai', autoSend: true, mega: 'off', noSwitch: true,
      };
      await pbl.startBattle(left, right, () => {});
      const game = await until(() => (pbl.game?.teams[0][0] && pbl.game.phase === 'fight' ? pbl.game : null), 20000);
      const user = game.fighters[0];
      const used = [];
      const start = user.startMove.bind(user);
      user.startMove = (index) => {
        used.push(user.moves[index].id);
        return start(index);
      };
      await until(() => (used.length >= casts ? true : null), 40000);
      // 마지막 기술이 효과를 낼 때까지
      await until(() => user.state !== 'attack', 8000);
      await wait(1500);
      return {
        used,
        ability: game.fighters[1].ability ?? game.fighters[1].build?.ability,
        mine: game.hazardLabels(0),
        theirs: game.hazardLabels(1),
      };
    };
    const rock = await run('stealthrock', 'magicbounce');
    const spikes = await run('spikes', 'magicbounce');
    const control = await run('stealthrock', 'synchronize');
    const aiPick = await run(null, 'magicbounce', 5);
    Object.assign(info, { rock, spikes, control, aiPick });
    checks.rockBounced = rock.used[0] === 'stealthrock' && rock.mine.some((l) => l.startsWith('스텔스록')) && rock.theirs.length === 0;
    checks.spikesBounced = spikes.used[0] === 'spikes' && spikes.mine.some((l) => l.startsWith('압정')) && spikes.theirs.length === 0;
    checks.controlLands = control.used[0] === 'stealthrock' && control.theirs.some((l) => l.startsWith('스텔스록')) && control.mine.length === 0;
    checks.aiAvoidsHazards = aiPick.used.every((id) => id !== 'stealthrock' && id !== 'spikes');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
