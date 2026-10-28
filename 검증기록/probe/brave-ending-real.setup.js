// 브레이브 리그 1위 → 시상식 → 엔딩 크레딧이 안 나온다는 제보 (2026-10-29). 실제 경로로 확인한다.
// 여름 14일 브레이브 결승(5판 3선)을 3연승 → 결과 창 [확인] → 트로피 안내 → 시상식을 넘겨 닫기 → 엔딩 크레딧이 시작되는지.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/brave-ending-real.png 1280 720 검증기록/probe/brave-ending-real.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const info = { steps: [] };
  const errors = [];
  const origErr = console.error;
  console.error = (...a) => { errors.push('error: ' + a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 400)); origErr(...a); };
  const origWarn = console.warn;
  console.warn = (...a) => { errors.push('warn: ' + a.map(String).join(' ').slice(0, 300)); origWarn(...a); };
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0006'), new Date(), 'female');
    for (const key of ['0009', '0003', '0025', '0094', '0130']) {
      const mon = createWildOwned(byKey.get(key), 60);
      c.owned.push(mon);
      c.party.push(mon.id);
    }
    const { expForLevel } = await import('/src/game/exp.ts');
    c.owned = c.owned.map((mon) => ({ ...mon, level: 60, exp: expForLevel(byKey.get(mon.speciesKey).no, 60), friendship: 100, fatigue: 0 }));
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.player = { ...c.player, season: 2, day: 14, period: '낮', money: 1000, rank: '브레이브' };
    // 엔딩 두 스토리만 안 본 상태
    c.story = { active: null, done: Object.fromEntries(stories.filter((s) => !s.id.startsWith('ending-')).map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '2:2', lastSeenKey: '2:2', champion: '레드' };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(2)), decided: true };
    c.league = { ...c.league, final: { league: 'brave', season: 2, home: 'player', away: 'trainer-1', playerIn: true, played: false } };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(900);
    for (let i = 0; i < 4; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    const match = farmEl.querySelector('.home-match');
    info.matchLabel = match?.querySelector('.home-match-label')?.textContent;
    match.click();
    const playGame = async () => {
      await until(() => document.querySelector('.friendly-screen'), 15000);
      await wait(500);
      const cards = [...document.querySelectorAll('.friendly-card[data-id]')].slice(0, 3);
      for (const card of cards) { card.click(); await wait(60); }
      (await until(() => { const b = document.querySelector('.friendly-start'); return b && !b.disabled ? b : null; }, 4000))?.click();
      const game = await until(() => (window.__pbl.game && !document.querySelector('.friendly-screen') ? window.__pbl.game : null), 20000);
      await wait(500);
      game.over = true;
      game.winnerSide = 0;
      game.overTicks = 9999;
    };
    for (let g = 0; g < 3; g++) {
      await playGame();
      info.steps.push(`game${g + 1}`);
      if (g < 2) await until(() => new RegExp(`${g + 1}차전`).test(document.querySelector('.friendly-series-notice')?.textContent ?? ''), 15000);
    }
    const panel = await until(() => document.querySelector('.sky-scene.is-result'), 15000);
    info.steps.push(panel ? 'result' : 'no-result');
    const ok = await until(() => document.querySelector('.sky-scene.is-result [data-action="result-confirm"], .sky-scene.is-result .sky-result-confirm, .sky-scene.is-result button'), 4000);
    info.resultButtons = [...document.querySelectorAll('.sky-scene.is-result button')].map((b) => `${b.className}|${b.textContent}`);
    ok?.click();
    // 트로피 안내
    const trophy = await until(() => document.querySelector('.sky-dialog [data-answer="ok"]'), 6000);
    info.trophyMsg = document.querySelector('.sky-dialog-message')?.textContent;
    trophy?.click();
    // 시상식: 눌러서 끝까지 넘긴다
    const award = await until(() => document.querySelector('.league-award'), 10000);
    info.steps.push(award ? 'award' : 'no-award');
    for (let i = 0; i < 40 && document.querySelector('.league-award'); i++) {
      document.querySelector('.league-award')?.click();
      await wait(400);
    }
    info.steps.push(document.querySelector('.league-award') ? 'award-stuck' : 'award-closed');
    await wait(3000);
    const saved = await store.load(0);
    info.after = {
      rank: saved.player.rank,
      storyActive: saved.story?.active?.id ?? null,
      endingDone: Boolean(saved.story?.done?.['ending-credits']),
      credits: Boolean(document.querySelector('.story-credits, [class*="credits"]')),
      veil: [...document.querySelectorAll('div')].filter((d) => d.style.zIndex === '1650' || d.classList.contains('story-veil')).length,
      promotion: Boolean(document.querySelector('.promotion-popup-overlay')),
    };
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { info, errors: errors.slice(0, 15) };
})();
