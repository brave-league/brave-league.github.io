// 로스터 등록 무반응 보고 재현 (2026-10-27): 슈퍼 · 목장 9(2마리 탐험중) · 박스 6 · 기존 정규시즌 세이브
// → 로스터가 모자라면 안내가 뜬다. 탐험중인 포켓몬도 고를 수 있어 로스터 6 + 벤치 3 (탐험중 2마리 포함) 으로 등록된다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/roster-partial.png 1280 720 검증기록/probe/roster-partial.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const { ensureLeagueSeason } = await import('/src/app/leagueFixtures.ts');
    const { loadLeagueSettings } = await import('/src/app/league.ts');
    const { ASSET_BASE } = await import('/src/assets/roster.ts');
    const sp = await import('/src/app/sponsor.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    let c = createStarterCareer('하나', byKey.get('0006'));
    const keys = ['0009', '0003', '0025', '0094', '0130', '0143', '0131', '0149', '0248', '0445', '0006', '0007', '0001', '0004'];
    c.owned = [...c.owned, ...keys.map((k) => { const m = createWildOwned(byKey.get(k), 28); m.fatigue = 0; return m; })];
    c.party = c.owned.slice(0, 9).map((m) => m.id);
    c.boxes = [c.owned.slice(9).map((m) => m.id)];
    // 목장 2마리 탐험중
    c.owned = c.owned.map((m, i) => (i === 7 || i === 8 ? { ...m, exploring: true } : m));
    c.explorations = [7, 8].map((i) => ({ kind: 'normal', monId: c.owned[i].id, season: 4, departDay: 10, returnDay: 13 }));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.player = { ...c.player, season: 4, day: 1, period: '낮', rank: '슈퍼', money: 5000 };
    c.news = { items: [], lastWeekKey: '4:1', lastSeenKey: '4:1', champion: '레드' };
    c = ensureLeagueSeason(c, await loadLeagueSettings(ASSET_BASE));
    c.league = { ...c.league, simulatedDays: [1] };
    c.player = { ...c.player, day: 2 };
    c = sp.refuseSponsors(sp.ensureSponsorBundle(c).career);
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    (await until(() => /리그 로스터 등록이 추가되었습니다/.test(document.querySelector('.sky-dialog-message')?.textContent ?? '') && document.querySelector('.sky-dialog [data-answer="ok"]'), 15000))?.click();
    const screen = await until(() => document.querySelector('.roster-overlay'), 8000);
    await wait(300);
    // 로스터 하나 빼고 누르면 안내
    document.querySelector('.roster-card.is-roster')?.click();
    await wait(100);
    document.querySelector('[data-action="roster-register"]').click();
    await wait(200);
    info.short = document.querySelector('.roster-message')?.textContent;
    checks.shortMessage = /로스터를 6마리 골라 주세요/.test(info.short ?? '');
    // 다시 채우고 벤치 1마리만 (목장 남은 1마리)
    for (const card of [...document.querySelectorAll('.roster-card:not(.is-roster):not(.is-bench)')].slice(0, 4)) { card.click(); await wait(80); }
    info.picked = { roster: document.querySelectorAll('.roster-card.is-roster').length, bench: document.querySelectorAll('.roster-card.is-bench').length };
    document.querySelector('[data-action="roster-register"]').click();
    await until(() => !document.querySelector('.roster-overlay'), 6000);
    const saved = await store.load(0);
    info.entry = saved.leagueEntry && { roster: saved.leagueEntry.roster.length, bench: saved.leagueEntry.bench.length };
    checks.registered = Boolean(screen) && saved.leagueEntry?.joined === true && saved.leagueEntry.roster.length === 6 && saved.leagueEntry.bench.length === 3;
    checks.exploringInRoster = saved.explorations.every((state) => [...saved.leagueEntry.roster, ...saved.leagueEntry.bench].includes(state.monId));
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
