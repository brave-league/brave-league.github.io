// starter-flow.setup.js 다음에 (게스트 세이브가 남은 채) 돌린다:
//  - 게스트로 플레이 → 파트너 화면 없이 바로 목장, 세이브 파티의 포켓몬이 서 있다.
//  - 결과를 돌려준 뒤 '세이브 초기화 후 타이틀로'를 누른다 → 새로고침되어 로그인 화면 (캡처).
//  - 세이브가 지워졌는지는 starter-reset.setup.js 로 본다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/starter-return.png 1280 760 검증기록/probe/starter-return.setup.js 2500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const before = await new LocalCareerStore(guestDbName()).load(0);
  result.partner = before?.owned[0]?.speciesKey ?? null;
  checks.hadSave = Boolean(before?.flags.starterChosen);

  document.querySelector('[data-action="guest"]').click();
  let farm = null;
  let sawStarter = false;
  for (let t = 0; t < 160 && !farm; t++) {
    if (document.querySelector('.starter-screen')) sawStarter = true;
    const home = document.querySelector('#dev-home-screen.is-player');
    if (home && !home.hidden) farm = home;
    else await wait(50);
  }
  checks.straightToFarm = Boolean(farm) && !sawStarter;
  await wait(500);
  const mons = farm ? [...farm.querySelectorAll('.dev-home-mon')].map((m) => m.dataset.key) : [];
  result.farmMons = mons;
  checks.partnerOnFarm = mons.length === 1 && mons[0] === result.partner;
  // 결과를 넘긴 뒤 초기화 버튼 (누르면 새로고침되므로 이 스크립트가 끝난 다음에)
  const reset = farm?.querySelector('[data-home-reset]');
  checks.resetButton = Boolean(reset);
  setTimeout(() => reset?.click(), 100);
  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
