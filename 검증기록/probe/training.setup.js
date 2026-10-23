// 훈련 검증 (2026-10-20, 목장 메뉴 [훈련], src/ui/trainingScreen.ts · 규칙 src/app/training.ts)
//  1) 규칙: 결과 20/60/20%(난수 주입 경계) → 노력치 30/10/5, 능력치 252·합계 510 한도, 남은 점수·완료 조건, 최대 HP 가 늘면 지금 HP 도
//  2) 메뉴: [포켓몬][훈련][운영][상점][외출], 포켓몬 하위는 박스만, 훈련 ▸ 트레이닝
//  3) 팝업: 로비와 같은 760 판·모래시계가 제목 앞·먼저 목장 포켓몬 카드 목록에서 고르기(◀▶ 없음) → 배경 600×343·샌드백 오른쪽·포켓몬 왼쪽(샌드백 쪽=오른쪽 행)·이름 Lv
//  4) 훈련: 걸어가 공격 반복·샌드백 맞음·게이지 3초 '훈련중...'·버튼 없음 → 멈추고 대성공!/노력치 +30
//  5) 투자: +1·+5·+10·초기화·남은 점수·다 나눠야 완료·한도 버튼 막힘·남는 점수 사라짐 알림
//  6) 끝: 'ㅇㅇ의 훈련이 끝났다!'·노력치/능력치 변화·세이브 → [닫기] 로 턴 1 (HUD 낮 → 황혼), 시작 전 그만두기·Esc 는 턴 없음
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/training.png 1280 760 검증기록/probe/training.setup.js 300
// 캡처용: 파일 앞에 window.__trainingProbe = { stop: 'pick' | 'ready' | 'training' | 'result' | 'allocate' | 'done' | 'cap' }; 를 붙인 사본 (대기 0~300).
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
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
  const opts = window.__trainingProbe ?? {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned, ownedStats } = await import('/src/app/career.ts');
  const T = await import('/src/app/training.ts');
  const W = await import('/src/app/weather.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));

  // ── 1) 규칙 ──
  const r = (x) => T.rollTraining(() => x);
  checks.rollGreat = r(0.1).grade === 'great' && r(0.1).points === 30 && r(0).grade === 'great';
  checks.rollGood = r(0.2).grade === 'good' && r(0.5).points === 10 && r(0.799).grade === 'good';
  checks.rollFail = r(0.8).grade === 'fail' && r(0.9).points === 5;
  let n = { great: 0, good: 0, fail: 0 };
  for (let i = 0; i < 20000; i++) n[T.rollTraining().grade]++;
  result.rollSample = n;
  checks.rollRatio = Math.abs(n.great / 20000 - 0.2) < 0.02 && Math.abs(n.good / 20000 - 0.6) < 0.02 && Math.abs(n.fail / 20000 - 0.2) < 0.02;
  const zero = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  const plan = T.emptyPlan();
  checks.roomStat = T.roomFor({ ...zero, atk: 250 }, plan, 'atk') === 2;
  checks.roomTotal = T.roomFor({ ...zero, hp: 252, atk: 252 }, plan, 'spe') === 6;
  checks.canAdd = T.canAdd(zero, plan, 10, 'atk', 10) && !T.canAdd(zero, plan, 10, 'atk', 11) && !T.canAdd({ ...zero, atk: 252 }, plan, 10, 'atk', 1);
  checks.finishRule = !T.canFinish(zero, plan, 5) && T.canFinish(zero, { ...plan, atk: 5 }, 5) && T.canFinish({ ...zero, hp: 252, atk: 252, def: 6 }, plan, 10);

  // 세이브: 목장 파이리(노력치 0) + 이상해씨(HP·공격 252 = 합계 504, 6 남음)
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const bulba = createStarterOwned(byKey.get('0001'));
  bulba.evs = { ...zero, hp: 252, atk: 252 };
  bulba.hp = ownedStats(byKey.get('0001'), bulba).hp;
  career.owned.push(bulba);
  career.party.push(bulba.id);
  const charId = career.party[0];
  career.player = { ...career.player, period: '낮', day: 3, season: 1 };
  // 날씨 효과가 훈련 결과를 바꾸지 않도록 중립 날씨(안개: 고스트·악 상승 / 격투·노말 하락)를 심는다.
  career.weather = { season: 1, week: 1, id: 'fog', name: '안개', typesUp: ['Ghost', 'Dark'], typesDown: ['Fighting', 'Normal'], image: null };
  const applied = T.applyTraining(career, charId, { ...T.emptyPlan(), hp: 252 }, byKey.get('0004'));
  checks.applyHpUp = applied.statsAfter.hp > applied.statsBefore.hp && applied.mon.hp === applied.statsAfter.hp && applied.evsAfter.hp === 252;
  checks.applyNoTurn = applied.career.player.period === '낮';

  // 날씨 규칙: 안개(고스트·악 상승 / 격투·노말 하락) — 고스트는 2배, 격투는 성공률 -15%p
  const wBonus = W.trainingWeatherFor(career, ['Ghost']);
  const wPenalty = W.trainingWeatherFor(career, ['Fighting']);
  const wNeutral = W.trainingWeatherFor(career, ['Fire']);
  checks.weatherBonus = wBonus?.bonus === true && wBonus.penalty === false;
  checks.weatherPenalty = wPenalty?.bonus === false && wPenalty.penalty === true;
  checks.weatherNeutral = wNeutral?.bonus === false && wNeutral.penalty === false;
  checks.penaltyBoundary = T.rollTraining(() => 0.64, 0.15).grade === 'good' && T.rollTraining(() => 0.65, 0.15).grade === 'fail';
  const pn = { great: 0, good: 0, fail: 0 };
  for (let i = 0; i < 20000; i++) pn[T.rollTraining(Math.random, 0.15).grade]++;
  result.penaltySample = pn;
  const nearP = (value, target) => Math.abs(value / 20000 - target) < 0.02;
  checks.penaltyRatio = nearP(pn.great, 0.2) && nearP(pn.good, 0.45) && nearP(pn.fail, 0.35);

  // ── 2) 메뉴 ──
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await wait(600);
  const menu = farmEl.querySelector('.home-menu');
  result.menu = [...menu.querySelectorAll('.home-menu-button')].map((b) => b.textContent);
  checks.menuOrder = JSON.stringify(result.menu) === JSON.stringify(['포켓몬', '훈련', '운영', '상점', '배틀', '외출']);
  menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
  await wait(50);
  checks.pokemonOnlyBox = JSON.stringify([...menu.querySelectorAll('.home-menu-item[data-menu="pokemon"] .home-menu-row')].map((x) => x.textContent)) === JSON.stringify(['박스']);
  menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-button').click();
  await wait(50);
  checks.trainingSubmenu = JSON.stringify([...menu.querySelectorAll('.home-menu-item[data-menu="training"] .home-menu-panel:not([hidden]) .home-menu-row')].map((x) => x.textContent)) === JSON.stringify(['트레이닝']);
  menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-button').click();
  await wait(30);
  const hud = (name) => farmEl.querySelector(`.pobre-hud-${name}`)?.textContent;
  result.hudBefore = hud('period');
  /** 훈련 ▸ 트레이닝 → 팝업. pickId 를 주면 그 포켓몬 카드를 눌러 [다음] 까지 (장면 그림이 실릴 때까지 기다린다) */
  const openTraining = async (pickId = null) => {
    menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-button').click();
    (await until(() => menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="트레이닝"]'))).click();
    const opened = await until(() => document.querySelector('.sky-scene.is-training'));
    if (opened && pickId) {
      (await until(() => opened.querySelector(`.sky-mon-card[data-id="${pickId}"]`))).click();
      opened.querySelector('[data-action="choose"]').click();
      await until(() => window.__pbl.training?.state().loaded);
    }
    return opened;
  };

  // ── 3) 팝업 ──
  let scene = await openTraining();
  checks.opened = Boolean(scene) && menu.querySelectorAll('.home-menu-panel:not([hidden])').length === 0;
  if (!scene) return done();
  const screen = window.__pbl.training;
  await wait(260); // 판이 열리는 애니메이션(180ms, scale 0.985 → 1)이 끝난 뒤 잰다
  const k = document.querySelector('#dev-home-screen').getBoundingClientRect().width / 1280;
  const size = (node) => {
    const rect = node.getBoundingClientRect();
    return { x: rect.left / k, y: rect.top / k, w: rect.width / k, h: rect.height / k, right: rect.right / k };
  };
  result.scene = size(scene);
  checks.lobbySize = Math.abs(result.scene.w - 940) < 1 && result.scene.h <= 740;
  const title = scene.querySelector('.sky-scene-title');
  checks.hourglassFirst = title.firstElementChild?.classList.contains('turn-cost') && title.textContent.trim() === '이 행동은 턴을 소모합니다트레이닝';
  // 먼저 목장 포켓몬 목록 (◀▶ 없음): 카드 2장, 첫 포켓몬이 골라져 있다, 카드를 누르면 바뀐다
  const cards = () => [...scene.querySelectorAll('.sky-mon-card')];
  result.cards = cards().map((c) => c.textContent);
  checks.pickList = screen.state().phase === 'pick' && cards().length === 2 && cards()[0].classList.contains('is-selected') &&
    cards()[0].textContent.includes('파이리') && cards()[1].textContent.includes('노력치 504 / 510') && !scene.querySelector('.training-pick, [data-action="next-mon"]');
  cards()[1].click();
  await wait(30);
  checks.pickByCard = screen.state().monId === bulba.id && scene.querySelectorAll('.sky-mon-card.is-selected').length === 1 && cards()[1].classList.contains('is-selected');
  cards()[0].click();
  await wait(30);
  checks.pickBack = screen.state().monId === charId;
  // 2026-10-21: 카드 목록에 스크롤바를 그리지 않는다 (넘쳐도 막대 폭 0, 눌림 1px 여유)
  {
    const grid = scene.querySelector('.stage-pick-grid');
    const before = grid.style.maxHeight;
    grid.style.maxHeight = '40px'; // 일부러 넘치게
    checks.pickNoScrollbar = getComputedStyle(grid).scrollbarWidth === 'none' && grid.offsetWidth === grid.clientWidth && grid.scrollHeight > grid.clientHeight;
    grid.style.maxHeight = before;
  }
  if (opts.stop === 'pick') return done();
  const weatherBar = scene.querySelector('.training-weather');
  checks.weatherBanner = Boolean(weatherBar) && weatherBar.querySelector('.training-weather-name')?.textContent === '안개';
  checks.weatherBannerRows = weatherBar?.querySelectorAll('.training-weather-row').length === 2 && weatherBar.querySelectorAll('.training-weather-type').length === 4;
  checks.weatherBannerUpDown = Boolean(weatherBar?.querySelector('.training-weather-row.is-up')) && Boolean(weatherBar?.querySelector('.training-weather-row.is-down'));
  await wait(150);
  checks.weatherIcons = [...(weatherBar?.querySelectorAll('.training-weather-type img') ?? [])].every((img) => img.naturalWidth > 0);
  scene.querySelector('[data-action="choose"]').click();
  await until(() => screen.state().phase === 'ready');
  // [뒤로] → 목록, 다시 [다음]
  scene.querySelector('[data-action="back"]').click();
  await wait(30);
  checks.backToPick = screen.state().phase === 'pick' && cards().length === 2;
  scene.querySelector('[data-action="choose"]').click();
  await until(() => screen.state().phase === 'ready');
  const stage = scene.querySelector('.training-stage');
  const stageBox = size(stage);
  checks.stageSize = Math.abs(stageBox.w - 600) < 1 && Math.abs(stageBox.h - 343.2) < 1.5 && getComputedStyle(stage).backgroundImage.includes('ui/training/training-bg.png');
  checks.framed = parseFloat(getComputedStyle(scene.querySelector('.training-frame')).borderTopWidth) >= 2;
  const bag = scene.querySelector('.training-sandbag');
  await until(() => bag.complete && bag.naturalWidth === 21);
  const bagBox = size(bag);
  checks.sandbagRight = bag.naturalWidth === 21 && bagBox.x - stageBox.x > 300 && getComputedStyle(bag).imageRendering === 'pixelated';
  await until(() => screen.state().loaded);
  let st = screen.state();
  result.ready = st;
  checks.spriteLoaded = st.loaded && st.anim === 'Idle';
  checks.facesSandbag = st.row === 2 && st.x < bagBox.x - stageBox.x;
  // 캔버스에 실제로 그려진 픽셀이 왼쪽 절반에 있다
  const painted = () => {
    const c = scene.querySelector('.training-canvas');
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let minX = c.width;
    let maxX = -1;
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (data[(y * c.width + x) * 4 + 3] > 0) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    return { minX, maxX };
  };
  await wait(100);
  result.paintedReady = painted();
  checks.monOnLeft = result.paintedReady.maxX > 0 && result.paintedReady.maxX < 300;
  const plate = () => scene.querySelector('.training-nameplate');
  result.plate = plate()?.textContent;
  checks.nameplate = result.plate === '파이리 Lv.5' && size(plate()).x - stageBox.x < 200;
  // 2026-10-23: 준비/훈련 화면은 판 684px로 키워 본문 스크롤이 없어야 한다.
  const readyBody = scene.querySelector('.sky-scene-body');
  checks.readyNoScroll = readyBody.scrollHeight <= readyBody.clientHeight + 1 && scene.scrollHeight <= scene.clientHeight + 1;
  await wait(60);
  if (opts.stop === 'ready') return done();

  // ── 4) 훈련 (대성공) ──
  screen.rng = () => 0.1;
  const t0 = performance.now();
  scene.querySelector('[data-action="start"]').click();
  await wait(50);
  st = screen.state();
  checks.trainingPhase = st.phase === 'training' && st.anim === 'Walk' && scene.querySelector('.training-gauge-text')?.textContent === '훈련중...';
  // 훈련 중에는 버튼이 아예 없다 (사용자 지시)
  checks.noButtonsWhileTraining = !scene.querySelector('.sky-scene-foot') && !scene.querySelector('[data-action="start"], [data-action="quit"], [data-action="back"]');
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
  checks.escIgnoredWhileTraining = Boolean(window.__pbl.training);
  await until(() => screen.state().anim === 'Attack', 3000);
  const attackX = screen.state().x;
  checks.walkedToBag = attackX > 200 && attackX < bagBox.x - stageBox.x;
  if (opts.stop === 'training') {
    await wait(900);
    return done();
  }
  const mid = await until(() => screen.state().gauge > 0.45 && screen.state().gauge < 0.75, 3000);
  result.midGauge = mid ? screen.state().gauge : null;
  checks.gaugeMoves = Boolean(mid) && parseFloat(scene.querySelector('.training-gauge-fill').style.width) > 40;
  await until(() => screen.state().phase === 'result', 5000);
  const took = performance.now() - t0;
  result.trainMs = Math.round(took);
  st = screen.state();
  result.afterTrain = { hits: st.hits, roll: st.roll };
  checks.threeSeconds = took > 2900 && took < 3500;
  checks.attackLoops = st.hits >= 2 && bag.classList.contains('is-hit');
  const frozenAt = JSON.stringify(painted());
  await wait(200);
  checks.motionStops = st.frozen && JSON.stringify(painted()) === frozenAt;
  checks.verdictGreat = scene.querySelector('.training-verdict.is-great .training-verdict-label')?.textContent === '대성공!' &&
    scene.querySelector('.training-verdict-points')?.textContent === '노력치 +30';
  if (opts.stop === 'result') {
    await wait(500);
    return done();
  }

  // ── 5) 투자 ──
  scene.querySelector('[data-action="next"]').click();
  await wait(30);
  checks.askText = scene.querySelector('.sky-scene-lead')?.textContent === '노력치를 어떤 능력치에 투자할까요?';
  const rows = [...scene.querySelectorAll('.training-alloc-row')];
  result.rowLabels = rows.map((row) => row.querySelector('.training-alloc-label').textContent);
  checks.sixRows = JSON.stringify(result.rowLabels) === JSON.stringify(['HP', '공격', '방어', '특수공격', '특수방어', '스피드']) &&
    rows.every((row) => JSON.stringify([...row.querySelectorAll('.training-step')].map((b) => b.textContent)) === '["+1","+5","+10"]');
  const step = (stat, n) => scene.querySelector(`.training-alloc-row[data-stat="${stat}"] .training-step[data-step="${n}"]`);
  const left = () => Number(scene.querySelector('.training-alloc-left').dataset.left);
  const finishBtn = () => scene.querySelector('[data-action="finish"]');
  checks.left30 = left() === 30 && finishBtn().disabled && scene.querySelector('[data-action="reset"]').disabled;
  step('atk', 10).click(); step('atk', 10).click(); step('atk', 10).click();
  await wait(20);
  checks.allSpent = left() === 0 && [...scene.querySelectorAll('.training-step')].every((b) => b.disabled) && !finishBtn().disabled &&
    scene.querySelector('.training-alloc-row[data-stat="atk"] .training-alloc-add')?.textContent === ' +30';
  scene.querySelector('[data-action="reset"]').click();
  await wait(20);
  checks.reset = left() === 30 && finishBtn().disabled && screen.state().plan.atk === 0;
  step('atk', 10).click(); step('atk', 10).click(); step('spe', 5).click();
  await wait(20);
  checks.left5 = left() === 5 && step('hp', 10).disabled && !step('hp', 5).disabled && finishBtn().disabled;
  for (let i = 0; i < 5; i++) step('hp', 1).click();
  await wait(20);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
  checks.escIgnoredWhileAllocating = Boolean(window.__pbl.training);
  checks.planDone = JSON.stringify(screen.state().plan) === JSON.stringify({ hp: 5, atk: 20, def: 0, spa: 0, spd: 0, spe: 5 }) && !finishBtn().disabled;
  // 2026-10-23: 투자 목록은 판 안에서 스크롤하고, 초기화/완료는 목록 아래 판 바닥에 있다.
  const allocList = scene.querySelector('.training-alloc-list');
  const allocFoot = scene.querySelector('.sky-scene-foot');
  const sceneRect = scene.getBoundingClientRect();
  const listRect = allocList.getBoundingClientRect();
  const footRect = allocFoot.getBoundingClientRect();
  const resetRect = scene.querySelector('[data-action="reset"]').getBoundingClientRect();
  const finishRect = scene.querySelector('[data-action="finish"]').getBoundingClientRect();
  checks.allocListFits = allocList.scrollHeight <= allocList.clientHeight + 1;
  checks.allocFooterBelow = footRect.top >= listRect.bottom - 1;
  checks.allocButtonsSeparate = resetRect.right < finishRect.left;
  checks.allocPanelFits = sceneRect.top >= 0 && sceneRect.bottom <= window.innerHeight + 1;
  if (opts.stop === 'allocate') return done();

  // ── 6) 끝 ──
  finishBtn().click();
  await until(() => screen.state().phase === 'done');
  checks.doneTitle = scene.querySelector('.training-done-title')?.textContent === '파이리의 훈련이 끝났다!';
  const doneRows = [...scene.querySelectorAll('.training-done-row')].map((row) => [row.dataset.stat, row.querySelector('.training-done-ev').textContent, row.querySelector('.training-done-stat').textContent]);
  result.doneRows = doneRows;
  checks.doneRows = JSON.stringify(doneRows.map((row) => [row[0], row[1]])) === JSON.stringify([['hp', '노력치 0 → 5'], ['atk', '노력치 0 → 20'], ['spe', '노력치 0 → 5']]);
  const saved = await store.load(0);
  const savedChar = saved.owned.find((mon) => mon.id === charId);
  checks.savedEvs = JSON.stringify(savedChar.evs) === JSON.stringify({ hp: 5, atk: 20, def: 0, spa: 0, spd: 0, spe: 5 });
  checks.statsMatch = doneRows.every((row) => row[2].endsWith(`→ ${ownedStats(byKey.get('0004'), savedChar)[row[0]]}`));
  checks.noTurnBeforeClose = saved.player.period === '낮' && hud('period') === '낮';
  if (opts.stop === 'done') return done();
  scene.querySelector('[data-action="close"]').click();
  await wait(100);
  const afterClose = await store.load(0);
  result.hudAfter = hud('period');
  checks.closed = !document.querySelector('.sky-scene.is-training') && !window.__pbl.training;
  checks.turnPassed = afterClose.player.period === '황혼' && result.hudAfter === '황혼';

  // 시작 전에 그만두기 / Esc → 턴 없음
  scene = await openTraining();
  scene.querySelector('[data-action="quit"]').click();
  await wait(60);
  scene = await openTraining(charId);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true })); // 준비 → 목록
  await wait(60);
  checks.escBackToPick = window.__pbl.training?.state().phase === 'pick';
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true })); // 목록 → 닫기
  await wait(60);
  checks.quitNoTurn = !document.querySelector('.sky-scene.is-training') && (await store.load(0)).player.period === '황혼' && hud('period') === '황혼';

  // 한도: 이상해씨(합계 504) 성공 10 → 6 만 넣고 4 는 사라짐
  scene = await openTraining(bulba.id);
  const s2 = window.__pbl.training;
  await until(() => s2.state().loaded && s2.state().monId === bulba.id);
  s2.rng = () => 0.5;
  s2.gaugeMs = 400;
  scene.querySelector('[data-action="start"]').click();
  await until(() => s2.state().phase === 'result', 5000);
  checks.verdictGood = scene.querySelector('.training-verdict.is-good .training-verdict-label')?.textContent === '성공!' &&
    scene.querySelector('.training-verdict-points')?.textContent === '노력치 +10';
  scene.querySelector('[data-action="next"]').click();
  await wait(20);
  checks.capButtons = step('hp', 1).disabled && step('atk', 1).disabled && !step('spe', 5).disabled && step('spe', 10).disabled;
  step('spe', 5).click(); step('spe', 1).click();
  await wait(20);
  const lost = scene.querySelector('.training-alloc-lost');
  checks.lostNotice = left() === 4 && lost?.dataset.lost === '4' && !finishBtn().disabled && [...scene.querySelectorAll('.training-step')].every((b) => b.disabled);
  if (opts.stop === 'cap') return done();
  finishBtn().click();
  await until(() => s2.state().phase === 'done');
  scene.querySelector('[data-action="close"]').click();
  await wait(100);
  const capSave = await store.load(0);
  const savedBulba = capSave.owned.find((mon) => mon.id === bulba.id);
  checks.capSaved = savedBulba.evs.spe === 6 && T.evTotal(savedBulba.evs) === 510 && capSave.player.period === '밤' && hud('period') === '밤';

  // 실패 글자
  scene = await openTraining(charId);
  const s3 = window.__pbl.training;
  await until(() => s3.state().loaded);
  s3.rng = () => 0.9;
  s3.gaugeMs = 300;
  scene.querySelector('[data-action="start"]').click();
  await until(() => s3.state().phase === 'result', 5000);
  checks.verdictFail = scene.querySelector('.training-verdict.is-fail .training-verdict-label')?.textContent === '실패...' &&
    scene.querySelector('.training-verdict-points')?.textContent === '노력치 +5';
  return done();
})();
