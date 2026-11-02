// 2026-11-02 버그 제보: 탐험 보내기·트레이닝에서 포켓몬을 체크할 때마다 목록이 맨 위로 올라간다.
// 목록을 내린 뒤 아래쪽 포켓몬을 체크·해제해도 스크롤 위치가 그대로인지 본다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/pick-scroll-keep.png 1280 720 검증기록/probe/pick-scroll-keep.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 20; t++) {
      const value = await fn();
      if (value) return value;
      await wait(20);
    }
    return null;
  };
  const checks = {};
  const info = {};
  /** node 를 품은 가장 가까운 세로 스크롤 상자 */
  const scroller = (node) => {
    for (let at = node?.parentElement; at; at = at.parentElement) {
      if (at.scrollHeight > at.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
    }
    return null;
  };
  /** 목록을 내리고, 화면에 보이는 아래쪽 칸을 눌러 체크·해제한 뒤 스크롤이 그대로인지 */
  const keepsScroll = async (name, selector) => {
    const rows = [...document.querySelectorAll(selector)];
    const box = scroller(rows[0]);
    if (!box) {
      info[name] = { rows: rows.length, box: null };
      return false;
    }
    box.scrollTop = box.scrollHeight;
    await wait(80);
    const top = box.scrollTop;
    const tops = [];
    for (let i = 0; i < 2; i++) {
      // 다시 그려지므로 매번 새로 찾는다. 스크롤 상자 안 아래쪽에서 누를 수 있는 칸
      const list = [...document.querySelectorAll(selector)].filter((row) => !row.disabled && !row.classList.contains('is-disabled'));
      const target = list[list.length - 1 - i];
      target?.click();
      await wait(120);
      tops.push(scroller(document.querySelector(selector))?.scrollTop ?? -1);
    }
    info[name] = { rows: rows.length, top, tops };
    return top > 0 && tops.every((value) => Math.abs(value - top) <= 2);
  };
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
    const career = createStarterCareer('게스트', byKey.get('0004'));
    const keys = window.__pbl.roster.slice(0, 30).map((entry) => entry.key);
    for (const key of keys) career.owned.push(createStarterOwned(byKey.get(key)));
    career.party = career.owned.map((mon) => mon.id);
    career.player = { ...career.player, day: 3, period: '낮', money: 60000 };
    career.training = { gear: 0, safety: 0, space: 2 };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(career);
    document.querySelector('[data-action="guest"]')?.click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
    await wait(300);
    const menu = farm.querySelector('.home-menu');

    // 탐험
    menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
    await wait(50);
    menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="탐험"]').click();
    await until(() => document.querySelector('.explore-card'));
    document.querySelectorAll('.explore-card')[1].click();
    await until(() => document.querySelector('.explore-member'));
    await wait(150);
    checks.exploreKeepsScroll = await keepsScroll('explore', '.explore-member');
    document.querySelector('[data-action="explore-close"]')?.click();
    await wait(300);

    // 트레이닝
    menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-button').click();
    await wait(50);
    menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="트레이닝"]').click();
    await until(() => document.querySelector('.sky-scene.is-training .sky-mon-card'));
    await wait(250);
    checks.trainingKeepsScroll = await keepsScroll('training', '.sky-scene.is-training .sky-mon-card');
    info.trainingSelected = window.__pbl.training?.state().selectedIds.length;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
