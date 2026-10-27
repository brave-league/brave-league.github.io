// 정규시즌 · 계약 없음(거절) → 스폰서 아이콘은 '정규 시즌에는 계약을 할 수 없습니다.' 안내만 (2026-10-27)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/sponsor-regular-msg.png 1280 720 검증기록/probe/sponsor-regular-msg.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const sp = await import('/src/app/sponsor.ts');
  await until(() => window.__pbl?.roster);
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  let c = createStarterCareer('하나', byKey.get('0004'));
  c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
  c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
  c.player = { ...c.player, season: 1, day: 14, period: '낮' };
  c = sp.refuseSponsors(sp.ensureSponsorBundle(c).career);
  c.player = { ...c.player, season: 2, day: 3 };
  c.news = { items: [], lastWeekKey: '2:1', lastSeenKey: '2:1', champion: '레드' };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(c);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
  await wait(2500);
  for (let i = 0; i < 4; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(200); }
  farmEl.querySelector('[data-home-hud-sponsor]').click();
  const msg = await until(() => document.querySelector('.sky-dialog-message'), 4000);
  return { message: msg?.textContent, screenOpened: Boolean(document.querySelector('.sponsor-overlay')), ok: msg?.textContent === '정규 시즌에는 계약을 할 수 없습니다.' && !document.querySelector('.sponsor-overlay') };
})();
