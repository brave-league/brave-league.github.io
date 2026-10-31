// 구글 계정으로 옮겨진(movedToAccount) 게스트 세이브로 게스트 로그인 복구가 되는지 확인.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/guest-moved-login.png 1280 720 검증기록/probe/guest-moved-login.setup.js 800
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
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
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
    const career = createStarterCareer('복구테스트', byKey.get('0004'));
    career.flags = { ...career.flags, tutorialDone: true, exploredOnce: true, movedToAccount: '2026-10-31T00:00:00.000Z' };
    career.story = { active: null, done: {} };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(career);
    const guestButton = document.querySelector('[data-action="guest"]');
    checks.guestButton = Boolean(guestButton);
    guestButton?.click();
    const first = await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000);
    info.firstDialog = document.querySelector('.sky-dialog')?.textContent ?? '';
    first?.click();
    await wait(300);
    const second = await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 5000);
    info.secondDialog = document.querySelector('.sky-dialog')?.textContent ?? '';
    second?.click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 20000);
    checks.entered = Boolean(farm);
    const saved = await store.load(0);
    info.flags = saved?.flags ?? null;
    checks.movedCleared = !saved?.flags?.movedToAccount;
    if (farm) {
      for (let i = 0; i < 6; i++) {
        document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
        await wait(150);
      }
    }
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
