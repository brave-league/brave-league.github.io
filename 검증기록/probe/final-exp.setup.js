// 리그 결승 경험치·친밀도 (2026-10-27): 여름 14일(일) 결승 5판 3선 — 1차전 승 · 2·3·4차전 패 → 준우승
// → 1차전 출전 3마리만 경험치, 중간 안내 '경험치 +N', 결과 창 '보상 5,000 G · 경험치 N EXP' (준우승 상금)
// → 지면 친밀도가 내려간다 (예전에는 부호가 빠져 올랐다) · 공식전 피로도 +5
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/final-exp.png 1280 720 검증기록/probe/final-exp.setup.js 400
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0006'));
    c.owned[0].level = 15; // 주니어 성장 제한(Lv.20) 아래 — 제한이면 경험치가 버려진다
    for (const key of ['0009', '0003', '0025', '0094', '0130']) {
      const mon = createStarterOwned(byKey.get(key));
      mon.level = 15;
      c.owned.push(mon);
      c.party.push(mon.id);
    }
    const { expForLevel } = await import('/src/game/exp.ts');
    // 레벨에 맞는 경험치 (안 맞으면 불러올 때 정규화로 경험치가 바뀐다)
    c.owned = c.owned.map((mon) => ({ ...mon, exp: expForLevel(byKey.get(mon.speciesKey).no, mon.level), friendship: 100, fatigue: 0 }));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.player = { ...c.player, season: 2, day: 14, period: '낮', money: 1000, rank: '주니어' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '2:2', lastSeenKey: '2:2', champion: '레드' };
    c.league = { ...c.league, final: { league: 'junior', season: 2, home: 'player', away: 'trainer-1', playerIn: true, played: false } };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(900);
    for (let i = 0; i < 4; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    const match = farmEl.querySelector('.home-match');
    checks.finalButton = Boolean(match) && !match.hidden && /결승/.test(match.querySelector('.home-match-label')?.textContent ?? '');
    match.click();
    const played = [];
    const playGame = async (offset, win) => {
      await until(() => document.querySelector('.friendly-screen'), 15000);
      await wait(500);
      const cards = [...document.querySelectorAll('.friendly-card[data-id]')].slice(offset, offset + 3);
      played.push(cards.map((card) => card.dataset.id));
      for (const card of cards) { card.click(); await wait(60); }
      (await until(() => { const b = document.querySelector('.friendly-start'); return b && !b.disabled ? b : null; }, 4000))?.click();
      const game = await until(() => (window.__pbl.game && !document.querySelector('.friendly-screen') ? window.__pbl.game : null), 20000);
      await wait(500);
      game.over = true;
      game.winnerSide = win ? 0 : 1;
      game.overTicks = 9999;
    };
    await playGame(0, true);
    await until(() => document.querySelector('.friendly-screen .friendly-series-notice'), 15000);
    info.notice1 = document.querySelector('.friendly-series-notice')?.textContent;
    checks.notice1 = /^1차전 승리 · 1승 0패 · 경험치 \+[\d,]+$/.test(info.notice1 ?? '');
    await playGame(3, false);
    await until(() => /2차전/.test(document.querySelector('.friendly-series-notice')?.textContent ?? ''), 15000);
    await playGame(3, false);
    await until(() => /3차전/.test(document.querySelector('.friendly-series-notice')?.textContent ?? ''), 15000);
    await playGame(3, false);
    const panel = await until(() => document.querySelector('.sky-scene.is-result'), 15000);
    info.lead = panel?.querySelector('.sky-scene-lead')?.textContent;
    checks.leadRunnerUp = /^보상 5,000 G · 경험치 [\d,]+ EXP$/.test(info.lead ?? '');
    checks.rows3 = panel?.querySelectorAll('.sky-result-row').length === 3;
    const saved = await store.load(0);
    const before = Object.fromEntries(c.owned.map((mon) => [mon.id, mon]));
    const winners = new Set(played[0]);
    const all = new Set(played.flat());
    info.mons = saved.owned.map((mon) => ({ id: mon.id.slice(0, 4), exp: mon.exp - before[mon.id].exp, friendship: mon.friendship, fatigue: mon.fatigue }));
    checks.expOnlyGame1 = saved.owned.every((mon) => (winners.has(mon.id) ? mon.exp > before[mon.id].exp : mon.exp === before[mon.id].exp));
    checks.friendshipDown = saved.owned.filter((mon) => all.has(mon.id)).every((mon) => mon.friendship === 95);
    checks.fatigue5 = saved.owned.filter((mon) => all.has(mon.id)).every((mon) => mon.fatigue === 5);
    checks.runnerUp = saved.league.final?.played === true && saved.league.final.runnerUp === 'player' && saved.player.money === 6000;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
