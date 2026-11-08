// 2026-11-08 사용자 요청 두 가지:
//  1) 도감: 진화한 종을 잡으면 아래 진화 단계도 잡은 것으로 (src/app/dex.ts withLowerStages · evolution.ts preEvolutionMap)
//     — 이미 윗단계만 등록된 예전 세이브도 업데이트 뒤 첫 저장에서 아래 단계가 채워진다
//  2) 사파리: 도감에 있는 종은 정보창 이름 옆에 몬스터볼, 마우스를 올리면 '도감에 등록된 포켓몬입니다'
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/dex-lower-safari.png 1280 720 검증기록/probe/dex-lower-safari.setup.js 600
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let i = 0; i < ms / 50; i++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const q = (sel) => document.querySelector(sel);
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const roster = window.__pbl.roster;
    const byKey = new Map(roster.map((e) => [e.key, e]));
    const dex = await import('/src/app/dex.ts');
    const evo = await import('/src/app/evolution.ts');
    const { createStarterCareer, withUpdatedAt } = await import('/src/app/career.ts');
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');

    // 1-a) 모듈: 리자몽 → 리자드·파이리, 샤미드 → 이브이, 갸라도스 → 잉어킹
    const map = evo.preEvolutionMap(byKey);
    const keyOf = (id) => roster.find((e) => e.dataId === id)?.key;
    dex.setDexLineage(map);
    const lower = (id) => dex.withLowerStages([keyOf(id)]).map((k) => byKey.get(k)?.dataId);
    info.charizard = lower('charizard');
    info.vaporeon = lower('vaporeon');
    info.gyarados = lower('gyarados');
    checks.chain = ['charizard', 'charmeleon', 'charmander'].every((id) => info.charizard.includes(id));
    checks.branch = info.vaporeon.includes('eevee') && !info.vaporeon.includes('jolteon');
    checks.twoStage = info.gyarados.includes('magikarp');
    checks.baseHasNone = dex.withLowerStages([keyOf('charmander')]).length === 1;

    // 1-b) 예전 세이브: 도감에 리자몽만 (+ 사파리 확인용으로 로스터 절반)
    const half = roster.filter((e, i) => e.available && i % 2 === 0).map((e) => e.key);
    const c = createStarterCareer('하나', byKey.get(keyOf('bulbasaur')), new Date(), 'female');
    const oldDex = [keyOf('charizard'), ...half.filter((k) => k !== keyOf('charmeleon') && k !== keyOf('charmander'))];
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    // 업데이트 전 세이브처럼: 아래 단계를 모르는 상태로 저장
    dex.setDexLineage(null);
    await store.save(withUpdatedAt({
      ...c,
      dex: oldDex,
      player: { ...c.player, day: 2 },
      flags: { ...c.flags, tutorialStarted: true, tutorialDone: true, exploredOnce: true },
      story: { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) },
      news: { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' },
    }));
    const before = await store.load(0);
    checks.oldSaveLacksLower = !before.dex.includes(keyOf('charmeleon'));

    q('[data-action="guest"]')?.click();
    await until(() => q('#dev-home-screen:not([hidden])'), 30000);
    await wait(1200);
    for (let i = 0; i < 6; i++) { q('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    // 게임이 로스터를 받은 뒤의 첫 저장 = 예전 기록의 아래 단계까지 채운다
    await store.save(await store.load(0));
    const after = await store.load(0);
    checks.oldSaveFilled = after.dex.includes(keyOf('charmeleon')) && after.dex.includes(keyOf('charmander'));
    checks.keptOld = oldDex.every((k) => after.dex.includes(k));

    // 도감 화면에도 파이리가 잡은 것으로
    q('.home-hud-shortcut[data-kind="dex"], [aria-label="도감 열기"]')?.click();
    const cell = await until(() => [...document.querySelectorAll('.dex-cell')].find((x) => x.textContent.includes('파이리')), 8000);
    checks.dexScreenShowsLower = Boolean(cell?.classList.contains('is-caught'));
    q('.dex-screen .dex-close')?.click();
    await wait(300);

    // 2) 사파리
    q('.home-menu-item[data-menu="outing"] > .home-menu-button')?.click();
    q('.home-menu-row[data-item="사파리존"]')?.click();
    (await until(() => q('[data-map="map_01"] [data-action="enter"]')))?.click();
    await until(() => q('#safari-screen:not([hidden]) .safari-catch-menu'), 15000);
    await wait(800);
    const sf = window.__pbl.safari;
    const caught = dex.caughtSpecies(after);
    const rows = [];
    for (const mon of sf.mons) {
      sf.selectMon(mon.id);
      await wait(60);
      const ball = q('#safari-screen .mi-panel:not([hidden]) .mi-dex-ball');
      rows.push({ key: mon.key, name: q('#safari-screen .mi-name')?.textContent, ball: Boolean(ball), expected: caught.has(mon.key), title: ball?.dataset.tip ?? null });
    }
    info.safari = rows;
    checks.safariMatches = rows.length > 0 && rows.every((r) => r.ball === r.expected);
    info.safariHasBoth = rows.some((r) => r.ball) && rows.some((r) => !r.ball);
    checks.safariTitle = rows.filter((r) => r.ball).every((r) => r.title === '도감에 등록된 포켓몬입니다');
    // 캡처: 몬스터볼이 있는 포켓몬 정보창
    const withBall = sf.mons.find((m) => caught.has(m.key));
    if (withBall) sf.selectMon(withBall.id);
    await wait(200);
    // 말풍선: 마우스를 올렸을 때 규칙이 있는지 보고, 캡처용으로 같은 모양을 강제로 띄운다 (probe 는 마우스를 올릴 수 없다)
    const ballEl = q('#safari-screen .mi-panel:not([hidden]) .mi-dex-ball');
    const hoverRule = [...document.styleSheets].flatMap((sheet) => { try { return [...sheet.cssRules]; } catch { return []; } })
      .find((rule) => rule.selectorText?.includes('.mi-dex-ball:hover::after'));
    info.hoverRule = hoverRule?.cssText ?? null;
    const style = document.createElement('style');
    style.textContent = '.mi-dex-ball.probe-hover::after { opacity: 1 !important; visibility: visible !important; transition: none !important; }';
    document.head.append(style);
    ballEl?.classList.add('probe-hover');
    await wait(100);
    info.tipOpacity = ballEl ? getComputedStyle(ballEl, '::after').opacity : null;
    info.tipContent = ballEl ? getComputedStyle(ballEl, '::after').content : null;
    const tipBox = ballEl?.getBoundingClientRect();
    const panelBox = q('#safari-screen .mi-panel:not([hidden])')?.getBoundingClientRect();
    info.ballInPanel = Boolean(tipBox && panelBox && tipBox.top >= panelBox.top && tipBox.bottom <= panelBox.bottom);
    checks.tipShows = /opacity: 1/.test(info.hoverRule ?? '') && info.tipOpacity === '1' && /도감에 등록된 포켓몬입니다/.test(info.tipContent ?? '');
    await wait(300);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
