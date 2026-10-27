// 리그 승강 · 인원 · 6라운드 · 부전승 (2026-10-27)
// 1) 새 세이브(주니어): 리그 인원 8·8·12·12·12(플레이어 포함), 6라운드(1·3·5·8·10·12일), 내 경기가 라운드마다 있다
// 2) 슈퍼 등급인데 승강 기록이 없는 세이브: 슈퍼 CPU 7 + 나, 주니어 CPU 8 — 쉬는 라운드 없음
// 3) 승강: 여름 결과로 겨울 구성 — 경계마다 상위 2 승급 · 하위 2 강등(플레이어는 등급으로), 인원 유지
// 4) 예전 9명 슈퍼 · 7라운드 경기표(6라운드에 내가 쉼) · 겨울 12일 → 부전승(승점 3), 일정 '부전승', 13일 7차전 버튼
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/league-membership.png 1280 720 검증기록/probe/league-membership.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 400 && !window.__pbl?.roster; i++) await wait(50);
  const checks = {};
  const info = {};
  try {
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { ASSET_BASE } = await import('/src/assets/roster.ts');
    const { loadLeagueSettings, LEAGUE_IDS } = await import('/src/app/league.ts');
    const lf = await import('/src/app/leagueFixtures.ts');
    const lm = await import('/src/app/leagueMatch.ts');
    const { seasonEvents } = await import('/src/app/schedule.ts');
    const { buildStandings } = await import('/src/app/standings.ts');
    const { standingsFromFixtures } = await import('/src/app/leagueStandings.ts');
    const settings = await loadLeagueSettings(ASSET_BASE);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const make = (season, rank) => {
      const c = createStarterCareer('하나', byKey.get('0004'));
      c.player = { ...c.player, season, day: 1, period: '낮', rank };
      return c;
    };
    const sizes = (c) => LEAGUE_IDS.map((id) => Object.keys(c.league.standingsByLeague[id]).length).join(',');
    const mineEveryRound = (c, league) => [1, 2, 3, 4, 5, 6].every((r) => c.league.fixturesByLeague[league].some((f) => f.round === r && (f.home === 'player' || f.away === 'player')));

    // 1) 새 세이브
    const fresh = lf.ensureLeagueSeason(make(2, '주니어'), settings);
    info.fresh = sizes(fresh);
    checks.freshSizes = info.fresh === '8,8,12,12,12';
    checks.sixRounds = Object.values(fresh.league.fixturesByLeague).every((list) => list.every((f) => f.round <= 6 && [1, 3, 5, 8, 10, 12].includes(f.day)));
    checks.freshMine = mineEveryRound(fresh, 'junior');
    checks.days = lf.leagueRoundDays(fresh).join() === '1,3,5,8,10,12';
    checks.schedule = seasonEvents(fresh).map((e) => e.day).join() === '1,3,5,8,10,12,14';

    // 2) 슈퍼 등급, 기록 없음
    const sup = lf.ensureLeagueSeason(make(4, '슈퍼'), settings);
    info.super = sizes(sup);
    checks.superSizes = info.super === '8,8,12,12,12' && 'player' in sup.league.standingsByLeague.super;
    checks.superMine = mineEveryRound(sup, 'super');

    // 3) 승강: 여름(주니어) — 각 리그 순위를 정해 두고 겨울(슈퍼로 승급)을 만든다
    const summer = lf.ensureLeagueSeason(make(2, '주니어'), settings);
    const ranked = {};
    const standings = {};
    for (const id of LEAGUE_IDS) {
      const teams = Object.keys(summer.league.standingsByLeague[id]);
      // 플레이어가 주니어 1위, 나머지는 목록 순서대로 순위
      const order = id === 'junior' ? ['player', ...teams.filter((t) => t !== 'player')] : teams;
      ranked[id] = order;
      standings[id] = Object.fromEntries(order.map((t, i) => [t, { played: 6, wins: 6 - Math.min(6, i), losses: Math.min(6, i), draws: 0, points: 3 * (6 - Math.min(6, i)) - i * 0.01 }]));
    }
    const winter = lf.ensureLeagueSeason({ ...summer, player: { ...summer.player, season: 4, rank: '슈퍼' }, league: { ...summer.league, standingsByLeague: standings } }, settings);
    const w = winter.league.standingsByLeague;
    info.winter = sizes(winter);
    checks.winterSizes = info.winter === '8,8,12,12,12';
    checks.playerUp = 'player' in w.super && !('player' in w.junior);
    checks.juniorSecondUp = ranked.junior[1] in w.super; // 주니어 2위 CPU 승급 (1위는 플레이어)
    checks.superTopUp = ranked.super.slice(0, 2).every((t) => t in w.hyper);
    checks.superBottomDown = ranked.super.slice(-2).every((t) => t in w.junior);
    checks.hyperBottomDown = ranked.hyper.slice(-2).every((t) => t in w.super);
    checks.braveTopStays = ranked.brave.slice(0, 2).every((t) => t in w.brave);
    checks.winterMine = mineEveryRound(winter, 'super');
    info.moved = { juniorUp: ranked.junior[1], superDown: ranked.super.slice(-2), hyperDown: ranked.hyper.slice(-2) };

    // 4) 예전 경기표: 슈퍼 9명(CPU 8 + 나) · 7라운드 · 내가 6라운드에 쉼 · 겨울 12일 낮
    const old = make(4, '슈퍼');
    const superTeams = [...settings.trainers.filter((t) => t.startLeague === 'super').map((t) => t.id), 'player'];
    const OLD7 = [1, 3, 5, 8, 10, 12, 13];
    let fixtures = lf.roundRobin(superTeams, 7).flatMap((pairs, i) => pairs.map(([home, away]) => ({ round: i + 1, day: OLD7[i], home, away, played: false })));
    const byeRound = [1, 2, 3, 4, 5, 6, 7].find((r) => !fixtures.some((f) => f.round === r && (f.home === 'player' || f.away === 'player')));
    info.byeRound = byeRound;
    // 쉬는 라운드를 6으로 맞추려고 라운드 번호를 바꾼다
    const swap = (r) => (r === byeRound ? 6 : r === 6 ? byeRound : r);
    fixtures = fixtures.map((f) => ({ ...f, round: swap(f.round), day: OLD7[swap(f.round) - 1] }));
    fixtures = fixtures.map((f) => (f.round <= 5 ? { ...f, played: true, winner: f.home === 'player' || f.away === 'player' ? 'player' : f.home } : f));
    old.league = {
      ...old.league,
      season: 4,
      week: 5,
      fixturesByLeague: { super: fixtures },
      standingsByLeague: { super: standingsFromFixtures(fixtures, superTeams) },
      standings: {},
      simulatedDays: [1, 3, 5, 8, 10],
    };
    old.player = { ...old.player, day: 12, period: '낮' };
    checks.oldNoMatch12 = lm.leagueMatchToday(old) === null;
    const settled = lm.settlePlayerByes(old);
    const row = settled.league.standingsByLeague.super.player;
    info.byeRow = row;
    checks.byeWin = row.played === 6 && row.wins === 6 && row.points === 18 && !('__bye' in settled.league.standingsByLeague.super);
    checks.byeOnce = lm.settlePlayerByes(settled) === settled;
    const labels = seasonEvents(settled).map((e) => `${e.day}:${e.label}`);
    info.labels = labels;
    checks.scheduleBye = labels.includes('12:슈퍼리그 부전승') && labels.includes('13:슈퍼리그 7차전') && labels.includes('14:슈퍼리그 결승');
    const day13 = { ...settled, player: { ...settled.player, day: 13 } };
    checks.round7Day13 = lm.leagueMatchToday(day13)?.round === 7;
    checks.standingsNine = buildStandings(settled, settings, 'super', { name: '하나', image: null }).length === 9;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
