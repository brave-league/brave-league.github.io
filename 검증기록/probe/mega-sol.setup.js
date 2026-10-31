// 2026-10-31 메가솔라: 실제 날씨와 상관없이 자신이 쓰는 기술을 쾌청으로 친다.
// 웨더볼 타입·위력, 솔라빔 즉시 발동, 불꽃/물 위력 보정, 성장 2랭크, 광합성 회복량을 확인한다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/mega-sol.png 1280 720 검증기록/probe/mega-sol.setup.js 800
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
    const roster = pbl.roster;
    const find = (ko) => roster.find((entry) => entry.ko === ko);
    const make = (entry, moves) => {
      const build = pbl.defaultBuild(entry);
      build.moves = moves;
      return { entry, build, shiny: false, gender: 'none' };
    };
    const a = find('메가니움') ?? roster[0];
    const b = find('이상해꽃') ?? roster[1];
    const left = {
      members: [make(a, ['weatherball', 'solarbeam', 'ember', 'growth'])],
      control: 'ai',
      autoSend: true,
      mega: 'ai',
      noSwitch: true,
    };
    const right = {
      members: [make(b, ['tackle', 'growl', 'ember', 'synthesis'])],
      control: 'ai',
      autoSend: true,
      mega: 'ai',
      noSwitch: true,
    };
    await pbl.startBattle(left, right, () => {});
    const game = await until(() => (pbl.game?.teams[0][0] ? pbl.game : null), 15000);
    const user = game.teams[0][0];
    const foe = game.teams[1][0];
    window.requestAnimationFrame = () => 0;
    await wait(150);

    const weatherBall = data.moves.weatherball;
    const solarBeam = data.moves.solarbeam;
    const ember = data.moves.ember;
    const growth = data.moves.growth;
    const synthesis = data.moves.synthesis;
    const hit = (move) => pbl.hitInfo(user, foe, move, false, 0, 1);
    const setAbility = (id) => {
      user.ability = id;
      user.abilityState = {};
    };

    // ---- 날씨 없음 ----
    setAbility(null);
    const plainBall = hit(weatherBall);
    const plainEmber = hit(ember);
    const plainSolarCharge = user.chargeTicks(solarBeam);
    setAbility('megasol');
    const solBall = hit(weatherBall);
    const solEmber = hit(ember);
    const solSolarCharge = user.chargeTicks(solarBeam);
    info.none = {
      plainBall: { type: plainBall.type, power: plainBall.power },
      solBall: { type: solBall.type, power: solBall.power },
      plainEmber: plainEmber.power,
      solEmber: solEmber.power,
      plainSolarCharge,
      solSolarCharge,
    };
    checks.weatherBallFireWithoutWeather =
      plainBall.type === 'Normal' && solBall.type === 'Fire' && solBall.power > plainBall.power * 2.5;
    checks.solarBeamNoCharge = plainSolarCharge > 0 && solSolarCharge === 0;
    checks.emberSunBoost = solEmber.power > plainEmber.power;

    // ---- 비가 깔렸을 때: 메가솔라는 그 비를 무시하고 쾌청으로 친다 ----
    game.setWeather('rain', user);
    setAbility(null);
    const rainBallBase = hit(weatherBall);
    const rainEmberBase = hit(ember);
    const rainSolarBase = user.chargeTicks(solarBeam);
    setAbility('megasol');
    const rainBallSol = hit(weatherBall);
    const rainEmberSol = hit(ember);
    const rainSolarSol = user.chargeTicks(solarBeam);
    info.rain = {
      baseBall: { type: rainBallBase.type, power: rainBallBase.power },
      solBall: { type: rainBallSol.type, power: rainBallSol.power },
      baseEmber: rainEmberBase.power,
      solEmber: rainEmberSol.power,
      baseSolarCharge: rainSolarBase,
      solSolarCharge: rainSolarSol,
    };
    checks.rainTreatedAsSun =
      rainBallBase.type === 'Water' &&
      rainBallSol.type === 'Fire' &&
      rainEmberSol.power > rainEmberBase.power &&
      rainSolarSol === 0 &&
      rainSolarBase > 0;

    // ---- 모래바람·눈에서도 웨더볼은 불꽃 ----
    game.setWeather('sand', user);
    setAbility(null);
    const sandBase = hit(weatherBall);
    setAbility('megasol');
    const sandSol = hit(weatherBall);
    game.setWeather('snow', user);
    setAbility(null);
    const snowBase = hit(weatherBall);
    setAbility('megasol');
    const snowSol = hit(weatherBall);
    info.sand = { base: sandBase.type, sol: sandSol.type };
    info.snow = { base: snowBase.type, sol: snowSol.type };
    checks.otherWeatherBall =
      sandBase.type === 'Rock' &&
      snowBase.type === 'Ice' &&
      sandSol.type === 'Fire' &&
      snowSol.type === 'Fire';

    // ---- 성장: 비가 와도 메가솔라는 +2 ----
    game.setWeather('rain', user);
    for (const stat of Object.keys(user.stages)) user.resetStage(stat);
    setAbility('megasol');
    game.applyEffects(user, foe, growth, true);
    info.growth = { ...user.stages };
    checks.growthTwoStages = user.stages.atk === 2;

    // ---- 광합성: 비가 와도 쾌청 회복량(2/3) ----
    user.maxHp = 900;
    user.hp = 1;
    setAbility('megasol');
    game.applyEffects(user, foe, synthesis, true);
    info.synthesis = { hpAfter: user.hp, maxHp: user.maxHp, healed: user.hp - 1 };
    checks.synthesisSunHeal = Math.abs(user.hp - (1 + Math.floor(900 * (2 / 3)))) <= 2;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return {
    checks,
    info,
    failed: Object.entries(checks)
      .filter(([, value]) => !value)
      .map(([key]) => key),
  };
})();
