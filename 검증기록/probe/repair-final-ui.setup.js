// 설정 창 복구 코드 입력칸 모양 확인 (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/repair-final-ui.png 1280 720 검증기록/probe/repair-final-ui.setup.js 400
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  await until(() => window.__pbl?.roster);
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const c = createStarterCareer('하나', byKey.get('0004'));
  c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
  c.player = { ...c.player, season: 1, day: 3, period: '낮' };
  c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
  c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(c);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
  await wait(800);
  farmEl.querySelector('[data-home-settings]').click();
  const input = await until(() => document.querySelector('[data-setting="repair-code"]'));
  input.value = 'final';
  document.querySelector('[data-action="settings-repair"]').click();
  await wait(400);
  const panel = document.querySelector('.settings-panel').getBoundingClientRect();
  return { msg: document.querySelector('.settings-repair-message')?.textContent, panelBottom: Math.round(panel.bottom), screen: Math.round(document.body.getBoundingClientRect().bottom) };
})();
