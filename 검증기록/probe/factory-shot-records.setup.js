// 배틀팩토리 화면 캡처용 공통 setup. records 를 바꿔 복사한다.
(async () => {
  const mode = 'records';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const domain = await import('/src/app/factory.ts');
    if (mode === 'ranking') {
      const { createFakeFactoryApi } = await import('/src/app/factoryApi.ts');
      window.__pblFactoryFake = createFakeFactoryApi(
        [
          { name: '하나', best: 17, bestAt: '2026-10-30T01:00:00.000Z', team: ['0006', '0130', '0003'] },
          { name: '지우', best: 17, bestAt: '2026-10-30T02:00:00.000Z', team: ['0025', '0094', '0149'] },
          { name: '민준', best: 12, bestAt: '2026-10-30T03:00:00.000Z', team: ['0065', '0068', '0143'] },
        ],
        '나',
      );
    }
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
    const career = createStarterCareer('하나', byKey.get('0004'));
    career.flags = { ...career.flags, tutorialDone: true, exploredOnce: true };
    career.story = {
      active: null,
      done: Object.fromEntries(
        ['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }]),
      ),
    };
    career.player = { ...career.player, season: 1, day: 3, period: '낮', money: 50000 };
    career.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const rentals = domain.rollFactoryRentals(window.__pbl.roster);
    const team = rentals.slice(0, 3);
    const opponent = domain.rollFactoryOpponent(window.__pbl.roster, team);
    const startedAt = '2026-10-31T01:00:00.000Z';
    const baseRun = {
      id: domain.factoryId('shot-run'),
      startedAt,
      streak: 7,
      team,
      opponent,
    };
    career.factory =
      mode === 'draft'
        ? { best: 0, bestAt: null, history: [], run: { ...baseRun, phase: 'draft', draft: rentals, team: [] } }
        : mode === 'swap'
          ? { best: 6, bestAt: '2026-10-30T01:00:00.000Z', history: [], run: { ...baseRun, phase: 'swap' } }
          : mode === 'records'
            ? {
                best: 12,
                bestAt: '2026-10-30T01:00:00.000Z',
                history: [
                  { startedAt, endedAt: '2026-10-31T02:00:00.000Z', streak: 12, reason: 'loss' },
                  { startedAt, endedAt: '2026-10-30T02:00:00.000Z', streak: 8, reason: 'retire' },
                  { startedAt, endedAt: '2026-10-29T02:00:00.000Z', streak: 3, reason: 'timeout' },
                ],
                run: null,
              }
            : { best: 6, bestAt: '2026-10-30T01:00:00.000Z', history: [], run: { ...baseRun, phase: 'vs' } };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(career);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 6; i++) {
      document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
      await wait(150);
    }
    farmEl.querySelector('[data-home-hud-factory]')?.click();
    const screen = await until(() => document.querySelector('.factory-screen'), 8000);
    await wait(500);
    if (mode === 'draft' || mode === 'vs') {
      [...screen.querySelectorAll('button')].find((button) => button.textContent === '이어서 도전')?.click();
      await wait(600);
    } else if (mode === 'swap') {
      [...screen.querySelectorAll('button')].find((button) => button.textContent === '교체하기')?.click();
      await wait(600);
    } else if (mode === 'records') {
      [...screen.querySelectorAll('.factory-tab')].find((tab) => tab.textContent === '기록')?.click();
      await wait(500);
    } else if (mode === 'ranking') {
      [...screen.querySelectorAll('.factory-tab')].find((tab) => tab.textContent === '랭킹')?.click();
      await until(() => document.querySelector('.factory-rank-row'), 8000);
    } else if (mode === 'result') {
      [...screen.querySelectorAll('button')].find((button) => button.textContent === '연승 포기')?.click();
      await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 3000);
      document.querySelector('.sky-dialog [data-answer="yes"]')?.click();
      await wait(600);
    }
    checks.mode = mode;
    checks.screen = Boolean(document.querySelector('.factory-screen'));
    info.title = document.querySelector('.factory-page-title')?.textContent ?? document.querySelector('.factory-brand h1')?.textContent ?? '';
    info.bodyClass = document.querySelector('.factory-body')?.className ?? '';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return {
    checks,
    info,
    failed: Object.entries(checks)
      .filter(([, value]) => !value)
      .map(([key]) => key),
  };
})();

