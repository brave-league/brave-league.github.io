// 폼 체인지 3단계 · 원시회귀 (2026-10-28 사용자 '제안대로 구현').
// ① 로스터 모습 10개 ② 목장 도구: 그라시데아꽃(쉐이미) · 운석(테오키스 4폼) · 굴레의항아리(후파) · 비추는거울(랜드로스·러브로스, 특성 칸 맞춤) ·
//    꿀(춤추새 3스타일) — 써도 그대로, 다른 종엔 못 씀, 기술 그대로 ③ 치고마: 악의 족자 → 일격 · 물의 족자 → 연격 우라오스
// ④ 원시회귀: 주홍구슬 그란돈 → 원시그란돈(땅/불꽃, 끝의대지) 아주 강한 쾌청 · 물 공격기 무효 · 다른 날씨로 못 바꿈 · 필드를 떠나면 끝 /
//    쪽빛구슬 가이오가 → 원시가이오가(시작의바다) 불꽃 무효 ⑤ 도구 데이터·가격·상점 진화 탭 ⑥ 가방 사용 창(꿀 → 춤추새 3스타일) 캡처
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/form-change-3.png 1280 720 검증기록/probe/form-change-3.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster && window.__pbl?.startBattle);
    const pbl = window.__pbl;
    const roster = pbl.roster;
    const byKey = new Map(roster.map((e) => [e.key, e]));
    const { useConsumable, FORM_TOOLS, isFormTool } = await import('/src/app/consumables.ts');
    const { evolutionTarget } = await import('/src/app/evolution.ts');
    const { EVOLUTION_ITEM_IDS } = await import('/src/app/itemPrices.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const { CLIMATE } = await import('/src/game/climate.ts');
    const { hitInfo } = await import('/src/game/hit.ts');
    const { effectOf } = await import('/src/game/abilities.ts');
    const { DATA } = await import('/src/game/data.ts');

    // ①
    const keys = ['0386-0001', '0386-0002', '0386-0003', '0492-0001', '0645-0001', '0720-0001', '0741-0001', '0741-0002', '0892-0001', '0905-0001'];
    info.roster = keys.map((k) => `${k} ${byKey.get(k)?.ko ?? '없음'}`);
    checks.rosterForms = keys.every((k) => byKey.get(k)?.available);

    // ② 목장 도구
    const base = createStarterCareer('폼도구', byKey.get('0004'));
    const own = (id, key, ability) => ({ ...createWildOwned(byKey.get(key), 50), id, speciesKey: key, ...(ability ? { ability } : {}) });
    let career = {
      ...base,
      owned: [...base.owned, own('shaymin', '0492'), own('deoxys', '0386'), own('hoopa', '0720'), own('landorus', '0645', 'sandforce'), own('enamorus', '0905', 'contrary'), own('oricorio', '0741')],
      inventory: { gracidea: 1, meteorite: 1, prisonbottle: 1, revealglass: 1, oricorionectar: 1 },
    };
    const mon = (id) => career.owned.find((m) => m.id === id);
    const use = (item, id, key) => {
      const next = useConsumable(career, item, byKey, id, key, null);
      if (next) career = next;
      return Boolean(next);
    };
    const movesBefore = mon('shaymin').moves.join();
    checks.shayminSky = use('gracidea', 'shaymin', '0492-0001') && mon('shaymin').speciesKey === '0492-0001' && mon('shaymin').ability === 'serenegrace' && mon('shaymin').moves.join() === movesBefore;
    checks.shayminBack = use('gracidea', 'shaymin', '0492') && mon('shaymin').speciesKey === '0492';
    checks.deoxysForms = ['0386-0001', '0386-0002', '0386-0003', '0386'].every((k) => use('meteorite', 'deoxys', k) && mon('deoxys').speciesKey === k);
    checks.hoopaUnbound = use('prisonbottle', 'hoopa', '0720-0001') && byKey.get(mon('hoopa').speciesKey).types.join('/') === 'Psychic/Dark';
    checks.landorusTherian = use('revealglass', 'landorus', '0645-0001') && mon('landorus').ability === 'intimidate';
    checks.enamorusTherian = use('revealglass', 'enamorus', '0905-0001') && mon('enamorus').ability === 'overcoat';
    checks.oricorioStyles = use('oricorionectar', 'oricorio', '0741-0001') && byKey.get(mon('oricorio').speciesKey).types[0] === 'Electric' && use('oricorionectar', 'oricorio', '0741-0002') && byKey.get(mon('oricorio').speciesKey).types[0] === 'Psychic';
    checks.wrongSpecies = !use('gracidea', 'deoxys', '0492-0001') && !use('revealglass', 'shaymin', '0645-0001');
    checks.notConsumed = Object.values(career.inventory).every((n) => n === 1);
    info.after = career.owned.slice(1).map((m) => `${m.id}:${m.speciesKey}:${m.ability}`);

    // ③ 치고마 족자
    const kubfu = { ...own('kubfu', '0891'), item: 'scrollofwaters' };
    const rapid = evolutionTarget(byKey.get('0891'), kubfu, byKey);
    const single = evolutionTarget(byKey.get('0891'), { ...kubfu, item: 'scrollofdarkness' }, byKey);
    const none = evolutionTarget(byKey.get('0891'), { ...kubfu, item: null }, byKey);
    info.kubfu = { rapid: rapid?.key, single: single?.key, none: none?.key ?? null };
    checks.kubfuScrolls = rapid?.key === '0892-0001' && single?.key === '0892' && none === null;

    // ⑤ 도구 데이터 · 가격 · 상점 탭
    const prices = await (await fetch('/assets/data/item_prices.json', { cache: 'no-store' })).json();
    const ids = ['gracidea', 'meteorite', 'prisonbottle', 'revealglass', 'oricorionectar', 'scrollofdarkness', 'scrollofwaters', 'redorb', 'blueorb'];
    info.items = ids.map((id) => `${id} ${DATA.items[id]?.ko} ${DATA.items[id]?.kind} ${prices[id]}`);
    checks.itemData = ids.every((id) => DATA.items[id] && prices[id] === 5000);
    checks.shopEvolutionTab = ['gracidea', 'meteorite', 'prisonbottle', 'revealglass', 'oricorionectar', 'rotomcatalog'].every((id) => isFormTool(id)) && EVOLUTION_ITEM_IDS.has('scrollofdarkness') && EVOLUTION_ITEM_IDS.has('scrollofwaters');
    checks.orbsBattleTab = DATA.items.redorb.kind === 'held' && DATA.items.blueorb.kind === 'held' && !EVOLUTION_ITEM_IDS.has('redorb');

    // ④ 원시회귀
    const pick = (ko, item, moves) => {
      const entry = roster.find((e) => e.ko === ko && e.key === e.no);
      const build = pbl.defaultBuild(entry);
      build.item = item;
      if (moves) build.moves = moves;
      return { entry, build, shiny: false, gender: 'none' };
    };
    const team = (members) => ({ members, control: 'ai', autoSend: true, mega: 'auto' });
    await pbl.startBattle(team([pick('그란돈', 'redorb'), pick('리자몽', null)]), team([pick('가이오가', null, ['surf']), pick('이상해꽃', null)]));
    let game = pbl.game;
    const groudon = game.teams[0][0];
    const kyogre = game.teams[1][0];
    for (let i = 0; i < 5; i++) game.step();
    info.primal = { groudon: `${groudon.entry.ko} ${groudon.types.join('/')} ${groudon.ability}`, weather: CLIMATE.weather, strong: CLIMATE.strong };
    checks.groudonPrimal = groudon.entry.dataId === 'groudonprimal' && groudon.ability === 'desolateland' && groudon.types.join('/') === 'Ground/Fire';
    // 가이오가(가뭄 아님, 잔비)가 비를 불러도 바뀌지 않는다
    const changed = game.setWeather('rain', kyogre);
    checks.strongSunHolds = CLIMATE.weather === 'sun' && CLIMATE.strong === true && changed === false;
    checks.waterBlocked = hitInfo(kyogre, groudon, DATA.moves.surf).immune === true;
    // 그란돈이 나가면 끝난다
    const switched = game.switchOut(groudon);
    for (let i = 0; i < 600 && game.fighters[0] === groudon; i++) game.step();
    for (let i = 0; i < 3; i++) game.step();
    info.afterLeave = { switched, weather: CLIMATE.weather, strong: CLIMATE.strong };
    checks.endsWhenLeaves = switched && CLIMATE.strong === false && CLIMATE.weather !== 'sun';
    await pbl.startBattle(team([pick('가이오가', 'blueorb')]), team([pick('리자몽', null, ['flamethrower'])]));
    game = pbl.game;
    for (let i = 0; i < 5; i++) game.step();
    const pk = game.teams[0][0];
    info.kyogre = `${pk.entry.ko} ${pk.ability} ${CLIMATE.weather} ${CLIMATE.strong}`;
    checks.kyogrePrimal = pk.entry.dataId === 'kyogreprimal' && CLIMATE.weather === 'rain' && CLIMATE.strong && hitInfo(game.teams[1][0], pk, DATA.moves.flamethrower).immune === true;

    // ⑥ 가방 사용 창 (꿀)
    const { ConsumablePanel } = await import('/src/ui/consumablePanel.ts');
    const panelCareer = { ...career, owned: career.owned.map((m) => (m.id === 'oricorio' ? { ...m, speciesKey: '0741' } : m)) };
    const panel = new ConsumablePanel({ itemId: 'oricorionectar', career: panelCareer, byKey, use: async () => panelCareer, onDone: () => undefined, onClose: () => undefined });
    document.body.append(panel.root);
    await wait(200);
    const rows = [...panel.root.querySelectorAll('.consumable-target')];
    checks.onlyOricorio = rows.filter((r) => !r.disabled).length === 1;
    rows.find((r) => !r.disabled)?.click();
    await wait(200);
    info.styleRows = [...panel.root.querySelectorAll('.consumable-form')].map((b) => `${b.textContent.trim()}${b.disabled ? ' (막힘)' : ''}`);
    checks.threeStyles = info.styleRows.length === 3;
    await wait(500);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
