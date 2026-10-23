// 화면 전환 로딩 막 검증 (2026-10-20, src/ui/loadingCurtain.ts)
//  다섯 곳: ① 로그인 → 목장 ② 목장 → 배틀 ③ 결과 확인 → 목장 ④ 목장 → 사파리 ⑤ 사파리 → 목장
//  - 막이 나타났다가(불투명까지) 걷힌다, 막이 다 덮이기 전엔 이전 화면 그대로(바꾸기는 덮인 뒤), 한 번 약 1초(0.95~2.5초)
//  - 막 위 모션: 볼 70%·2초 한 바퀴, 덮인 동안 재생·걷히면 멈춤, Loading… 글자
//  - 전환을 두 번 연달아 불러도 겹치지 않고 차례로
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/transition.png 1280 760 검증기록/probe/transition.setup.js 200
// 캡처용: 파일 앞에 window.__transitionProbe = { stop: 'covered' }; 를 붙이면 막이 다 덮인 순간에서 찍는다.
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
  const result = { timings: {} };
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };
  const opts = window.__transitionProbe ?? {};
  await until(() => window.__pbl);
  const curtainEl = () => document.querySelector('.loading-curtain');
  const opacity = () => (curtainEl() && !curtainEl().hidden ? parseFloat(getComputedStyle(curtainEl()).opacity) : -1);

  /**
   * 행동 하나를 하고 막을 지켜본다: 나타남 → 불투명(0.98 이상) → 걷힘.
   * before(): 막이 나타난 직후(아직 덜 덮였을 때) 이전 화면이 그대로인지
   */
  const watch = async (name, act, before) => {
    const t0 = performance.now();
    act();
    const appeared = await until(() => opacity() >= 0, 4000);
    const earlyOk = appeared ? before() : false;
    const opaque = await until(() => opacity() >= 0.98, 4000);
    const opaqueAt = performance.now() - t0;
    const gone = await until(() => !curtainEl() || curtainEl().hidden, 8000);
    const total = performance.now() - t0;
    result.timings[name] = { opaqueAt: Math.round(opaqueAt), total: Math.round(total) };
    checks[`${name}Shown`] = Boolean(appeared && opaque && gone);
    checks[`${name}SwapUnderCover`] = Boolean(earlyOk);
    checks[`${name}Rhythm`] = total >= 950 && total <= 2500;
    checks[`${name}Paused`] = window.__pbl.curtain.state().playing === false;
  };

  // ① 로그인 → 목장 (파트너를 고른 세이브)
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, money: 0 };
  await store.save(career);
  await until(() => document.querySelector('#login-screen [data-action="guest"]'));
  await window.__pbl.curtain.run(() => undefined, { fadeInMs: 1, minHoldMs: 1, fadeOutMs: 1 }); // 막 요소·모션 준비
  await wait(1500);
  await watch(
    'loginToFarm',
    () => document.querySelector('[data-action="guest"]').click(),
    () => Boolean(document.querySelector('#login-screen')) && !document.querySelector('#dev-home-screen:not([hidden])'),
  );
  const farmEl = document.querySelector('#dev-home-screen');
  checks.farmAfter = farmEl && !farmEl.hidden && !document.querySelector('#login-screen');
  // 막 모양: 캔버스 · 볼 70% · 2초 한 바퀴 · Loading…
  const canvas = curtainEl().querySelector('.loading-curtain-motion');
  checks.curtainLook = canvas?.width === 1672 && curtainEl().querySelector('.loading-curtain-text')?.textContent === 'Loading…';
  if (opts.stop === 'covered') {
    void window.__pbl.curtain.run(() => wait(4000));
    await until(() => opacity() >= 0.98, 3000);
    await wait(500);
    return done();
  }

  // ② 목장 → 배틀
  farmEl.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
  (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]'))).click();
  (await until(() => document.querySelector('.sky-choice[data-tier="beginner-1"]'))).click();
  (await until(() => document.querySelector('.sky-mon-card'))).click();
  const startBtn = await until(() => document.querySelector('[data-action="start"]:not(:disabled)'));
  await watch(
    'farmToBattle',
    () => startBtn.click(),
    () => !farmEl.hidden,
  );
  checks.battleAfter = farmEl.hidden && Boolean(window.__pbl.game) && !document.querySelector('.sky-scene');

  // ③ 결과 확인 → 목장
  const game = window.__pbl.game;
  game.over = true;
  game.winnerSide = 0;
  game.overTicks = 9999;
  const confirm = await until(() => document.querySelector('.sky-scene.is-result [data-action="confirm"]'), 10000);
  await watch(
    'battleToFarm',
    () => confirm.click(),
    () => farmEl.hidden,
  );
  checks.farmAgain = !farmEl.hidden && !document.querySelector('.sky-scene.is-result');

  // ④ 목장 → 사파리
  farmEl.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="사파리존"]'))).click();
  const enter = await until(() => document.querySelector('.safari-card[data-map="map_01"] [data-action="enter"]'));
  await watch(
    'farmToSafari',
    () => enter.click(),
    () => !farmEl.hidden && !document.querySelector('#safari-screen:not([hidden])'),
  );
  const sfEl = document.querySelector('#safari-screen');
  checks.safariAfter = sfEl && !sfEl.hidden && farmEl.hidden && !document.querySelector('.sky-scene.is-safari');

  // ⑤ 사파리 → 목장
  await watch(
    'safariToFarm',
    () => sfEl.querySelector('[data-safari-exit]').click(),
    () => !sfEl.hidden,
  );
  checks.farmFinal = !farmEl.hidden && sfEl.hidden;

  // 연달아 두 번: 겹치지 않고 차례로
  const order = [];
  const a = window.__pbl.curtain.run(async () => {
    order.push('a-start');
    await wait(50);
    order.push('a-end');
  });
  const b = window.__pbl.curtain.run(async () => {
    order.push('b-start');
  });
  await Promise.all([a, b]);
  result.order = order;
  checks.queued = order.join() === 'a-start,a-end,b-start';
  checks.hiddenAtEnd = curtainEl().hidden;
  return done();
})();
