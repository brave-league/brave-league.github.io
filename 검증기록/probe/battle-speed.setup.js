// 배틀 배속 검증:
//  - 아래 중앙(양옆 교체 쿨타임과 같은 세로값)에 타이머 그림 박스
//  - 세이브에서 읽은 값(2배)으로 시작, 클릭마다 1.5 → 2 → 2.5 → 1배 순환
//  - 바꾼 값이 세이브에 남고, 실제 게임 틱이 빨라진다
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/battle-speed.png 1280 760 검증기록/probe/battle-speed.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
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
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0001'));
  career.owned.push(createStarterOwned(byKey.get('0004')));
  career.party = career.owned.map((mon) => mon.id);
  career.player.battleSpeed = 2;
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  farm.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
  await until(() => farm.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]'));
  farm.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]').click();
  await until(() => document.querySelectorAll('.sky-choice[data-tier]').length === 9);
  document.querySelector('.sky-choice[data-tier="intermediate-1"]').click();
  await until(() => document.querySelectorAll('.sky-mon-card').length === 2);
  [...document.querySelectorAll('.sky-mon-card')][0].click();
  await wait(50);
  [...document.querySelectorAll('.sky-mon-card')][1].click();
  await wait(50);
  document.querySelector('[data-action="start"]').click();
  const game = await until(() => (window.__pbl.game?.teams?.[0]?.length === 2 ? window.__pbl.game : null), 20000);
  checks.battleStarted = Boolean(game);
  if (!game) return done();

  const button = await until(() => document.querySelector('.battle-speed:not([hidden])'));
  checks.buttonShown = Boolean(button);
  checks.startsSavedSpeed = button?.textContent.includes('2배') && window.__pbl.battleSpeed === 2;
  const field = document.getElementById('field').getBoundingClientRect();
  const cooldown = document.querySelector('.strip-cooldown').getBoundingClientRect();
  const box = button.getBoundingClientRect();
  result.rects = {
    field: [field.left, field.top, field.width, field.height],
    box: [box.left, box.top, box.width, box.height],
    cooldownBottom: cooldown.bottom,
  };
  checks.bottomCenter =
    Math.abs(box.left + box.width / 2 - (field.left + field.width / 2)) <= 2 &&
    Math.abs(box.bottom - cooldown.bottom) <= 3;
  checks.timerArt = button.querySelector('.battle-speed-bg')?.getAttribute('src')?.includes('/hud07/timer.png');

  // 2 → 2.5 → 1 → 1.5 → 2 → 2.5
  button.click();
  await wait(100);
  checks.cycleTo25 = button.textContent.includes('2.5배') && window.__pbl.battleSpeed === 2.5;
  await wait(200);
  const saved25 = await store.load(0);
  checks.savedSpeed = saved25?.player.battleSpeed === 2.5;
  button.click();
  await wait(100);
  checks.cycleTo1 = button.textContent.includes('1배') && window.__pbl.battleSpeed === 1;
  // 1배에서 틱 증가량
  const t1 = game.tick;
  await wait(500);
  const d1 = game.tick - t1;
  button.click();
  button.click();
  button.click();
  await wait(100);
  checks.cycleBackTo25 = button.textContent.includes('2.5배') && window.__pbl.battleSpeed === 2.5;
  // 2.5배에서 틱 증가량
  const t25 = game.tick;
  await wait(500);
  const d25 = game.tick - t25;
  result.ticks = { one: d1, twoFive: d25 };
  checks.speedAffectsTicks = d25 > d1 * 1.8;
  const savedFinal = await store.load(0);
  checks.savedFinal = savedFinal?.player.battleSpeed === 2.5;

  return done();
})();
