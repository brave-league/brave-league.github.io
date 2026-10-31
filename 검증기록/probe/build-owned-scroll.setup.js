// 2026-10-31 사용자: 건축 모드 가구의 맨 첫 탭 = '보유중', 기본으로 보여 준다. 바닥 탭은 그대로.
// 목록에서 카드를 골라도 판/가구 목록 스크롤이 맨 위로 돌아가지 않아야 한다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/build-owned-scroll.png 1280 720 검증기록/probe/build-owned-scroll.setup.js 600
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
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { FURNITURE } = await import('/src/app/furnitureCatalog.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.story = {
      active: null,
      done: Object.fromEntries(
        ['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [
          id,
          { at: 0, count: 1 },
        ]),
      ),
    };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 50000 };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    // 여러 분류에 걸쳐 40종을 보관함에 넣어, '보유중'과 스크롤을 함께 확인한다.
    const ownedIds = FURNITURE.slice(0, 40).map((def) => def.id);
    c.decor = {
      ...c.decor,
      owned: Object.fromEntries(ownedIds.map((id) => [id, 2])),
      placed: [],
      floors: {},
    };

    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(1500);
    for (let i = 0; i < 6; i++) {
      document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
      await wait(150);
    }

    const openBuild = async () => {
      farmEl.querySelector('[data-home-hammer]').click();
      await until(() => farmEl.querySelector('[data-build-tab="decor"]'), 5000);
      farmEl.querySelector('[data-build-tab="decor"]').click();
      await until(() => farmEl.querySelector('.player-build-cats'), 5000);
    };
    await openBuild();

    const chips = [...farmEl.querySelectorAll('.player-build-cat')];
    info.chips = chips.map((chip) => chip.textContent);
    info.ownedIds = ownedIds.length;
    checks.topTabsUnchanged =
      [...farmEl.querySelectorAll('[data-build-tab]')].map((tab) => tab.textContent).join() === '울타리,바닥,가구';
    checks.ownedFirst = chips[0]?.textContent === '보유중' && chips[0].classList.contains('is-active');
    const cards = () => [...farmEl.querySelectorAll('.player-build-furn')];
    checks.ownedOnly =
      cards().length === ownedIds.length &&
      cards().every((card) => !card.classList.contains('is-unowned') && /×[1-9]/.test(card.querySelector('.player-build-badge')?.textContent ?? ''));
    info.ownedCards = cards().length;

    // 목록을 내린 뒤 마지막 카드를 골라도 스크롤이 맨 위로 돌아가지 않아야 한다.
    const panel = farmEl.querySelector('.player-build');
    const list = farmEl.querySelector('.player-build-furniture');
    list.scrollTop = 120;
    panel.scrollTop = 30;
    const listBefore = list.scrollTop;
    const panelBefore = panel.scrollTop;
    cards()[cards().length - 1].click();
    await wait(200);
    const listAfter = farmEl.querySelector('.player-build-furniture')?.scrollTop ?? -1;
    info.scroll = { listBefore, listAfter, panelBefore, panelAfter: panel.scrollTop };
    checks.listScrollKept = listAfter === listBefore;
    checks.panelScrollKept = panel.scrollTop === panelBefore;
    checks.selectedAfterScroll = farmEl.querySelector('.player-build-furn.is-selected')?.dataset.item === ownedIds[ownedIds.length - 1];

    // 분류를 바꾸면 새 목록의 처음부터 (탭·분류 이동은 예외).
    farmEl.querySelector('.player-build-cat[data-category="매트"]')?.click();
    await wait(150);
    checks.categoryResetsList = (farmEl.querySelector('.player-build-furniture')?.scrollTop ?? -1) === 0;

    // 바닥 탭은 예전 그대로: 분류 칩 없이 바닥 테마 목록.
    farmEl.querySelector('[data-build-tab="floor"]').click();
    await wait(200);
    checks.floorUnchanged =
      [...farmEl.querySelectorAll('[data-build-tab]')].map((tab) => tab.textContent).join() === '울타리,바닥,가구' &&
      !farmEl.querySelector('.player-build-cat') &&
      farmEl.querySelectorAll('.player-build-floor').length === 28;

    // 다시 건축 모드에 들어오면 가구는 '보유중'부터.
    farm.setBuildOpen(false);
    await wait(250);
    await openBuild();
    checks.defaultAfterReopen =
      farmEl.querySelector('.player-build-cat')?.textContent === '보유중' &&
      farmEl.querySelector('.player-build-cat')?.classList.contains('is-active') === true;

    // 캡처는 '보유중' 목록이 보이게 둔다.
    farmEl.querySelector('.player-build-furniture').scrollTop = 0;
    await wait(100);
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
