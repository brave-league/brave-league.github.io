// 자료/계획/계획쓰.txt (2026-10-27)
// 규칙(모든 경우): 사파리 도구·친밀도 진화 제외(아기 진화 예외) · 브레이브부터 전설류 3% · 설치기 우선 작전 · 스토리 '시즌' 조건 · 로스터 박스 잠금
// window.__case = 'decline'  : 봄 14일 → 출전 '아니오' → 동의 → 여름 1일: 경기표에 내가 없음 · 일정 흑백 · 경기 버튼·메뉴 잠금 없음
// window.__case = 'register' : 봄 14일 → 출전 '예' → 목장 6 + 박스 3 고르기 → 등록(박스 3마리 목장으로) · 정규시즌 박스 잠금
// window.__case = 'legacy'   : 이 기능 전 세이브(여름 1일 · 경기표에 나 · 등록 없음) → 안내 + 로스터 창(지금 스쿼드 미리) → 등록 → 경기 화면은 9마리만
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/plan-27.png 1280 720 검증기록/probe/plan-27.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { case: window.__case ?? 'decline' };
  try {
    await until(() => window.__pbl?.roster);
    const roster = window.__pbl.roster;
    const byKey = new Map(roster.map((e) => [e.key, e]));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const safari = await import('/src/app/safari.ts');
    const { TACTIC_AXES, normalizeTactics } = await import('/src/game/tactics.ts');
    const entry = await import('/src/app/leagueEntry.ts');
    const { moveMon, normalizeBoxes } = await import('/src/app/boxStorage.ts');
    const sp = await import('/src/app/sponsor.ts');
    const { seasonEvents } = await import('/src/app/schedule.ts');

    // ---- 규칙 ----
    const maps = await safari.loadSafariMaps();
    const all = { id: 'probe-all', name: 'all', tier: 1, price: 0, types: ['all'] }; // 모든 타입 맵 (규칙 확인용)
    const pool = safari.safariPool(roster, all, 60).map((e) => e.no);
    checks.safariBans = !pool.includes('0169') && !pool.includes('0196') && !pool.includes('0036'); // 크로뱃·에브이·픽시
    const pool20 = safari.safariPool(roster, all, 20).map((e) => e.no);
    const pool15 = safari.safariPool(roster, all, 15).map((e) => e.no);
    checks.safariBabyOk = pool20.includes('0025') && pool20.includes('0035') && pool15.includes('0183'); // 피카츄·삐삐 (Lv.20) · 마릴 (Lv.15, 18에 진화)
    checks.specialRanks = !safari.safariSpecialUnlocked('하이퍼') && safari.safariSpecialUnlocked('브레이브') && safari.safariSpecialUnlocked('챔피언');
    const special = safari.safariSpecialPool(roster, all).map((e) => e.no);
    info.specialCount = special.length;
    checks.specialPool = special.includes('0150') && special.includes('0793') && special.includes('0984');
    const rolled = safari.rollSafariMons(roster, all, '브레이브', 5, 0, 1);
    checks.specialRoll = rolled.length === 5 && rolled.every((r) => special.includes(r.entry.no));
    const noneRolled = safari.rollSafariMons(roster, all, '하이퍼', 5, 0, 1);
    checks.noSpecialBelowBrave = noneRolled.every((r) => !special.includes(r.entry.no));
    // 목장 수용량만큼만: 주니어(6) → 6 + 0, 슈퍼(9) → 6 + 3
    checks.rosterNeedCapacity = JSON.stringify(entry.rosterNeed(11, 6)) === JSON.stringify({ roster: 6, bench: 0 }) && JSON.stringify(entry.rosterNeed(11, 9)) === JSON.stringify({ roster: 6, bench: 3 });
    checks.setupTactic = TACTIC_AXES.moves.options.some((o) => o.id === 'setup' && o.label === '설치기 우선') && normalizeTactics({ moves: 'setup' }).moves === 'setup';

    // 스토리 '시즌' 조건
    const story = await import('/src/app/story/storyData.ts');
    const def = { id: 'phase-test', title: 't', enabled: true, priority: 0, repeat: 'once', trigger: { timing: 'home', phases: ['정규시즌'] }, steps: [] };
    const springC = createStarterCareer('x', byKey.get('0004'));
    springC.player = { ...springC.player, season: 1, day: 3 };
    const summerC = { ...springC, player: { ...springC.player, season: 2 } };
    checks.storyPhase = !story.storyEligible(def, springC, 'home') && story.storyEligible(def, summerC, 'home');

    // ---- 세이브 ----
    const make = (season, day, rank = '주니어') => {
      const c = createStarterCareer('하나', byKey.get('0006'));
      const keys = ['0009', '0003', '0025', '0094', '0130', '0143', '0131', '0149', '0248', '0445'];
      const mons = keys.map((k) => { const m = createWildOwned(byKey.get(k), 18); m.fatigue = 0; return m; });
      c.owned = [...c.owned, ...mons];
      // 목장 6 · 박스 5 (주니어 목장 수용량 안에서 박스 3마리를 꺼낼 수 있게)
      c.party = c.owned.slice(0, 6).map((m) => m.id);
      c.boxes = [c.owned.slice(6).map((m) => m.id)];
      c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
      c.player = { ...c.player, season, day, period: '낮', rank, money: 5000 };
      c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
      c.news = { items: [], lastWeekKey: `${season}:2`, lastSeenKey: `${season}:2`, champion: '레드' };
      return c;
    };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    let c;
    if (info.case === 'legacy') {
      const { ensureLeagueSeason } = await import('/src/app/leagueFixtures.ts');
      const { loadLeagueSettings } = await import('/src/app/league.ts');
      const { ASSET_BASE } = await import('/src/assets/roster.ts');
      c = make(2, 1);
      c = ensureLeagueSeason(c, await loadLeagueSettings(ASSET_BASE));
      c.league = { ...c.league, simulatedDays: [1] };
      c.player = { ...c.player, day: 2 };
      c = sp.refuseSponsors(sp.ensureSponsorBundle(c).career);
    } else {
      // register: 슈퍼(목장 9)라 로스터 6 + 벤치 3, decline: 주니어
      c = make(1, 14, info.case === 'register' ? '슈퍼' : '주니어');
      c = sp.refuseSponsors(sp.ensureSponsorBundle(c).career);
    }
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    const dialogText = () => document.querySelector('.sky-dialog-message')?.textContent ?? '';
    const answer = async (pattern, which) => {
      const ok = await until(() => pattern.test(dialogText()) && document.querySelector(`.sky-dialog [data-answer="${which}"]`), 15000);
      info.dialogs = [...(info.dialogs ?? []), dialogText()];
      ok?.click();
      await wait(300);
      return Boolean(ok);
    };

    if (info.case === 'decline') {
      checks.askJoin = await answer(/주니어 리그에 출전 등록하시겠습니까/, 'no');
      checks.askAgree = await answer(/다음 정규시즌까지 리그에 참가할 수 없습니다/, 'yes');
      await answer(/출전하지 않습니다/, 'ok');
      let saved = await store.load(0);
      checks.declined = saved.leagueEntry?.season === 2 && saved.leagueEntry.joined === false;
      farm.onMenuSelect('manage', '날짜 넘기기');
      (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000))?.click();
      await until(async () => (await store.load(0)).player.season === 2, 30000);
      await wait(4000);
      for (let i = 0; i < 8; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .news-popup [data-action="close"], [data-action="news-close"]')?.click(); await wait(250); }
      saved = await store.load(0);
      const fixtures = Object.values(saved.league.fixturesByLeague ?? {}).flat();
      checks.noPlayerFixtures = fixtures.length > 0 && !fixtures.some((f) => f.home === 'player' || f.away === 'player');
      const juniorTeams = Object.keys(saved.league.standingsByLeague.junior);
      info.juniorTeams = juniorTeams.length;
      checks.juniorNoPlayer = !juniorTeams.includes('player');
      const match = farmEl.querySelector('.home-match');
      checks.noMatchButton = !match || match.hidden;
      checks.menusFree = !farmEl.querySelector('.home-menu-item[data-menu="training"]').classList.contains('is-blocked');
      const events = seasonEvents(saved);
      checks.scheduleMuted = events.length > 0 && events.every((e) => e.muted);
    } else if (info.case === 'register') {
      checks.askJoin = await answer(/슈퍼 리그에 출전 등록하시겠습니까/, 'yes');
      const screen = await until(() => document.querySelector('.roster-overlay'), 8000);
      checks.rosterOpen = Boolean(screen);
      checks.warnText = /정규시즌 동안 박스에 들어갈 수 없습니다/.test(screen?.textContent ?? '');
      const pick = async (tab, n) => {
        document.querySelector(`.roster-tab[data-tab="${tab}"]`).click();
        await wait(150);
        const cards = [...document.querySelectorAll('.roster-card:not(.is-roster):not(.is-bench)')].slice(0, n);
        for (const card of cards) { card.click(); await wait(80); }
      };
      await pick('ranch', 6);
      await pick('box', 3);
      checks.registerEnabled = !document.querySelector('[data-action="roster-register"]').disabled;
      document.querySelector('[data-action="roster-register"]').click();
      await until(() => !document.querySelector('.roster-overlay'), 8000);
      const saved = await store.load(0);
      info.entry = saved.leagueEntry;
      checks.registered = saved.leagueEntry?.joined === true && saved.leagueEntry.roster.length === 6 && saved.leagueEntry.bench.length === 3 && saved.leagueEntry.season === 2;
      checks.boxToRanch = saved.leagueEntry.bench.every((id) => saved.party.includes(id)) && saved.party.length === 9;
      // 정규시즌(여름)이라 치고 박스로 넣기 → 막힘
      const summer = { ...saved, player: { ...saved.player, season: 2, day: 2 } };
      const boxes = normalizeBoxes(summer);
      const spot = summer.party.indexOf(saved.leagueEntry.roster[0]);
      const empty = boxes[0].indexOf('');
      const moved = moveMon(summer, { area: 'ranch', index: spot }, { area: 'box', box: 0, index: empty });
      info.moveError = moved.error;
      checks.boxLocked = /리그 로스터 포켓몬은 정규시즌 동안 박스에 넣을 수 없습니다/.test(moved.error ?? '');
      const preseason = moveMon(saved, { area: 'ranch', index: spot }, { area: 'box', box: 0, index: empty });
      checks.preseasonFree = !preseason.error;
    } else {
      // legacy
      checks.notice = await answer(/리그 로스터 등록이 추가되었습니다/, 'ok');
      const screen = await until(() => document.querySelector('.roster-overlay'), 8000);
      checks.forced = Boolean(screen) && !screen.querySelector('[data-action="roster-close"]');
      const st = () => [...document.querySelectorAll('.roster-card.is-roster')].length;
      info.preset = st();
      checks.presetSquad = st() === 6;
      checks.noBenchJunior = !document.querySelector('.roster-slots.is-bench');
      document.querySelector('[data-action="roster-register"]').click();
      await until(() => !document.querySelector('.roster-overlay'), 8000);
      const saved = await store.load(0);
      checks.registered = saved.leagueEntry?.joined === true && saved.leagueEntry.season === 2;
      // 2일엔 경기 없음 → 3일로 넘겨 경기 화면의 스쿼드 바꾸기 후보가 9마리인지
      farm.onMenuSelect('manage', '날짜 넘기기');
      (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000))?.click();
      await until(async () => (await store.load(0)).player.day === 3, 30000);
      await wait(4000);
      for (let i = 0; i < 8; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .news-popup [data-action="close"], [data-action="news-close"]')?.click(); await wait(250); }
      farmEl.querySelector('.home-match')?.click();
      const fs = await until(() => document.querySelector('.friendly-screen'), 15000);
      await wait(600);
      [...fs.querySelectorAll('button')].find((b) => b.textContent.trim() === '스쿼드 바꾸기')?.click();
      await wait(400);
      const choices = fs.querySelectorAll('.friendly-squad-card');
      info.squadChoices = choices.length;
      checks.squadSix = choices.length === 6; // 주니어: 로스터 6 · 벤치 0
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
