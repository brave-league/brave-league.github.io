// 튜토리얼 투기장에서 새로고침 → 진행 불가 (2026-10-29 제보) 재현·확인. PBL_SHOW_LOGIN=1.
// 세이브 A(window.__resumeCase 없음): 튜토리얼2(tutorial-village) 체크포인트 '카지노' · 오늘 카지노 이미 씀(casinoDay = 오늘, [예측 시작] 뒤 새로고침한 상태)
//   → 이어하기 → 카지노 안내 → '카지노' 칸이 잠기지 않고 → 투기장 → 예측 → 배틀 끝 → 결과 → 다음 대사(카지노 결과 갈래)
//   → 세이브의 진행 표시가 자동 저장 '@auto:t2-110'(+ @arena-done) 인지.
// 세이브 B(window.__resumeCase = 'auto'): 자동 저장 '@auto:t2-110' · @arena-done=win 상태로 이어하기 → 카지노를 다시 시키지 않고 바로 '돈까지 땄잖아' 갈래.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/tutorial-arena-resume.png 1280 720 검증기록/probe/tutorial-arena-resume.setup.js 300
(async () => {
  const CASE = window.__resumeCase ?? 'stuck';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { case: CASE, lines: [], errors: [] };
  const origErr = console.error;
  console.error = (...a) => { info.errors.push(a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 300)); origErr(...a); };
  const dialog = () => document.querySelector('.story-dialog-overlay:not([hidden])');
  const advanceUntil = async (pred, max = 120) => {
    for (let i = 0; i < max; i++) {
      const hit = pred();
      if (hit) return hit;
      const overlay = dialog();
      if (overlay) {
        overlay.click();
        await wait(60);
        const text = overlay.querySelector('.tutorial-dialog-lines')?.textContent ?? '';
        if (text && info.lines[info.lines.length - 1] !== text) info.lines.push(text);
        overlay.click();
      }
      await wait(220);
    }
    return pred();
  };
  const hint = (text) => () => {
    const node = document.querySelector('.story-guide-hint:not([hidden]) .story-guide-text');
    return node && node.textContent.startsWith(text) ? node : null;
  };
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const c = createStarterCareer('하나', byKey.get('0004'), new Date(), 'female');
    const extra = ['0025', '0133'].map((k) => createWildOwned(byKey.get(k), 10));
    c.owned = [...c.owned, ...extra];
    c.party = c.owned.map((m) => m.id);
    c.flags = { ...c.flags, tutorialStarted: true, tutorialDone: true, starterId: c.party[0] };
    c.player = { ...c.player, rank: '주니어', season: 1, day: 0, period: '밤', dayLabel: '튜토리얼', money: 500, casinoDay: '1-0' };
    c.story = {
      active: CASE === 'auto'
        ? { id: 'tutorial-village', checkpoint: '@auto:t2-110', vars: { '@arena-done': 'win' }, doneSteps: [] }
        : { id: 'tutorial-village', checkpoint: '카지노', vars: {}, doneSteps: [] },
      done: { 'tutorial-exam': { at: 0, count: 1 } },
    };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    if (CASE === 'auto') {
      await until(() => dialog(), 30000);
      await advanceUntil(hint('운영 탭'), 40);
      info.firstLine = info.lines[0];
      checks.noCasinoAgain = !info.lines.some((l) => /카지노 가자/.test(l));
      checks.winBranch = info.lines.some((l) => /^게다가|돈까지/.test(l)) && !info.lines.some((l) => /^돈은 다|^무승부/.test(l));
      return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
    }
    await advanceUntil(hint('외출 탭을 눌러 카지노'), 80);
    checks.reachedCasinoGuide = Boolean(hint('외출 탭을 눌러 카지노')());
    document.querySelector('.home-menu-item[data-menu="outing"] > .home-menu-button')?.click();
    await until(hint('카지노를 클릭'), 6000);
    await wait(200);
    const row = document.querySelector('.home-menu-row[data-item="카지노"]');
    info.casinoRow = { cls: row?.className, disabled: row?.getAttribute('aria-disabled') };
    checks.casinoNotLocked = Boolean(row) && !/disabled|is-off|is-locked/.test(row.className) && row.getAttribute('aria-disabled') !== 'true';
    row?.click();
    await until(hint('지하 투기장'), 8000);
    await wait(300);
    const arenaChoice = document.querySelector('[data-casino="arena"]');
    checks.arenaOpen = Boolean(arenaChoice) && arenaChoice.getAttribute('aria-disabled') !== 'true';
    arenaChoice?.click();
    await until(() => document.querySelector('.arena-screen .arena-start'), 15000);
    await advanceUntil(hint('레드팀과'), 20);
    document.querySelector('.arena-pick[data-pick="red"]')?.click();
    await until(hint('[예측 시작]'), 5000);
    document.querySelector('.arena-start')?.click();
    const game = await until(() => (window.__pbl?.game?.fighters ? window.__pbl.game : null), 30000);
    checks.arenaStarted = Boolean(game);
    if (game) {
      let n = 0;
      while (!game.over && n++ < 400000) game.step();
      for (let i = 0; i < 200 && !document.querySelector('.is-arena-result'); i++) { for (let k = 0; k < 30; k++) game.step(); await wait(30); }
    }
    const result = await until(() => document.querySelector('.is-arena-result'), 15000);
    result?.querySelector('[data-action="confirm"]')?.click();
    await wait(1500);
    const saved = await store.load(0);
    info.active = saved.story?.active;
    checks.autoSaved = saved.story?.active?.checkpoint === '@auto:t2-110' && ['win', 'lose', 'draw'].includes(saved.story?.active?.vars?.['@arena-done']);
    await advanceUntil(hint('운영 탭'), 40);
    // 대사는 타자 중에 잡혀 앞부분만 남을 수 있어, 카지노 뒤 센터 안내 대사까지 갔는지로 본다
    checks.continued = info.lines.some((l) => /지쳐있을테니/.test(l));
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
