// 카지노 검증 (2026-10-21, 외출 > 카지노, 규칙 src/app/casino.ts · 화면 casinoLobby.ts / arenaScreen.ts)
//  1) 규칙: 무작위 포켓몬(전설·패러독스 없음·Lv.50·서로 다른 종·노력치 ≤510/≤252·공격기 있음), 승률(대칭 50%·상성 유리·10~90%),
//     배당(0.9/p·1.1~5배), 판돈(등급 한도·가진 돈·500 미만), 하루 1회(같은 날 막힘·다음 날 풀림), 정산(적중·빗나감·무승부)
//  2) 화면: 외출 넷째 카지노 → 판(빨간 하루 1회 제한·레이싱 준비중) → 투기장(배경·타이포·카드 정보·승률/배당·띠)
//     팀 안 고르면 토스트 · −/+ 500 · 정보 팝업 · [나가기]는 횟수 그대로 → 다시 들어가 레드 선택·[예측 시작]
//     → 돈 빠짐·저장·턴 그대로 → 배틀(둘 다 AI) → 결과 강제(레드 승) → 적중 정산·결과 창 → 목장 HUD 돈 → 같은 날 막힘
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/casino.png 1280 760 검증기록/probe/casino.setup.js 300
// 캡처용: 파일 앞에 window.__casinoProbe = { stop: 'lobby' | 'arena' | 'info' | 'toast' | 'result' }; 를 붙인 사본 (대기 0).
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 20; t++) {
      const value = await fn();
      if (value) return value;
      await wait(20);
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
  const opts = window.__casinoProbe ?? {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
  const C = await import('/src/app/casino.ts');
  const { wildEligible, expProfileOf } = await import('/src/game/exp.ts');
  const { DATA } = await import('/src/game/data.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((e) => [e.key, e]));

  // ── 1) 규칙 ──
  const PARADOX = [984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995, 1005, 1006, 1009, 1010, 1020, 1021, 1022, 1023];
  let pairOk = true;
  let notFinal = 0;
  const lopsided = [];
  for (let i = 0; i < 200; i++) {
    const [r, b] = C.rollArenaPair(roster);
    // 최종진화형만 (2026-10-21)
    for (const m of [r, b]) if (expProfileOf(m.entry).final !== true) notFinal++;
    lopsided.push(Math.max(C.arenaOdds(r, b).redWin, 1 - C.arenaOdds(r, b).redWin));
    for (const m of [r, b]) {
      const total = Object.values(m.owned.evs).reduce((a, v) => a + v, 0);
      if (
        m.owned.level !== 50 || !wildEligible(m.entry, 50) || PARADOX.includes(Number(m.entry.no)) ||
        total > 510 || Object.values(m.owned.evs).some((v) => v > 252) ||
        !m.owned.moves.some((id) => DATA.moves[id]?.category !== 'Status')
      ) pairOk = false;
    }
    if (r.entry.no === b.entry.no) pairOk = false;
  }
  checks.randomPairs = pairOk;
  checks.finalOnly = notFinal === 0;
  // 지닌 도구 (2026-10-21): 늘 하나, 뺀 도구·나무열매·전용 도구 없음, 타입 강화 도구는 그 포켓몬 타입만, 승률엔 안 들어감
  const { ITEMS, TYPE_BOOST_ITEMS } = await import('/src/game/items.ts');
  const banned = ['heatrock', 'damprock', 'electricseed', 'terrainextender', 'gripclaw', 'bindingband', 'throatspray', 'ejectbutton', 'ejectpack', 'redcard', 'shedshell', 'boosterenergy', 'heavydutyboots', 'utilityumbrella', 'lightball', 'leek', 'souldew', 'sitrusberry', 'lumberry', 'occaberry', 'custapberry', 'micleberry'];
  const seenItems = new Set();
  let itemBad = 0;
  for (let i = 0; i < 300; i++) {
    for (const m of C.rollArenaPair(roster)) {
      const id = m.owned.item;
      seenItems.add(id);
      if (!id || !ITEMS[id] || banned.includes(id) || ITEMS[id].only || ITEMS[id].berry) itemBad++;
      else if (TYPE_BOOST_ITEMS[id] && !m.entry.types.includes(TYPE_BOOST_ITEMS[id])) itemBad++;
    }
  }
  result.itemKinds = seenItems.size;
  checks.arenaItems = itemBad === 0 && seenItems.size > 30;
  const poolFire = C.arenaItemPool(['Fire']);
  checks.typeItemsOwnType = poolFire.includes('charcoal') && poolFire.includes('flameplate') && !poolFire.includes('mysticwater') && !poolFire.includes('normalgem') &&
    C.arenaItemPool(['Normal']).includes('normalgem') && banned.every((id) => !poolFire.includes(id)) && poolFire.includes('leftovers') && poolFire.includes('focussash');
  {
    const [r, b] = C.rollArenaPair(roster);
    const withItem = C.arenaOdds(r, b);
    r.owned.item = 'choiceband'; b.owned.item = 'lifeorb';
    const other = C.arenaOdds(r, b);
    r.owned.item = null; b.owned.item = null;
    checks.oddsIgnoreItem = JSON.stringify(withItem) === JSON.stringify(other) && JSON.stringify(other) === JSON.stringify(C.arenaOdds(r, b));
  }
  result.lopsided = { mean: Math.round((lopsided.reduce((a, v) => a + v, 0) / lopsided.length) * 1000) / 10, over75: lopsided.filter((v) => v > 0.75).length };
  const evs = C.randomEvs();
  checks.randomEvsFull = Object.values(evs).reduce((a, v) => a + v, 0) === 510;
  const mk = (key) => {
    const entry = byKey.get(key);
    const owned = createWildOwned(entry, 50);
    owned.nature = 'hardy';
    owned.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    owned.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    return { entry, owned };
  };
  const pikaA = mk('0025');
  const pikaB = { ...mk('0025') };
  pikaB.owned = { ...pikaA.owned };
  const mirror = C.arenaOdds(pikaA, pikaB);
  checks.mirror50 = mirror.redWin === 0.5 && mirror.redOdds === 1.8;
  const gyara = mk('0130');
  gyara.owned = { ...gyara.owned, moves: ['waterfall'] };
  const char = mk('0006');
  char.owned = { ...char.owned, moves: ['flamethrower'] };
  const typeEdge = C.arenaOdds(gyara, char);
  result.typeEdge = typeEdge;
  checks.typeAdvantage = typeEdge.redWin > 0.5 && typeEdge.redWin <= 0.9 && typeEdge.blueWin >= 0.1;
  checks.oddsFormula = C.oddsFor(0.5) === 1.8 && C.oddsFor(0.9) === 1.1 && C.oddsFor(0.1) === 5 && C.oddsFor(0.3) === 3;
  const pl = (rank, money) => ({ name: 'x', money, day: 3, season: 1, reputation: 0, rank });
  // 2026-10-21 등급 6개: 주니어 1,000 · 슈퍼 2,000 · 하이퍼 3,000 · 마스터 4,000 · 브레이브 5,000 · 챔피언 10,000
  checks.betLimits = C.maxBet(pl('주니어', 99999)) === 1000 && C.maxBet(pl('슈퍼', 99999)) === 2000 && C.maxBet(pl('하이퍼', 99999)) === 3000 &&
    C.maxBet(pl('마스터', 99999)) === 4000 && C.maxBet(pl('브레이브', 99999)) === 5000 && C.maxBet(pl('챔피언', 99999)) === 10000;
  checks.betByMoney = C.maxBet(pl('챔피언', 2700)) === 2500 && C.maxBet(pl('챔피언', 499)) === 0 && C.clampBet(1200, pl('주니어', 9999)) === 1000 && C.clampBet(0, pl('주니어', 9999)) === 500;
  const today = { ...pl('주니어', 1000), period: '낮' };
  const used = { ...today, casinoDay: C.todayKey(today) };
  checks.oncePerDay = C.canPlayToday(today) && !C.canPlayToday(used) && !C.canPlayToday({ ...used, period: '밤' }) && C.canPlayToday({ ...used, day: 4 });
  const o = { redWin: 0.4, blueWin: 0.6, redOdds: 2.25, blueOdds: 1.5 };
  checks.payout = C.payout('red', 'red', 1000, o) === 2250 && C.payout('blue', 'red', 1000, o) === 0 && C.payout('red', null, 1000, o) === 1000 && C.payout('blue', 'blue', 500, o) === 750;

  // ── 2) 화면 ──
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, money: 3000, rank: '슈퍼', period: '낮', day: 3, season: 1 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await wait(600);
  const menu = farmEl.querySelector('.home-menu');
  const hudMoney = () => (farmEl.querySelector('.pobre-hud-money')?.textContent ?? '').replace(/[^0-9]/g, '');
  const openLobby = async () => {
    if (!menu.querySelector('.home-menu-item[data-menu="outing"].is-open')) menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
    (await until(() => menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="카지노"]'))).click();
    return until(() => document.querySelector('.sky-scene.is-casino'));
  };
  menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  await wait(50);
  result.outing = [...menu.querySelectorAll('.home-menu-item[data-menu="outing"] .home-menu-row')].map((r) => r.textContent);
  checks.outingFourth = JSON.stringify(result.outing) === JSON.stringify(['사파리존', '아르바이트', '카지노']);
  let lobby = await openLobby();
  checks.lobbyOpens = Boolean(lobby);
  if (!lobby) return done();
  const limit = lobby.querySelector('.casino-limit');
  checks.redLimit = limit?.textContent === '하루 1회 제한' && getComputedStyle(limit).color === 'rgb(208, 38, 27)' &&
    limit.compareDocumentPosition(lobby.querySelector('.sky-scene-title')) & Node.DOCUMENT_POSITION_FOLLOWING;
  checks.noHourglass = !lobby.querySelector('.turn-cost');
  checks.racingSoon = lobby.querySelector('[data-casino="racing"]')?.getAttribute('aria-disabled') === 'true' && lobby.querySelector('[data-casino="racing"]').textContent.includes('준비중');
  if (opts.stop === 'lobby') return done();

  // 투기장 열기
  const enterArena = async () => {
    lobby.querySelector('[data-casino="arena"]').click();
    const arena = await until(() => document.querySelector('.arena-screen'));
    await until(() => !document.querySelector('.loading-curtain') || document.querySelector('.loading-curtain').hidden, 5000);
    await wait(200);
    return arena;
  };
  let arena = await enterArena();
  checks.arenaOpens = Boolean(arena) && farmEl.hidden && !document.querySelector('.sky-scene.is-casino');
  if (!arena) return done();
  checks.arenaBg = getComputedStyle(arena).backgroundImage.includes('ui/casino/arena-bg.png') && arena.querySelector('.arena-title')?.textContent === '어느 팀이 승리할까?';
  const card = (team) => arena.querySelector(`.arena-card.is-${team}`);
  checks.cardsInfo = ['red', 'blue'].every((team) => {
    const c = card(team);
    return c.querySelector('.arena-name')?.textContent && c.querySelectorAll('.arena-type').length >= 1 && c.querySelector('.arena-ability b')?.textContent && c.querySelector('.arena-item b')?.textContent && c.querySelector('.arena-item .item-icon') &&
      c.querySelectorAll('.arena-stat').length === 6 && c.querySelectorAll('.arena-stat-value').length === 6 && c.querySelectorAll('.arena-move').length >= 1 && c.querySelector('.arena-lv')?.textContent === 'Lv.50';
  });
  const k = document.querySelector('#dev-home-screen').getBoundingClientRect().width / 1280 || 1;
  const box = (n) => { const r = n.getBoundingClientRect(); return { x: r.left / k, y: r.top / k, right: r.right / k, bottom: r.bottom / k }; };
  checks.redLeftBlueRight = box(card('red')).right < 640 && box(card('blue')).x > 640;
  checks.itemNote = arena.querySelector('.arena-tug-note')?.textContent === '지닌 도구는 승률계산에 포함되어 있지 않습니다.' && box(arena.querySelector('.arena-tug-note')).y > box(arena.querySelector('.arena-tug')).bottom;
  // 도구 줄이 들어가도 카드 안에 다 들어간다 (팀 선택 버튼이 카드 안)
  checks.cardFits = ['red', 'blue'].every((team) => { const c = card(team); const pickBox = box(c.querySelector('.arena-pick')); return c.scrollHeight <= c.clientHeight + 1 && pickBox.bottom <= box(c).bottom - 3; });
  checks.pickFits = ['red', 'blue'].every((team) => { const c = card(team); const pickBox = box(c.querySelector('.arena-pick')); return pickBox.y >= box(c).y && pickBox.bottom <= 720; });
  const startBox = box(arena.querySelector('.arena-start'));
  checks.startFits = startBox.y >= 0 && startBox.bottom <= 720;
  checks.descScroll = ['red', 'blue'].every((team) => { const c = card(team); const desc = c.querySelector('.arena-desc'); return Boolean(desc) && getComputedStyle(desc).overflowY === 'auto'; });
  const exitBox = box(arena.querySelector('[data-action="exit"]'));
  checks.exitTopRight = exitBox.right > 1200 && exitBox.y < 80;
  const winText = (team) => arena.querySelector(`.arena-rate.is-${team} .arena-rate-win`).textContent;
  const oddsText = (team) => arena.querySelector(`.arena-rate.is-${team} .arena-rate-odds`).textContent;
  result.rates = { red: [winText('red'), oddsText('red')], blue: [winText('blue'), oddsText('blue')] };
  checks.ratesShown = parseInt(winText('red')) + parseInt(winText('blue')) === 100 && /^배당 ×\d\.\d\d$/.test(oddsText('red'));
  if (opts.stop === 'arena') return done();

  // 판돈 −/+
  const amt = () => Number(arena.querySelector('.arena-amt').dataset.bet);
  const btn = (a) => arena.querySelector(`[data-action="${a}"]`);
  checks.betStartsMin = amt() === 500 && btn('minus').disabled;
  btn('plus').click(); btn('plus').click(); btn('plus').click(); btn('plus').click();
  await wait(20);
  checks.betMaxRank = amt() === 2000 && btn('plus').disabled; // 슈퍼 2000, 돈 3000
  btn('minus').click();
  await wait(20);
  checks.betMinus = amt() === 1500;
  // 정보 팝업
  const info = arena.querySelector('[data-arena-info]');
  info.dispatchEvent(new PointerEvent('pointerenter'));
  await wait(30);
  const tip = info.querySelector('.arena-info-tip');
  result.tip = tip.textContent;
  checks.infoPopup = getComputedStyle(tip).display !== 'none' && tip.querySelectorAll('li').length === 6 && tip.textContent.includes('주니어 트레이너최대 1,000 G') && tip.textContent.includes('마스터 트레이너최대 4,000 G') &&
    tip.textContent.includes('브레이브 트레이너최대 5,000 G') && tip.textContent.includes('챔피언최대 10,000 G') && !tip.textContent.includes('챔피언 트레이너') &&
    tip.querySelector('li.is-mine')?.textContent.startsWith('슈퍼');
  if (opts.stop === 'info') return done();
  info.dispatchEvent(new PointerEvent('pointerleave'));
  // 팀 안 고르고 예측 시작 → 토스트
  btn('start').click();
  await wait(60);
  const toast = arena.querySelector('.arena-toast');
  checks.pickFirstToast = toast.classList.contains('is-on') && toast.textContent === '먼저 팀을 골라 주세요' && window.__pbl.arena.state().busy === false;
  if (opts.stop === 'toast') return done();

  // [나가기] → 횟수 그대로, 다시 들어갈 수 있다
  btn('exit').click();
  await until(() => !document.querySelector('.arena-screen') && !farmEl.hidden, 6000);
  await wait(500);
  const afterExit = await store.load(0);
  checks.exitKeepsTry = !afterExit.player.casinoDay && afterExit.player.money === 3000;
  lobby = await openLobby();
  checks.canReenter = lobby.querySelector('[data-casino="arena"]').getAttribute('aria-disabled') !== 'true';
  arena = await enterArena();

  // 레드 선택 · 1000 G · 예측 시작
  arena.querySelector('[data-pick="red"]').click();
  await wait(20);
  checks.pickRed = card('red').classList.contains('is-picked') && !card('blue').classList.contains('is-picked');
  arena.querySelector('[data-action="plus"]').click();
  await wait(20);
  const redOdds = parseFloat(oddsText('red').replace(/[^0-9.]/g, ''));
  const bet = amt();
  btn('start').click();
  const game = await until(() => window.__pbl.game && document.querySelector('.arena-screen') === null && window.__pbl.game, 15000);
  const started = await store.load(0);
  checks.betSaved = started.player.money === 3000 - bet && started.player.casinoDay === '1-3' && started.player.period === '낮';
  checks.battleBothAi = Boolean(game) && game.isManual(0) === false && game.isManual(1) === false;
  await wait(800);
  // 결과 강제: 레드(왼쪽) 승리
  game.over = true;
  game.winnerSide = 0;
  game.overTicks = 9999;
  const res = await until(() => document.querySelector('.is-arena-result'), 10000);
  checks.resultShown = Boolean(res) && res.querySelector('.sky-scene-title')?.textContent === '적중!';
  const paid = Math.floor(bet * redOdds);
  result.money = { bet, redOdds, paid, shown: res?.querySelector('.arena-result-money')?.textContent };
  checks.resultMoney = res?.querySelector('.arena-result-money')?.textContent === `+${paid.toLocaleString('ko-KR')} G`;
  if (opts.stop === 'result') return done();
  res.querySelector('[data-action="confirm"]').click();
  await until(() => !farmEl.hidden && !document.querySelector('.is-arena-result'), 8000);
  await wait(500);
  const final = await store.load(0);
  checks.settled = final.player.money === 3000 - bet + paid && hudMoney() === String(3000 - bet + paid);
  checks.noTurnUsed = final.player.period === '낮' && final.player.day === 3;
  lobby = await openLobby();
  checks.blockedSameDay = lobby.querySelector('[data-casino="arena"]').getAttribute('aria-disabled') === 'true' && lobby.textContent.includes('오늘은 이미 참여했습니다');
  lobby.querySelector('[data-action="back"]').click();
  return done();
})();
