// 사파리 포획 검증 (2026-10-20)
//  1) 규칙(src/app/safariCatch.ts, 난수 주입): 기본 포획률(capture_rate ÷ 255 × 0.5), 볼 배율, 미니게임 보너스(+0.5/+0.3/0),
//     100% 상한, 먹이/돌/볼 실패의 경계도·보정 변화와 자르기, 도망 판정, 흔들림 수, 등급별 목장 수용량·박스
//  2) 화면: 아래 메뉴 [몬스터볼▾][먹이][돌]·볼 3종 펼침, 한 번 눌러 들기(바꿔 들기·같은 것 다시 누르면·Esc 내려놓기), 빈 땅 누르면 내려놓기(지도 안 끌림), 들고 포켓몬 누르면 시작,
//     미니게임(마커 = 고른 볼)과 판정 팝업 3가지, 볼에 들어감·흔들림, 성공(별·'포획 성공!'·사라짐·세이브 목장),
//     실패+안 도망(다시 걷기·경계 +10), 실패+도망(VFX 0172·'도망쳤다!'·사라짐), 돌('화가 났다!'·경계 +30·보정 +0.4),
//     퇴장하면 목장에 잡은 포켓몬
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/safari-catch.png 1280 760 검증기록/probe/safari-catch.setup.js 300
// 캡처용: 파일 앞에 window.__catchProbe = { stop: 'menu' | 'gauge' | 'shake' | 'caught' | 'flee' }; 를 붙인 사본.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
    for (let t = 0; t < ms / 30; t++) {
      const value = fn();
      if (value) return value;
      await wait(30);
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
  const opts = window.__catchProbe ?? {};
  const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const C = await import('/src/app/safariCatch.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  await C.loadCatchRules();

  // ── 1) 규칙 ──
  const caterpie = byKey.get('0010');
  const bulba = byKey.get('0001');
  checks.baseCaterpie = near(C.baseCatch(caterpie), 0.5);
  checks.baseStarter = near(C.baseCatch(bulba), (45 / 255) * 0.5);
  const s0 = C.newCatchState();
  checks.startState = s0.flee === 20 && s0.modifier === 1;
  checks.chanceBall = near(C.catchChance(bulba, s0, 'ultraball', 'outer'), (45 / 255) * 0.5 * 2);
  checks.chanceBonus = near(C.catchChance(bulba, s0, 'pokeball', 'core'), (45 / 255) * 0.5 + 0.5) &&
    near(C.catchChance(bulba, s0, 'pokeball', 'mid'), (45 / 255) * 0.5 + 0.3);
  checks.chanceCap = C.catchChance(caterpie, { flee: 20, modifier: 2 }, 'ultraball', 'core') === 1;
  const bait = C.throwBait(s0);
  const rock = C.throwRock(s0);
  checks.baitRock = bait.flee === 0 && near(bait.modifier, 0.8) && rock.flee === 50 && near(rock.modifier, 1.4);
  checks.clamp = C.throwRock({ flee: 90, modifier: 1.9 }).flee === 100 && C.throwRock({ flee: 90, modifier: 1.9 }).modifier === 2 &&
    C.throwBait({ flee: 10, modifier: 0.6 }).modifier === 0.5;
  const seq = (...values) => () => values.shift() ?? 0.5;
  const win = C.throwBall(bulba, s0, 'pokeball', 'core', seq(0));
  const lose = C.throwBall(bulba, s0, 'pokeball', 'outer', seq(0.999, 0.0));
  const lose3 = C.throwBall(bulba, s0, 'pokeball', 'outer', seq(0.999, 0.99));
  checks.ballOutcome = win.caught && win.shakes === 3 && !lose.caught && lose.shakes === 1 && lose3.shakes === 3 && lose.state.flee === 30;
  checks.flee = C.fleeCheck({ flee: 20, modifier: 1 }, () => 0.19) && !C.fleeCheck({ flee: 20, modifier: 1 }, () => 0.2);
  // 2026-10-21: 주니어 6 · 슈퍼 10 · 하이퍼 15 · 마스터 20 · 브레이브 25 · 챔피언 30
  checks.capacity = C.ranchCapacity('주니어') === 6 && C.ranchCapacity('슈퍼') === 10 && C.ranchCapacity('하이퍼') === 15 &&
    C.ranchCapacity('마스터') === 20 && C.ranchCapacity('브레이브') === 25 && C.ranchCapacity('챔피언') === 30 && C.ranchCapacity(undefined) === 6;
  {
    const career = createStarterCareer('t', bulba);
    for (let i = 0; i < 5; i++) {
      const mon = createStarterOwned(bulba);
      career.owned.push(mon);
      career.party.push(mon.id);
    }
    const wild = createStarterOwned(caterpie);
    const boxed = C.addCaught(career, wild, caterpie);
    const superRank = C.addCaught({ ...career, player: { ...career.player, rank: '슈퍼' } }, wild, caterpie);
    checks.boxWhenFull = boxed.place === 'box' && boxed.career.boxes[0]?.[0] === wild.id && boxed.career.party.length === 6;
    checks.ranchByRank = superRank.place === 'ranch' && superRank.career.party.length === 7;
    checks.caughtFresh = boxed.mon.friendship === 70 && boxed.mon.status === 'none' && boxed.mon.hp > 0;
  }

  // ── 2) 화면 ──
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  // 2026-10-23: 기본 몬스터볼 3개, 볼 등급 업그레이드는 그 등급 볼 하나를 쓴다. 일요일 외출 잠금 피해 수요일.
  career.player = { ...career.player, day: 3 };
  career.safariUpgrades = { balls: 0, ballTier: 1, habitat: 0, friendly: 0 };
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  if (!farmEl) return done();
  await wait(300);
  farmEl.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button')?.click();
  (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="사파리존"]')))?.click();
  (await until(() => document.querySelector('.safari-card[data-map="map_01"] [data-action="enter"]')))?.click();
  const sfEl = await until(() => document.querySelector('#safari-screen:not([hidden])'));
  checks.inSafari = Boolean(sfEl);
  if (!sfEl) return done();
  const sf = window.__pbl.safari;
  const ui = sf.catchUi;
  await until(() => sf.mons.length === 5);
  await wait(500);
  for (const motion of sf.motions.values()) {
    motion.mode = 'idle';
    motion.idleUntil = Infinity;
  }

  // 메뉴
  const menu = sfEl.querySelector('.safari-catch-menu');
  const items = [...menu.querySelectorAll(':scope > .safari-item, :scope > .safari-ball-wrap > .safari-item')];
  result.menu = items.map((b) => b.querySelector('.safari-item-name').textContent);
  checks.menu3 = JSON.stringify(result.menu) === JSON.stringify(['슈퍼볼', '먹이', '돌']);
  const toggle = menu.querySelector('[data-toggle="ball"]');
  toggle?.click();
  await wait(100);
  const ballButtons = [...menu.querySelectorAll('.safari-ball-menu .safari-item')];
  checks.ballMenu = !menu.querySelector('.safari-ball-menu').hidden &&
    ballButtons.map((b) => b.dataset.item).join() === 'greatball';
  // 2026-10-23: 볼은 3개(업그레이드 +1/+2/+3), 먹이·돌은 무한
  const counts = [...menu.querySelectorAll('.safari-item-count')].map((n) => n.textContent);
  result.counts = counts;
  checks.counts = counts.includes('3개') && counts.filter((n) => n === '∞').length >= 2;
  const menuRect = menu.getBoundingClientRect();
  const rootRect = sfEl.getBoundingClientRect();
  const appScale = rootRect.width / 1280;
  checks.menuBottomCenter = Math.abs((menuRect.left + menuRect.width / 2 - rootRect.left) / appScale - 640) < 4 &&
    (rootRect.bottom - menuRect.bottom) / appScale < 30;
  if (opts.stop === 'menu') return done();
  toggle?.click();

  // 끌기 도우미
  const pe = (type, target, x, y) =>
    target.dispatchEvent(new PointerEvent(type, { pointerId: 9, button: 0, buttons: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const monCenter = (id) => {
    const r = sfEl.querySelector(`.dev-home-mon[data-id="${id}"] .dev-home-mon-art`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  // 보이는 포켓몬을 화면 가운데로
  const focus = async (id) => {
    const mon = sf.mons.find((m) => m.id === id);
    sf.camera.setView({ x: mon.x, y: mon.y - 60, zoom: 1 });
    sf.applyCamera();
    await wait(150);
  };
  const ids = sf.mons.map((m) => m.id);

  // 2026-10-21: 끌기 대신 한 번 눌러 들기 → 포켓몬 누르면 쓰기 / 빈 땅 누르면 내려놓기
  const rockBtn = menu.querySelector('.safari-item[data-item="rock"]');
  const baitBtn = menu.querySelector('.safari-item[data-item="bait"]');
  const ghost = () => sfEl.querySelector('.safari-drag-ghost');
  const worldEl = sfEl.querySelector('[data-dev-home-world]');
  rockBtn?.click();
  pe('pointermove', window, rootRect.left + 300 * appScale, rootRect.top + 200 * appScale);
  checks.clickHolds = ui.holding === 'rock' && Boolean(ghost()) && rockBtn.classList.contains('is-held');
  const gx = parseFloat(ghost().style.left);
  checks.ghostFollows = Math.abs(gx - 300) < 1;
  baitBtn?.click();
  checks.clickSwaps = ui.holding === 'bait' && sfEl.querySelectorAll('.safari-drag-ghost').length === 1 && baitBtn.classList.contains('is-held') && !rockBtn.classList.contains('is-held');
  baitBtn?.click();
  checks.sameClickDrops = ui.holding === null && !ghost();
  rockBtn?.click();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
  checks.escDrops = ui.holding === null && !ghost();
  // 빈 땅을 누르면 내려놓기 (지도는 끌리지 않는다)
  rockBtn?.click();
  const camBefore = JSON.stringify(sf.camera.view());
  pe('pointerdown', worldEl, rootRect.left + 30 * appScale, rootRect.top + 300 * appScale);
  pe('pointermove', window, rootRect.left + 130 * appScale, rootRect.top + 300 * appScale);
  pe('pointerup', window, rootRect.left + 130 * appScale, rootRect.top + 300 * appScale);
  await wait(100);
  checks.dropEmptyCancels = ui.holding === null && !ghost() && ui.last === null && ui.phase === 'idle';
  checks.emptyClickNoPan = JSON.stringify(sf.camera.view()) === camBefore;

  // 돌을 들고 포켓몬 A 를 누르기 (도망 안 하게 난수 0.99)
  await focus(ids[0]);
  ui.rng = () => 0.99;
  let c = monCenter(ids[0]);
  rockBtn?.click();
  pe('pointermove', window, c.x, c.y);
  checks.ghostOver = ghost()?.classList.contains('is-over');
  const monEl0 = sfEl.querySelector(`.dev-home-mon[data-id="${ids[0]}"]`);
  pe('pointerdown', monEl0, c.x, c.y);
  pe('pointerup', window, c.x, c.y);
  checks.noInfoOnUse = sfEl.querySelector('.mi-panel')?.hidden !== false;
  await until(() => ui.phase !== 'idle', 2000);
  checks.dropStarts = ui.last?.item === 'rock' && ui.last.id === ids[0];
  const rockText = await until(() => [...sfEl.querySelectorAll('.fx-text')].find((t) => t.dataset.text === '화가 났다!'), 3000);
  checks.rockPopup = Boolean(rockText);
  await until(() => ui.phase === 'idle', 4000);
  const sA = ui.stateOf(ids[0]);
  checks.rockState = sA.flee === 50 && near(sA.modifier, 1.4) && ui.last.fled === false && Boolean(sf.mons.find((m) => m.id === ids[0]));

  // 몬스터볼 → 미니게임: 가운데(core)에서 멈춘다 → 성공 (난수 0)
  const stopAt = async (want) => {
    const game = await until(() => sfEl.querySelector('.safari-gauge')?.game?.running && sfEl.querySelector('.safari-gauge').game, 3000);
    if (!game) return null;
    for (let tries = 0; tries < 400; tries++) {
      const p = game.progress;
      const d = Math.abs(p - 0.5);
      const ok = want === 'core' ? d <= 0.02 : want === 'mid' ? d > 0.04 && d < 0.1 : d > 0.2;
      if (ok && performance.now() > 0) return game.stop();
      await new Promise((r) => requestAnimationFrame(r));
    }
    return null;
  };
  await focus(ids[1]);
  ui.rng = () => 0;
  const catchDone = ui.use('greatball', ids[1]);
  const gauge = await until(() => sfEl.querySelector('.safari-gauge:not([hidden]) .gm-ball'), 3000);
  checks.gaugeShown = Boolean(gauge) && gauge.src.includes('/safari/items/greatball.webp');
  if (opts.stop === 'gauge') {
    await wait(400);
    return done();
  }
  const r1 = await stopAt('core');
  checks.gaugeCore = r1?.grade === 'core';
  checks.corePopup = Boolean(await until(() => [...sfEl.querySelectorAll('.fx-text')].find((t) => t.dataset.text === '대성공! 포획률 +50%!'), 3000));
  const ballObj = await until(() => sfEl.querySelector('.safari-ball-obj'), 4000);
  checks.inBall = Boolean(ballObj) && sfEl.querySelector(`.dev-home-mon[data-id="${ids[1]}"]`)?.classList.contains('is-in-ball');
  if (opts.stop === 'shake') {
    await until(() => ballObj.dataset.shakes === '2', 4000);
    await wait(200);
    return done();
  }
  if (opts.stop === 'caught') {
    await until(() => sfEl.querySelector('.safari-stars'), 6000);
    await wait(250);
    return done();
  }
  checks.caughtPopup = Boolean(await until(() => [...sfEl.querySelectorAll('.fx-text')].find((t) => t.dataset.text === '포획 성공!'), 8000));
  checks.starsBurst = Boolean(sfEl.querySelector('.safari-stars'));
  await catchDone;
  checks.caught = ui.last.caught === true && ui.last.shakes === 3 && ui.last.place === 'ranch';
  checks.goneFromMap = !sf.mons.find((m) => m.id === ids[1]);
  const saved = await store.load(0);
  // 잡은 개체(사파리 야생의 id 그대로)가 세이브 목장(party)에 들어갔다
  checks.savedRanch = saved.party.length === 2 && saved.party[1] === ids[1] && saved.owned.some((m) => m.id === ids[1]);
  result.caught = saved.owned.slice(1).map((m) => `${byKey.get(m.speciesKey).ko} Lv.${m.level}`);

  // 몬스터볼 실패 + 안 도망 (주황 = 성공 문구) : 난수 [0.999 실패, 0.5 → 2번, 0.99 안 도망]
  await focus(ids[2]);
  ui.rng = seq(0.999, 0.5, 0.99);
  const failDone = ui.use('pokeball', ids[2]);
  const r2 = await stopAt('mid');
  checks.gaugeMid = r2?.grade === 'mid';
  checks.midPopup = Boolean(await until(() => [...sfEl.querySelectorAll('.fx-text')].find((t) => t.dataset.text === '성공! 포획률 +30%!'), 3000));
  await failDone;
  checks.failStay = ui.last.caught === false && ui.last.shakes === 2 && ui.last.fled === false &&
    Boolean(sf.mons.find((m) => m.id === ids[2])) && ui.stateOf(ids[2]).flee === 30 &&
    !sfEl.querySelector(`.dev-home-mon[data-id="${ids[2]}"]`).classList.contains('is-in-ball');

  // 몬스터볼 실패 + 도망 (노랑 = 손이 떨렸다) : 난수 [0.999, 0 → 1번, 0 → 도망]
  await focus(ids[3]);
  ui.rng = seq(0.999, 0, 0);
  const fleeDone = ui.use('pokeball', ids[3]);
  const r3 = await stopAt('outer');
  checks.gaugeOuter = r3?.grade === 'outer';
  checks.outerPopup = Boolean(await until(() => [...sfEl.querySelectorAll('.fx-text')].find((t) => t.dataset.text === '손이 떨렸다!'), 3000));
  const fleeFx = await until(() => sfEl.querySelector('.safari-flee'), 8000);
  checks.fleeVfx = Boolean(fleeFx) && fleeFx.style.backgroundImage.includes('0172_000');
  checks.fleePopup = Boolean([...sfEl.querySelectorAll('.fx-text')].find((t) => t.dataset.text === '도망쳤다!'));
  if (opts.stop === 'flee') {
    await wait(300);
    return done();
  }
  await fleeDone;
  checks.fled = ui.last.fled === true && ui.last.shakes === 1 && !sf.mons.find((m) => m.id === ids[3]);

  // 먹이: 경계 −35 (0 으로 잘림)·보정 −0.2
  await focus(ids[4]);
  ui.rng = () => 0.99;
  await ui.use('bait', ids[4]);
  checks.baitState = ui.stateOf(ids[4]).flee === 0 && near(ui.stateOf(ids[4]).modifier, 0.8);

  // 퇴장 → 목장에 잡은 포켓몬
  sfEl.querySelector('[data-safari-exit]')?.click();
  await until(() => !farmEl.hidden);
  await wait(300);
  checks.farmHasCaught = window.__pbl.farm.mons.length === 2;
  return done();
})();
