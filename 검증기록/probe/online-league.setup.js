// 온라인 리그 (2026-10-30, src/app/onlineLeague.ts · src/ui/onlineLeagueScreen.ts · main.ts openOnlineLeague)
// 실서버 대신 가짜 서버(window.__pblOnlineFake = createFakeOnlineLeague())로 돈다 — 실서버에는 쓰지 않는다.
// window.__olCase: 'locked' (마스터 → 흑백 + 안내) · 'guest' (브레이브 게스트 → 로그인 안내) · 'full' (브레이브 + 가짜 서버로 전체 흐름)
// 실행: 파일 맨 앞에 window.__olCase = '...'; 를 붙인 사본으로
//   PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs <png> 1280 720 <사본> 600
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
  const CASE = window.__olCase ?? 'full';
  const checks = {};
  const info = { case: CASE };
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  const q = (sel) => document.querySelector(sel);
  const qa = (sel) => [...document.querySelectorAll(sel)];
  const alertText = () => q('.sky-dialog')?.textContent ?? '';
  const closeAlert = async () => {
    q('.sky-dialog [data-answer="ok"]')?.click();
    q('.sky-dialog [data-answer="yes"]')?.click();
    await wait(200);
  };
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const ol = await import('/src/app/onlineLeague.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'), new Date(), 'female');
    // 7마리 (뮤츠는 전설)
    for (const key of ['0007', '0001', '0025', '0133', '0150', '0143', '0035']) {
      const mon = createStarterOwned(byKey.get(key));
      mon.level = 50;
      c.owned.push(mon);
      if (c.party.length < 6) c.party.push(mon.id);
    }
    c.flags = { ...c.flags, tutorialStarted: true, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    c.story = { active: null, done: Object.fromEntries(stories.filter((s) => !s.id.startsWith('ending-')).map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '3:1', lastSeenKey: '3:1', champion: '레드' };
    c.player = { ...c.player, rank: CASE === 'locked' ? '마스터' : '브레이브', season: 3, day: 2, period: '낮', money: 1000 };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(3)), decided: true };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);

    const fake = ol.createFakeOnlineLeague();
    fake.signedIn = CASE !== 'guest';
    // 다른 유저 하나 (라이벌)
    const rivalTeam = ol.rosterSnapshot(['0006', '0009', '0003', '0026', '0094', '0130'].map((k) => createStarterOwned(byKey.get(k))));
    fake.addPlayer({ userId: 'rival', name: '라이벌', avatarKey: '0006', avatarEmotion: 'Angry', team: rivalTeam }, 1100);
    // 예전 시즌에만 등록한 유저 = 플레이어 CPU (이름·프로필은 매칭 때 무작위)
    const ghostTeam = ol.rosterSnapshot(['0059', '0065', '0068', '0076', '0089', '0103'].map((k) => createStarterOwned(byKey.get(k))));
    fake.addPlayer({ userId: 'ghost1', name: '옛날유저', avatarKey: '0094', avatarEmotion: 'Normal', team: ghostTeam, teamSeason: '2026-W40' }, 1050);
    window.__pblOnlineFake = fake;

    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 6; i++) { q('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    const icon = await until(() => q('.home-hud-online'), 5000);
    checks.iconShown = Boolean(icon) && /온라인 리그/.test(icon.textContent);
    const iconBox = icon?.getBoundingClientRect();
    const dexBox = q('.home-hud-dex')?.getBoundingClientRect();
    checks.iconBelowDex = Boolean(iconBox && dexBox) && iconBox.top >= dexBox.bottom - 2 && Math.abs(iconBox.left - dexBox.left) < 4;

    if (CASE === 'locked') {
      checks.iconGray = icon.classList.contains('is-locked') && getComputedStyle(icon.querySelector('img')).filter.includes('grayscale');
      icon.click();
      await until(() => q('.sky-dialog'), 5000);
      info.alert = alertText();
      checks.lockedMessage = /브레이브 트레이너부터 참가할 수 있습니다!/.test(info.alert);
      await closeAlert();
      checks.noScreen = !q('.ol-screen');
      return done();
    }
    checks.iconColor = !icon.classList.contains('is-locked');
    if (CASE === 'guest') {
      icon.click();
      await until(() => q('.sky-dialog'), 5000);
      info.alert = alertText();
      checks.guestMessage = /구글 계정으로 로그인해야/.test(info.alert);
      await closeAlert();
      checks.noScreen = !q('.ol-screen');
      return done();
    }

    // ---- full ----
    const before = JSON.parse(JSON.stringify(window.__pbl.career.player));
    const fatigueBefore = window.__pbl.career.owned.map((m) => m.fatigue);
    icon.click();
    await until(() => q('.ol-me-rating'), 10000);
    checks.opened = /1000점/.test(q('.ol-me-rating')?.textContent ?? '');
    checks.needRoster = /로스터/.test(q('.ol-challenge')?.textContent ?? '');
    // 규정 검사 (모듈): 전설 금지·같은 포켓몬·같은 도구·금지 도구
    const rules = await import('/src/app/onlineLeagueRules.ts');
    const special = await rules.loadSpecialSpecies('/assets/');
    const lookup = { dexNo: (s) => Number(byKey.get(s)?.no), speciesKo: (s) => byKey.get(s)?.ko ?? s, itemKo: (id) => id, special };
    const v = rules.rosterViolations(
      [{ species: '0150', item: 'leftovers' }, { species: '0025', item: 'leftovers' }, { species: '0025', item: 'choicescarf' }, { species: '0984', item: null }],
      { ...rules.emptyRules(), banLegendary: true, banParadox: true, speciesClause: true, itemClause: true, bannedItems: ['choicescarf'] },
      lookup,
    );
    info.violations = v;
    checks.rulesUnit = v.some((t) => /뮤츠: 전설 금지/.test(t)) && v.some((t) => /패러독스 금지/.test(t)) && v.some((t) => /같은 포켓몬 피카츄 2마리/.test(t)) && v.some((t) => /같은 도구 leftovers 2개/.test(t)) && v.some((t) => /금지 도구 choicescarf/.test(t));
    checks.seasonId = rules.seasonIdAt(new Date('2026-11-02T00:00:00+09:00')) === '2026-W45' && rules.seasonIdAt(new Date('2026-11-01T23:59:00+09:00')) === '2026-W44';

    // 로스터 등록
    q('[data-tab="roster"]').click();
    await until(() => q('[data-action="ol-roster-edit"]'), 5000);
    q('[data-action="ol-roster-edit"]').click();
    await until(() => qa('.ol-owned').length >= 7, 5000);
    // 시즌 규정(전설 금지 등, 개발자 설정)에 걸리지 않게 뮤츠는 빼고 고른다
    const allowed = () => qa('.ol-owned').filter((b) => !/뮤츠/.test(b.textContent));
    for (const b of allowed().slice(0, 6)) { b.click(); await wait(40); }
    checks.seventhDisabled = qa('.ol-owned:not(.is-picked)').every((b) => b.disabled);
    q('[data-action="ol-roster-save"]').click();
    await until(() => /로스터를 등록했습니다/.test(q('.ol-notice')?.textContent ?? ''), 8000);
    const st1 = window.__pbl.online.state.status;
    checks.rosterSaved = st1.registered && st1.team.length === 6 && st1.team.every((m) => m.level === 50);
    // 처음 들어온 사람은 프로필이 무작위로 정해져 로스터와 함께 저장된다 (기본 피카츄·Normal 이 아님)
    info.firstProfile = `${st1.avatarKey}/${st1.avatarEmotion}`;
    checks.randomProfile = /^\d{4}/.test(st1.avatarKey) && info.firstProfile !== '0025/Normal';
    const flag = JSON.parse(window.__pbl.career.flags.onlineRoster ?? '{}');
    checks.flagSaved = flag.ids?.length === 6;
    // 안전장치: 놓아주기·합체 막힘
    const { releaseBlock } = await import('/src/app/release.ts');
    const { fusionPartnerBlock } = await import('/src/app/fusion.ts');
    const rosterMon = window.__pbl.career.owned.find((m) => m.id === flag.ids[1]);
    info.release = releaseBlock(window.__pbl.career, rosterMon.id);
    checks.releaseBlocked = /온라인 리그 로스터/.test(info.release ?? '');
    checks.fusionBlocked = /온라인 리그 로스터/.test(fusionPartnerBlock(window.__pbl.career, rosterMon) ?? '');
    // 첫 등록 뒤 한 번 바꾸기 → 그 뒤로는 오늘 잠김
    q('[data-action="ol-roster-edit"]').click();
    await until(() => qa('.ol-owned').length >= 7, 5000);
    // 바꾸기는 지금 로스터 6마리가 골라진 채로 시작한다 → 하나 빼고 남은 하나 넣기
    checks.editStartsFromRoster = qa('.ol-owned.is-picked').length === 6;
    q('.ol-owned.is-picked').click();
    await wait(60);
    allowed().find((b) => !b.classList.contains('is-picked'))?.click();
    await wait(60);
    q('[data-action="ol-roster-save"]').click();
    await until(() => q('.sky-dialog'), 4000);
    info.changeConfirm = alertText();
    q('.sky-dialog [data-answer="yes"]')?.click();
    await until(() => window.__pbl.online.state.status?.teamChangedToday, 8000);
    await wait(300);
    checks.changeCounted = window.__pbl.online.state.status.teamChangedToday === true;
    checks.lockedToday = q('[data-action="ol-roster-edit"]')?.disabled === true && /내일 바꿀 수 있습니다/.test(q('.ol-roster')?.textContent ?? '');

    // 도전: 목록·새로고침 없이 [매칭] 버튼 하나 (2026-10-30 사용자)
    q('[data-tab="challenge"]').click();
    const matchButton = await until(() => q('[data-action="ol-match"]'), 8000);
    checks.matchButtonOnly = Boolean(matchButton) && !q('[data-action="ol-refresh"]') && !q('.ol-candidate');
    // 매칭 순서 (모듈): 실제 플레이어 → 플레이어 CPU → 미리 넣은 CPU, 같은 순서 안에서는 가까운 점수
    const cpus = await ol.loadOnlineCpus('/assets/');
    info.cpuCount = cpus.length;
    const okAll = () => true;
    const face = () => ({ key: '0025', emotion: 'Normal' });
    const team6 = rivalTeam;
    const pk1 = ol.pickOpponent({ rating: 1000, players: [{ userId: 'far', team: team6, rating: 1600 }], ghosts: [{ userId: 'g', team: team6, rating: 1000 }] }, cpus, [], okAll, face);
    const pk2 = ol.pickOpponent({ rating: 1000, players: [], ghosts: [{ userId: 'g', team: team6, rating: 1000 }] }, cpus, [], okAll, face);
    const pk3 = ol.pickOpponent({ rating: 1000, players: [], ghosts: [] }, cpus, [], okAll, face);
    const pk4 = ol.pickOpponent({ rating: 2000, players: [], ghosts: [] }, cpus, [], okAll, face);
    const top = [...cpus].sort((a, b) => b.rating - a.rating)[0];
    const pk5 = ol.pickOpponent({ rating: 2000, players: [], ghosts: [] }, cpus, [`c:${top.id}`], okAll, face);
    const pk6 = ol.pickOpponent({ rating: 1000, players: [{ userId: 'bad', team: team6, rating: 1000 }], ghosts: [] }, cpus, [], (t) => t !== team6, face);
    info.picks = [pk1, pk2, pk3, pk4, pk5, pk6].map((x) => x && `${x.tier}:${x.name}:${x.rating}`);
    checks.cpu30 = cpus.length === 30 && cpus.every((c) => c.team.length === 6);
    checks.playerFirst = pk1?.tier === 'player' && 'defender' in pk1.opponent && pk1.opponent.defender === 'far';
    checks.ghostSecond = pk2?.tier === 'ghost' && pk2.name.length > 0 && pk2.name.length <= 12;
    checks.cpuNear = pk3?.tier === 'cpu' && Math.abs(pk3.rating - 1000) <= 100;
    checks.cpuWiden = pk4?.tier === 'cpu' && pk4.rating === top.rating && pk5?.tier === 'cpu' && pk5.rating < top.rating;
    checks.skipRuleBreak = pk6?.tier === 'cpu';
    // 미리 넣은 CPU 는 이번 시즌 규정에 맞는다
    const data = await rules.loadOnlineLeague('/assets/');
    const seasonRules = rules.seasonConfigFor(data, window.__pbl.online.state.status.season).rules;
    info.cpuViolations = cpus.flatMap((c) => rules.rosterViolations(c.team, seasonRules, lookup).map((t) => `${c.name}: ${t}`));
    checks.cpuRulesOk = info.cpuViolations.length === 0;

    // 1) 실제 플레이어(라이벌)가 먼저 → 바로 VS 창
    matchButton.click();
    await until(() => q('.friendly-screen'), 8000);
    await wait(400);
    info.vsText = q('.friendly-screen')?.textContent?.slice(0, 160);
    checks.seriesOpened = !q('.ol-screen') && /온라인 리그/.test(info.vsText ?? '') && /라이벌/.test(info.vsText ?? '') && qa('.friendly-series-cell').length === 3;
    const levels = [];
    const playGame = async (win) => {
      await until(() => qa('.friendly-card[data-id]').length >= 3, 8000);
      for (const card of qa('.friendly-card[data-id]').slice(0, 3)) { card.click(); await wait(60); }
      (await until(() => { const b = q('.friendly-start'); return b && !b.disabled ? b : null; }, 4000))?.click();
      const game = await until(() => (window.__pbl.game && !q('.friendly-screen') ? window.__pbl.game : null), 20000);
      await wait(500);
      levels.push([...game.teams[0], ...game.teams[1]].map((m) => m.level));
      game.over = true;
      game.winnerSide = win ? 0 : 1;
      game.overTicks = 9999;
    };
    await playGame(true);
    await until(() => q('.friendly-screen'), 15000);
    await wait(500);
    info.midNotice = q('.friendly-series-notice')?.textContent;
    checks.midSeries = /1차전 승리 · 1승 0패/.test(info.midNotice ?? '');
    await playGame(true);
    const confirm = await until(() => q('[data-action="confirm"]'), 15000);
    info.result = q('.sky-scene.is-result')?.textContent?.slice(0, 200);
    checks.resultShown = Boolean(confirm) && /온라인 리그 결과/.test(info.result ?? '') && /시리즈 2-0 · 점수 \+\d+ → \d+점/.test(info.result ?? '');
    info.levels = levels;
    checks.allLv50 = levels.length === 2 && levels.flat().every((l) => l === 50);
    confirm.click();
    await until(() => q('.ol-screen .ol-me-rating'), 15000);
    await wait(500);
    const st2 = window.__pbl.online.state.status;
    info.after = { rating: st2.rating, wins: st2.wins, used: st2.usedToday };
    checks.ratingUp = st2.rating > 1000 && st2.wins === 1 && st2.usedToday === 1;
    checks.rivalDefense = fake.ratings.get(`${st2.season}|rival`).defLosses === 1 && fake.ratings.get(`${st2.season}|rival`).rating === 1100;
    const after = window.__pbl.career.player;
    checks.noTurn = after.day === before.day && after.period === before.period && after.season === before.season;
    checks.noFatigue = JSON.stringify(window.__pbl.career.owned.map((m) => m.fatigue)) === JSON.stringify(fatigueBefore);
    checks.seriesCleared = !window.__pbl.career.flags.onlineSeries;

    // 2) 라이벌은 오늘 막힘 → 플레이어 CPU (원래 이름이 아니라 무작위 이름)
    (await until(() => q('[data-action="ol-match"]:not(:disabled)'), 8000))?.click();
    await until(() => q('.friendly-screen'), 8000);
    await wait(400);
    const m2 = fake.matches[fake.matches.length - 1];
    info.ghostMatch = { key: m2.opponentKey, name: m2.defenderName, cpuId: m2.cpuId, rating: m2.defenderRating, avatar: m2.defenderAvatarKey };
    checks.ghostMatched = m2.opponentKey === 'u:ghost1' && m2.cpuId === 'ghost' && m2.defenderName !== '옛날유저' && m2.defenderRating === 1050
      && new RegExp(m2.defenderName).test(q('.friendly-screen')?.textContent ?? '');
    // 60분 지난 시리즈는 패배: VS 창 [나가기](Esc) → 온라인 리그 화면을 다시 열면 마감
    fake.now = new Date(fake.now.getTime() + 61 * 60000);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    await until(() => window.__pbl.online?.state.status?.losses === 1, 8000);
    checks.staleLoss = window.__pbl.online.state.status.losses === 1 && !window.__pbl.online.state.status.openMatch;

    // 3) 둘 다 오늘 막힘 → 미리 넣은 CPU
    (await until(() => q('[data-action="ol-match"]:not(:disabled)'), 8000))?.click();
    await until(() => q('.friendly-screen'), 8000);
    await wait(400);
    const m3 = fake.matches[fake.matches.length - 1];
    info.cpuMatch = { key: m3.opponentKey, name: m3.defenderName, rating: m3.defenderRating };
    checks.cpuMatched = /^c:v\d\d$/.test(m3.opponentKey) && cpus.some((c) => c.name === m3.defenderName && c.rating === m3.defenderRating);
    fake.now = new Date(fake.now.getTime() + 61 * 60000);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    await until(() => window.__pbl.online?.state.status?.losses === 2, 8000);

    // 하루 도전 수: [매칭]을 눌러도 시작하지 않는다
    fake.dailyLimit = 3;
    const countBefore = fake.matches.length;
    (await until(() => q('[data-action="ol-match"]:not(:disabled)'), 8000))?.click();
    await until(() => /오늘 도전을 모두/.test(q('.ol-notice')?.textContent ?? ''), 8000);
    await wait(300);
    info.dailyText = q('.ol-challenge')?.textContent;
    checks.dailyLimit = fake.matches.length === countBefore && q('[data-action="ol-match"]')?.disabled === true && /오늘 도전을 모두 했습니다/.test(info.dailyText ?? '');

    // 순위표
    q('[data-tab="ranking"]').click();
    await until(() => qa('.ol-rank-row').length > 0, 8000);
    checks.ranking = qa('.ol-rank-row.is-me').length === 1;

    // 프로필: 검색 → 피카츄 → 두 번째 표정 → 저장
    q('[data-tab="profile"]').click();
    // 평소엔 지금 초상화 + [변경]만, 누르면 고르기가 열린다
    const changeButton = await until(() => q('[data-action="ol-profile-change"]'), 8000);
    checks.pickerClosed = Boolean(changeButton) && !q('.ol-avatar-search') && Boolean(q('.ol-profile-face .ol-avatar'));
    changeButton.click();
    await until(() => qa('.ol-avatar-cell').length > 100, 8000);
    const search = q('.ol-avatar-search');
    search.value = '피카츄';
    search.dispatchEvent(new Event('input'));
    await wait(200);
    q('.ol-avatar-cell[data-key="0025"]').click();
    await wait(200);
    checks.facesShown = qa('.ol-avatar-face').length > 5;
    qa('.ol-avatar-face')[1].click();
    q('[data-action="ol-profile-save"]').click();
    await until(() => window.__pbl.online.state.status?.avatarEmotion === 'Happy', 8000);
    checks.profileSaved = window.__pbl.online.state.status.avatarKey === '0025' && window.__pbl.online.state.status.avatarEmotion === 'Happy';
    checks.profileNotCounted = fake.players.get('me').teamChangedOn === window.__pbl.online.state.status.today;

    // 새 시즌: 보상 받기(도전 1번이면 받도록 낮춤) · 로스터 저절로 재확인
    q('[data-action="ol-close"]').click();
    await wait(400);
    fake.minGamesForReward = 1;
    fake.now = new Date(fake.now.getTime() + 7 * 86400000);
    const money = window.__pbl.career.player.money;
    q('.home-hud-online').click();
    await until(() => q('.sky-dialog'), 10000);
    info.claim = alertText();
    checks.claimShown = /지난 온라인 리그 시즌/.test(info.claim) && /보상:/.test(info.claim);
    await closeAlert();
    await until(() => q('.ol-me-rating'), 8000);
    await wait(500);
    checks.moneyUp = window.__pbl.career.player.money > money;
    // 1위 트로피 (2026-10-30 시즌 보상 가구) — 보상표에 1위 가구가 있으면 건축 모드 보관함에 들어간다
    const { decorOf } = await import('/src/app/decor.ts');
    info.decorOwned = decorOf(window.__pbl.career).owned;
    checks.trophyGiven = (decorOf(window.__pbl.career).owned.online_trophy_1 ?? 0) >= 1 && /온라인 리그 1등 트로피/.test(info.claim);
    info.newSeasonNotice = q('.ol-notice')?.textContent;
    checks.autoReregister = /지난 로스터를 그대로 등록했습니다/.test(info.newSeasonNotice ?? '') && window.__pbl.online.state.status.teamSeason === window.__pbl.online.state.status.season;
    q('[data-action="ol-close"]').click();
    await wait(400);
    q('.home-hud-online').click();
    await until(() => q('.ol-me-rating'), 8000);
    await wait(600);
    checks.claimOnce = !q('.sky-dialog');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
