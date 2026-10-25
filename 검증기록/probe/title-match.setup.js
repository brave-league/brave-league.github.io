// 타이틀 매치 검증 (2026-10-21, src/app/titleMatch.ts · titleMatchData.ts · src/ui/titleMatchScreen.ts · main.ts)
//  1) 데이터: 140개 · 계절마다 35개 · 모든 종/기술/도구가 게임에 있음 · 폼 5마리는 기본 모습 · 규칙 함수(레벨 보정·도구/메가 금지)
//  2) 목록: 배틀 > 타이틀 매치 → 배경 title-bg · '타이틀 매치 · 봄' · ★1 기본 · 탭 전환 · 스크롤(스크롤바 숨김) · 카드 아이콘 수 = 팀 수
//  3) 상세: 규정 위반 회색·못 고름 · playerCount 초과 못 고름
//  4) 경기: 첫 클리어 승리 → +500 G·경험치·클리어 flag·턴 / 메달·'연습 경기' / 다시 이기면 보상 없음 / 지면 보상 없음·턴
// 캡처용: 맨 앞에 window.__titleProbe = { stop: 'list' | 'detail' | 'result' | 'medal' | 'medalDetail', theme?: 'light' }; 를 붙인 사본.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/title-match.png 1280 760 검증기록/probe/title-match.setup.js 500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 12000) => {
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
  const opts = window.__titleProbe ?? {};
  if (opts.theme) (await import('/src/ui/titleMatchScreen.ts')).TitleMatchScreen.theme = opts.theme;
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned, createWildOwned } = await import('/src/app/career.ts');
  const T = await import('/src/app/titleMatch.ts');
  const D = await import('/src/app/titleMatchData.ts');
  const { ASSET_BASE } = await import('/src/assets/roster.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  const DATA = window.__pbl.data;

  // ── 1) 데이터 ──
  const { matches } = await D.loadTitleMatches(ASSET_BASE);
  const bySeason = Object.fromEntries(D.TITLE_SEASONS.map((s) => [s, matches.filter((m) => m.season === s).length]));
  result.bySeason = bySeason;
  checks.data140 = matches.length === 140 && Object.values(bySeason).every((n) => n === 35);
  const members = matches.flatMap((m) => m.team);
  checks.dataKnown = members.every((m) => byKey.has(m.species) && m.moves.every((id) => DATA.moves[id]) && (!m.item || DATA.items[m.item]));
  checks.teamSizes = matches.every((m) => m.team.length === m.enemyCount);
  const find = (id) => matches.find((m) => m.id === id);
  checks.formsBase = find('summer_17').team.some((m) => m.species === '0479') && find('winter_32').team.some((m) => m.species === '0646');
  checks.battleLevel = T.battleLevel(60, {}) === 50 && T.battleLevel(30, {}) === 30 && T.battleLevel(60, { fixedLevel: 5 }) === 5 && T.battleLevel(3, { fixedLevel: 40 }) === 40;
  {
    const zard = createWildOwned(byKey.get('0006'), 60);
    zard.item = 'charizarditex';
    const capped = T.playerBattleOwned(zard, byKey.get('0006'), {});
    const noMega = T.playerBattleOwned(zard, byKey.get('0006'), { noMega: true });
    const noItem = T.playerBattleOwned({ ...zard, item: 'leftovers' }, byKey.get('0006'), { noItems: true });
    checks.playerRules = capped.level === 50 && capped.item === 'charizarditex' && noMega.item === null && noItem.item === null;
    const fixed = T.enemyTeam(find('spring_06'), byKey);
    checks.enemyFixed = fixed.every((f) => f.owned.level === 5);
  }

  // ── 세이브 심기: 이상해씨 Lv.5(풀) + 파이리 Lv.5 + 리자몽 Lv.60 ──
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0001'));
  career.owned.push(createStarterOwned(byKey.get('0004')));
  career.owned.push(createWildOwned(byKey.get('0006'), 60));
  career.party = career.owned.map((mon) => mon.id);
  career.player = { ...career.player, money: 1000 };
  await store.save(career);
  const [bulbaId, charId, zardId] = career.party;

  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await wait(400);
  document.querySelector('[data-news="close"]')?.click();
  await wait(120);
  const openTitle = async () => {
    farmEl.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
    const hub = await until(() => document.querySelector('.battle-hub-overlay'));
    hub?.querySelector('.art-choice-card[data-action="title"]')?.click();
    return until(() => document.querySelector('.title-screen .title-card'));
  };

  // ── 2) 목록 ──
  await openTitle();
  const screen = document.querySelector('.title-screen');
  checks.background = getComputedStyle(screen).backgroundImage.includes('ui/title/title-bg.png');
  result.heading = screen.querySelector('.title-heading').textContent;
  checks.heading = result.heading === '타이틀 매치·봄' && farmEl.hidden;
  const activeTab = () => screen.querySelector('.title-tab.is-active')?.dataset.stars;
  const cards = () => [...screen.querySelectorAll('.title-card')];
  checks.defaultStar1 = activeTab() === '1' && cards().length === T.matchesFor(matches, '봄', 1).length;
  checks.cardContent = cards().every((card) => {
    const match = find(card.dataset.match);
    return card.querySelector('.title-name').textContent === match.name && card.querySelector('.title-kind').textContent === T.kindText(match) &&
      card.querySelectorAll('.title-mon-icon').length === match.team.length && card.querySelector('.title-reward').textContent === '500 G' &&
      card.querySelector('.title-stars').textContent === '★';
  });
  screen.querySelector('.title-tab[data-stars="3"]').click();
  await wait(100);
  checks.tabSwitch = activeTab() === '3' && cards().length === T.matchesFor(matches, '봄', 3).length && cards()[0].querySelector('.title-reward').textContent === '2,000 G';
  const list = screen.querySelector('.title-list');
  result.listSize = [list.scrollHeight, list.clientHeight];
  list.scrollTop = 200;
  await wait(50);
  checks.scrolls = list.scrollHeight > list.clientHeight && list.scrollTop > 0 && getComputedStyle(list).scrollbarWidth === 'none';
  screen.querySelector('.title-tab[data-stars="1"]').click();
  await wait(100);
  if (opts.stop === 'list') return done();

  // ── 3) 상세: spring_03 새싹 리그 (풀 타입만, 3:3) ──
  const openCard = async (id) => {
    const card = document.querySelector(`.title-card[data-match="${id}"]`);
    card.click();
    return until(() => document.querySelector(`.title-detail[data-match="${id}"]`));
  };
  let detail = await openCard('spring_03');
  const monCard = (id) => document.querySelector(`.title-mon[data-id="${id}"]`);
  checks.detailShown = Boolean(detail) && detail.querySelectorAll('.title-foe').length === 3 && detail.querySelector('.title-info-name').textContent.includes('새싹 리그');
  checks.blockedGray = monCard(charId).classList.contains('is-blocked') && monCard(charId).textContent.includes('풀 타입만') && !monCard(bulbaId).classList.contains('is-blocked');
  monCard(charId).click();
  await wait(50);
  checks.blockedNoPick = window.__pbl.titleScreen?.state?.().selected.length === 0 || !document.querySelector('.title-mon.is-selected');
  document.querySelector('.title-detail [data-action="back"]').click();
  await wait(100);
  checks.backToList = Boolean(document.querySelector('.title-card'));

  // spring_01 먹이사슬 (1:1, Lv.12 이하)
  detail = await openCard('spring_01');
  checks.levelBlocked = monCard(zardId).classList.contains('is-blocked') && monCard(zardId).textContent.includes('Lv.12 이하');
  monCard(bulbaId).click();
  await wait(50);
  monCard(charId).click();
  await wait(50);
  checks.countLimit = document.querySelectorAll('.title-mon.is-selected').length === 1 && document.querySelector('.title-error')?.textContent.includes('최대 1마리') &&
    document.querySelector('.title-detail [data-action="start"]').textContent === '출전 (1/1)';
  if (opts.stop === 'detail') return done();

  // ── 4) 경기: 첫 클리어 승리 ──
  const before = await store.load(0);
  const bulbaBefore = before.owned.find((m) => m.id === bulbaId);
  const play = async (winnerSide) => {
    document.querySelector('.title-detail [data-action="start"]').click();
    const game = await until(() => (window.__pbl.game?.teams?.[1]?.length >= 1 && !document.querySelector('.title-screen') ? window.__pbl.game : null), 20000);
    if (!game) return null;
    const info = { foeLevels: game.teams[1].map((p) => p.build.level), myLevels: game.teams[0].map((p) => p.build.level), manual: game.isManual(0) };
    game.over = true;
    game.winnerSide = winnerSide;
    game.overTicks = 9999;
    info.panel = await until(() => document.querySelector('.sky-scene.is-result'), 8000);
    return info;
  };
  let info = await play(0);
  checks.battleStarted = Boolean(info) && info.foeLevels.join() === '5' && info.myLevels.join() === '5' && info.manual;
  result.firstWin = info?.panel?.querySelector('.sky-scene-lead')?.textContent;
  checks.firstWinText = Boolean(info?.panel) && info.panel.textContent.includes('타이틀 매치 결과') && info.panel.querySelector('.sky-scene-title')?.textContent === '먹이사슬 클리어!' &&
    result.firstWin === '보상 500 G';
  let saved = await store.load(0);
  const bulbaAfter = saved.owned.find((m) => m.id === bulbaId);
  checks.firstWinReward = saved.player.money === 1500 && saved.flags['titleClear:spring_01'] === true && bulbaAfter.exp > bulbaBefore.exp;
  checks.firstWinTime = saved.player.period === '황혼' && (before.player.period ?? '낮') === '낮';
  if (opts.stop === 'result') return done();
  document.querySelector('.sky-scene.is-result [data-action="confirm"]').click();
  await until(() => !document.querySelector('.sky-scene.is-result') && !farmEl.hidden, 8000);
  checks.backToFarm = !farmEl.hidden;
  await wait(300);

  // 메달·연습 경기 표시 → 다시 이기면 보상 없음
  await openTitle();
  const clearedCard = document.querySelector('.title-card[data-match="spring_01"]');
  checks.medal = clearedCard.classList.contains('is-cleared') && Boolean(clearedCard.querySelector('img.title-medal[src*="ui/title/medal.png"]')) &&
    clearedCard.querySelector('.title-reward').textContent === '연습 경기';
  // 메달 96px (2026-10-21, 2배) · 보상 글과 겹치지 않음
  {
    const k = document.querySelector('.title-screen').getBoundingClientRect().width / 1280 || 1;
    const m = clearedCard.querySelector('.title-medal').getBoundingClientRect();
    const r = clearedCard.querySelector('.title-reward').getBoundingClientRect();
    result.medalSize = Math.round(m.width / k);
    checks.medalSize = Math.abs(m.width / k - 96) < 1 && r.right <= m.left + 1;
  }
  if (opts.stop === 'medal') return done();
  await openCard('spring_01');
  monCard(bulbaId).click();
  await wait(50);
  if (opts.stop === 'medalDetail') return done();
  const expBefore2 = (await store.load(0)).owned.find((m) => m.id === bulbaId).exp;
  info = await play(0);
  result.practice = info?.panel?.querySelector('.sky-scene-lead')?.textContent;
  saved = await store.load(0);
  checks.practiceNoReward = Boolean(info?.panel) && info.panel.querySelector('.sky-scene-title')?.textContent === '먹이사슬 클리어!' && result.practice.startsWith('연습 경기') && saved.player.money === 1500 &&
    saved.owned.find((m) => m.id === bulbaId).exp === expBefore2 && saved.player.period === '밤';
  document.querySelector('.sky-scene.is-result [data-action="confirm"]').click();
  await until(() => !document.querySelector('.sky-scene.is-result') && !farmEl.hidden, 8000);
  await wait(300);

  // 지면 보상 없음 (spring_02 거인에게 맞서는 자들, 3:1 보스전)
  await openTitle();
  await openCard('spring_02');
  monCard(bulbaId).click();
  monCard(charId).click();
  await wait(50);
  info = await play(1);
  result.lose = info?.panel?.querySelector('.sky-scene-lead')?.textContent;
  saved = await store.load(0);
  checks.loseNoReward = Boolean(info?.panel) && info.panel.textContent.includes('패배') && result.lose.startsWith('보상 없음') &&
    saved.player.money === 1500 && saved.flags['titleClear:spring_02'] !== true && info.foeLevels.length === 1 && info.myLevels.length === 2;
  result.timeAfterLose = [saved.player.period, saved.player.day];
  checks.loseTimeAdvanced = saved.player.period === '낮' && saved.player.day === before.player.day + 1;
  document.querySelector('.sky-scene.is-result [data-action="confirm"]').click();
  await until(() => !farmEl.hidden, 8000);

  // [나가기]는 턴을 쓰지 않는다
  await openTitle();
  const periodBefore = (await store.load(0)).player.period;
  document.querySelector('.title-screen [data-action="exit"]').click();
  await until(() => !document.querySelector('.title-screen') && !farmEl.hidden, 8000);
  checks.exitNoTurn = !document.querySelector('.title-screen') && (await store.load(0)).player.period === periodBefore;
  return done();
})();
