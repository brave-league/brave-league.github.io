// 공식전 경험치 (2026-10-27): 친선전 3판 2선 — 1차전 승(0·2·4번) · 2차전 패(1·3·5번) · 3차전 승(0·1·2번)
// → 이긴 판의 출전 포켓몬만 그 판 상대 경험치를 나눠 받는다(판마다 바로 세이브). 진 판은 0.
// → 중간 안내 '1차전 승리 · 1승 0패 · 경험치 +N', 결과 창에 두 이긴 판을 합친 줄(4마리)·'경험치 N EXP'.
// → 공식전 피로도는 시리즈에 한 번 +5. 배틀 경험치는 ×5.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/official-exp.png 1280 720 검증기록/probe/official-exp.setup.js 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const { expGainForDefeat } = await import('/src/game/exp.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    // ×5 공식: 피카츄(기초 경험치) Lv.10
    const pika = byKey.get('0025');
    const { expProfileOf } = await import('/src/game/exp.ts');
    checks.expTimes5 = expGainForDefeat(pika, 10) === Math.floor((expProfileOf(pika).baseExp * 10) / 7) * 5;

    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    const career = createStarterCareer('게스트', byKey.get('0004'));
    const team = [['0006', 15], ['0009', 15], ['0003', 15], ['0025', 15], ['0094', 15], ['0149', 15]].map(([key, level]) => {
      const mon = createWildOwned(byKey.get(key), level);
      mon.item = 'leftovers';
      mon.fatigue = 0;
      return mon;
    });
    career.owned = team;
    career.party = team.map((mon) => mon.id);
    career.flags = { ...career.flags, tutorialDone: true, exploredOnce: true, 'friendlySquad:1': team.map((mon) => mon.id).join(',') };
    career.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    career.player = { ...career.player, season: 1, day: 6, period: '낮', rank: '주니어', money: 500 };
    career.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    await store.save(career);
    const expOf = (saved) => Object.fromEntries(saved.owned.map((mon) => [mon.id, mon.exp]));
    const start = expOf(career);

    document.querySelector('[data-action="guest"]').click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(800);
    for (let i = 0; i < 4; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    const play = async (indexes, win) => {
      const screen = await until(() => document.querySelector('.friendly-screen'));
      await until(() => screen.querySelectorAll('.friendly-card').length === 6);
      for (const index of indexes) { screen.querySelectorAll('.friendly-card')[index]?.click(); await wait(60); }
      screen.querySelector('.friendly-start')?.click();
      const game = await until(() => window.__pbl.game, 20000);
      game.over = true;
      game.winnerSide = win ? 0 : 1;
      game.overTicks = 9999;
    };
    (await until(() => document.querySelector('.home-match:not([hidden])')))?.click();
    await play([0, 2, 4], true);
    const notice1 = await until(() => document.querySelector('.friendly-series-notice'), 10000);
    info.notice1 = notice1?.textContent;
    checks.notice1 = /^1차전 승리 · 1승 0패 · 경험치 \+[\d,]+$/.test(info.notice1 ?? '');
    let saved = await store.load(0);
    const after1 = expOf(saved);
    const ids = team.map((mon) => mon.id);
    checks.game1Winners = [0, 2, 4].every((i) => after1[ids[i]] > start[ids[i]]) && [1, 3, 5].every((i) => after1[ids[i]] === start[ids[i]]);
    checks.noFatigueMidSeries = saved.owned.every((mon) => (mon.fatigue ?? 0) === 0);

    await play([1, 3, 5], false);
    const notice2 = await until(() => /2차전/.test(document.querySelector('.friendly-series-notice')?.textContent ?? '') && document.querySelector('.friendly-series-notice'), 10000);
    info.notice2 = notice2?.textContent;
    checks.notice2NoExp = info.notice2 === '2차전 패배 · 1승 1패';
    saved = await store.load(0);
    const after2 = expOf(saved);
    checks.lossNoExp = ids.every((id) => after2[id] === after1[id]);

    await play([0, 1, 2], true);
    const panel = await until(() => document.querySelector('.sky-scene.is-result'), 10000);
    checks.resultOpened = Boolean(panel);
    const lead = panel?.querySelector('.sky-scene-lead')?.textContent ?? '';
    info.lead = lead;
    checks.leadExp = /^승리 보상 1,000 G · 경험치 [\d,]+ EXP$/.test(lead);
    const rows = [...(panel?.querySelectorAll('.sky-result-row') ?? [])];
    info.rows = rows.map((row) => `${row.querySelector('.sky-result-name')?.textContent} ${row.querySelector('.sky-result-gain')?.textContent}`);
    checks.mergedRows = rows.length === 4;
    saved = await store.load(0);
    const after3 = expOf(saved);
    checks.game3Winners = [0, 1, 2].every((i) => after3[ids[i]] > after2[ids[i]]) && [3, 4, 5].every((i) => after3[ids[i]] === after2[ids[i]]);
    // 시리즈 피로도 +5 (출전한 6마리 모두, 한 번)
    info.fatigue = saved.owned.map((mon) => mon.fatigue ?? 0);
    checks.fatigue5 = saved.owned.every((mon) => mon.fatigue === 5);
    // 결과 창 줄의 오른 경험치 = 세이브에 오른 경험치
    const gainByName = Object.fromEntries(rows.map((row) => [row.querySelector('.sky-result-name')?.textContent, Number((row.querySelector('.sky-result-gain')?.textContent ?? '').replace(/[^\d]/g, ''))]));
    const mon0 = saved.owned.find((mon) => mon.id === ids[0]);
    const name0 = mon0.nickname || byKey.get(mon0.speciesKey).ko;
    info.gain0 = { shown: gainByName[name0], saved: after3[ids[0]] - start[ids[0]] };
    checks.rowGainMatches = gainByName[name0] === after3[ids[0]] - start[ids[0]];
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
