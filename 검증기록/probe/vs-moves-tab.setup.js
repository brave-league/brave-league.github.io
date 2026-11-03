// 2026-11-03 VS 화면(친선전·리그 출전 선택) [기술] 탭 · 작전의 '시작 기술' 검증.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/vs-moves-tab.png 1280 720 검증기록/probe/vs-moves-tab.setup.js 300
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
  const info = {};
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name) });
  const overlaps = (a, b) => {
    const r = a.getBoundingClientRect();
    const s = b.getBoundingClientRect();
    return r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom;
  };
  try {
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    await until(() => window.__pbl);
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    const career = createStarterCareer('게스트', byKey.get('0004'));
    const team = [['0006', 20], ['0009', 19], ['0003', 20], ['0025', 18], ['0094', 19], ['0149', 20]].map(([key, level]) =>
      createWildOwned(byKey.get(key), level),
    );
    career.owned = team;
    career.party = team.map((mon) => mon.id);
    career.player = { ...career.player, season: 1, day: 6, period: '낮', rank: '주니어', money: 500 };
    career.flags = { ...career.flags, 'friendlySquad:1': team.map((mon) => mon.id).join(',') };
    await store.save(career);

    document.querySelector('[data-action="guest"]').click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
    await until(() => farm.querySelector('.home-bubbles'));
    await wait(300);
    (await until(() => document.querySelector('.home-match:not([hidden])')))?.click();
    const screen = await until(() => document.querySelector('.friendly-screen'));
    await until(() => document.querySelector('.friendly-motion.is-ready'), 4000);
    await wait(400);

    // ---- [기술] 버튼: 카드마다 하나, [작전]·피로 게이지와 겹치지 않는다 ----
    const cards = [...screen.querySelectorAll('.friendly-card')];
    const movesButtons = cards.map((card) => card.querySelector('.moves-open'));
    checks.movesButtonEach = cards.length === 6 && movesButtons.every(Boolean);
    const card0 = cards[0];
    const movesBtn = movesButtons[0];
    const tacticsBtn = card0.querySelector('.tactics-open:not(.moves-open)');
    const gauge = card0.querySelector('.friendly-main');
    info.rects = [movesBtn, tacticsBtn].map((n) => n && JSON.stringify(n.getBoundingClientRect()));
    checks.movesLeftOfTactics = movesBtn.getBoundingClientRect().right <= tacticsBtn.getBoundingClientRect().left;
    checks.noOverlapTactics = !overlaps(movesBtn, tacticsBtn);
    const mainRect = gauge.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(gauge).paddingRight);
    checks.gaugeClear = mainRect.right - pad <= movesBtn.getBoundingClientRect().left + 1;
    // 버튼을 눌러도 카드가 선택되지 않는다
    const pickedBefore = card0.classList.contains('is-picked');

    // ---- 기술 팝업 ----
    movesBtn.click();
    const dialog = await until(() => document.querySelector('.moves-dialog'));
    checks.dialogOpened = Boolean(dialog);
    const rows = [...document.querySelectorAll('.moves-dialog-row')];
    info.rows = rows.map((row) => row.textContent);
    checks.rowsMatchMoves = rows.length === team[0].moves.length && rows.every((row, i) => row.dataset.move === team[0].moves[i]);
    checks.cardNotToggled = document.querySelector('.friendly-card')?.classList.contains('is-picked') === pickedBefore;
    // 마우스를 올리면 설명
    rows[0].dispatchEvent(new MouseEvent('mouseenter'));
    const tip = document.querySelector('.move-tip');
    checks.hoverTip = Boolean(tip) && !tip.hidden && tip.querySelector('.move-tip-desc')?.textContent.length > 5;
    info.tip = tip?.textContent;
    rows[0].dispatchEvent(new MouseEvent('mouseleave'));
    checks.hoverTipHides = tip.hidden;
    // 손가락으로 꾹 누르면 설명, 떼면 닫힌다
    const touch = (type) => rows[1].dispatchEvent(new PointerEvent(type, { pointerType: 'touch', bubbles: true }));
    touch('pointerdown');
    await wait(150);
    checks.shortPressNoTip = tip.hidden;
    await wait(400);
    checks.longPressTip = !tip.hidden && tip.textContent.includes(window.__pbl.data.moves[team[0].moves[1]].ko);
    touch('pointerup');
    checks.releaseHides = tip.hidden;
    // 터치 뒤 흉내 mouseenter 는 무시
    rows[1].dispatchEvent(new MouseEvent('mouseenter'));
    checks.emulatedMouseIgnored = tip.hidden;
    // 다른 기술 하나 더 눌러 두고 캡처용으로 띄워 둔다는 아래에서
    document.querySelector('.moves-dialog .tactics-dialog-close').click();
    checks.dialogClosed = !document.querySelector('.moves-dialog');

    // ---- 작전: 시작 기술 ----
    tacticsBtn.click();
    const tdialog = await until(() => document.querySelector('.tactics-dialog:not(.moves-dialog)'));
    const openerButtons = [...tdialog.querySelectorAll('[data-tactic^="opener:"]')];
    info.opener = openerButtons.map((b) => b.textContent);
    checks.openerGroup = openerButtons.length === team[0].moves.length + 1 && openerButtons[0].getAttribute('aria-pressed') === 'true';
    const pick = team[0].moves[2];
    tdialog.querySelector(`[data-tactic="opener:${pick}"]`).click();
    checks.openerPressed = tdialog.querySelector(`[data-tactic="opener:${pick}"]`).getAttribute('aria-pressed') === 'true';
    tdialog.querySelector('.tactics-dialog-save').click();
    await until(() => !document.querySelector('.tactics-dialog'));
    await wait(300);
    const saved = (await store.load(0))?.owned?.find((mon) => mon.id === team[0].id);
    info.savedTactics = saved?.tactics;
    checks.openerSaved = saved?.tactics?.opener === pick;
    // 다시 열면 고른 값이 눌려 있다
    tacticsBtn.click();
    const again = await until(() => document.querySelector('.tactics-dialog'));
    checks.openerReopen = again.querySelector(`[data-tactic="opener:${pick}"]`)?.getAttribute('aria-pressed') === 'true';
    again.querySelector('.tactics-dialog-close').click();

    // 캡처: 기술 팝업 + 툴팁
    movesBtn.click();
    await until(() => document.querySelector('.moves-dialog-row'));
    document.querySelectorAll('.moves-dialog-row')[0].dispatchEvent(new MouseEvent('mouseenter'));
    await wait(200);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
