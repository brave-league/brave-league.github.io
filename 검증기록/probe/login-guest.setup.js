// '게스트로 플레이'가 로그인 화면을 걷고 빈 지도 화면을 띄우는지 확인.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-guest.png 1280 720 검증기록/probe/login-guest.setup.js 700
(async () => {
  const guest = document.querySelector('[data-action="guest"]');
  guest?.click();
  await new Promise((resolve) => setTimeout(resolve, 450));
  const stage = document.getElementById('stage');
  const select = document.querySelector('.select');
  const map = document.getElementById('map-screen');
  return JSON.stringify(
    {
      guestClicked: Boolean(guest),
      loginRemoved: !document.getElementById('login-screen'),
      bodyLoginOpen: document.body.classList.contains('login-open'),
      bodyMapOpen: document.body.classList.contains('map-open'),
      mapVisible: map ? !map.hidden : false,
      mapBackground: map ? getComputedStyle(map).backgroundImage : null,
      stageVisibility: stage ? getComputedStyle(stage).visibility : null,
      selectVisibility: select ? getComputedStyle(select).visibility : null,
    },
    null,
    2,
  );
})();
