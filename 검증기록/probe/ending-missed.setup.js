// 엔딩을 놓친 챔피언 (2026-10-29 제보): 브레이브 트로피를 받은 챔피언인데 엔딩 크레딧을 끝낸 기록이 없는 세이브로
// 접속하면 목장이 조용해진 뒤 엔딩(크레딧 → 엔딩 뒤 스토리)이 다시 재생되는지. 엔딩을 이미 본 세이브는 안 나와야 한다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-missed.png 1280 720 검증기록/probe/ending-missed.setup.js 300
//      SEEN 을 true 로 바꾸면 '이미 본 세이브' 쪽.
(async () => {
  const SEEN = Boolean(window.__endingSeen);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const errors = [];
  const origErr = console.error;
  console.error = (...a) => { errors.push('error: ' + a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 400)); origErr(...a); };
  const info = {};
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0006'), new Date(), 'female');
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true, 'trophyGot:brave': true };
    c.player = { ...c.player, season: 3, day: 1, period: '낮', money: 1000, rank: '챔피언' };
    c.story = { active: null, done: Object.fromEntries(stories.filter((s) => SEEN || !s.id.startsWith('ending-')).map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '3:1', lastSeenKey: '3:1', champion: '하나' };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(3)), decided: true };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const credits = await until(() => document.querySelector('.story-credits'), 20000);
    info.credits = Boolean(credits);
    await wait(1500);
    info.active = (await store.load(0))?.story?.active?.id ?? null;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { seen: SEEN, info, errors: errors.slice(0, 10) };
})();
