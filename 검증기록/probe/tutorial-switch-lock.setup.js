// 2026-11-04 전투 튜토리얼(시험): 교체 지시가 나오기 전에 먼저 교체해 버리면 뒤 안내와 어긋나던 버그.
// 시험 체크포인트로 이어 하기 → VS에서 [출전] → 링이 찬 직후(battle-switch-ready) 교체를 시도해도 안 되고(끌기·숫자키 모두 requestSwitch),
// 대사를 넘겨 "…끌어다 놓아 교체하세요" 안내가 뜨면 교체가 된다. PBL_SHOW_LOGIN=1.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/tutorial-switch-lock.png 1280 720 검증기록/probe/tutorial-switch-lock.setup.js 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 30000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const c = createStarterCareer('하나', byKey.get('0155'), new Date(), 'female');
    c.flags = { ...c.flags, tutorialStarted: true, starterId: c.party[0] };
    c.story = { active: { id: 'tutorial-exam', checkpoint: '시험', vars: {}, doneSteps: ['t1-010'] }, done: {} };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('.story-dialog-overlay .tutorial-dialog-lines')?.textContent, 25000);
    await wait(1200);
    for (let i = 0; i < 12 && !document.querySelector('.friendly-screen'); i++) {
      document.elementFromPoint(640, 600)?.click();
      await wait(900);
    }
    await until(() => document.querySelector('.friendly-start'), 10000);
    await wait(600);
    // 3마리가 안 골라져 있으면 카드를 눌러 채운다
    for (const card of document.querySelectorAll('.friendly-screen .friendly-card')) {
      if (/\(3 \/ 3\)/.test(document.querySelector('.friendly-start')?.textContent ?? '')) break;
      if (!card.classList.contains('is-selected')) card.click();
      await wait(150);
    }
    info.startLabel = document.querySelector('.friendly-start')?.textContent;
    document.querySelector('.friendly-start')?.click();
    const g = await until(() => { const game = window.__pbl.game; return game && game.phase === 'fight' ? game : null; }, 30000);
    if (!g) throw new Error('배틀이 시작되지 않았다');
    checks.lockedAtStart = g.switchLocked[0] === true;
    await until(() => g.switchCooldown[0] <= 0, 60000);
    await wait(30);
    const lead = g.fighters[0];
    const bench = g.teams[0].findIndex((mon) => mon !== lead && mon.alive);
    info.bench = bench;
    checks.switchRefusedBeforeLesson = g.requestSwitch(0, bench, true) === false && g.fighters[0] === lead;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: `Digit${bench + 1}`, bubbles: true }));
    await wait(200);
    checks.keyRefusedBeforeLesson = g.fighters[0] === lead;
    // 대사를 넘겨 교체 안내까지
    const hint = () => [...document.querySelectorAll('body *')].find((node) => !node.hidden && node.children.length === 0 && /끌어다 놓아 교체/.test(node.textContent ?? '') && node.getClientRects().length);
    for (let i = 0; i < 15 && !hint(); i++) {
      if (!document.querySelector('.story-dialog-overlay')) { await wait(300); continue; }
      document.elementFromPoint(640, 600)?.click();
      await wait(700);
    }
    checks.lessonShown = Boolean(hint());
    await wait(300);
    checks.unlockedAtLesson = g.switchLocked[0] === false;
    checks.switchWorksAtLesson = g.requestSwitch(0, bench, true) === true;
    await wait(500);
    info.after = g.fighters[0]?.entry?.ko;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  info.errors = errors.slice(0, 8);
  return { checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k) };
})();
