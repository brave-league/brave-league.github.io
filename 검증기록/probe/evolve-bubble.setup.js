// 목장 알림 검증 (플레이어 목장): 별(진화) · 전구(새 기술) 말풍선 + 오른쪽 세로 아이콘 + 실제 진화
//  1) 말풍선은 한 마리에 하나: '나중에'를 누르지 않은 알림 중 가장 늦게 생긴 것
//     - 이상해씨 Lv.16 (진화만) → 별 / 파이리 Lv.16 (기술 at 100 · 진화 at 200) → 별만 / 꼬부기 Lv.10 (기술 2개) → 전구
//  2) 오른쪽 세로 아이콘: 별 2마리 · 전구 2마리, 누르면 목록, 목록에서 열 수 있다
//  3) 파이리 별 → 진화 창(진화할 모습은 '?') '나중에' → 별이 내려가고 전구가 뜬다 · 세이브 snoozed · 별 목록에 '나중에' 표시
//  4) 별 목록에서 파이리 → 진화시킨다 → 리자드 (같은 자리 · 개체값/성격/기술/경험치 유지 · 특성 같은 칸) → 확인
//  5) 꼬부기 전구 → 기술 창 '나중에' → 말풍선 없음 · 전구 목록에는 남음
//  6) 배틀 보상: 레벨업으로 처음 진화 레벨에 닿으면 evolve 알림, 새 기술이면 learn 알림 (진화가 1ms 늦어 먼저 뜬다)
//  7) 말풍선은 지도를 가장 크게/작게 봐도 화면에서 같은 크기 (기본 52px)
//  8) 알림이 하나도 없으면 오른쪽 세로 아이콘은 둘 다 안 보인다
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/evolve-bubble.png 1280 760 검증기록/probe/evolve-bubble.setup.js 800
// 캡처용: 이 파일 앞에 `window.__bubbleProbe = { size: 52, zoom: 0.4, stop: 'bubbles' | 'list' | 'evolved' };` 를 붙여 돌리면
// 말풍선 폭을 size(px), 시점을 zoom 으로 두고 그 단계에서 멈춘 모습을 찍는다.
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
  const opts = window.__bubbleProbe ?? {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const { applyBattleResult } = await import('/src/app/freeBattle.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  const { expForLevel } = window.__pbl.exp;
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});

  // ── 6) 배틀 보상의 알림 (화면 없이 함수로) ──
  {
    const career = createStarterCareer('게스트', byKey.get('0001'));
    const mon = career.owned[0];
    mon.level = 15;
    mon.exp = expForLevel('0001', 16) - 1;
    const wild = createStarterOwned(byKey.get('0019'));
    const applied = applyBattleResult(career, byKey, [mon.id], [{ entry: byKey.get('0019'), owned: wild, level: 5 }], true);
    const after = applied.career.owned[0];
    result.reward = { level: after.level, notices: after.notices, pending: after.pendingMoves };
    checks.rewardLevel16 = after.level === 16;
    checks.rewardEvolveNotice = Boolean(after.notices?.evolve) && after.notices.evolve.snoozed === false;
    const hasNewMoves = (after.pendingMoves ?? []).length > 0;
    checks.rewardLearnNotice = hasNewMoves ? after.notices?.learn?.at === after.notices.evolve.at - 1 : !after.notices?.learn;
  }

  const setLevel = (mon, level) => {
    mon.level = level;
    mon.exp = expForLevel(byKey.get(mon.speciesKey).no, level);
  };
  const career = createStarterCareer('게스트', byKey.get('0001'));
  const a = career.owned[0]; // 이상해씨 Lv.16: 별
  const b = createStarterOwned(byKey.get('0004')); // 파이리 Lv.16 + 기술: 별(더 늦음)
  const c = createStarterOwned(byKey.get('0007')); // 꼬부기 Lv.10 + 기술 2개: 전구
  career.owned.push(b, c);
  career.party = [a.id, b.id, c.id];
  setLevel(a, 16);
  setLevel(b, 16);
  setLevel(c, 10);
  a.pendingMoves = [];
  b.pendingMoves = ['flamethrower'];
  b.notices = { learn: { at: 100, snoozed: false }, evolve: { at: 200, snoozed: false } };
  c.pendingMoves = ['icebeam', 'surf'];
  c.notices = { learn: { at: 300, snoozed: false } };
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  const farm = window.__pbl.farm;
  await until(() => farmEl.querySelectorAll('.home-bubbles').length === 3);
  await wait(300);

  const monEl = (key) => farmEl.querySelector(`.dev-home-mon[data-key="${key}"]`);
  const bubbleOf = (key) => {
    const list = [...(monEl(key)?.querySelectorAll('.home-bubble') ?? [])];
    if (list.length !== 1) return list.length === 0 ? 'none' : `many:${list.length}`;
    return list[0].classList.contains('home-evolve-bubble') ? 'evolve' : 'learn';
  };
  result.bubbles = { a: bubbleOf('0001'), b: bubbleOf('0004'), c: bubbleOf('0007') };
  checks.bubbleA = result.bubbles.a === 'evolve';
  checks.bubbleBLatestOnly = result.bubbles.b === 'evolve';
  checks.bubbleC = result.bubbles.c === 'learn';
  checks.countC = monEl('0007')?.querySelector('.home-learn-count')?.textContent === '2';
  const icons = [...farmEl.querySelectorAll('.home-bubble-icon')];
  await until(() => icons.every((img) => img.complete), 3000);
  checks.iconsLoaded = icons.length === 3 && icons.every((img) => img.naturalWidth === 512);

  // 세로 아이콘
  const dockButton = (kind) => farmEl.querySelector(`.home-alert-button[data-alert="${kind}"]`);
  const dockCount = (kind) => (dockButton(kind)?.hidden ? 0 : Number(dockButton(kind)?.querySelector('.home-alert-count')?.textContent));
  result.dock = { evolve: dockCount('evolve'), learn: dockCount('learn') };
  checks.dockEvolve2 = result.dock.evolve === 2;
  checks.dockLearn2 = result.dock.learn === 2;
  const dockRect = farmEl.querySelector('.home-alerts')?.getBoundingClientRect();
  const appScale = farmEl.getBoundingClientRect().width / 1280;
  const rootRect = farmEl.getBoundingClientRect();
  result.dockPos = dockRect && { right: (rootRect.right - dockRect.right) / appScale, top: (dockRect.top - rootRect.top) / appScale };
  checks.dockRight = Boolean(result.dockPos && result.dockPos.right < 30 && result.dockPos.top > 150);

  // 세 마리를 한자리에 세우고 산책을 멈춘다 (캡처에서 비교하기 쉽게). 진화 뒤 리자드는 파이리 자리.
  const cx = 2160;
  const cy = 1320;
  const slot = { '0001': -1, '0004': 0, '0005': 0, '0007': 1 };
  const freeze = () => {
    for (const motion of farm.motions.values()) {
      const x = cx + (slot[motion.mon.key] ?? 0) * 260;
      motion.mon.x = x;
      motion.mon.y = cy;
      motion.targetX = x;
      motion.targetY = cy;
      motion.mode = 'idle';
      motion.idleUntil = Infinity;
      motion.el.style.left = `${x}px`;
      motion.el.style.top = `${cy}px`;
    }
  };
  freeze();
  if (opts.size) {
    for (const group of farmEl.querySelectorAll('.home-bubbles')) group.style.setProperty('--home-bubble-size', `${opts.size}px`);
  }
  const bubbleWidth = () => {
    const el = monEl('0007')?.querySelector('.home-bubble');
    return el ? el.getBoundingClientRect().width / appScale : 0;
  };
  const view = async (zoom) => {
    farm.camera.setView({ x: cx, y: cy - 40, zoom });
    farm.applyCamera();
    await wait(120);
    return farm.camera.zoom;
  };
  const zoomMax = await view(10);
  const widthMax = bubbleWidth();
  const zoomMin = await view(0.01);
  const widthMin = bubbleWidth();
  result.zoom = { max: zoomMax, min: zoomMin };
  result.bubbleWidth = { atMax: widthMax, atMin: widthMin, cssSize: opts.size ?? 52 };
  checks.sameSize = widthMax > 0 && Math.abs(widthMax - widthMin) < 0.6;
  checks.sizeMatches = Math.abs(widthMax - (opts.size ?? 52)) < 0.6;
  const groupRect = monEl('0007').querySelector('.home-bubbles').getBoundingClientRect();
  const artRect = monEl('0007').querySelector('.dev-home-mon-art').getBoundingClientRect();
  result.gapAtMin = (artRect.top - groupRect.bottom) / appScale;
  checks.anchoredAtMin = result.gapAtMin > -20 && result.gapAtMin < 20;
  await view(opts.zoom ?? 10);
  if (opts.stop === 'bubbles') return done();

  // ── 3) 파이리 별 → 나중에 ──
  monEl('0004').querySelector('.home-evolve-bubble').click();
  const ask = await until(() => document.querySelector('.sky-scene.is-evolve'));
  checks.evolvePanel = Boolean(ask);
  result.askTitle = ask?.querySelector('.sky-scene-title')?.textContent;
  result.askLead = ask?.querySelector('.sky-scene-lead')?.textContent;
  checks.askText = result.askTitle === '어라…!? 파이리의 모습이…!' && result.askLead === '진화시킬까?';
  if (opts.stop === 'ask') return done();
  ask.querySelector('[data-action="later"]').click();
  await until(() => !document.querySelector('.sky-scene.is-evolve'));
  await wait(200);
  checks.laterShowsBulb = bubbleOf('0004') === 'learn';
  const savedFlag = async (id, kind) => {
    for (let t = 0; t < 40; t++) {
      if ((await store.load(0))?.owned.find((mon) => mon.id === id)?.notices?.[kind]?.snoozed === true) return true;
      await wait(50);
    }
    return false;
  };
  checks.laterSaved = await savedFlag(b.id, 'evolve');

  // 세로 별 목록
  dockButton('evolve').click();
  const list = await until(() => farmEl.querySelector('.home-alerts-list:not([hidden])'));
  checks.listOpen = Boolean(list);
  const rows = [...(list?.querySelectorAll('.home-alerts-row') ?? [])];
  result.evolveRows = rows.map((row) => row.textContent);
  checks.listRows2 = rows.length === 2;
  const rowB = rows.find((row) => row.dataset.mon === b.id);
  checks.listLaterTag = Boolean(rowB?.querySelector('.home-alerts-later'));
  checks.listOtherNoTag = !rows.find((row) => row.dataset.mon === a.id)?.querySelector('.home-alerts-later');
  if (opts.stop === 'list') return done();

  // ── 4) 목록에서 파이리 → 진화시킨다 ──
  const beforeX = farm.mons.find((mon) => mon.id === b.id)?.x;
  rowB.click();
  const ask2 = await until(() => document.querySelector('.sky-scene.is-evolve'));
  checks.listClosedOnPick = farmEl.querySelector('.home-alerts-list').hidden;
  ask2.querySelector('[data-action="evolve"]').click();
  const doneBtn = await until(() => document.querySelector('.sky-scene.is-evolve [data-action="confirm"]'), 4000);
  result.doneLead = document.querySelector('.sky-scene.is-evolve .sky-scene-lead')?.textContent;
  checks.doneText = result.doneLead === '파이리가 리자드로 진화했다!';
  if (opts.stop === 'evolved') {
    await wait(600);
    return done();
  }
  doneBtn.click();
  await until(() => !document.querySelector('.sky-scene.is-evolve'));
  await until(() => monEl('0005'));
  const saved = await store.load(0);
  const evolved = saved.owned.find((mon) => mon.id === b.id);
  result.evolved = evolved && { key: evolved.speciesKey, level: evolved.level, ability: evolved.ability, moves: evolved.moves, pending: evolved.pendingMoves, notices: evolved.notices };
  checks.evolvedSpecies = evolved?.speciesKey === '0005';
  checks.evolvedKeeps =
    evolved?.nature === b.nature && evolved.level === 16 && evolved.exp === b.exp &&
    JSON.stringify(evolved.ivs) === JSON.stringify(b.ivs) && evolved.moves.join() === b.moves.join() && evolved.gender === b.gender;
  checks.evolvedAbilitySlot = evolved?.ability === byKey.get('0005').abilities[0].id;
  checks.evolvedNoEvolveNotice = !evolved?.notices?.evolve;
  checks.evolvedPendingKept = Boolean(evolved?.pendingMoves.includes('flamethrower'));
  checks.samePlace = farm.mons.find((mon) => mon.id === b.id)?.x === beforeX && !monEl('0004');
  checks.othersStay = Boolean(monEl('0001') && monEl('0007'));
  checks.dockEvolve1 = dockCount('evolve') === 1;
  await wait(200);
  result.bubbleAfterEvolve = bubbleOf('0005');

  // ── 5) 꼬부기 전구 → 나중에 ──
  monEl('0007').querySelector('.home-learn-bubble').click();
  await until(() => document.querySelector('.sky-scene.is-learn'));
  document.querySelector('.sky-scene.is-learn [data-action="later"]').click();
  await until(() => !document.querySelector('.sky-scene.is-learn'));
  await wait(200);
  checks.learnLaterNoBubble = bubbleOf('0007') === 'none';
  checks.learnLaterSaved = await savedFlag(c.id, 'learn');
  dockButton('learn').click();
  const learnList = await until(() => farmEl.querySelector('.home-alerts-list:not([hidden])'));
  const rowC = learnList?.querySelector(`.home-alerts-row[data-mon="${c.id}"]`);
  checks.learnListHasC = Boolean(rowC?.querySelector('.home-alerts-later'));
  // 목록에서 다시 열 수 있다
  rowC?.click();
  checks.learnReopen = Boolean(await until(() => document.querySelector('.sky-scene.is-learn'), 3000));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
  await until(() => !document.querySelector('.sky-scene.is-learn'));
  // ── 8) 알림이 하나도 없으면 오른쪽 세로 아이콘은 둘 다 안 보인다 ──
  checks.dockShownWhileAlerts = !dockButton('evolve').hidden && !dockButton('learn').hidden;
  for (const mon of farm.mons) {
    if (mon.owned) farm.updateOwned({ ...mon.owned, level: 5, exp: expForLevel(byKey.get(mon.key).no, 5), pendingMoves: [] });
  }
  await wait(100);
  result.dockAfterClear = { evolve: dockButton('evolve').hidden, learn: dockButton('learn').hidden, bubbles: farmEl.querySelectorAll('.home-bubble').length };
  checks.dockHiddenWhenNone = dockButton('evolve').hidden && dockButton('learn').hidden &&
    getComputedStyle(dockButton('evolve')).display === 'none' && getComputedStyle(dockButton('learn')).display === 'none';
  checks.noBubblesWhenNone = farmEl.querySelectorAll('.home-bubble').length === 0;
  freeze();
  await view(10);
  return done();
})();
