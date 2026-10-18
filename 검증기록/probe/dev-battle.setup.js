// 로그인 화면 DEV 버튼 → 배틀 시뮬레이터(기존 선택/배틀 화면)로 들어가는지 확인.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-battle.png 1280 760 검증기록/probe/dev-battle.setup.js 600
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const toggle = document.querySelector('[data-dev-toggle]');
  toggle?.click();
  const menu = document.querySelector('.login-dev-menu');
  const battleOption = document.querySelector('[data-dev="battle"]');
  const menuOpen = Boolean(menu && !menu.hidden);
  battleOption?.click();
  await wait(400);

  const map = document.getElementById('map-screen');
  const home = document.getElementById('dev-home-screen');
  const stage = document.getElementById('stage');
  const select = document.querySelector('.select');
  const checks = {
    devButton: Boolean(toggle),
    menuOpen,
    battleOption: Boolean(battleOption),
    loginRemoved: !document.getElementById('login-screen'),
    bodyLoginOpen: !document.body.classList.contains('login-open'),
    bodyMapOpen: !document.body.classList.contains('map-open'),
    mapSceneRemoved: !map,
    // DEV 홈 화면은 홈 메뉴를 골라야 동적 import 로 만들어지므로, 없으면 숨김으로 본다.
    devHomeHidden: !home || home.hidden,
    stageVisible: stage ? getComputedStyle(stage).visibility === 'visible' : false,
    selectVisible: select ? getComputedStyle(select).visibility === 'visible' : false,
    noGuestStore: !window.__pbl?.careerStore,
  };
  return JSON.stringify(
    {
      checks,
      failed: Object.entries(checks)
        .filter(([, ok]) => !ok)
        .map(([name]) => name),
      pass: Object.values(checks).every(Boolean),
    },
    null,
    2,
  );
})();
