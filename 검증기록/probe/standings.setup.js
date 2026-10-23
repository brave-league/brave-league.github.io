// 운영 > 순위표 (A안 클래식 표) 검증 (2026-10-22).
// 주니어 순위 기록을 심어 승점·순위 변동·최근 5경기·내 팀 강조를 확인하고, 하이퍼 탭 전환/빈 리그도 확인한다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/standings.png 1280 720 검증기록/probe/standings.setup.js 1000
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };

  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, season: 1, day: 5, period: '낮', rank: '주니어', money: 500 };
  career.league = {
    season: 2,
    week: 5,
    schedule: [],
    standings: {
      'trainer-1': { played: 7, wins: 3, losses: 3, draws: 1, points: 10, previousRank: 7, form: ['L', 'W', 'L', 'W', 'D'] },
      'trainer-2': { played: 7, wins: 3, losses: 4, draws: 0, points: 9, previousRank: 5, form: ['L', 'L', 'W', 'W', 'L'] },
      'trainer-3': { played: 7, wins: 4, losses: 2, draws: 1, points: 13, previousRank: 3, form: ['L', 'W', 'D', 'W', 'W'] },
      'trainer-4': { played: 7, wins: 2, losses: 4, draws: 1, points: 7, previousRank: 6, form: ['L', 'D', 'L', 'W', 'L'] },
      'trainer-5': { played: 7, wins: 5, losses: 2, draws: 0, points: 15, previousRank: 4, form: ['W', 'L', 'W', 'W', 'W'] },
      'trainer-6': { played: 7, wins: 6, losses: 1, draws: 0, points: 18, previousRank: 2, form: ['W', 'W', 'W', 'L', 'W'] },
      'trainer-7': { played: 7, wins: 1, losses: 6, draws: 0, points: 3, previousRank: 8, form: ['L', 'L', 'L', 'D', 'L'] },
      player: { played: 7, wins: 5, losses: 1, draws: 1, points: 16, previousRank: 1, form: ['W', 'D', 'W', 'L', 'W'] },
    },
    currentOpponent: 'trainer-6',
  };
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  await until(() => farm.querySelector('.home-bubbles'));
  await wait(300);
  const findButton = (label) =>
    [...document.querySelectorAll('.home-menu button')].find((button) => button.textContent.trim() === label);
  findButton('운영')?.click();
  await wait(120);
  const standings = findButton('순위표');
  checks.hasStandingsMenu = Boolean(standings);
  standings?.click();
  const screen = await until(() => document.querySelector('.standings-screen'));
  checks.screenOpened = Boolean(screen);
  if (!screen) return done();
  await wait(500);

  checks.tabs = screen.querySelectorAll('.standings-tab').length === 5;
  checks.activeJunior = screen.querySelector('.standings-tab.is-active')?.textContent?.includes('주니어');
  checks.rows = screen.querySelectorAll('.standings-row').length === 8;
  const me = screen.querySelector('.standings-row.is-me');
  checks.meRow = Boolean(me);
  checks.meRank = me?.querySelector('.standings-rank')?.textContent === '2';
  checks.mePoints = me?.querySelector('.standings-pts')?.textContent === '16';
  checks.meChange = me?.querySelector('.standings-chg')?.textContent === '▼1';
  checks.meForm = me?.querySelectorAll('.standings-form i').length === 5;
  checks.strip = screen.querySelector('.standings-me')?.textContent?.includes('승점 16');
  checks.round = screen.querySelector('.standings-round span')?.textContent?.includes('5라운드');
  checks.cols = screen.querySelectorAll('.standings-thead span').length === 6;

  const hyperTab = [...screen.querySelectorAll('.standings-tab')].find((tab) => tab.textContent?.includes('하이퍼'));
  checks.hasHyper = Boolean(hyperTab);
  hyperTab?.click();
  await wait(250);
  checks.hyperRows = screen.querySelectorAll('.standings-row').length === 12;
  checks.hyperEmpty = Boolean(screen.querySelector('.standings-me-empty'));
  checks.emptyNoteRemoved = !screen.querySelector('.standings-empty') && !screen.querySelector('.standings-note');
  const juniorTab = [...screen.querySelectorAll('.standings-tab')].find((tab) => tab.textContent?.includes('주니어'));
  juniorTab?.click();
  await wait(250);
  checks.backJunior = screen.querySelectorAll('.standings-row').length === 8;
  result.state = { rows: screen.querySelectorAll('.standings-row').length, tabs: screen.querySelectorAll('.standings-tab').length };
  return done();
})();
