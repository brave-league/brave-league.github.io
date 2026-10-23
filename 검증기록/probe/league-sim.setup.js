// 리그 CPU 시뮬레이션 + 순위표 반영 검증 (2026-10-22).
// 여름 2일 밤 세이브로 게스트 시작 → 3일 CPU 경기 시뮬(프로덕션 경로) → 순위표 5탭 확인.
// 실행: $env:PBL_SHOW_LOGIN='1'; & ".\node_modules\electron\dist\electron.exe" scripts/shot-main.cjs "검증기록/probe/league-sim.png" 1280 720 "검증기록/probe/league-sim.setup.js" 1200
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 60000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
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
  const errors = [];
  window.addEventListener('unhandledrejection', (event) => errors.push(String(event.reason)));
  window.addEventListener('error', (event) => errors.push(String(event.message)));

  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const seeded = createStarterCareer('리그검증', byKey.get('0004'));
  seeded.player = { ...seeded.player, season: 2, day: 2, period: '밤', rank: '주니어', money: 500 };
  seeded.league = { season: 0, week: 1, schedule: [] };
  await store.save(seeded);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  await until(() => farm.querySelector('.home-bubbles'));
  await wait(300);

  const tSim = performance.now();
  const career = await window.__pbl.league.simulateDay(4);
  result.simMs = Math.round(performance.now() - tSim);
  if (!career) return done();
  const fixtures = career.league.fixturesByLeague ?? {};
  const standings = career.league.standingsByLeague ?? {};
  checks.seasonCreated = career.league.season === 2;
  checks.fiveLeagues = ['junior', 'super', 'hyper', 'master', 'brave'].every((id) => Array.isArray(fixtures[id]) && fixtures[id].length > 0);
  checks.fixtureCounts =
    fixtures.junior?.length === 28 &&
    fixtures.super?.length === 28 &&
    fixtures.hyper?.length === 42 &&
    fixtures.master?.length === 42 &&
    fixtures.brave?.length === 42;
  checks.rounds = Object.values(fixtures).every((list) => list.every((fixture) => fixture.round >= 1 && fixture.round <= 7));
  checks.matchDays = Object.values(fixtures).every((list) => list.every((fixture) => [2, 4, 6, 9, 11, 13, 16].includes(fixture.day)));
  checks.playerInJunior = fixtures.junior?.some((fixture) => fixture.home === 'player' || fixture.away === 'player');
  checks.playerNotElsewhere = ['super', 'hyper', 'master', 'brave'].every((id) => fixtures[id].every((fixture) => fixture.home !== 'player' && fixture.away !== 'player'));

  const day3 = (id) => (career.league.fixturesByLeague?.[id] ?? []).filter((fixture) => fixture.day === 4);
  const playedDay3 = (id) => day3(id).filter((fixture) => fixture.played);
  checks.day3Fixtures =
    day3('junior').length === 4 &&
    day3('super').length === 4 &&
    day3('hyper').length === 6 &&
    day3('master').length === 6 &&
    day3('brave').length === 6;
  checks.day3CpuPlayed = playedDay3('junior').length === 3 && playedDay3('super').length === 4;
  checks.day3OthersPlayed = playedDay3('hyper').length === 6 && playedDay3('master').length === 6 && playedDay3('brave').length === 6;
  checks.playerSkipped = (career.league.fixturesByLeague?.junior ?? []).filter((fixture) => fixture.home === 'player' || fixture.away === 'player').every((fixture) => !fixture.played);
  checks.simulatedDays = (career.league.simulatedDays ?? []).includes(4);
  checks.week = career.league.week === 2;

  const rowsOf = (id) => Object.values(career.league.standingsByLeague?.[id] ?? {});
  checks.playerZero = standings.junior?.player?.played === 0;
  checks.juniorTeamGames = rowsOf('junior').filter((row) => row.played > 0).every((row) => row.played === 1);
  checks.superTeamGames = rowsOf('super').every((row) => row.played === 1);
  checks.othersTeamGames = ['hyper', 'master', 'brave'].every((id) => rowsOf(id).every((row) => row.played === 1));
  checks.pointsConsistent = ['junior', 'super', 'hyper', 'master', 'brave'].every((id) => {
    const rows = rowsOf(id);
    const wins = rows.reduce((sum, row) => sum + row.wins, 0);
    const draws = rows.reduce((sum, row) => sum + row.draws, 0);
    const losses = rows.reduce((sum, row) => sum + row.losses, 0);
    const points = rows.reduce((sum, row) => sum + row.points, 0);
    const dayPlayed = id === 'junior' ? 3 : day3(id).length;
    return wins === dayPlayed && losses === dayPlayed && points === wins * 3 + draws;
  });
  checks.hasForm = rowsOf('hyper').some((row) => Array.isArray(row.form) && row.form.length === 1);
  checks.hasPreviousRank = rowsOf('hyper').every((row) => typeof row.previousRank === 'number');
  checks.fixtureWinners = day3('super').every((fixture) => fixture.winner === null || typeof fixture.winner === 'string');

  const before = JSON.stringify(career.league);
  const again = await window.__pbl.league.simulateDay(4);
  checks.idempotent = JSON.stringify(again.league) === before;

  // 다음 경기일(5일)은 스프라이트 캐시가 데워진 상태 — 체감 성능 측정.
  // 실제 게임에서는 5일로 넘어간 뒤 시뮬하므로 HUD도 5일에 맞춰 둔다(캡처 일관성).
  const liveCareer = window.__pbl.career;
  liveCareer.player = { ...liveCareer.player, day: 6, period: '낮' };
  const tWarm = performance.now();
  const warm = await window.__pbl.league.simulateDay(6);
  result.warmSimMs = Math.round(performance.now() - tWarm);
  checks.warmRound = warm.league.week === 3;
  checks.warmPlayed = (warm.league.fixturesByLeague?.hyper ?? []).filter((fixture) => fixture.day === 6 && fixture.played).length === 6;

  result.sample = {
    juniorPlayed: day3('junior').map((fixture) => `${fixture.home}>${fixture.away}:${fixture.played}`),
    juniorRows: Object.entries(career.league.standingsByLeague?.junior ?? {}).map(([id, row]) => `${id} ${row.played}-${row.wins}-${row.draws}-${row.losses} ${row.points}p`),
    errors,
  };

  const findButton = (label) =>
    [...document.querySelectorAll('.home-menu button')].find((button) => button.textContent.trim() === label);
  findButton('운영')?.click();
  await wait(150);
  findButton('순위표')?.click();
  const screen = await until(() => document.querySelector('.standings-screen'));
  checks.screenOpened = Boolean(screen);
  if (!screen) return done();
  await wait(400);

  checks.tabs = screen.querySelectorAll('.standings-tab').length === 5;
  checks.juniorRows = screen.querySelectorAll('.standings-row').length === 8;
  checks.roundLabel = screen.querySelector('.standings-round span')?.textContent?.includes('3라운드');
  const me = screen.querySelector('.standings-row.is-me');
  checks.meZero = me?.querySelector('.standings-wdl')?.textContent === '0-0-0' && me?.querySelector('.standings-pts')?.textContent === '0';
  checks.meNoChange = me?.querySelector('.standings-chg')?.textContent === '–';
  checks.meNoForm = me?.querySelectorAll('.standings-form i').length === 0;
  checks.note = screen.querySelector('.standings-note')?.textContent?.includes('직접 치면');
  checks.cpuRowsScored = [...screen.querySelectorAll('.standings-row:not(.is-me) .standings-pts')].some((node) => Number(node.textContent) > 0);
  checks.cpuForms = [...screen.querySelectorAll('.standings-row:not(.is-me) .standings-form i')].length > 0;
  checks.changeCells = screen.querySelectorAll('.standings-row .standings-chg').length === 8;

  const hyperTab = [...screen.querySelectorAll('.standings-tab')].find((tab) => tab.textContent?.includes('하이퍼'));
  hyperTab?.click();
  await wait(300);
  checks.hyperRows = screen.querySelectorAll('.standings-row').length === 12;
  checks.hyperNoNote = !screen.querySelector('.standings-note');
  checks.hyperScored = [...screen.querySelectorAll('.standings-row .standings-pts')].some((node) => Number(node.textContent) > 0);
  checks.hyperNoEmpty = !screen.querySelector('.standings-empty');

  const juniorTab = [...screen.querySelectorAll('.standings-tab')].find((tab) => tab.textContent?.includes('주니어'));
  juniorTab?.click();
  await wait(300);
  checks.backJunior = screen.querySelectorAll('.standings-row').length === 8;
  checks.backJuniorMe = Boolean(screen.querySelector('.standings-row.is-me'));
  checks.backJuniorNote = Boolean(screen.querySelector('.standings-note'));

  return done();
})();
