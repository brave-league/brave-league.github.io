// '게스트로 플레이'가 로그인 화면을 걷고 게임 화면을 드러내는지 확인.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-guest.png 1280 720 검증기록/probe/login-guest.setup.js 600
(async () => {
  const guest = document.querySelector('[data-action="guest"]');
  guest?.click();
  await new Promise((resolve) => setTimeout(resolve, 450));
  const stage = document.getElementById('stage');
  const select = document.querySelector('.select');
  return JSON.stringify(
    {
      guestClicked: Boolean(guest),
      loginRemoved: !document.getElementById('login-screen'),
      bodyLoginOpen: document.body.classList.contains('login-open'),
      stageVisibility: stage ? getComputedStyle(stage).visibility : null,
      selectVisible: select ? !select.hidden : false,
    },
    null,
    2,
  );
})();
