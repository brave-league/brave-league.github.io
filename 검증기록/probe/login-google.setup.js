// Google 버튼 동작 확인 (Electron): 데스크톱 앱에서는 웹 로그인 안내가 뜨는지.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-google.png 1280 720 검증기록/probe/login-google.setup.js 500
(async () => {
  const root = document.getElementById('login-screen');
  const google = document.querySelector('[data-action="google"]');
  google?.click();
  await new Promise((resolve) => setTimeout(resolve, 120));
  const status = document.querySelector('.login-status');
  return JSON.stringify(
    {
      configured: root?.dataset.authConfigured ?? null,
      clicked: Boolean(google),
      status: status?.textContent.trim() ?? '',
      isError: status?.classList.contains('is-error') ?? false,
      screenStillOpen: Boolean(document.getElementById('login-screen')),
    },
    null,
    2,
  );
})();
