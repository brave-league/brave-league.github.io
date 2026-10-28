// 세이브 초기화가 정말 모든 것을 새로 하는지 (2026-10-29 사용자 요청) — 1단계.
// 진행이 잔뜩 쌓인 게스트 세이브로 들어가 설정 > [세이브 초기화] > 예 > 예. 다시 불러오기 직전의 상태를 남긴다.
// 2단계(save-reset-b)가 같은 일렉트론 저장소에서 새 게임을 시작해 값을 비교한다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/save-reset-a.png 1280 720 검증기록/probe/save-reset-a.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const info = {};
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const { awardTrophy } = await import('/src/app/decor.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    let c = createStarterCareer('옛날사람', byKey.get('0006'), new Date(), 'male');
    for (const key of ['0009', '0003', '0025', '0094', '0130', '0149', '0448']) {
      const mon = createWildOwned(byKey.get(key), 70);
      c.owned.push(mon);
      c.party.push(mon.id);
    }
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    c.flags = { ...c.flags, tutorialStarted: true, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true, someOldFlag: 'x' };
    c.player = { ...c.player, season: 7, day: 9, period: '밤', money: 9876543, rank: '챔피언' };
    c.inventory = { rarecandy: 50, masterball: 3, bottlecap: 9, goldbottlecap: 2 };
    c.inventoryOrder = Object.keys(c.inventory);
    c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 10, count: 2 }])) };
    c.news = { items: [], lastWeekKey: '7:2', lastSeenKey: '7:2', champion: '옛날사람' };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(7)), decided: true, contracts: ['silph'] };
    for (const league of ['junior', 'super', 'hyper', 'master', 'brave']) c = awardTrophy(c, league);
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    info.beforeKeys = Object.keys(c).sort();
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .news-popup [data-action="close"], [data-action="news-close"], .promotion-popup-done')?.click(); await wait(200); }
    document.querySelector('.home-settings')?.click();
    (await until(() => document.querySelector('.settings-reset'), 5000))?.click();
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000))?.click();
    await wait(400);
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000))?.click();
    info.resetClicked = true;
    await wait(200);
    // 곧 새로고침된다 — 그 전에 저장소 상태
    info.afterDelete = (await store.load(0)) === null;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return info;
})();
