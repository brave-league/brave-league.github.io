// 튜토리얼2 전체 흐름 (2026-10-25, 자료/계획/튜토리얼2.txt · src/ui/story):
// 새 세이브 → 시험(스토리 tutorial-exam: 대여·교체 실습·배속 안내, 배속 저장 누수 확인) → 마을(승급 팝업·친구 3명 선택·1:1 배틀·스타터 타입 도구) → 봄 0일 '튜토리얼'
// → 목장 안내(지도 끌기·튼튼밀크·사파리·프리배틀·카지노·센터) → 봄 1일 · 스토리 완료 · 뉴스는 스토리 뒤.
// 실행 (로그인 화면의 게스트 버튼을 쓰므로 PBL_SHOW_LOGIN=1, 배틀은 게임 틱을 직접 돌려 빨리 끝낸다):
//   PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/tutorial2-flow.png 1280 720 검증기록/probe/tutorial2-flow.setup.js 1500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 25000) => {
    for (let i = 0; i < ms / 50; i++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const info = { lines: [] };
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) });
  const dialog = () => document.querySelector('.story-dialog-overlay:not([hidden])');
  /** 대사를 넘기며 pred 가 될 때까지 (대사 기록) */
  const advanceUntil = async (pred, max = 160) => {
    for (let i = 0; i < max; i++) {
      const hit = pred();
      if (hit) return hit;
      const overlay = dialog();
      if (overlay) {
        overlay.click();
        await wait(60);
        const text = overlay.querySelector('.tutorial-dialog-lines')?.textContent ?? '';
        if (info.lines[info.lines.length - 1] !== text) info.lines.push(text);
        overlay.click();
      }
      await wait(220);
    }
    return pred();
  };
  /** 안내 배너가 이 글로 시작할 때 */
  const hint = (text) => () => {
    const node = document.querySelector('.story-guide-hint:not([hidden]) .story-guide-text');
    return node && node.textContent.startsWith(text) ? node : null;
  };
  /** 배틀을 게임 틱으로 끝까지 돌리고 결과 창이 뜰 때까지 */
  const finishBattle = async (resultSelector) => {
    const game = await until(() => (window.__pbl?.game?.fighters ? window.__pbl.game : null), 30000);
    if (!game) return null;
    let n = 0;
    while (!game.over && n++ < 400000) game.step();
    for (let i = 0; i < 200 && !document.querySelector(resultSelector); i++) {
      for (let k = 0; k < 30; k++) game.step();
      await wait(30);
    }
    return until(() => document.querySelector(resultSelector), 15000);
  };
  const career = () => window.__pbl.career;
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  try {
  const store = new LocalCareerStore(guestDbName());

  await until(() => window.__pbl);
  await store.delete(0).catch(() => {});
  document.querySelector('[data-action="guest"]')?.click();
  await until(() => document.querySelector('.character-select'));
  document.querySelector('.character-choice.is-male')?.click();
  await wait(150);
  document.querySelector('.character-answer.is-yes')?.click();
  const input = await until(() => document.querySelector('.character-name-input'));
  if (input) {
    input.value = '테스터';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  document.querySelector('.character-name-next')?.click();
  await wait(150);
  document.querySelector('.character-answer.is-yes')?.click();
  await until(() => document.querySelector('.starter-screen'));
  document.querySelector('.starter-card[data-key="0004"]')?.click();
  await wait(150);
  document.querySelector('.sky-dialog [data-answer="yes"]')?.click();
  await until(() => document.querySelector('.starter-go'), 15000);
  document.querySelector('.starter-go')?.click();

  // ── 시험 (2026-10-26부터 스토리 'tutorial-exam') ──
  await until(dialog, 25000);
  const first = await store.load(0);
  checks.tutorialStartedFlag = first?.flags.tutorialStarted === true && Boolean(first?.flags.starterId);
  // 대사창이 뜬 직후엔 글자가 아직 비어 있을 수 있다 — 첫 줄이 찍힐 때까지 잠깐 기다린다 (2026-10-26)
  await until(() => (dialog()?.querySelector('.tutorial-dialog-lines')?.textContent ?? '') !== '', 3000);
  checks.examFirstLine = (dialog()?.querySelector('.tutorial-dialog-lines')?.textContent ?? '') !== '' && (dialog()?.querySelector('.story-dialog-tag')?.textContent ?? '') === '시험관';
  checks.examBackdrop = (document.querySelector('.story-backdrop')?.style.backgroundImage ?? '').includes(encodeURIComponent('기본'));
  const vs = await advanceUntil(() => document.querySelector('.friendly-screen'));
  await wait(500);
  info.pickHint = document.querySelector('.story-guide-hint')?.outerHTML?.slice(0, 300);
  checks.examPickGuide = Boolean(await until(hint('출전할 포켓몬 3마리'), 3000));
  checks.examSixMons = vs?.querySelectorAll('.friendly-card').length === 6;
  // 2026-10-26: 고른 스타터는 후보에 없고, 무엇을 골랐든 불·물·풀 대여 6마리 (1·2세대 스타터)
  const starterId = career()?.owned[0]?.id;
  const cardIds = [...(vs?.querySelectorAll('.friendly-card') ?? [])].map((card) => card.dataset.id);
  info.examCards = [...(vs?.querySelectorAll('.friendly-card .friendly-name') ?? [])].map((node) => node.textContent);
  checks.examStarterNotInPool = Boolean(starterId) && !cardIds.includes(starterId);
  checks.examFixedRentals = ['파이리', '꼬부기', '이상해씨', '브케인', '리아코', '치코리타'].every((name) => info.examCards.some((text) => text.startsWith(name)));
  checks.rentalsNotInSave = career()?.owned.length === 1;
  [...(vs?.querySelectorAll('.friendly-card') ?? [])].slice(0, 3).forEach((card) => card.click());
  await wait(250);
  vs?.querySelector('.friendly-start')?.click();
  const exam = await until(() => (window.__pbl?.game?.fighters ? window.__pbl.game : null), 25000);
  checks.examBattle3v3 = exam?.teams?.[0]?.length === 3 && exam?.teams?.[1]?.length === 3;
  checks.examNoSurrender = document.querySelector('.battle-surrender')?.hidden === true;
  await wait(500);
  document.querySelector('.battle-speed')?.click();
  await wait(300);
  const mid = await store.load(0);
  checks.speedDoesNotSaveRentals = mid?.owned.length === 1 && career()?.owned.length === 1;
  // 교체 가능해지면 멈추고 설명 (배틀은 그 전까지 그대로 흐른다)
  const explain = await until(dialog, 25000);
  checks.explainAtSwitchReady = Boolean(explain) && exam.switchCooldown[0] <= 0;
  const frozenAt = exam.time ?? exam.tick ?? null;
  const switchHint = await advanceUntil(hint(''), 20);
  info.switchHint = switchHint?.textContent;
  checks.switchHintNamesCounter = /\d번 벤치의 /.test(info.switchHint ?? '');
  checks.switchSpotlight = !document.querySelector('.story-spot')?.hidden;
  const before = exam.fighters[0];
  const slot = Number((info.switchHint ?? '').match(/(\d)번/)?.[1] ?? 2) - 1;
  exam.requestSwitch(0, slot, true);
  await until(() => exam.fighters[0] !== before, 3000);
  checks.switchPracticeDone = exam.fighters[0] !== before;
  // 배속 버튼 위치 안내 (강제 없음 — 몇 초 뒤 혼자 넘어간다)
  const speedHint = await advanceUntil(hint('배속 버튼'), 20);
  checks.speedPointer = Boolean(speedHint);
  const ring = document.querySelector('.story-spot');
  const speedBox = document.querySelector('.battle-speed')?.getBoundingClientRect();
  const ringRect = ring?.getBoundingClientRect();
  checks.speedRingOnButton = Boolean(ringRect && speedBox && ringRect.left <= speedBox.left && ringRect.right >= speedBox.right);
  const speedHintAt = Date.now();
  await until(() => !hint('배속 버튼')(), 8000);
  checks.speedPointerAutoAdvances = Date.now() - speedHintAt >= 3000;
  await advanceUntil(() => !dialog() && !document.querySelector('.story-guide-hint:not([hidden])'), 10);
  // 남은 배틀은 자유롭게 → 게임 틱으로 끝낸다
  // 쓰러지면 다음 포켓몬은 플레이어가 고른다 (숫자키 — 자유 진행 단계에서 키가 막히지 않는지도 본다)
  let n = 0;
  while (!exam.over && n++ < 400000) {
    exam.step();
    if (exam.phase === 'replace' && exam.pending?.[0] && n % 30 === 0) {
      const next = exam.teams[0].findIndex((mon) => mon.alive && mon !== exam.fighters[0]);
      if (next >= 0) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit' + (next + 1), key: String(next + 1), bubbles: true }));
      checks.digitReplaceWorks = true;
    }
  }
  for (let i = 0; i < 200 && !exam.finished; i++) {
    for (let k = 0; k < 30; k++) exam.step();
    await wait(30);
  }
  info.examFinished = exam.finished;
  const resultLine = await until(() => {
    const text = dialog()?.querySelector('.tutorial-dialog-lines')?.textContent ?? '';
    return text.includes('시험을 마치') ? text : null;
  }, 15000);
  checks.examResultDialog = Boolean(resultLine);
  void frozenAt;

  // ── 마을 ──
  const promo = await advanceUntil(() => document.querySelector('.promotion-popup-overlay'), 40);
  checks.promotionBeforeVillage = Boolean(promo);
  checks.villageBackdrop = (document.querySelector('.story-backdrop')?.style.backgroundImage ?? '').includes(encodeURIComponent('마을'));
  promo?.querySelector('button')?.click();
  await until(dialog, 8000);
  await wait(900);
  checks.firstLine = (dialog()?.querySelector('.tutorial-dialog-lines')?.textContent ?? '').startsWith('테스터, 축하해!');
  checks.auroraImage = (dialog()?.querySelector('.story-dialog-image')?.src ?? '').includes(encodeURIComponent('오로라'));
  const choice = await advanceUntil(() => document.querySelector('.story-choice-overlay'));
  await wait(800);
  checks.threeCards = choice?.querySelectorAll('.story-choice-card').length === 3;
  checks.cardSprites = (choice?.querySelectorAll('.story-front-sheet').length ?? 0) === 3;
  info.cards = [...(choice?.querySelectorAll('.story-choice-card') ?? [])].map((card) => card.textContent);
  // 친구 카드마다 트레이너 그림이 실제로 그려져야 한다 (2026-10-26 버그: 그림이 안 나옴)
  await until(() => [...(choice?.querySelectorAll('.story-choice-character') ?? [])].every((img) => img.complete), 5000);
  info.cardImages = [...(choice?.querySelectorAll('.story-choice-card') ?? [])].map((card) => {
    const img = card.querySelector('.story-choice-character');
    const box = img?.getBoundingClientRect();
    // 그림칸 폭도 본다 (2026-10-28: 카드가 <button> 이라 그림칸이 폭 0 으로 줄어 그림이 잘려도 그림 상자 크기만으로는 통과했다)
    const art = card.querySelector('.story-choice-art')?.getBoundingClientRect();
    return { src: img?.getAttribute('src') ?? null, natural: img?.naturalWidth ?? 0, w: Math.round(box?.width ?? 0), h: Math.round(box?.height ?? 0), artW: Math.round(art?.width ?? 0), opacity: img ? getComputedStyle(img).opacity : null };
  });
  checks.friendCardImages = info.cardImages.length === 3 && info.cardImages.every((row) => row.natural > 0 && row.w > 20 && row.h > 20 && row.artW > 100 && row.opacity !== '0');
  choice?.querySelector('[data-value="kyle"]')?.click();
  (await until(() => document.querySelector('.story-choice-overlay [data-answer="yes"]')))?.click();
  const friend = await until(() => (window.__pbl?.game?.fighters ? window.__pbl.game : null), 25000);
  checks.friendBattle1v1 = friend?.teams?.[0]?.length === 1 && friend?.teams?.[1]?.length === 1 && friend?.fighters?.[1]?.entry.ko === '눈꼬마';
  checks.friendMap = window.__pbl.map.key === '마을';
  const levelBefore = career().owned[0].exp;
  const result = await finishBattle('[data-action="confirm"]');
  info.friendWinner = friend?.winnerSide;
  result?.click();
  const item = await advanceUntil(() => document.querySelector('.story-item-overlay'));
  checks.starterTypeItem = (item?.textContent ?? '').includes('목탄') && career().inventory?.charcoal === 1;
  checks.expOnWin = friend?.winnerSide !== 0 || career().owned[0].exp > levelBefore;
  item?.querySelector('.story-item-ok')?.click();

  // ── 봄 0일 · 목장 ──
  const dragHint = await advanceUntil(hint('화면을 누른 채 끌어서'));
  checks.tutorialDay = career().player.day === 0 && career().player.dayLabel === '튜토리얼';
  checks.hudLabel = document.querySelector('.pobre-hud-weekday')?.textContent === '튜토리얼';
  checks.noNewsOnTutorialDay = !document.querySelector('.news-overlay');
  checks.milkReady = career().ranch?.animals.some((animal) => animal.kind === 'miltank' && animal.ready) === true;
  // 막혀야 하는 버튼
  document.querySelector('.home-menu-item[data-menu="outing"] > .home-menu-button')?.click();
  await wait(300);
  checks.guardBlocksMenu = Boolean(dragHint) && !document.querySelector('.home-menu-panel:not([hidden])');
  // 지도 끌기 (합성 포인터 이벤트)
  const world = document.querySelector('#dev-home-screen .dev-home-world');
  const pointer = (type, target, x, y) =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 7, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerType: 'mouse', isPrimary: true }));
  pointer('pointerdown', world, 640, 360);
  for (let x = 650; x <= 820; x += 30) {
    pointer('pointermove', window, x, 370);
    await wait(16);
  }
  pointer('pointerup', window, 820, 370);
  const bubbleHint = await until(hint('밀탱크 위의 말풍선'), 6000);
  checks.dragAdvances = Boolean(bubbleHint);
  document.querySelector('.home-ranch-bubbles [data-product="milk"]')?.click();
  await until(dialog, 8000);
  checks.milkCollected = career().inventory?.milk === 1;

  // 사파리
  await advanceUntil(hint('외출 탭을 클릭'));
  document.querySelector('.home-menu-item[data-menu="outing"] > .home-menu-button')?.click();
  await until(hint('사파리존을'), 6000);
  document.querySelector('.home-menu-row[data-item="사파리존"]')?.click();
  await until(hint('현재 갈 수 있는 장소는'), 8000);
  await wait(300);
  document.querySelector('[data-map="map_01"] [data-action="enter"]')?.click();
  await until(() => document.querySelector('#safari-screen:not([hidden]) .safari-catch-menu'), 15000);
  await advanceUntil(hint('자유롭게'));
  const sf = window.__pbl.safari;
  const ui = sf.catchUi;
  info.safari = sf.mons.map((mon) => window.__pbl.roster.find((entry) => entry.key === mon.key)?.ko);
  checks.safariFixed = info.safari.join(',') === '이브이,파치리스,귀뚤뚜기,우파,총어';
  checks.safariExitLocked = document.querySelector('[data-safari-exit]')?.disabled === true;
  const sfEl = document.querySelector('#safari-screen');
  const throws = [];
  for (let n = 0; n < 3; n++) {
    const target = sf.mons[0];
    if (!target) break;
    ui.rng = () => 0.999;
    const thrown = ui.use('pokeball', target.id);
    const gauge = await until(() => sfEl.querySelector('.safari-gauge')?.game?.running && sfEl.querySelector('.safari-gauge').game, 4000);
    await wait(250);
    gauge?.stop();
    await thrown;
    throws.push(Boolean(ui.last?.caught));
    await wait(250);
  }
  checks.firstCatchForced = throws[0] === true;
  await until(dialog, 10000);
  await advanceUntil(hint('배틀 탭'));
  checks.safariTurn = career().player.period === '황혼';

  // 프리배틀
  document.querySelector('.home-menu-item[data-menu="battle"] > .home-menu-button')?.click();
  await until(hint('프리배틀을'), 6000);
  document.querySelector('.battle-hub-overlay [data-action="title"]')?.click();
  await wait(300);
  checks.titleBlocked = !document.querySelector('.title-match-screen');
  document.querySelector('.battle-hub-overlay [data-action="free"]')?.click();
  await until(hint('가장 첫 번째'), 6000);
  await wait(300);
  document.querySelector('[data-tier="beginner-1"]')?.click();
  await advanceUntil(hint('출전할 포켓몬'));
  document.querySelectorAll('.sky-mon-card').forEach((card) => card.click());
  await wait(300);
  document.querySelector('.sky-scene-backdrop [data-action="start"]')?.click();
  info.freeStartFound = Boolean(document.querySelector('.sky-scene-backdrop [data-action="start"]'));
  const freeResult = await finishBattle('[data-action="confirm"]');
  info.freeResultFound = Boolean(freeResult);
  info.freeError = document.querySelector('.sky-scene-error, .sky-error, [class*="error"]')?.textContent ?? '';
  freeResult?.click();
  await until(dialog, 20000);
  checks.freeBattleNight = career().player.period === '밤';
  checks.noInjury = career().owned.every((mon) => (mon.injuries ?? []).length === 0);

  // 카지노 (오로라가 판돈)
  const moneyBefore = career().player.money;
  await advanceUntil(hint('외출 탭을 눌러 카지노'));
  document.querySelector('.home-menu-item[data-menu="outing"] > .home-menu-button')?.click();
  await until(hint('카지노를 클릭'), 6000);
  await wait(200);
  document.querySelector('.home-menu-row[data-item="카지노"]')?.click();
  await until(hint('지하 투기장'), 8000);
  await wait(300);
  document.querySelector('[data-casino="arena"]')?.click();
  await until(() => document.querySelector('.arena-screen .arena-start'), 15000);
  await advanceUntil(hint('레드팀과'));
  document.querySelector('.arena-pick[data-pick="red"]')?.click();
  await until(hint('[예측 시작]'), 5000);
  document.querySelector('.arena-start')?.click();
  await until(() => window.__pbl.game?.fighters, 20000);
  checks.sponsorNoDeduct = career().player.money === moneyBefore;
  const arena = await finishBattle('.is-arena-result');
  const hit = (arena?.querySelector('.sky-scene-title')?.textContent ?? '').includes('적중');
  info.arena = arena?.querySelector('.arena-result-money')?.textContent;
  arena?.querySelector('[data-action="confirm"]')?.click();
  info.lines = [];
  await until(dialog, 20000);
  await advanceUntil(hint('운영 탭'));
  const casinoLines = info.lines.join(' / ');
  checks.casinoBranch = hit ? casinoLines.includes('돈까지 땄잖아') : casinoLines.includes('무승부라니') || casinoLines.includes('돈은 다 잃었지만');
  checks.casinoMoney = hit ? career().player.money > moneyBefore : career().player.money === moneyBefore;

  // 포켓몬센터 (턴 무소모)
  document.querySelector('.home-menu-item[data-menu="manage"] > .home-menu-button')?.click();
  await until(hint('포켓몬센터를'), 6000);
  await wait(200);
  document.querySelector('.home-menu-row[data-item="포켓몬센터"]')?.click();
  await until(hint('회복 탭'), 8000);
  await wait(300);
  document.querySelector('[data-action="center-close"]')?.click();
  await wait(200);
  checks.centerCloseBlocked = Boolean(document.querySelector('.center-overlay'));
  document.querySelector('[data-action="center-heal"]')?.click();
  await until(hint('회복할 포켓몬'), 8000);
  document.querySelectorAll('.center-row.is-heal').forEach((row) => row.click());
  await wait(300);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  const healDone = await until(() => {
    const button = document.querySelector('[data-action="center-heal-done"]');
    return button && !button.disabled ? button : null;
  }, 8000);
  healDone?.click();
  await until(dialog, 10000);
  checks.healNoTurn = career().player.period === '밤' && career().player.day === 0;
  checks.centerClosedByStory = !document.querySelector('.center-overlay');

  // 끝 → 봄 1일
  await advanceUntil(() => !window.__pbl.story.running, 60);
  const news = await until(() => document.querySelector('.news-overlay'), 8000);
  const saved = await store.load(0);
  checks.day1 = saved.player.day === 1 && saved.player.period === '낮' && !saved.player.dayLabel;
  checks.storyDone = saved.story?.active == null && Boolean(saved.story?.done?.['tutorial-village']);
  checks.rulesReset = !window.__pbl.story.rules.noInjury && !window.__pbl.story.rules.healNoTurn;
  checks.newsAfterStory = Boolean(news);
  info.inventory = saved.inventory;
  if (window.__stopAfterPick) return done();
  // 봄 1일 뉴스를 닫으면 유리의 훈련 튜토리얼 (2026-10-26 보고: 세이브 초기화 뒤 안 뜸)
  for (let i = 0; i < 10 && document.querySelector('.news-overlay'); i++) {
    document.querySelector('.news-overlay [data-news="close"]')?.click();
    await wait(300);
  }
  const yuri = await until(() => /유리/.test(dialog()?.querySelector('.story-dialog-tag')?.textContent ?? '') ? dialog() : null, 15000);
  {
    const data = await import('/src/app/story/storyData.ts');
    const { stories } = await data.loadStories();
    const c = window.__pbl.career;
    info.eligible = stories.map((s) => `${s.id}:${s.trigger.timing}:${data.storyEligible(s, c, s.trigger.timing, s.trigger.event ?? '')}`);
    info.storyState = { ...window.__pbl.story, rules: undefined };
    info.overlays = [...document.querySelectorAll('.day-transition, .sky-dialog-backdrop, .settings-overlay, .home-match-notice, .tactics-dialog, .news-overlay, [class*="popup"]:not([hidden])')].map((n) => n.className).slice(0, 8);
  }
  info.afterNews = { dialog: dialog()?.textContent?.slice(0, 60), running: window.__pbl.story?.running, news: window.__pbl.career?.news && { w: window.__pbl.career.news.lastWeekKey, s: window.__pbl.career.news.lastSeenKey }, day: window.__pbl.career?.player.day, done: Object.keys(window.__pbl.career?.story?.done ?? {}) };
  checks.trainingAfterNews = Boolean(yuri);
  return done();
  } catch (error) {
    info.error = String(error && error.stack || error);
    info.screen = { dialog: dialog()?.textContent?.slice(0, 80), hint: document.querySelector('.story-guide-hint:not([hidden])')?.textContent, farm: Boolean(document.querySelector('#dev-home-screen')), story: window.__pbl.story, career: window.__pbl.career && { day: window.__pbl.career.player.day, flags: window.__pbl.career.flags, active: window.__pbl.career.story?.active } };
    return done();
  }
})();
