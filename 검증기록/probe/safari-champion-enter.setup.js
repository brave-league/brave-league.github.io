// 챔피언의 들판 입장 + 챔피언 승급 팝업 문구 (2026-10-29). PBL_SHOW_LOGIN=1.
// 챔피언 세이브 → 사파리 로비 마지막 칸 [입장] → 사파리 화면·야생 수·배경(야생의 들판 그림) 확인 → 캡처는 들판 안.
// 그다음 PromotionPopup(챔피언)을 띄워 "• 사파리존의 '챔피언의 들판'이 해금되었다!" 줄이 있는지.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/safari-champion-enter.png 1280 720 검증기록/probe/safari-champion-enter.setup.js 300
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
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    const c = createStarterCareer('하나', byKey.get('0006'), new Date(), 'female');
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true, starterId: c.party[0] };
    c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '3:1', lastSeenKey: '3:1', champion: '하나' };
    c.player = { ...c.player, rank: '챔피언', season: 3, day: 3, period: '낮', money: 1000 };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(3)), decided: true };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .promotion-popup-done')?.click(); await wait(150); }
    window.__pbl.farm.onMenuSelect('outing', '사파리존');
    await until(() => document.querySelector('.safari-list'), 8000);
    await wait(400);
    const card = document.querySelector('.safari-card[data-map="map_champion"]');
    checks.unlockedCard = Boolean(card) && !card.classList.contains('is-locked') && card.classList.contains('is-champion');
    card.querySelector('[data-action="enter"]').click();
    await until(() => !document.querySelector('.safari-list'), 15000);
    await wait(2500);
    const screen = document.querySelector('#dev-home-screen.is-safari, .dev-home-screen.is-safari');
    info.bgImages = [...document.querySelectorAll('img, canvas')].map((n) => n.src || '').filter((s) => s.includes('/safari/')).slice(0, 4);
    info.safariMons = window.__pbl.safari?.safariMonCount?.() ?? null;
    checks.inSafari = Boolean(screen) || info.safariMons > 0;
    // 배경: 야생의 들판 그림을 받았는지 (네트워크 기록)
    const urls = performance.getEntriesByType('resource').map((e) => e.name);
    checks.bgIsWildField = urls.some((u) => /\/safari\/map_01\.webp/.test(u)) && !urls.some((u) => /map_champion/.test(u));
    // 승급 팝업 문구
    const { PromotionPopup } = await import('/src/ui/promotionPopup.ts');
    const popup = new PromotionPopup({ previousRank: '브레이브', rank: '챔피언', capacity: 18, levelCap: 100, unlockedGroup: '챔피언', portrait: null, champion: true }, () => {});
    popup.show();
    await wait(400);
    info.popupLines = [...document.querySelectorAll('.promotion-popup-line')].map((n) => n.textContent);
    checks.popupLine = info.popupLines.includes("• 사파리존의 '챔피언의 들판'이 해금되었다!");
    document.querySelector('.promotion-popup-overlay')?.remove();
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
