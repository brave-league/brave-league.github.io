// 홍보 영상: 목장 — 포켓몬 여러 마리가 돌아다니는 모습. PBL_SHOW_LOGIN=1 (게스트 세이브로 들어간다).
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 30000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
  const style = document.createElement('style');
  style.textContent = '.login-dev{display:none!important}';
  document.head.append(style);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((e) => [e.key, e]));
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
  const c = createStarterCareer('하나', byKey.get('0006'), new Date(), 'female');
  const keys = ['0025', '0133', '0009', '0003', '0094', '0143', '0149', '0448', '0658', '0700', '0197', '0282', '0445', '0130', '0131', '0059', '0038', '0359'];
  const extra = keys.map((k) => byKey.get(k)).filter(Boolean).map((entry) => createWildOwned(entry, 45));
  c.owned = [...c.owned, ...extra];
  c.party = c.owned.map((m) => m.id);
  const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
  c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
  c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
  c.news = { items: [], lastWeekKey: '2:1', lastSeenKey: '2:1', champion: '하나' };
  c.player = { ...c.player, rank: '브레이브', season: 2, day: 3, period: '낮', money: 128400 };
  // 스폰서는 이미 정한 것으로 (스폰서 계약 창이 목장을 가리지 않게)
  const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
  c.sponsor = { ...newSponsorState(bundleOf(2)), decided: true };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(c);
  document.querySelector('[data-action="guest"]').click();
  await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(1500);
  for (let i = 0; i < 6; i++) {
    document.querySelector('.sky-dialog [data-answer="ok"], .news-popup [data-action="close"], [data-action="news-close"], .promotion-popup-done')?.click();
    await wait(250);
  }
  await wait(2500);
  return { ok: true, party: c.party.length };
})();
