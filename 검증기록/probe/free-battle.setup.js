// 프리배틀 흐름 검증:
//  - 배틀 > 프리배틀(홈 메뉴, 2026-10-21) → 난이도 3줄 → 출전 2마리 → 야생 2마리
//  - 야생 레벨 범위·진화 단계·전설 제외, 내 파티 직접 조작, 야생 AI
//  - 승리 시 원작 획득 공식×3 경험치가 출전 2마리 모두에게, 결과 게이지·레벨업, 확인 → 목장
//  - 파티 전원 HP/PP/상태 회복, 세이브에 exp/level/pending 저장, 새 기술 말풍선
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/free-battle.png 1280 760 검증기록/probe/free-battle.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 12000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned, ownedStats } = await import('/src/app/career.ts');
  const { expForLevel, levelForExp } = await import('/src/game/exp.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});

  // 1) 세이브 심기: 이상해씨 + 파이리 + 꼬부기 (모두 Lv.5)
  const career = createStarterCareer('게스트', byKey.get('0001'));
  for (const key of ['0004', '0007']) career.owned.push(createStarterOwned(byKey.get(key)));
  career.party = career.owned.map((mon) => mon.id);
  await store.save(career);
  const before = Object.fromEntries(career.owned.map((mon) => [mon.id, { no: byKey.get(mon.speciesKey).no, exp: mon.exp, level: mon.level }]));

  // 1-1) 야생 표본: 티어마다 3마리씩 80번 → 레벨 범위·진화 단계·전설 제외·기술/도구
  const samples = [];
  for (const tier of window.__pbl.freeBattle.tiers) {
    for (let i = 0; i < 80; i++) samples.push({ tier, wilds: window.__pbl.freeBattle.rollWildTeam(roster, 3, tier) });
  }
  const allWilds = samples.flatMap((sample) => sample.wilds);
  result.sampleSize = allWilds.length;
  checks.sampleCount = samples.every((sample) => sample.wilds.length === 3);
  checks.sampleLevels = samples.every((sample) =>
    sample.wilds.every((wild) => wild.level >= sample.tier.minLevel && wild.level <= sample.tier.maxLevel),
  );
  checks.sampleEligible = allWilds.every((wild) => window.__pbl.exp.wildEligible(wild.entry, wild.level));
  // 2026-10-20: 패러독스 없음, 아이템 사용·통신 진화체 없음 (라이츄·후딘·괴력몬·팬텀 …)
  const PARADOX = [984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995, 1005, 1006, 1009, 1010, 1020, 1021, 1022, 1023];
  checks.sampleNoParadox = allWilds.every((wild) => !PARADOX.includes(Number(wild.entry.no)));
  const profile = (no) => window.__pbl.exp.data.species[no] ?? {};
  checks.sampleNoTradeItemEvo = allWilds.every((wild) => !profile(wild.entry.no).tradeOrItemEvo);
  checks.tradeItemFlags = ['0026', '0038', '0065', '0068', '0094'].every((no) => profile(no).tradeOrItemEvo === true) &&
    ['0005', '0012', '0196'].every((no) => !profile(no).tradeOrItemEvo);
  checks.sampleNoItem = allWilds.every((wild) => wild.owned.item === null && wild.owned.shiny === false);
  checks.sampleMoves = allWilds.every((wild) => wild.owned.moves.length >= 1 && wild.owned.moves.length <= 4);
  checks.sampleNotAllStatus = allWilds.every((wild) =>
    wild.owned.moves.some((id) => window.__pbl.data.moves[id]?.category !== 'Status'),
  );
  // 패배는 경험치 0, 그래도 회복
  const loss = window.__pbl.freeBattle.applyBattleResult(career, byKey, career.party.slice(0, 2), samples[0].wilds, false);
  checks.lossNoExp =
    loss.totalGain === 0 &&
    loss.rows.length === 2 &&
    loss.rows.every((row) => row.gain === 0 && row.beforeExp === row.afterExp && row.beforeLevel === row.afterLevel) &&
    loss.career.owned.filter((mon) => career.party.includes(mon.id)).every((mon) => mon.status === 'none');

  // 2) 게스트 → 목장
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await wait(500);

  // 3) 배틀 > 프리배틀 (옆 칸 타이틀 매치는 2026-10-21 부터 기능이 있다: title-match.setup.js)
  const openFree = async () => {
    farmEl.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
    return until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]'));
  };
  const freeRow = await openFree();
  checks.outingBattle = Boolean(freeRow);
  checks.titleSoon = Boolean(farmEl.querySelector('.home-menu-row[data-item="타이틀 매치"]')) && !farmEl.querySelector('.home-menu-row[data-item="타이틀 매치"]').classList.contains('is-soon');
  freeRow.click();
  const hub = await until(() => document.querySelector('.sky-scene'));
  checks.hubOpen = Boolean(hub) && hub.querySelector('.sky-scene-title')?.textContent.includes('프리배틀') && !hub.textContent.includes('타이틀 매치');
  checks.hubHasBack = Boolean(document.querySelector('.sky-scene-foot [data-action="back"]'));

  // 4) 프리배틀 → 바로 난이도 3줄
  const tierButtons = await until(() => {
    const rows = [...document.querySelectorAll('.sky-choice[data-tier]')];
    return rows.length === 9 ? rows : null;
  });
  result.tiers = tierButtons?.map((button) => button.querySelector('.sky-choice-desc')?.textContent);
  result.tierGroups = [...document.querySelectorAll('.sky-tier-group-title')].map((node) => node.textContent);
  checks.nineTiers = Boolean(tierButtons);
  checks.tierGroups = JSON.stringify(result.tierGroups) === JSON.stringify(['초급 배틀', '중급 배틀', '고급 배틀']);
  checks.tierTexts =
    result.tiers?.[0] === 'LV.1~5 야생과 대결합니다.' &&
    result.tiers?.[3] === 'LV.15~20 야생과 대결합니다.' &&
    result.tiers?.[6] === 'LV.25~30 야생과 대결합니다.' &&
    result.tiers?.[8] === 'LV.35~40 야생과 대결합니다.';
  // 뒤로가기: 난이도 → 목장 (로비가 닫힌다) → 메뉴로 다시 들어온다
  document.querySelector('.sky-scene-foot [data-action="back"]').click();
  await wait(150);
  checks.backToHub = !document.querySelector('.sky-scene');
  (await openFree()).click();
  await until(() => document.querySelectorAll('.sky-choice[data-tier]').length === 9);
  document.querySelector('.sky-choice[data-tier="intermediate-1"]').click();

  // 5) 출전 2마리
  const cards = await until(() => {
    const list = [...document.querySelectorAll('.sky-mon-card')];
    return list.length === 3 ? list : null;
  });
  checks.threeCards = Boolean(cards);
  cards[0].click();
  await wait(50);
  [...document.querySelectorAll('.sky-mon-card')][1].click();
  await wait(50);
  const selected = [...document.querySelectorAll('.sky-mon-card.is-selected')];
  checks.selectedTwo = selected.length === 2 && selected[0].querySelector('.sky-mon-order')?.textContent === '1';
  checks.startText = document.querySelector('[data-action="start"]')?.textContent === '출전 (2/3)';
  document.querySelector('[data-action="start"]').click();

  // 6) 배틀 시작: 야생도 2마리
  const game = await until(() => (window.__pbl.game?.teams?.[0]?.length === 2 ? window.__pbl.game : null), 20000);
  checks.battleStarted = Boolean(game) && !document.querySelector('.sky-scene') && document.querySelector('#dev-home-screen').hidden;
  if (!game) return done();
  const wilds = game.teams[1].map((pokemon) => ({ entry: pokemon.entry, level: pokemon.build.level }));
  result.wilds = wilds.map((wild) => `${wild.entry.ko} Lv.${wild.level}`);
  checks.wildCount = game.teams[1].length === 2;
  checks.wildLevels = wilds.every((wild) => wild.level >= 10 && wild.level <= 20);
  checks.wildEligible = wilds.every((wild) => window.__pbl.exp.wildEligible(wild.entry, wild.level));
  checks.wildNoItem = game.teams[1].every((pokemon) => pokemon.build.item === null && pokemon.mega === null);
  checks.playerManual = game.isManual(0) && !game.isManual(1);

  // 7) 승리 처리
  const expectedGain = window.__pbl.freeBattle.battleExpReward(wilds);
  result.expectedGain = expectedGain;
  game.over = true;
  game.winnerSide = 0;
  game.overTicks = 9999;
  const resultPanel = await until(() => document.querySelector('.sky-scene.is-result'), 8000);
  checks.resultShown = Boolean(resultPanel) && resultPanel.textContent.includes('승리!');
  checks.resultRows = resultPanel?.querySelectorAll('.sky-result-row').length === 2;
  result.resultText = resultPanel?.textContent?.slice(0, 180);
  const saved = await store.load(0);
  result.saved = saved?.owned.map((mon) => ({ no: byKey.get(mon.speciesKey)?.no, level: mon.level, exp: mon.exp, hp: mon.hp, pp: mon.pp, status: mon.status, pending: mon.pendingMoves?.length ?? 0 }));
  // 결과 화면의 두 줄이 선택한 두 마리와 같은지 (id 는 세이브에서 파티 순서로 확인)
  const partyIds = career.party.slice(0, 2);
  const shareBase = Math.floor(expectedGain / partyIds.length);
  const remainder = expectedGain % partyIds.length;
  const shares = partyIds.map((_, index) => shareBase + (index < remainder ? 1 : 0));
  result.shares = shares;
  checks.gainSplit = shares.reduce((sum, value) => sum + value, 0) === expectedGain;
  checks.gainApplied = partyIds.every((id, index) => {
    const mon = saved?.owned.find((item) => item.id === id);
    const old = before[id];
    if (!mon || !old) return false;
    const expectedExp = Math.min(expForLevel(old.no, 50), old.exp + shares[index]);
    return mon.exp === expectedExp && mon.level === levelForExp(old.no, expectedExp);
  });
  checks.healed = saved?.owned.filter((mon) => career.party.includes(mon.id)).every((mon) => {
    const entry = byKey.get(mon.speciesKey);
    const maxHp = ownedStats(entry, mon).hp;
    return mon.hp === maxHp && mon.status === 'none' && mon.pp.every((pp, i) => pp === (mon.moves[i] ? window.__pbl.data.moves[mon.moves[i]]?.pp : 0));
  });
  const pendingCount = saved?.owned.filter((mon) => (mon.pendingMoves?.length ?? 0) > 0).length ?? 0;
  result.pendingCount = pendingCount;
  checks.pendingSaved = saved?.owned.every((mon) => Array.isArray(mon.pendingMoves));
  // 배틀 한 판 = 행동 한 번 (2026-10-20): 낮 → 황혼, 날·계절은 그대로
  result.time = { before: [career.player.period ?? '낮', career.player.day, career.player.season], after: [saved?.player.period, saved?.player.day, saved?.player.season] };
  checks.timeAdvanced = (career.player.period ?? '낮') === '낮' && saved?.player.period === '황혼' &&
    saved.player.day === career.player.day && saved.player.season === career.player.season;

  // 8) 확인 → 목장, 말풍선 수 = 대기 기술이 있는 개체 수
  document.querySelector('.sky-scene.is-result [data-action="confirm"]').click();
  const homeAgain = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.backToFarm = Boolean(homeAgain);
  await wait(500);
  checks.farmMons = document.querySelectorAll('.dev-home-mon').length === 3;
  checks.bubbles = document.querySelectorAll('.home-learn-bubble').length === pendingCount;
  checks.battleCleared = window.__pbl.game === null;
  checks.hudPeriodAfter = document.querySelector('#dev-home-screen .pobre-hud-period')?.textContent === '황혼' &&
    document.querySelector('#dev-home-screen').dataset.period === 'dusk';

  return done();
})();
