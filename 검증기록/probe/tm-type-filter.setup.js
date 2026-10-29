// 기술머신 목록 [분류] → 18타입 중 하나 (2026-10-29). PBL_SHOW_LOGIN=1.
// 가방 > 기술머신 > 리자몽 → 목록 위 [분류 · 전체 ▼] → 18타입 칸(배울 기술 없는 타입은 흐림) → 불꽃 → 불꽃 기술만 → [전체] 로 되돌림.
// 캡처는 타입 칸이 열린 상태.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/tm-type-filter.png 1280 720 검증기록/probe/tm-type-filter.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { errors: [] };
  const origErr = console.error;
  console.error = (...a) => { info.errors.push(a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 300)); origErr(...a); };
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { DATA } = await import('/src/game/data.ts');
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    const c = createStarterCareer('하나', byKey.get('0006'), new Date(), 'female');
    c.owned[0].level = 50;
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true, starterId: c.party[0] };
    c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '하나' };
    c.player = { ...c.player, rank: '브레이브', season: 1, day: 3, period: '낮' };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(1)), decided: true };
    c.inventory = { movemc: 3 };
    c.inventoryOrder = ['movemc'];
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    window.__pbl.farm.onMenuSelect('pokemon', '가방');
    await until(() => document.querySelector('.bag-panel'), 8000);
    await wait(200);
    document.querySelector('.bag-use[data-use="movemc"]').click();
    (await until(() => document.querySelector('.consumable-target'), 5000)).click();
    await until(() => document.querySelector('.consumable-move'), 5000);
    const typesShown = () => [...new Set([...document.querySelectorAll('.consumable-move[data-move]')].map((n) => DATA.moves[n.dataset.move]?.type))];
    info.allCount = document.querySelectorAll('.consumable-move[data-move]').length;
    info.allTypes = typesShown().length;
    checks.filterButton = /분류 · 전체/.test(document.querySelector('[data-action="move-type"]')?.textContent ?? '');
    document.querySelector('[data-action="move-type"]').click();
    await wait(200);
    const chips = [...document.querySelectorAll('.consumable-type-chip[data-type]')];
    info.chips = chips.length;
    checks.chips19 = chips.length === 19; // 전체 + 18타입
    info.disabled = chips.filter((n) => n.disabled).map((n) => n.dataset.type);
    // 캡처용으로 열어 둔 상태를 잠깐 두었다가 고른다
    await wait(300);
    document.querySelector('.consumable-type-chip[data-type="Fire"]').click();
    await wait(200);
    const fire = typesShown();
    info.fireCount = document.querySelectorAll('.consumable-move[data-move]').length;
    checks.onlyFire = fire.length === 1 && fire[0] === 'Fire' && info.fireCount > 0 && info.fireCount < info.allCount;
    checks.label = /분류 · 불꽃/.test(document.querySelector('[data-action="move-type"]')?.textContent ?? '');
    checks.pickerClosed = !document.querySelector('.consumable-type-grid');
    document.querySelector('[data-action="move-type"]').click();
    await wait(150);
    document.querySelector('.consumable-type-chip[data-type=""]').click();
    await wait(200);
    checks.backToAll = document.querySelectorAll('.consumable-move[data-move]').length === info.allCount;
    // 캡처: 다시 열어 둔다
    document.querySelector('[data-action="move-type"]').click();
    await wait(300);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
