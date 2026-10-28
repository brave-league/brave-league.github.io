// 튜토리얼 끝난 뒤 프리시즌(봄)에 스폰서 계약 창을 열면 내용이 비어 보이던 제보 (2026-10-29). PBL_SHOW_LOGIN=1.
// 튜토리얼을 막 끝낸 세이브(스폰서 상태 없음)로 게스트 입장 → 강제 계약 창 또는 HUD 의 스폰서 버튼으로 연다.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 30000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason?.stack ?? e.reason)));
  const origErr = console.error;
  console.error = (...a) => { errors.push('error: ' + a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 400)); origErr(...a); };
  await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((e) => [e.key, e]));
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
  const c = createStarterCareer('하나', byKey.get('0001'), new Date(), 'female');
  c.flags = { ...c.flags, tutorialStarted: true, tutorialDone: true, exploredOnce: true, starterId: c.party[0] };
  c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
  c.player = { ...c.player, rank: '주니어', day: 2, period: '낮' };
  delete c.sponsor;
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(c);
  document.querySelector('[data-action="guest"]').click();
  await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  // 뉴스 등 팝업을 닫고 스폰서 창을 기다린다 (강제로 안 뜨면 HUD 버튼)
  let screen = null;
  for (let i = 0; i < 40 && !screen; i++) {
    document.querySelector('.news-popup [data-action="close"], [data-action="news-close"]')?.click();
    screen = document.querySelector('.sponsor-overlay');
    await wait(500);
  }
  if (!screen) {
    document.querySelector('.home-hud-sponsor')?.click();
    screen = await until(() => document.querySelector('.sponsor-overlay'), 8000);
  }
  await wait(1500);
  const body = document.querySelector('.sponsor-body');
  const rect = (sel) => { const n = document.querySelector(sel); if (!n) return null; const r = n.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  return {
    opened: Boolean(screen),
    forcedRefuse: Boolean(document.querySelector('[data-action="sponsor-refuse"]')),
    bodyClass: body?.className ?? null,
    bodyChildren: body?.children.length ?? null,
    lead: document.querySelector('.sponsor-lead')?.textContent ?? null,
    cards: document.querySelectorAll('.sponsor-card').length,
    logosLoaded: [...document.querySelectorAll('.sponsor-card-logo')].filter((img) => img.complete && img.naturalWidth > 0).length,
    rects: { body: rect('.sponsor-body'), left: rect('.sponsor-left'), grid: rect('.sponsor-grid'), right: rect('.sponsor-right') },
    sponsor: JSON.parse(JSON.stringify((await store.load(0))?.sponsor ?? null)),
    errors,
  };
})();
