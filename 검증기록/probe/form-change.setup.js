// 폼 체인지 1·2단계 (2026-10-28 사용자). 실제 배틀(pbl.startBattle → loadTeam)로 팀을 만들고 특성 훅·기술 처리를 직접 불러 본다.
// ① 지닌 도구 → 처음부터 그 모습: 자시안 녹슨검 · 자마젠타 녹슨방패 · 기라티나 큰백금옥(특성 부유) · 디아루가 큰금강옥 · 펄기아 큰백옥 ·
//    오거폰 화덕의가면(풀/불꽃, 덩굴방망이 불꽃) · 아르세우스 불구슬플레이트(심판의뭉치 불꽃) · 실버디 물방울플레이트(멀티어택 물) ·
//    게노세크트 아쿠아카세트(테크노버스터 물)
// ② 특성 → 배틀 중: 킬가르도(공격기 블레이드 · 킹실드 실드 · 교체해 나가면 실드) · 불비달마 달마모드 · 약어리 어군 · 메테노 리밋실드(유성 상태이상 면역 → 코어)
//    · 지가르데 스웜체인지(HP 증가) · 돌핀맨 마이티체인지(교체 후) · 메로엣타 옛노래 · 따라큐 탈 · 빙큐보 아이스페이스 · 캐스퐁 날씨 · 체리꼬 쾌청
// ③ 그림이 없어 뺀 것: 가라르 불비달마는 달마모드가 되지 않는다 · 모르페코는 배고픈 모양 없음
// 캡처: 블레이드폼 킬가르도 vs 오리진 기라티나
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/form-change.png 1280 720 검증기록/probe/form-change.setup.js 500
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.startBattle && window.__pbl?.roster);
    const pbl = window.__pbl;
    const roster = pbl.roster;
    const moves = pbl.data.moves;
    const { effectOf } = await import('/src/game/abilities.ts');
    const { hitInfo } = await import('/src/game/hit.ts');
    const { setWeather } = await import('/src/game/climate.ts').catch(() => ({}));
    const byKo = (ko) => roster.find((e) => e.ko === ko && e.key === e.no) ?? roster.find((e) => e.ko === ko);
    const pick = (ko, opts = {}) => {
      const entry = byKo(ko);
      if (!entry) throw new Error(`${ko} 없음`);
      const build = pbl.defaultBuild(entry);
      if (opts.item !== undefined) build.item = opts.item;
      if (opts.ability) build.ability = opts.ability;
      if (opts.level) build.level = opts.level;
      if (opts.moves) build.moves = opts.moves;
      return { entry, build, shiny: false, gender: 'none' };
    };
    const team = (members) => ({ members, control: 'ai', autoSend: true, mega: 'auto' });
    const battle = async (left, right) => {
      await pbl.startBattle(team(left), team(right));
      const game = pbl.game;
      game.paused = true;
      return game;
    };
    const look = (p) => ({ key: p.entry.key, ko: p.entry.ko, form: p.form, types: [...p.types], atk: p.stats.atk, def: p.stats.def, spe: p.stats.spe, hp: `${p.hp}/${p.maxHp}`, ability: p.ability });

    // ① 지닌 도구 모습
    let game = await battle(
      [pick('자시안', { item: 'rustedsword' }), pick('기라티나', { item: 'griseouscore' }), pick('아르세우스', { item: 'flameplate', moves: ['judgment'] })],
      [pick('자마젠타', { item: 'rustedshield' }), pick('실버디', { item: 'splashplate', moves: ['multiattack'] }), pick('게노세크트', { item: 'dousedrive', moves: ['technoblast'] })],
    );
    const [l, r] = game.teams;
    info.items = [...l, ...r].map(look);
    checks.zacianCrowned = l[0].entry.key === '0888-0001' && l[0].entry.base[1] === 150;
    checks.zamazentaCrowned = r[0].entry.key === '0889-0001' && r[0].entry.base[2] === 140;
    checks.giratinaOrigin = l[1].entry.dataId === 'giratinaorigin' && l[1].ability === 'levitate';
    const typeOf = (user, target, moveId) => hitInfo(user, target, moves[moveId]).type ?? hitInfo(user, target, moves[moveId]).ctx?.type;
    info.judgment = typeOf(l[2], r[0], 'judgment');
    info.multiattack = typeOf(r[1], l[0], 'multiattack');
    info.technoblast = typeOf(r[2], l[0], 'technoblast');
    checks.arceusFire = l[2].entry.dataId === 'arceusfire' && l[2].types.join() === 'Fire' && info.judgment === 'Fire';
    checks.silvallyWater = r[1].entry.dataId === 'silvallywater' && r[1].types.join() === 'Water' && info.multiattack === 'Water';
    checks.genesectDouse = r[2].entry.dataId === 'genesectdouse' && info.technoblast === 'Water';
    game = await battle(
      [pick('디아루가', { item: 'adamantcrystal' }), pick('오거폰', { item: 'hearthflamemask', moves: ['ivycudgel'] })],
      [pick('펄기아', { item: 'lustrousglobe' }), pick('기라티나', { item: null })],
    );
    info.items2 = [...game.teams[0], ...game.teams[1]].map(look);
    info.ivycudgel = typeOf(game.teams[0][1], game.teams[1][0], 'ivycudgel');
    checks.dialgaPalkiaOrigin = game.teams[0][0].entry.dataId === 'dialgaorigin' && game.teams[1][0].entry.dataId === 'palkiaorigin';
    checks.ogerponHearthflame = game.teams[0][1].types.join('/') === 'Grass/Fire' && info.ivycudgel === 'Fire';
    checks.noItemNoForm = game.teams[1][1].entry.key === '0487';

    // ② 특성 모습
    game = await battle(
      [pick('킬가르도', { moves: ['shadowsneak', 'kingsshield'] }), pick('불비달마', { ability: 'zenmode' })],
      [pick('메로엣타', { moves: ['relicsong'] }), pick('지가르데', { ability: 'powerconstruct' })],
    );
    const [aeg, darm] = game.teams[0];
    const [melo, zyg] = game.teams[1];
    const aegBefore = look(aeg);
    game.resolveStrike(aeg, moves.shadowsneak, 0, true);
    const blade = look(aeg);
    checks.stanceBlade = aeg.form === 'aegislashblade' && blade.atk > aegBefore.atk && blade.def < aegBefore.def;
    game.resolveStrike(aeg, moves.kingsshield, 0, true);
    checks.stanceShield = aeg.form === null && aeg.stats.def === aegBefore.def;
    game.resolveStrike(aeg, moves.shadowsneak, 0, true);
    info.aegBlade = aeg.form;
    // 교체해 나가면 실드폼으로
    game.paused = false;
    const switched = game.switchOut(aeg);
    for (let i = 0; i < 600 && game.fighters[0] === aeg; i++) game.step();
    game.paused = true;
    info.afterSwitch = { switched, out: aeg.form, now: game.fighters[0].entry.ko };
    checks.stanceRevertsOnLeave = switched && game.fighters[0] !== aeg && aeg.form === null;
    // 달마모드 (지금 나와 있는 불비달마)
    darm.hp = Math.floor(darm.maxHp * 0.4);
    effectOf(darm).onTick?.(darm, game.fighters[1], game);
    const zen = look(darm);
    darm.hp = darm.maxHp;
    effectOf(darm).onTick?.(darm, game.fighters[1], game);
    checks.zenMode = zen.form === 'darmanitanzen' && zen.types.join('/') === 'Fire/Psychic' && darm.form === null;
    // 메로엣타 옛노래
    game.resolveStrike(melo, moves.relicsong, 0, true);
    const piro = look(melo);
    game.resolveStrike(melo, moves.relicsong, 0, true);
    checks.meloettaRelicSong = piro.form === 'meloettapirouette' && piro.types.join('/') === 'Normal/Fighting' && melo.form === null;
    // 지가르데 스웜체인지 (HP 가 는다)
    zyg.hp = Math.floor(zyg.maxHp * 0.45);
    const zBefore = { hp: zyg.hp, max: zyg.maxHp };
    effectOf(zyg).onTick?.(zyg, aeg, game);
    info.zygarde = { before: zBefore, after: look(zyg) };
    checks.powerConstruct = zyg.form === 'zygardecomplete' && zyg.maxHp > zBefore.max && zyg.hp - zBefore.hp === zyg.maxHp - zBefore.max;
    checks.zygardeAbilityInRoster = byKo('지가르데').abilities.some((a) => a.id === 'powerconstruct');

    game = await battle(
      [pick('약어리', { level: 30 }), pick('메테노'), pick('돌핀맨', { moves: ['jetpunch'] })],
      [pick('따라큐'), pick('빙큐보'), pick('캐스퐁'), pick('체리꼬')],
    );
    const [wish, minior, pala] = game.teams[0];
    const [mimi, eis, cast, cher] = game.teams[1];
    effectOf(wish).onTick?.(wish, mimi, game);
    const school = look(wish);
    info.school = school;
    wish.hp = Math.floor(wish.maxHp * 0.2);
    effectOf(wish).onTick?.(wish, mimi, game);
    checks.schooling = school.form === 'wishiwashischool' && wish.form === null && school.atk > wish.stats.atk * 3;
    // 메테노: 유성은 상태이상 면역, HP 절반 이하면 코어 (색은 개체마다 정해진 한 색만 불러 둔다)
    info.miniorForms = Object.keys(minior.forms);
    const meteorImmune = effectOf(minior).ailmentImmune?.(minior, 'burn', null);
    minior.hp = Math.floor(minior.maxHp * 0.4);
    effectOf(minior).onTick?.(minior, mimi, game);
    info.minior = look(minior);
    checks.shieldsDown = meteorImmune === true && info.miniorForms.length === 1 && minior.form === info.miniorForms[0] && minior.stats.spe > 100 && !effectOf(minior).ailmentImmune?.(minior, 'burn', null);
    // 돌핀맨: 나갔다 들어오면 마이티폼
    const palaAtk = pala.stats.atk;
    effectOf(pala).onLeave?.(pala, game);
    effectOf(pala).onStart?.(pala, mimi, game);
    info.palafin = look(pala);
    checks.zeroToHero = pala.form === 'palafinhero' && pala.stats.atk > palaAtk * 1.8;
    // 따라큐 탈 · 빙큐보 아이스페이스: 막는 순간 모습이 바뀐다
    const blockCtx = (target, physical) => ({ user: wish, target, move: moves.tackle, index: 0, type: 'Normal', physical, contact: true, eff: 1 });
    effectOf(mimi).blockHit?.(blockCtx(mimi, true), game);
    const eisBefore = eis.stats.spe;
    effectOf(eis).blockHit?.(blockCtx(eis, true), game);
    checks.disguiseBusted = mimi.form === 'mimikyubusted';
    checks.iceFaceNoice = eis.form === 'eiscuenoice' && eis.stats.spe > eisBefore;
    // 캐스퐁 · 체리꼬: 쾌청이면 그 모습
    game.setWeather('sun', cast);
    effectOf(cast).onClimate?.(cast, game);
    effectOf(cher).onClimate?.(cher, game);
    info.weather = { cast: look(cast), cher: look(cher) };
    checks.castformSunny = cast.form === 'castformsunny' && cast.types.join() === 'Fire';
    checks.cherrimSunshine = cher.form === 'cherrimsunshine';

    // ③ 그림 없어 뺀 것
    game = await battle([pick('가라르불비달마', { ability: 'zenmode' })], [pick('모르페코')]);
    const gdarm = game.teams[0][0];
    gdarm.hp = Math.floor(gdarm.maxHp * 0.3);
    effectOf(gdarm).onTick?.(gdarm, game.teams[1][0], game);
    checks.galarZenSkipped = gdarm.form === null && Object.keys(gdarm.forms).length === 0;
    checks.morpekoSkipped = Object.keys(game.teams[1][0].forms).length === 0;

    // 캡처: 블레이드폼 킬가르도 vs 오리진 기라티나
    game = await battle([pick('킬가르도', { moves: ['shadowsneak'] })], [pick('기라티나', { item: 'griseouscore' })]);
    game.resolveStrike(game.fighters[0], moves.shadowsneak, 0, true);
    game.paused = false;
    await wait(1200);
    game.paused = true;
    info.shot = [look(game.fighters[0]), look(game.fighters[1])];
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
