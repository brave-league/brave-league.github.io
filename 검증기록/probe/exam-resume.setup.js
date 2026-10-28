// 전투 튜토리얼(시험) VS 화면에서 강제 종료 → 다시 접속해 이어하기 (2026-10-29 제보: VS 화면이 안 나오고 멈춤).
// 시험 체크포인트('시험') + 시험 배틀(t1-010)이 '끝냄'으로 저장된 세이브(제보 계정과 같은 상태)로 게스트 입장 → 대사를 넘겨 VS(출전 선택) 화면이 뜨는지 본다. PBL_SHOW_LOGIN=1.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 30000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason?.stack ?? e.reason)));
  const origWarn = console.warn;
  console.warn = (...a) => { errors.push('warn: ' + a.map(String).join(' ').slice(0, 300)); origWarn(...a); };
  const origErr = console.error;
  console.error = (...a) => { errors.push('error: ' + a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 400)); origErr(...a); };
  await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((e) => [e.key, e]));
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const c = createStarterCareer('하나', byKey.get('0155'), new Date(), 'female');
  c.flags = { ...c.flags, tutorialStarted: true, starterId: c.party[0] };
  c.story = { active: { id: 'tutorial-exam', checkpoint: '시험', vars: {}, doneSteps: ['t1-010'] }, done: {} };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(c);
  document.querySelector('[data-action="guest"]').click();
  const shot = () => ({
    veil: Boolean(document.querySelector('.story-veil.is-on')),
    fade: Boolean(document.querySelector('.tutorial-fade')),
    dialog: (document.querySelector('.story-dialog-overlay .tutorial-dialog-lines')?.textContent ?? '').trim().slice(0, 30),
    vs: Boolean(document.querySelector('.friendly-screen')),
    cards: [...document.querySelectorAll('.friendly-screen .friendly-card')].length,
  });
  const timeline = [];
  await until(() => document.querySelector('.story-dialog-overlay .tutorial-dialog-lines')?.textContent, 25000);
  await wait(1200);
  timeline.push({ at: 'dialog', ...shot() });
  for (let i = 0; i < 10 && !document.querySelector('.friendly-screen'); i++) {
    const target = document.elementFromPoint(640, 600);
    target?.click();
    await wait(900);
  }
  await wait(1500);
  timeline.push({ at: 'after-clicks', top: document.elementFromPoint(640, 400)?.className ?? '', ...shot() });
  return { timeline, errors: errors.slice(0, 12) };
})();
