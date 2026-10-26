// 스토리 배틀: 내 목장 포켓몬을 VS 화면에서 골라 출전 (2026-10-26, select.source = 'party')
// 목장 7마리(1마리 입원) → 스쿼드부터 → 1마리만 출전 → 배틀 → 결과 → 경험치가 세이브에 남는지
// window.__spCase = 'forfeit' 면 3판 2선에서 VS 화면 [기권하기] → 배틀 없이 lose, 스텝 완료
// window.__spCase = 'series' 를 앞에 붙이면 3판 2선 · 최대 6마리 (판 사이 VS 화면에 승패 칸, 시리즈가 끝나야 스텝 완료)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-party-battle.png 1280 720 검증기록/probe/story-party-battle.setup.js 400
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const v = await fn();
      if (v) return v;
      await wait(50);
    }
    return null;
  };
  const FORFEIT = window.__spCase === 'forfeit';
  const SERIES = window.__spCase === 'series' || FORFEIT;
  const checks = {};
  const info = { series: SERIES };
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  try {
    await until(() => window.__pbl);
    // 시험용 스토리 하나만 보이게 (목장에 오면 바로)
    const testStory = {
      id: 'probe-party-battle',
      title: 'probe',
      enabled: true,
      priority: 999,
      repeat: 'once',
      trigger: { timing: 'home' },
      steps: [
        { id: 'p1', kind: 'say', speaker: '카일', text: '내 포켓몬이랑 붙어 보자!' },
        {
          id: 'p2',
          kind: 'battle',
          opponent: '카일',
          opponentCharacter: '카일',
          team: [
            { species: '0010', level: 3, nature: '', ability: '', moves: [], item: null, iv: 0, gender: null, shiny: false },
            { species: '0013', level: 3, nature: '', ability: '', moves: [], item: null, iv: 0, gender: null, shiny: false },
          ],
          player: 'party',
          count: 3,
          exp: true,
          noFatigue: false,
          friendship: true,
          variable: 'result',
          select: { source: 'party', title: '카일과의 배틀', subtitle: SERIES ? '3판 2선' : '단판', pick: SERIES ? 6 : 3, pickMin: 1, rentals: [], rentalCount: 0, rentalLevel: 5 },
          resultScreen: true,
          ...(SERIES ? { games: 3 } : {}),
        },
        { id: 'p3', kind: 'say', speaker: '카일', text: '결과: {var:result}' },
      ],
    };
    const realFetch = window.fetch;
    window.fetch = (input, init) => {
      if (String(input).includes('data/stories.json')) {
        return Promise.resolve(new Response(JSON.stringify({ version: 1, stories: [testStory] }), { headers: { 'Content-Type': 'application/json' } }));
      }
      return realFetch(input, init);
    };
    const data = await import('/src/app/story/storyData.ts');
    data.forgetStoryCache();

    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.owned[0].level = 30;
    c.owned[0].exp = 30000;
    for (const key of ['0001', '0007', '0025', '0133', '0129', '0152']) {
      const mon = createStarterOwned(byKey.get(key));
      c.owned.push(mon);
      c.party.push(mon.id);
    }
    const hosp = c.owned[1];
    hosp.hospitalTurns = 2;
    c.player = { ...c.player, season: 1, day: 3, period: '낮', rank: '마스터' };
    c.flags = { ...c.flags, tutorialDone: true };
    c.story = { active: null, done: { 'tutorial-exam': { at: 0, count: 1 }, 'tutorial-village': { at: 1, count: 1 } } };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);

    // 대사 넘기고 선택 화면
    for (let i = 0; i < 40 && !document.querySelector('.friendly-squad-grid, .friendly-start'); i++) {
      const overlay = document.querySelector('.story-dialog-overlay:not([hidden])');
      if (overlay) { overlay.click(); await wait(60); overlay.click(); }
      await wait(250);
    }
    // 7마리라 스쿼드부터
    checks.squadFirst = Boolean(await until(() => document.querySelector('.friendly-squad-grid'), 10000));
    checks.noExitInSquad = [...document.querySelectorAll('.friendly-ghost')].every((b) => b.hidden);
    // 입원한 포켓몬은 스쿼드에 못 넣는다
    document.querySelector(`.friendly-squad-card[data-id="${hosp.id}"]`)?.click();
    await wait(150);
    checks.hospBlocked = !document.querySelector(`.friendly-squad-card[data-id="${hosp.id}"].is-picked`);
    for (const mon of [c.owned[0], c.owned[2], c.owned[3]]) {
      document.querySelector(`.friendly-squad-card[data-id="${mon.id}"]`)?.click();
      await wait(100);
    }
    [...document.querySelectorAll('.friendly-squad-foot .friendly-start')][0]?.click();
    await until(() => document.querySelector('.friendly-card'), 5000);
    await wait(300);
    info.title = document.querySelector('.friendly-tab, .friendly-title')?.textContent;
    checks.vsHasOpponents = document.querySelectorAll('.friendly-foe').length >= 2;
    checks.seriesShownOnlyForSeries = Boolean(document.querySelector('.friendly-series')) === SERIES;
    // Esc 로 나가지지 않는다
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    await wait(200);
    checks.escNoExit = Boolean(document.querySelector('.friendly-card'));
    if (FORFEIT) {
      checks.forfeitButton = Boolean(document.querySelector('.friendly-forfeit'));
      const expBefore = window.__pbl.career.owned[0].exp;
      document.querySelector('.friendly-forfeit')?.click();
      (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000))?.click();
      const line = await until(() => /결과: lose/.test(document.querySelector('.story-dialog-overlay:not([hidden])')?.textContent ?? '') ? document.querySelector('.story-dialog-overlay:not([hidden])') : null, 15000);
      info.resultLine = line?.textContent;
      checks.forfeitLose = Boolean(line);
      checks.noBattle = !window.__pbl.game || window.__pbl.game.over;
      checks.vsClosed = !document.querySelector('.friendly-forfeit');
      checks.noExpChange = window.__pbl.career.owned[0].exp === expBefore;
      window.fetch = realFetch;
      return done();
    }
    if (SERIES) {
      checks.sixSlots = document.querySelectorAll('.friendly-slot').length === 6;
      checks.seriesCells = document.querySelectorAll('.friendly-series-cell').length === 3;
      const playGame = async (n) => {
        await until(() => document.querySelector('.friendly-card'), 15000);
        await wait(300);
        document.querySelector(`.friendly-card[data-id="${c.owned[0].id}"]`)?.click();
        await wait(150);
        document.querySelector('.friendly-foot .friendly-start, .friendly-content .friendly-start')?.click();
        const game = await until(() => (window.__pbl?.game?.fighters && !window.__pbl.game.over ? window.__pbl.game : null), 30000);
        if (!game) return null;
        let k = 0;
        while (!game.over && k++ < 400000) game.step();
        const confirm = await until(() => document.querySelector('.sky-scene.is-result [data-action="confirm"]'), 20000);
        confirm?.click();
        return game.winnerSide;
      };
      const w1 = await playGame(1);
      info.w1 = w1;
      // 1판 뒤: VS 화면이 다시, 첫 칸 '승', 스텝은 아직 안 끝남
      const back = await until(() => document.querySelector('.friendly-series-cell[data-game="1"]'), 15000);
      info.cell1 = back?.textContent;
      checks.backToVsAfterGame1 = Boolean(back) && back.textContent === (w1 === 0 ? '승' : w1 === 1 ? '패' : '무');
      const active = window.__pbl.career.story?.active;
      checks.stepNotDoneMidSeries = !(active?.doneSteps ?? []).includes('p2');
      const w2 = await playGame(2);
      info.w2 = w2;
      let w3 = null;
      if (w1 !== w2) w3 = await playGame(3);
      info.w3 = w3;
      const line = await until(() => /결과: (win|lose|draw)/.test(document.querySelector('.story-dialog-overlay:not([hidden])')?.textContent ?? '') ? document.querySelector('.story-dialog-overlay:not([hidden])') : null, 15000);
      info.resultLine = line?.textContent;
      checks.seriesFinished = Boolean(line);
      checks.seriesOutcome = w1 === 0 && w2 === 0 ? /win/.test(line?.textContent ?? '') : true;
      checks.storyDone = Boolean(await until(() => window.__pbl.career.story?.done?.['probe-party-battle'] || (window.__pbl.career.story?.active?.doneSteps ?? []).includes('p2'), 5000));
    } else {
    // 1마리만 (스타터)
    document.querySelector(`.friendly-card[data-id="${c.owned[0].id}"]`)?.click();
    await wait(150);
    const start = document.querySelector('.friendly-content .friendly-start, .friendly-foot .friendly-start');
    info.start = start?.textContent;
    checks.oneMonCanStart = Boolean(start) && !start.disabled;
    const expBefore = window.__pbl.career.owned[0].exp;
    start?.click();
    const game = await until(() => (window.__pbl?.game?.fighters && !window.__pbl.game.over ? window.__pbl.game : null), 30000);
    checks.battleStarted = Boolean(game);
    info.playerCount = game?.fighters.filter((f) => f.side === 0).length;
    if (game) {
      let n = 0;
      while (!game.over && n++ < 400000) game.step();
      info.winner = game.winnerSide;
      const confirm = await until(() => document.querySelector('.sky-scene.is-result [data-action="confirm"]'), 20000);
      checks.resultShown = Boolean(confirm);
      confirm?.click();
      const line = await until(() => /결과:/.test(document.querySelector('.story-dialog-overlay:not([hidden])')?.textContent ?? '') ? document.querySelector('.story-dialog-overlay:not([hidden])') : null, 15000);
      info.resultLine = line?.textContent;
      checks.storyContinues = Boolean(line);
      const saved = await store.load(0);
      const starter = saved.owned.find((m) => m.id === c.owned[0].id);
      info.exp = { before: expBefore, after: starter?.exp };
      checks.savedResult = info.winner === 0 ? (starter?.exp ?? 0) > expBefore : true;
      checks.othersUntouched = saved.owned.find((m) => m.id === c.owned[2].id)?.exp === c.owned[2].exp;
    }
    }
    window.fetch = realFetch;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
