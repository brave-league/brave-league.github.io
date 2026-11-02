// 2026-11-02 남은 특성·기술 부가효과 마무리: 실제 배틀(Game)에서 위력·타입·상태가 바뀌는지와 설명 문구를 본다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/move-ability-finish.png 1280 720 검증기록/probe/move-ability-finish.setup.js 300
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
    const M = data.moves;
    const byKey = new Map(pbl.roster.map((e) => [e.key, e]));
    const { moveDescription } = await import('/src/game/moveText.ts');
    const { abilityStatus } = await import('/src/game/abilities.ts');
    const { abilityDescription } = await import('/src/game/abilityText.ts');
    const { FIELD } = await import('/src/game/field.ts');
    const { CLIMATE } = await import('/src/game/climate.ts');

    // ---- 설명 · 딱지 ----
    const moves = Object.values(M);
    info.partial = moves.filter((m) => m.partial).map((m) => m.id);
    info.unusable = moves.filter((m) => !m.usable).map((m) => m.id);
    checks.noPartialTag = info.partial.length === 0;
    checks.onlyPaydayUnusable = info.unusable.length === 1 && info.unusable[0] === 'payday';
    const d = (id) => moveDescription(M[id]);
    info.desc = Object.fromEntries(['facade', 'outrage', 'bodypress', 'highjumpkick', 'secretpower', 'syrupbomb', 'hiddenpower', 'naturalgift', 'bounce', 'bleakwindstorm', 'esperwing', 'hyperspacefury', 'earthquake', 'quickattack', 'swift'].map((id) => [id, d(id)]));
    checks.descFacade = /2배/.test(d('facade')) && !/구현되지 않았다/.test(d('facade'));
    checks.descOutrage = /혼란/.test(d('outrage')) && /되풀이/.test(d('outrage'));
    checks.descCrash = /50%/.test(d('highjumpkick'));
    checks.parsedShort = M.bounce.ailments.some((a) => a.ailment === 'par' && a.chance === 0.3)
      && M.bleakwindstorm.stages.some((s) => s.stat === 'spe' && s.target === 'foe' && s.chance === 0.3)
      && M.esperwing.stages.some((s) => s.stat === 'spe' && s.target === 'self' && s.amount === 1)
      && M.hyperspacefury.stages.some((s) => s.stat === 'def' && s.target === 'self' && s.amount === -1)
      && M.relicsong.ailments.some((a) => a.ailment === 'slp' && a.chance === 0.1);
    const newAbilities = ['steamengine', 'guarddog', 'myceliummight', 'angershell', 'opportunist', 'rockypayload', 'eartheater',
      'tabletsofruin', 'swordofruin', 'vesselofruin', 'poisonpuppeteer', 'infiltrator', 'screencleaner', 'perishbody', 'cutecharm',
      'rivalry', 'toxicdebris', 'electromorphosis', 'analytic', 'armortail', 'dazzling', 'queenlymajesty', 'anticipation', 'forewarn', 'imposter'];
    info.abilityMissing = newAbilities.filter((id) => !abilityStatus(id).implemented || !abilityDescription(id));
    checks.abilitiesImplemented = info.abilityMissing.length === 0;

    // ---- 배틀 ----
    const make = (key, moveIds, item = null) => {
      const entry = byKey.get(key);
      const build = pbl.defaultBuild(entry);
      build.moves = moveIds;
      build.item = item;
      return { entry, build, shiny: false, gender: 'male' };
    };
    const left = { members: [make('0068', ['facade', 'highjumpkick', 'sacredsword', 'echoedvoice'])], control: 'ai', autoSend: true, mega: 'off', noSwitch: true };
    const right = { members: [make('0143', ['tackle', 'rest', 'curse', 'bodyslam'])], control: 'ai', autoSend: true, mega: 'off', noSwitch: true };
    await pbl.startBattle(left, right, () => {});
    const game = await until(() => (pbl.game?.teams[0][0] && pbl.game.phase === 'fight' ? pbl.game : null), 20000);
    game.paused = true;
    const user = game.fighters[0];
    const foe = game.fighters[1];
    const hi = (move, a = user, b = foe) => pbl.hitInfo(a, b, M[move], false, 0, 1);
    const reset = () => {
      for (const p of [user, foe]) {
        p.ailment = null;
        for (const k of Object.keys(p.stages)) p.stages[k] = 0;
        p.ability = null;
        p.item = null;
        p.consecutiveUses = 0;
        p.roostTicks = 0;
        p.recentMoveTicks = 0;
        p.statRaisedTicks = 0;
        p.statLoweredTicks = 0;
        p.types = p.baseTypes;
      }
      FIELD.sides[0].reflect = FIELD.sides[1].reflect = 0;
      FIELD.ionDeluge = 0;
      FIELD.fusion = null;
    };
    reset();

    // 베놈쇼크: 독이면 2배, 마비면 그대로
    const veno0 = hi('venoshock').power;
    foe.ailment = 'par';
    const venoPar = hi('venoshock').power;
    foe.ailment = 'psn';
    const venoPsn = hi('venoshock').power;
    info.venoshock = [veno0, venoPar, venoPsn];
    checks.venoshock = venoPar === veno0 && venoPsn === veno0 * 2;
    reset();

    // 객기: 화상이어도 피해가 줄지 않는다 (위력 2배 + 화상 감소 없음)
    const facade0 = hi('facade');
    user.ailment = 'brn';
    const facadeBrn = hi('facade');
    const tackleBrn = hi('tackle');
    user.ailment = null;
    const tackle0 = hi('tackle');
    info.facade = { p0: facade0.power, pB: facadeBrn.power, m0: facade0.modifier, mB: facadeBrn.modifier, tackle: [tackle0.modifier, tackleBrn.modifier] };
    checks.facadeBurn = facadeBrn.power === facade0.power * 2 && facadeBrn.modifier === facade0.modifier && tackleBrn.modifier === tackle0.modifier / 2;
    reset();

    // 성스러운칼: 자신의 공격 랭크는 받고, 상대의 방어 랭크는 무시한다 (고친 버그)
    const ss0 = hi('sacredsword');
    user.stages.atk = 2;
    foe.stages.def = 2;
    const ss2 = hi('sacredsword');
    info.sacredsword = { atk: [ss0.attack, ss2.attack], def: [ss0.defense, ss2.defense] };
    checks.sacredswordStages = ss2.attack === ss0.attack * 2 && ss2.defense === ss0.defense;
    reset();

    // 에코보이스: 연달아 3번째면 위력 3배 (40 → 120), 6번째도 최대 5배
    const ev0 = hi('echoedvoice').power;
    user.consecutiveUses = 3;
    const ev3 = hi('echoedvoice').power;
    user.consecutiveUses = 9;
    const ev9 = hi('echoedvoice').power;
    info.echoedvoice = [ev0, ev3, ev9];
    checks.echoedvoice = ev3 === ev0 * 3 && ev9 === ev0 * 5;
    reset();

    // 플라잉프레스: 풀 타입(이상해꽃이 아닌 잠만보 노말 → 격투 2배, 비행 1배)
    info.flyingpress = hi('flyingpress').eff;
    foe.types = ['Grass'];
    const fpGrass = hi('flyingpress').eff;
    checks.flyingpress = info.flyingpress === 2 && fpGrass === 2;
    reset();

    // 각성파워: 개체값 전부 31 → 악 / 레볼루션댄스: 자신의 첫 타입 / 자연의은혜: 자뭉열매 → 에스퍼 80
    info.types = { hp: hi('hiddenpower').type, rd: hi('revelationdance').type };
    user.item = 'sitrusberry';
    const ng = hi('naturalgift');
    info.naturalgift = [ng.type, ng.power];
    checks.userTypes = info.types.hp === 'Dark' && info.types.rd === user.types[0] && ng.type === 'Psychic';
    reset();

    // 액셀브레이크: 효과가 굉장하면 1.33배
    foe.types = ['Grass'];
    const cc = hi('collisioncourse');
    foe.types = ['Normal'];
    const ccN = hi('collisioncourse');
    info.collision = [cc.modifier, ccN.modifier];
    // (격투는 풀에 보통, 노말에 효과가 굉장하다)
    checks.collisionCourse = Math.abs(ccN.modifier / ccN.eff / (cc.modifier / cc.eff) - 5461 / 4096) < 1e-6;
    reset();

    // 싱크로노이즈: 같은 타입이 없으면 통하지 않는다
    checks.synchronoise = hi('synchronoise').immune === true && hi('synchronoise', user, user).immune === false;

    // 날개쉬기: 비행 타입이 빠져 땅 기술을 맞는다
    foe.types = ['Normal', 'Flying'];
    const eqFly = hi('earthquake').eff;
    foe.roostTicks = 300;
    const eqRoost = hi('earthquake').eff;
    info.roost = [eqFly, eqRoost];
    checks.roost = eqFly === 0 && eqRoost === 1;
    reset();

    // 재앙의목간: 이 특성이 없는 상대의 공격이 0.75배 / 틈새포착: 리플렉터 무시
    const atk0 = hi('tackle').attack;
    foe.ability = 'tabletsofruin';
    const atkRuin = hi('tackle').attack;
    checks.tablets = Math.abs(atkRuin - atk0 * 0.75) < 1e-6;
    reset();
    FIELD.sides[1].reflect = 600;
    const scr = hi('tackle').modifier;
    user.ability = 'infiltrator';
    const scrInf = hi('tackle').modifier;
    checks.infiltrator = Math.abs(scrInf - scr * 2) < 1e-6;
    reset();

    // 투쟁심: 같은 성별 1.25배
    user.gender = 'male';
    foe.gender = 'male';
    const r0 = hi('tackle').power;
    user.ability = 'rivalry';
    const r1 = hi('tackle').power;
    foe.gender = 'female';
    const r2 = hi('tackle').power;
    checks.rivalry = r1 === r0 * 1.25 && r2 === r0 * 0.75;
    reset();

    // 이온샤워 · 퓨전 · 전해엑스
    FIELD.ionDeluge = 300;
    checks.ionDeluge = hi('tackle').type === 'Electric';
    reset();
    const fb0 = hi('fusionbolt').power;
    FIELD.fusion = { id: 'fusionflare', ticks: 300 };
    checks.fusion = hi('fusionbolt').power === fb0 * 2;
    reset();
    const bb0 = hi('boltbeak').power;
    foe.recentMoveTicks = 100;
    checks.boltbeak = hi('boltbeak').power * 2 === bb0;
    reset();

    // 몸을 감춘 상대: 지진은 구멍파기에 2배로 맞는다
    foe.vanishTicks = 30;
    foe.currentMove = M.dig;
    const eqDig = hi('earthquake').power;
    foe.vanishTicks = 0;
    const eqPlain = hi('earthquake').power;
    foe.currentMove = null;
    checks.digQuake = eqDig === eqPlain * 2;
    reset();

    // 분풀이: 랭크가 내려가면 기록된다 (원래 기록이 빠져 있던 버그)
    game.changeStage(user, 'atk', -1, foe);
    checks.statLoweredRecorded = user.statLoweredTicks > 0;
    const lash = hi('lashout').power;
    user.statLoweredTicks = 0;
    checks.lashout = lash === hi('lashout').power * 2;
    reset();

    // 빗나가면 반동: 무릎차기 → 최대 HP 의 절반
    user.hp = user.maxHp;
    game.crash(user, M.highjumpkick);
    info.crash = [user.hp, user.maxHp];
    checks.crash = user.maxHp - user.hp === Math.floor(user.maxHp / 2);
    user.hp = user.maxHp;

    // 시럽봄: 한 번 돌 때마다 스피드 -1
    game.lingerTick(foe, 'syrup');
    checks.syrup = foe.stages.spe === -1;
    reset();

    // 독조종: 독을 걸면 혼란도
    user.ability = 'poisonpuppeteer';
    game.tryAilment(foe, 'psn', user);
    checks.poisonPuppeteer = foe.ailment === 'psn' && foe.confusionTicks > 0;
    foe.cureAilment?.();
    foe.confusionTicks = 0;
    reset();

    // 흙먹기: 땅 기술 무효 / 테일아머: 우선도 기술 무효
    foe.ability = 'eartheater';
    checks.eartheater = hi('earthquake').immune === true;
    foe.ability = 'armortail';
    checks.armortail = hi('quickattack').immune === true && hi('tackle').immune === false;
    reset();

    // 그래스슬라이더: 그래스필드에서 발동 시간 절반
    const g0 = user.windupTicks(M.grassyglide);
    CLIMATE.terrain = 'grassy';
    const g1 = user.windupTicks(M.grassyglide);
    CLIMATE.terrain = null;
    info.glide = [g0, g1];
    checks.grassyglide = Math.abs(g1 - g0 / 2) <= 1;

    // 파워시프트: 공격·방어 맞바꿈
    const [a0, d0] = [user.stats.atk, user.stats.def];
    game.specialMove(user, foe, M.powershift, false);
    checks.powershift = user.stats.atk === d0 && user.stats.def === a0;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
