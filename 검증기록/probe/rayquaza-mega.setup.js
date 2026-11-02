// 2026-11-02 메가레쿠쟈: 메가스톤 없이 화룡점정을 배우고 있으면 메가진화 (친밀도 200, 한 경기 한 번은 다른 메가와 같다).
// 메가진화하면 특성 델타스트림 → 난기류(아주 강한 날씨): 비행 타입의 약점이 없어지고 다른 날씨로 바뀌지 않는다.
// window.__rmCase = 'battle'; 를 앞에 붙이면 게스트 진입·조건 검사 없이 배틀만 (화면 캡처용 — 홈 화면이 배틀을 가리지 않게)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/rayquaza-mega.png 1280 720 검증기록/probe/rayquaza-mega.setup.js 800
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
    const data = pbl.data;
    const byKey = new Map(pbl.roster.map((e) => [e.key, e]));
    const ray = byKey.get('0384');
    const { createWildOwned, createStarterCareer } = await import('/src/app/career.ts');
    const { CLIMATE } = await import('/src/game/climate.ts');
    const MOVES = ['dragonascent', 'dragondance', 'extremespeed', 'earthquake'];
    const BATTLE_ONLY = window.__rmCase === 'battle';
    if (!BATTLE_ONLY) {
    // megaOfOwned 는 게임에 들어간 뒤의 종족표를 쓴다 → 게스트 세이브로 들어간다 (mega-friendship 과 같다)
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1000);

    // ---- 메가진화 조건 (세이브 개체) ----
    const owned = (moves, item, friendship) => {
      const mon = createWildOwned(ray, 50);
      return { ...mon, moves, item, friendship };
    };
    const key = async (mon) => (await pbl.megaOfOwned(mon))?.entry?.key ?? null;
    info.conditions = {
      learned200: await key(owned(MOVES, 'lifeorb', 200)),
      noItem200: await key(owned(MOVES, null, 200)),
      learned199: await key(owned(MOVES, 'lifeorb', 199)),
      notLearned200: await key(owned(['outrage', 'dragondance', 'extremespeed', 'earthquake'], 'lifeorb', 200)),
      otherStone200: await key(owned(MOVES, 'charizarditex', 200)),
    };
    checks.megaWithDragonAscent = info.conditions.learned200 === '0384-0001';
    checks.anyItemOk = info.conditions.noItem200 === '0384-0001' && info.conditions.otherStone200 === '0384-0001';
    checks.friendship199Blocked = info.conditions.learned199 === null;
    checks.notLearnedBlocked = info.conditions.notLearned200 === null;
    // 다른 포켓몬은 화룡점정을 넣어도 메가진화하지 않는다
    const zard = { ...createWildOwned(byKey.get('0006'), 50), moves: MOVES, item: null, friendship: 255 };
    checks.otherSpeciesBlocked = (await key(zard)) === null;
    }

    // ---- 배틀 ----
    const make = (entry, moves, item = null) => {
      const build = pbl.defaultBuild(entry);
      build.moves = moves;
      build.item = item;
      return { entry, build, shiny: false, gender: 'none' };
    };
    const foeEntry = byKey.get('0248'); // 마기라스
    const left = { members: [make(ray, MOVES, 'lifeorb')], control: 'ai', autoSend: true, mega: 'select', noSwitch: true };
    const right = { members: [make(foeEntry, ['icebeam', 'rockslide', 'thunderbolt', 'raindance'])], control: 'ai', autoSend: true, mega: 'select', noSwitch: true };
    await pbl.startBattle(left, right, () => {});
    const game = await until(() => (pbl.game?.teams[0][0] && pbl.game.phase === 'fight' ? pbl.game : null), 20000);
    const user = game.fighters[0];
    const foe = game.fighters[1];
    const eff = (move) => pbl.hitInfo(foe, user, data.moves[move], false, 0, 1).eff;
    info.before = { state: game.megaState(0), icebeam: eff('icebeam'), rockslide: eff('rockslide'), thunderbolt: eff('thunderbolt'), weather: CLIMATE.weather };
    checks.iconReady = info.before.state === 'ready';
    checks.beforeWeakness = info.before.icebeam === 4 && info.before.rockslide === 2;

    checks.requested = game.requestMega(0);
    await until(() => user.megaed, 15000);
    await wait(300);
    info.after = {
      name: user.name,
      ability: user.ability,
      types: user.types,
      atk: user.stats.atk,
      weather: CLIMATE.weather,
      strong: CLIMATE.strong,
      state: game.megaState(0),
      icebeam: eff('icebeam'),
      rockslide: eff('rockslide'),
      thunderbolt: eff('thunderbolt'),
      weatherBall: pbl.hitInfo(foe, user, data.moves.weatherball, false, 0, 1).type,
    };
    checks.megaed = user.megaed && user.name === '메가레쿠쟈' && user.entry.key === '0384-0001';
    checks.abilityDeltaStream = user.ability === 'deltastream';
    checks.windStarted = info.after.weather === 'wind' && info.after.strong === true;
    checks.usedOnce = info.after.state === 'used' && game.requestMega(0) === false;
    // 얼음 ×4 → ×2 (비행 몫만 빠짐), 바위 ×2 → ×1, 전기 ×1 → ×0.5 (드래곤 반감만 남음)
    checks.flyingWeaknessGone = info.after.icebeam === 2 && info.after.rockslide === 1 && info.after.thunderbolt === 0.5;
    checks.weatherBallNormal = info.after.weatherBall === 'Normal';
    // 다른 날씨로 바뀌지 않는다
    checks.rainBlocked = game.setWeather('rain', foe) === false && CLIMATE.weather === 'wind';
    await wait(800);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
