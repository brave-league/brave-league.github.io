window.__safariProbe = { stop: 'inside' };
// 사파리존 검증 (2026-10-20): 외출 > 사파리존 → 맵 목록(가격순·미리보기·해금) → 입장(턴 1) → 야생 10마리 → 정보 → 퇴장
//  1) 규칙(화면 없이): 등급별 레벨 5~10/20/30/40/50/65(주니어·슈퍼·하이퍼·마스터·브레이브·챔피언), 야생의 들판은 종족값 350 이하만(2026-10-21), 맵 타입 하나 이상 걸침('전체'면 제한 없음), 기본 모습만,
//     wildEligible(전설·환상·울트라비스트 제외, 진화 단계 맞춤), 기술 1~4개·전부 변화기 아님, 10마리.
//  2) 목록: 카드 10장·가격 오름차순·썸네일(원본 아님, 잠겨도 원래 색)·모래시계·'…타입이 등장합니다.'·'등장 포켓몬 수 n마리'(들판 5)·잠김/해금/돈 부족
//  3) 해금(숲 1,500G): 확인창 → 돈 차감·flags 저장·HUD 돈·카드 '입장'
//  4) 입장: 시간은 그대로(낮, 안도 낮 조명), 목장 숨김, 사파리 화면·맵 그림 map_02, 야생 10마리(풀/벌레·Lv.5~10)
//  5) 카메라: 휠 축소는 되고(홈과 같은 줌 범위) 확대는 처음 값까지, 빈 땅 끌기로 시점 이동 / 포켓몬: 끌어도 제자리, 클릭 → [정보] → 정보창(목장과 같은 자리)
//  5-1) 이로치 1/512: 확률값, 확률 1/0 일 때 전부/없음, 이로치 개체는 sprite-shiny 그림·정보창 ★
//  6) [퇴장] → 턴 1(낮 → 황혼) 저장, 목장, HUD 황혼, 사파리 화면 숨김. 다시 들어가면 황혼 조명, 나오면 밤.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/safari.png 1280 760 검증기록/probe/safari.setup.js 600
// 캡처: 파일 앞에 window.__safariProbe = { stop: 'lobby' | 'inside' | 'info' | 'shiny' }; 를 붙인 사본.
// (목록 배치 후보 비교 safari-lobby-candidates.png 는 세로/격자를 찍어 붙였다. 격자로 정한 뒤 세로 CSS 는 지웠다.)
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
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
  const opts = window.__safariProbe ?? {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const safari = await import('/src/app/safari.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  const DATA = window.__pbl.data;
  const { wildEligible } = window.__pbl.exp;
  const maps = await safari.loadSafariMaps();

  // ── 1) 규칙 ──
  checks.tenMaps = maps.length === 10;
  checks.fieldIsFree = maps.find((map) => map.id === 'map_01')?.price === 0 && maps.find((map) => map.id === 'map_01')?.types[0] === 'all';
  const ranks = { 주니어: 10, 슈퍼: 20, 하이퍼: 30, 마스터: 40, 브레이브: 50, 챔피언: 65 };
  checks.levelTable = Object.entries(ranks).every(([rank, max]) => safari.safariLevelRange(rank).join() === `5,${max}`) &&
    safari.safariLevelRange(undefined).join() === '5,10';
  const bad = [];
  let sampled = 0;
  const attack = (id) => DATA.moves[id]?.usable && DATA.moves[id].category !== 'Status';
  for (const map of maps) {
    for (const [rank, max] of Object.entries(ranks)) {
      const mons = safari.rollSafariMons(roster, map, rank);
      if (mons.length !== safari.safariMonCount(map)) bad.push(`${map.name}/${rank}: ${mons.length}마리`);
      for (const { entry, owned } of mons) {
        sampled++;
        const why = [];
        if (owned.level < 5 || owned.level > max) why.push(`레벨 ${owned.level}`);
        if (entry.key !== entry.no) why.push('기본 모습 아님');
        if (!wildEligible(entry, owned.level)) why.push('wildEligible 아님');
        if (!map.types.includes('all') && !entry.types.some((type) => map.types.includes(type))) why.push(`타입 ${entry.types}`);
        if (owned.moves.length < 1 || owned.moves.length > 4) why.push(`기술 ${owned.moves.length}개`);
        if (!owned.moves.some(attack)) why.push('전부 변화기');
        if (why.length) bad.push(`${map.name}/${rank}: ${entry.ko} Lv.${owned.level} ${why.join(',')}`);
      }
    }
  }
  result.sampled = sampled;
  result.bad = bad.slice(0, 10);
  // 2026-10-23: 모든 맵 기본 5마리 × 등급 6 → 300마리 (업그레이드 +1/+2/+3은 safari-upgrade probe)
  checks.rulesHold = bad.length === 0 && sampled === 300;
  checks.fieldFive = maps.every((map) => safari.safariMonCount(map) === 5);
  // 전기·비행 맵에 걸쳐 있는 다른 타입도 나온다 (예: 비행/노말)
  const thunder = maps.find((map) => map.id === 'map_08');
  const thunderPool = safari.safariPool(roster, thunder, 20);
  checks.overlapOtherTypes = thunderPool.some((entry) => entry.types.includes('Normal') && entry.types.includes('Flying'));
  // 진화 단계: Lv.10 풀에 '진화 레벨이 지난 진화 전'(캐터피 7)·'레벨이 안 된 진화체'(버터플 10 → 단데기 7 진화 뒤 Lv.10 진화)가 섞이지 않는다
  const forest = maps.find((map) => map.id === 'map_02');
  const pool10 = safari.safariPool(roster, forest, 10);
  result.forest10 = pool10.slice(0, 12).map((entry) => entry.ko);
  checks.noCaterpie10 = !pool10.some((entry) => entry.no === '0010');
  checks.noButterfree5 = !safari.safariPool(roster, forest, 5).some((entry) => entry.no === '0012');
  // 이로치: 확률 1/512, 확률 1 이면 전부·0 이면 하나도 아님
  checks.shinyRate = Math.abs(safari.SAFARI_SHINY_RATE - 1 / 512) < 1e-12;
  checks.shinyAll = safari.rollSafariMons(roster, forest, '주니어', 10, 1).every(({ owned }) => owned.shiny === true);
  checks.shinyNone = safari.rollSafariMons(roster, forest, '주니어', 10, 0).every(({ owned }) => owned.shiny === false);
  checks.noLegend = !maps.some((map) => safari.safariPool(roster, map, 50).some((entry) => ['0144', '0150', '0151', '0793'].includes(entry.no)));
  // 2026-10-20: 패러독스도 나오지 않는다 (아이템·통신 진화체는 사파리에선 나와도 된다)
  const PARADOX = [984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995, 1005, 1006, 1009, 1010, 1020, 1021, 1022, 1023];
  checks.noParadox = !maps.some((map) => [10, 30, 50].some((lv) => safari.safariPool(roster, map, lv).some((entry) => PARADOX.includes(Number(entry.no)))));
  // 라이츄(종족값 485)는 야생의 들판에선 빠지지만 번개 골짜기(전기)에는 나온다
  checks.tradeItemStillInSafari = safari.safariPool(roster, maps.find((map) => map.id === 'map_08'), 30).some((entry) => entry.no === '0026');
  // 2026-10-21: 야생의 들판(map_01)은 종족값 합 350 이하만
  const field = maps.find((map) => map.id === 'map_01');
  const bst = (entry) => (entry.base ?? []).reduce((a, v) => a + v, 0);
  result.fieldPool = [10, 30, 50].map((lv) => safari.safariPool(roster, field, lv).length);
  checks.fieldWeakOnly = [10, 30, 50, 65].every((lv) => safari.safariPool(roster, field, lv).every((entry) => bst(entry) <= 350)) && result.fieldPool.every((n) => n > 0);
  checks.otherMapsStrong = maps.filter((map) => map.id !== 'map_01').some((map) => safari.safariPool(roster, map, 50).some((entry) => bst(entry) > 350));
  let rolledStrong = 0;
  for (let i = 0; i < 30; i++) rolledStrong += safari.rollSafariMons(roster, field, '챔피언').filter((m) => bst(m.entry) > 350).length;
  checks.fieldRollsWeak = rolledStrong === 0;

  // ── 2) 목록 ──
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  // 2026-10-23: 기본 5마리·몬스터볼 3개. 일요일(0일)은 외출이 잠기므로 수요일로 둔다.
  career.player = { ...career.player, money: 3000, day: 3 };
  await store.save(career);
  const guestBtn = document.querySelector('[data-action="guest"]');
  if (!guestBtn) return { error: 'guest button missing', text: document.body.innerText.slice(0, 500) };
  guestBtn?.click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await wait(300);
  farmEl.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button')?.click();
  const row = await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="사파리존"]'));
  checks.menuItem = Boolean(row);
  row?.click();
  const lobby = await until(() => document.querySelector('.sky-scene.is-safari'));
  checks.lobbyOpen = Boolean(lobby);
  if (!lobby) return done();
  const cards = () => [...document.querySelectorAll('.sky-scene.is-safari .safari-card')];
  const card = (id) => document.querySelector(`.safari-card[data-map="${id}"]`);
  checks.tenCards = cards().length === 10;
  // 확정 C안(2026-10-23): 3열 큰 그림, 10장은 스크롤한다
  const tops = cards().map((el) => Math.round(el.getBoundingClientRect().top));
  checks.grid3col = new Set(tops.slice(0, 3)).size === 1 && tops[3] > tops[0];
  const listEl = lobby.querySelector('.safari-list');
  result.listFit = [listEl.scrollHeight, listEl.clientHeight];
  checks.scrollable = listEl.scrollHeight > listEl.clientHeight + 1;
  const priceOf = (id) => maps.find((map) => map.id === id).price;
  const order = cards().map((el) => el.dataset.map);
  result.order = order.map((id) => `${maps.find((map) => map.id === id).name} ${priceOf(id)}`);
  checks.sortedByPrice = order.every((id, i) => i === 0 || priceOf(order[i - 1]) <= priceOf(id));
  checks.hourglass = Boolean(lobby.querySelector('.safari-title [data-turn-cost] img'));
  const thumbs = [...lobby.querySelectorAll('.safari-thumb')];
  await until(() => thumbs.every((img) => img.complete), 5000);
  checks.thumbsSmall = thumbs.every((img) => img.src.includes('/safari/thumb/') && img.naturalWidth === 320);
  result.descs = cards().slice(0, 3).map((el) => el.querySelector('.safari-desc').textContent);
  checks.descText = card('map_01').querySelector('.safari-desc')?.textContent?.includes('모든 타입') &&
    card('map_01').querySelector('.safari-desc')?.textContent?.includes('약한 포켓몬들만 출현합니다.') &&
    card('map_08').querySelectorAll('.safari-type-pill').length === 2;
  checks.typePills = cards().every((el) => el.querySelector('.safari-type-pill'));
  checks.countText = card('map_01').querySelector('.safari-count')?.textContent === '등장 포켓몬 수 5마리' &&
    card('map_02').querySelector('.safari-count')?.textContent === '등장 포켓몬 수 5마리' &&
    cards().every((el) => el.querySelector('.safari-count'));
  // 잠긴 맵 미리보기도 원래 색 (어둡게 하지 않는다)
  checks.thumbOriginalColor = thumbs.every((img) => getComputedStyle(img).filter === 'none');
  checks.fieldEnter = Boolean(card('map_01').querySelector('[data-action="enter"]'));
  checks.forestUnlock = card('map_02').querySelector('[data-action="unlock"]')?.textContent === '해금 1,500G';
  checks.volcanoNeed = card('map_05').querySelector('.safari-need')?.textContent === '5,000G 필요' && !card('map_05').querySelector('button');
  if (opts.stop === 'lobby') {
    await wait(300);
    return done();
  }

  // ── 3) 해금 ──
  card('map_02').querySelector('[data-action="unlock"]')?.click();
  const yes = await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'));
  result.confirm = document.querySelector('.sky-dialog-message')?.textContent;
  checks.confirmText = result.confirm === '숲을 1,500G에 해금할까요?';
  yes?.click();
  await until(() => card('map_02')?.querySelector('[data-action="enter"]'));
  const saved1 = await store.load(0);
  checks.unlockSaved = saved1.player.money === 1500 && saved1.flags['safari:map_02'] === true;
  checks.unlockHud = farmEl.querySelector('.pobre-hud-money')?.textContent === '1,500 G';
  checks.lakeNowNeed = card('map_03').querySelector('.safari-need')?.textContent === '2,000G 필요';

  // ── 4) 입장 ──
  card('map_02').querySelector('[data-action="enter"]')?.click();
  const sfEl = await until(() => document.querySelector('#safari-screen:not([hidden])'));
  checks.safariShown = Boolean(sfEl);
  if (!sfEl) return done();
  checks.lobbyClosed = !document.querySelector('.sky-scene.is-safari');
  checks.farmHidden = farmEl.hidden;
  const saved2 = await store.load(0);
  checks.noTurnOnEnter = saved2.player.period === '낮' && saved2.player.day === career.player.day;
  await until(() => sfEl.querySelector('.dev-home-bg')?.dataset.map === 'map_02', 6000);
  checks.mapImage = sfEl.querySelector('.dev-home-bg').dataset.map === 'map_02';
  const sf = window.__pbl.safari;
  await until(() => sfEl.querySelectorAll('.dev-home-mon').length === 5);
  checks.fiveMons = sfEl.querySelectorAll('.dev-home-mon').length === 5;
  result.mons = sf.mons.map((mon) => `${byKey.get(mon.key).ko} Lv.${mon.owned.level}`);
  checks.monsMatchMap = sf.mons.every((mon) => {
    const entry = byKey.get(mon.key);
    return entry.types.some((type) => ['Grass', 'Bug'].includes(type)) && mon.owned.level >= 5 && mon.owned.level <= 10;
  });
  checks.noHudMenu = getComputedStyle(sfEl.querySelector('.pobre-hud')).display === 'none' && !sfEl.querySelector('.home-menu') && !sfEl.querySelector('.home-alerts');
  checks.dayLightInside = sfEl.dataset.period === 'day';
  const exitBtn = sfEl.querySelector('[data-safari-exit]');
  const appScale = sfEl.getBoundingClientRect().width / 1280;
  const exitRect = exitBtn?.getBoundingClientRect();
  const rootRect = sfEl.getBoundingClientRect();
  checks.exitTopRight = Boolean(exitRect) && (rootRect.right - exitRect.right) / appScale < 30 && (exitRect.top - rootRect.top) / appScale < 30;

  // ── 5) 카메라·포켓몬 ──
  const world = sfEl.querySelector('[data-dev-home-world]');
  const zoom0 = sf.camera.zoom;
  // 처음은 1920×1080 이 보이는 줌. 휠 위로(확대)는 이미 가장 크게 본 값이라 그대로, 아래로(축소)는 작아진다 (2026-10-20)
  checks.startZoom = Math.abs(zoom0 - 1280 / 1920) < 1e-6;
  world.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, clientX: 640, clientY: 380, bubbles: true, cancelable: true }));
  await wait(400);
  checks.wheelInStaysMax = Math.abs(sf.camera.zoom - zoom0) < 1e-3;
  world.dispatchEvent(new WheelEvent('wheel', { deltaY: 400, clientX: 640, clientY: 380, bubbles: true, cancelable: true }));
  await wait(600);
  result.zoomOut = sf.camera.zoom;
  checks.wheelZoomsOut = sf.camera.zoom < zoom0 - 0.05 && sf.camera.zoom >= sf.camera.minZoom() - 1e-6;
  // 2026-10-20: 끝까지 줄여도 0.46 에서 멈춘다 (목장과 같은 HOME_ZOOM_MIN)
  for (let i = 0; i < 6; i++) world.dispatchEvent(new WheelEvent('wheel', { deltaY: 400, clientX: 640, clientY: 380, bubbles: true, cancelable: true }));
  await wait(900);
  result.zoomMin = sf.camera.zoom;
  checks.zoomOutLocked = Math.abs(sf.camera.zoom - 0.46) < 0.001;
  sf.camera.reset();
  sf.applyCamera();
  const x0 = sf.camera.x;
  const pe = (type, target, x, y) =>
    target.dispatchEvent(new PointerEvent(type, { pointerId: 7, button: 0, buttons: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  // 빈 땅을 찾아 끈다 (포켓몬 위가 아닌 곳)
  pe('pointerdown', world, 20 * appScale + rootRect.left, 300 * appScale + rootRect.top);
  for (let i = 1; i <= 6; i++) {
    pe('pointermove', window, (20 + i * 40) * appScale + rootRect.left, 300 * appScale + rootRect.top);
    await wait(16);
  }
  pe('pointerup', window, 260 * appScale + rootRect.left, 300 * appScale + rootRect.top);
  await wait(200);
  result.pan = { from: x0, to: sf.camera.x };
  checks.dragPans = sf.camera.x < x0 - 100;
  // 포켓몬: 보이는 한 마리를 골라 끌어 본다 → 제자리
  sf.camera.setView({ x: sf.mons[0].x, y: sf.mons[0].y, zoom: 1 });
  sf.applyCamera();
  const motion0 = sf.motions.get(sf.mons[0].id);
  motion0.mode = 'idle';
  motion0.idleUntil = Infinity;
  await wait(200);
  const monEl = sfEl.querySelector(`.dev-home-mon[data-id="${sf.mons[0].id}"]`);
  const r = monEl.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const before = { x: sf.mons[0].x, y: sf.mons[0].y };
  pe('pointerdown', monEl, cx, cy);
  for (let i = 1; i <= 6; i++) {
    pe('pointermove', window, cx + i * 30, cy + i * 10);
    await wait(16);
  }
  pe('pointerup', window, cx + 180, cy + 60);
  await wait(150);
  checks.monNotDragged = sf.mons[0].x === before.x && sf.mons[0].y === before.y && sfEl.querySelector('.mi-panel').hidden;
  // 클릭 → 바로 정보창 ([정보] 버튼은 없앴다, 2026-10-21)
  pe('pointerdown', monEl, cx, cy);
  await wait(60);
  pe('pointerup', window, cx, cy);
  checks.infoButton = !sfEl.querySelector('.home-info-button');
  if (opts.stop === 'inside') {
    sf.camera.reset();
    sf.applyCamera();
    for (const motion of sf.motions.values()) {
      motion.mode = 'idle';
      motion.idleUntil = Infinity;
    }
    await wait(4000);
    result.fallbackCount = sfEl.querySelectorAll('.dev-home-mon-art.is-fallback').length;
    result.spriteMons = sfEl.querySelectorAll('.dev-home-mon-sheet').length;
    checks.noPortraitFallback = result.fallbackCount === 0 && result.spriteMons >= 5;
    return done();
  }
  const panel = await until(() => {
    const el = sfEl.querySelector('.mi-panel');
    return el && !el.hidden && el.getBoundingClientRect().width > 0 ? el : null;
  }, 2000);
  checks.infoPanel = Boolean(panel) && panel.textContent.includes(`Lv.${sf.mons[0].owned.level}`);
  const farmPanel = farmEl.querySelector('.mi-panel');
  checks.infoSamePlace = Boolean(panel && farmPanel) &&
    getComputedStyle(panel).right === getComputedStyle(farmPanel).right &&
    getComputedStyle(panel).bottom === getComputedStyle(farmPanel).bottom;
  if (opts.stop === 'info') {
    await wait(400);
    return done();
  }

  // 이로치 개체는 사파리에서 이로치 그림(sprite-shiny)으로 보이고, 정보창 이름에 ★
  {
    const shinyMons = safari.rollSafariMons(roster, forest, '주니어', 3, 1).map(({ owned }) => owned);
    sf.enterSafari({ key: 'map_02', image: safari.safariMapImage(forest) }, shinyMons, '낮');
    const sheet = await until(() => {
      const img = sfEl.querySelector('.dev-home-mon .dev-home-mon-sheet');
      return img && img.src ? img : null;
    }, 6000);
    result.shinySheet = sheet?.src.replace(/^.*assets\//, '');
    checks.shinyArt = Boolean(sheet?.src.includes('/sprite-shiny/')) || !byKey.get(shinyMons[0].speciesKey).shiny;
    const first = sf.mons[0];
    sf.selectMon(first.id);
    sf.openInfo();
    await wait(200);
    checks.shinyStarInInfo = sfEl.querySelector('.mi-panel .mi-name')?.textContent.startsWith('★');
    if (opts.stop === 'shiny') {
      sf.camera.setView({ x: first.x + 200, y: first.y, zoom: 1 });
      sf.applyCamera();
      for (const motion of sf.motions.values()) {
        motion.mode = 'idle';
        motion.idleUntil = Infinity;
      }
      await wait(500);
      return done();
    }
    sf.closeInfo();
  }

  // ── 6) 퇴장 ──
  exitBtn?.click();
  await until(() => !farmEl.hidden);
  checks.backToFarm = !farmEl.hidden && sfEl.hidden;
  checks.hudAfter = farmEl.querySelector('.pobre-hud-period')?.textContent === '황혼';
  const savedExit = await store.load(0);
  checks.turnOnExit = savedExit.player.period === '황혼' && savedExit.player.day === career.player.day;
  // 다시 들어가면 새 야생 5마리 (같은 화면을 다시 쓴다)
  farmEl.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button')?.click();
  (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="사파리존"]')))?.click();
  (await until(() => card('map_01')?.querySelector('[data-action="enter"]')))?.click();
  await until(() => !document.querySelector('#safari-screen').hidden);
  await until(() => sfEl.querySelector('.dev-home-bg')?.dataset.map === 'map_01', 6000);
  checks.reenterSameScreen = document.querySelectorAll('#safari-screen').length === 1 && sfEl.querySelectorAll('.dev-home-mon').length === 5;
  checks.reenterZoomReset = Math.abs(sf.camera.zoom - 1280 / 1920) < 1e-6;
  checks.duskLightSecond = sfEl.dataset.period === 'dusk';
  sfEl.querySelector('[data-safari-exit]')?.click();
  await until(() => !farmEl.hidden);
  await wait(200);
  const saved3 = await store.load(0);
  checks.secondTurn = saved3.player.period === '밤';
  return done();
})();
