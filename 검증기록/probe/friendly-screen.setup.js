// 친선전 E안 화면 검증 (2026-10-21).
// 봄 1주차 토요일(5일) · 주니어 · 6마리 파티/스쿼드 세이브를 만들어 홈 > 배틀 > 친선전을 연다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendly-screen.png 1280 720 검증기록/probe/friendly-screen.setup.js 1200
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

  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));

  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const team = [
    ['0006', 20],
    ['0009', 19],
    ['0003', 20],
    ['0025', 18],
    ['0094', 19],
    ['0149', 20],
  ].map(([key, level]) => {
    const mon = createWildOwned(byKey.get(key), level);
    mon.item = 'leftovers';
    return mon;
  });
  career.owned = team;
  career.party = team.map((mon) => mon.id);
  career.player = { ...career.player, season: 1, day: 6, period: '낮', rank: '주니어', money: 500 };
  career.flags = { ...career.flags, 'friendlySquad:1': team.map((mon) => mon.id).join(',') };
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await until(() => farmEl.querySelector('.home-bubbles'));
  await wait(300);

  // 경기일 낮/황혼: 배틀 탭은 잠기고, 농장 오른쪽 아래 경기 버튼으로 들어간다 (2026-10-22).
  const match = await until(() => document.querySelector('.home-match:not([hidden])'));
  checks.hasMatchButton = Boolean(match);
  match?.click();

  const screen = await until(() => document.querySelector('.friendly-screen'));
  checks.screenOpened = Boolean(screen);
  if (!screen) return done();
  await until(() => document.querySelector('.friendly-motion.is-ready'), 4000);
  await wait(400);

  const cards = [...screen.querySelectorAll('.friendly-card')];
  checks.playerCards = cards.length === 6;
  checks.foeCards = screen.querySelectorAll('.friendly-foe').length === 6;
  checks.typeIcons = screen.querySelectorAll('.friendly-type').length >= 6;
  checks.motion = Boolean(screen.querySelector('.friendly-motion'));

  // 카드 3장 선택 (1·3·5번째) — 화면이 다시 그려지므로 매번 다시 찾는다
  for (const index of [0, 2, 4]) {
    const pick = screen.querySelectorAll('.friendly-card')[index];
    pick?.click();
    await wait(80);
  }
  checks.picked = screen.querySelectorAll('.friendly-card.is-picked').length === 3;
  checks.slots = screen.querySelectorAll('.friendly-slot.is-filled').length === 3;
  checks.orderBadges = [...screen.querySelectorAll('.friendly-card.is-picked .friendly-order')]
    .map((badge) => badge.textContent)
    .join('') === '123';
  checks.startEnabled = !screen.querySelector('.friendly-start')?.disabled;
  checks.trainers = screen.querySelectorAll('.friendly-trainer').length === 2;
  checks.trainerNames = [...screen.querySelectorAll('.friendly-trainer-name')].filter((node) => node.textContent.trim()).length === 2;
  checks.vsTop = Boolean(screen.querySelector('.friendly-vs.is-top'));
  const slotsRect = screen.querySelector('.friendly-slots')?.getBoundingClientRect();
  const instrRect = screen.querySelector('.friendly-instruction')?.getBoundingClientRect();
  checks.instructionBelow = Boolean(slotsRect && instrRect && instrRect.top > slotsRect.bottom - 2);
  checks.noBars = screen.querySelectorAll('.friendly-top .friendly-bar').length === 0;
  checks.noRule = !screen.querySelector('.friendly-rule') && !screen.querySelector('.friendly-lock');
  checks.foeNamesOnly = screen.querySelectorAll('.friendly-foe .friendly-item').length === 0 &&
    screen.querySelectorAll('.friendly-foe .friendly-gender').length === 0;
  const foeLevels = [...screen.querySelectorAll('.friendly-foe .friendly-lv')].map((node) =>
    Number(node.textContent.replace(/[^0-9]/g, '')),
  );
  result.foeLevels = foeLevels;
  checks.foeDropped = foeLevels.length === 6 && foeLevels.every((level) => level >= 1 && level <= 10);
  checks.statusHiddenWhenToday = !screen.querySelector('.friendly-status');
  const focusCard = screen.querySelector('.friendly-card');
  focusCard?.focus();
  const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
  focusCard?.dispatchEvent(tabEvent);
  checks.tabBlocked = tabEvent.defaultPrevented && document.activeElement !== focusCard;
  checks.seriesStrip = Boolean(screen.querySelector('.friendly-series'));
  checks.seriesScore = screen.querySelector('.friendly-series-score')?.textContent === '0승 0패';
  checks.seriesCells = screen.querySelectorAll('.friendly-series-cell').length === 3;
  const itemName = screen.querySelector('.friendly-item-name');
  checks.itemTextSize = Boolean(itemName) && getComputedStyle(itemName).fontSize === '12px';
  const nameEl = screen.querySelector('.friendly-card .friendly-name');
  const lvEl = screen.querySelector('.friendly-card .friendly-lv');
  checks.levelScale = Boolean(nameEl && lvEl) && Math.abs(parseFloat(getComputedStyle(lvEl).fontSize) / parseFloat(getComputedStyle(nameEl).fontSize) - 0.7) < 0.03;

  // 2026-10-25: 카드 안 초상화 왼쪽 [작전], 트레이너 아이콘/이름, 하단 게이지, 리그 이름 중복.
  const tacticButtons = [...screen.querySelectorAll('.friendly-tactics')];
  checks.tacticsButtons = tacticButtons.length === 6;
  checks.tacticsLeftOfPortrait = tacticButtons.every((button) => {
    const face = button.closest('.friendly-card')?.querySelector('.friendly-face');
    if (!face) return false;
    return button.getBoundingClientRect().right <= face.getBoundingClientRect().left + 1;
  });
  checks.tacticsInsideCard = tacticButtons.every((button) => Boolean(button.closest('.friendly-card')));
  const footLeft = screen.querySelector('.friendly-foot-left');
  const progressText = screen.querySelector('.friendly-progress span');
  checks.noExitButton = ![...screen.querySelectorAll('.friendly-ghost')].some((node) => node.textContent?.trim() === '나가기');
  checks.footAligned = Boolean(footLeft) && Math.abs(footLeft.getBoundingClientRect().width - 400) < 1;
  checks.progressTextSize = Boolean(progressText) && getComputedStyle(progressText).fontSize === '12px';
  const trainerFace = screen.querySelector('.friendly-trainer.is-player .friendly-trainer-face');
  const trainerName = screen.querySelector('.friendly-trainer.is-player .friendly-trainer-name');
  checks.trainerIconSize = Boolean(trainerFace) && Math.round(trainerFace.getBoundingClientRect().width) === 88;
  checks.trainerNameSize = Boolean(trainerName) && getComputedStyle(trainerName).fontSize === '30px';
  checks.trainerAtEdge = Boolean(trainerFace) && Math.abs(trainerFace.getBoundingClientRect().left - 20) < 1;
  checks.leagueNameOnce = !screen.querySelector('.friendly-top-date')?.textContent?.includes('리그 리그');

  // 작전 팝업 → 저장 → 세이브 유지, 카드 선택은 안 바뀜.
  const selectedBefore = screen.querySelectorAll('.friendly-card.is-picked').length;
  const firstTactics = tacticButtons[0];
  firstTactics?.click();
  const dialog = await until(() => document.querySelector('.tactics-dialog'));
  checks.tacticsDialog = Boolean(dialog);
  dialog?.querySelector('[data-tactic="range:close"]')?.click();
  dialog?.querySelector('[data-tactic="moves:big"]')?.click();
  dialog?.querySelector('[data-tactic="stance:careful"]')?.click();
  dialog?.querySelector('.tactics-dialog-save')?.click();
  await until(() => !document.querySelector('.tactics-dialog'));
  await wait(120);
  const saved = await store.load(0);
  const firstId = screen.querySelector('.friendly-card')?.dataset.id;
  const savedMon = saved?.owned.find((mon) => mon.id === firstId);
  checks.tacticsSaved = savedMon?.tactics?.range === 'close' && savedMon.tactics.moves === 'big' && savedMon.tactics.stance === 'careful';
  checks.tacticsDoNotToggle = screen.querySelectorAll('.friendly-card.is-picked').length === selectedBefore;

  result.screen = {
    cards: cards.length,
    foes: screen.querySelectorAll('.friendly-foe').length,
    selected: screen.querySelectorAll('.friendly-card.is-picked').length,
    trainers: [...screen.querySelectorAll('.friendly-trainer-name')].map((node) => node.textContent),
    start: screen.querySelector('.friendly-start')?.textContent,
  };
  const box = (node) => {
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  };
  result.debugTop = [...screen.querySelectorAll('.friendly-trainer')].map((node) => ({
    cls: node.className,
    text: node.textContent?.trim(),
    box: box(node),
    face: box(node.querySelector('.friendly-trainer-face')),
  }));
  result.fonts = {
    trainer: trainerName ? getComputedStyle(trainerName).fontSize : null,
    progress: progressText ? getComputedStyle(progressText).fontSize : null,
    progressText: progressText?.textContent,
  };
  result.debugHome = {
    gear: box(document.querySelector('.home-settings')),
    gearText: document.querySelector('.home-settings')?.textContent,
    settingsVisible: document.querySelector('.home-settings')?.checkVisibility?.(),
    at40: document.elementsFromPoint(40, 30).slice(0, 3).map((node) => node.className || node.tagName),
    at220: document.elementsFromPoint(220, 30).slice(0, 3).map((node) => node.className || node.tagName),
  };
  return done();
})();
