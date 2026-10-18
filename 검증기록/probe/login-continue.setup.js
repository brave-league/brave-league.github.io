// 로그인된 세션에서 '이어하기'가 로그인 화면을 걷고 빈 지도 화면을 띄우는지.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-continue.png 1280 720 검증기록/probe/login-continue.setup.js 700
(async () => {
  const login = window.__pbl?.login;
  if (!login) return JSON.stringify({ error: 'login hook 없음' }, null, 2);
  login.showSignedIn({ id: 'test', email: 'test@example.com', displayName: '테스트 트레이너' });
  await new Promise((resolve) => setTimeout(resolve, 80));
  document.querySelector('[data-action="continue"]')?.click();
  await new Promise((resolve) => setTimeout(resolve, 450));
  const stage = document.getElementById('stage');
  const select = document.querySelector('.select');
  const map = document.getElementById('map-screen');
  return JSON.stringify(
    {
      loginRemoved: !document.getElementById('login-screen'),
      bodyLoginOpen: document.body.classList.contains('login-open'),
      bodyMapOpen: document.body.classList.contains('map-open'),
      mapVisible: map ? !map.hidden : false,
      mapBackground: map ? getComputedStyle(map).backgroundImage : null,
      stageVisibility: stage ? getComputedStyle(stage).visibility : null,
      selectVisibility: select ? getComputedStyle(select).visibility : null,
      profile: window.__pbl?.profile ?? null,
    },
    null,
    2,
  );
})();
