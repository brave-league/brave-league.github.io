// starter-return.setup.js('세이브 초기화 후 타이틀로') 다음에 돌린다: 게스트 세이브가 없고,
// 게스트로 플레이하면 다시 '어떤 파트너를 고를까?'가 뜨는지 본다 (캡처는 그 화면).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/starter-reset.png 1280 760 검증기록/probe/starter-reset.setup.js 600
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  checks.saveDeleted = (await new LocalCareerStore(guestDbName()).load(0)) === null;
  checks.loginShown = Boolean(document.querySelector('.login-screen'));
  document.querySelector('[data-action="guest"]').click();
  let screen = null;
  for (let t = 0; t < 160 && !screen; t++) {
    screen = document.querySelector('.starter-screen');
    if (!screen) await wait(50);
  }
  checks.starterAgain = Boolean(screen);
  return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name) };
})();
