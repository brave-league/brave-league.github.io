// 2026-11-04 사파리 업그레이드가 새로고침해야 반영되던 버그 (사파리 화면을 맵마다 다시 써서 처음 수치로 굳어 있었다).
// 한 번 들어갔다 나온 뒤 → 업그레이드(볼 증량 · 볼 업그레이드 · 친화력 · 서식지) → 새로고침 없이 다시 들어가면 바로 반영되는지.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/safari-upgrade-live.png 1280 720 검증기록/probe/safari-upgrade-live.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let i = 0; i < ms / 50; i++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    const { createStarterCareer, withUpdatedAt } = await import('/src/app/career.ts');
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    // 스토리 사건이 끼어들지 않게 전부 끝낸 것으로 둔다
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    const done = Object.fromEntries(stories.map((story) => [story.id, { at: 0, count: 1 }]));
    const c = createStarterCareer('하나', window.__pbl.roster.find((e) => e.key === '0004'), new Date(), 'female');
    await new LocalCareerStore(guestDbName()).save(
      withUpdatedAt({
        ...c,
        player: { ...c.player, day: 2, money: 200000 },
        flags: { ...c.flags, tutorialStarted: true, tutorialDone: true },
        story: { active: null, done },
      }),
    );
    document.querySelector('[data-action="guest"]')?.click();
    await until(() => document.querySelector('#dev-home-screen:not([hidden])'), 30000);
    await wait(1200);
    const openLobby = async () => {
      document.querySelector('.home-menu-item[data-menu="outing"] > .home-menu-button')?.click();
      document.querySelector('.home-menu-row[data-item="사파리존"]')?.click();
      return until(() => document.querySelector('[data-map="map_01"] [data-action="enter"]'));
    };
    const enter = async () => {
      (await openLobby())?.click();
      await until(() => document.querySelector('#safari-screen:not([hidden]) .safari-catch-menu'), 15000);
      await wait(800);
      const ui = window.__pbl.safari.catchUi;
      const toggle = document.querySelector('.safari-item[data-toggle="ball"]');
      return {
        count: ui.ballsRemaining,
        type: toggle?.dataset.item,
        label: toggle?.querySelector('.safari-item-name')?.textContent,
        img: toggle?.querySelector('img')?.getAttribute('src'),
        menuItem: document.querySelector('.safari-ball-menu .safari-item')?.dataset.item,
        flee: ui.fleeReduction,
        mons: window.__pbl.safari.mons.length,
      };
    };
    const before = await enter();
    info.before = before;
    checks.beforeDefault = before.count === 3 && before.type === 'pokeball' && before.flee === 0 && before.mons === 5;
    document.querySelector('.home-safari-exit')?.click();
    await until(() => document.querySelector('#dev-home-screen:not([hidden])'), 15000);
    await wait(2500);

    // 업그레이드 (로비 → [업그레이드] → 분류마다 구매)
    await openLobby();
    document.querySelector('[data-action="upgrade"]')?.click();
    await until(() => document.querySelector('.upgrade-dialog-overlay [data-action="upgrade-buy"]'));
    for (const cat of ['balls', 'ballTier', 'friendly', 'habitat']) {
      document.querySelector(`[data-upgrade-cat="${cat}"]`)?.click();
      await wait(150);
      document.querySelector('[data-action="upgrade-buy"]')?.click();
      await wait(400);
    }
    document.querySelector('[data-action="upgrade-dialog-close"]')?.click();
    await wait(300);
    // 로비 닫기 (Esc) 없이 바로 들어간다: 로비에서 [들어가기]
    const enterButton = document.querySelector('[data-map="map_01"] [data-action="enter"]');
    enterButton?.click();
    await until(() => document.querySelector('#safari-screen:not([hidden]) .safari-catch-menu'), 15000);
    await wait(800);
    const ui = window.__pbl.safari.catchUi;
    const toggle = document.querySelector('.safari-item[data-toggle="ball"]');
    const after = {
      count: ui.ballsRemaining,
      type: toggle?.dataset.item,
      label: toggle?.querySelector('.safari-item-name')?.textContent,
      img: toggle?.querySelector('img')?.getAttribute('src'),
      menuItem: document.querySelector('.safari-ball-menu .safari-item')?.dataset.item,
      flee: ui.fleeReduction,
      mons: window.__pbl.safari.mons.length,
    };
    info.after = after;
    checks.ballCountLive = after.count === 4;
    checks.ballTypeLive = after.type === 'greatball' && after.menuItem === 'greatball' && after.label !== before.label && after.img !== before.img;
    checks.fleeLive = after.flee === 5;
    checks.habitatLive = after.mons === 6;
    // 바뀐 볼 버튼으로 들면 슈퍼볼을 든다
    toggle?.click();
    await wait(150);
    checks.holdsNewBall = ui.holding === 'greatball';
    toggle?.click();
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
})();
