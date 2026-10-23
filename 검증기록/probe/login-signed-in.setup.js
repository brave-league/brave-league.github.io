// 로그인된 세션 UI 확인: '이어하기'·'로그아웃'이 보이고 게스트/Google/다른 계정이 숨는지 (2026-10-23).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-signed-in.png 1280 720 검증기록/probe/login-signed-in.setup.js 700
(async () => {
  const login = window.__pbl?.login;
  if (!login) return JSON.stringify({ error: 'login hook 없음' }, null, 2);
  // 실제 Supabase 세션 없이 화면 상태만 확인한다 (테스트 전용).
  login.showSignedIn({ id: 'test', email: 'test@example.com', displayName: '테스트 트레이너' });
  await new Promise((resolve) => setTimeout(resolve, 120));
  const continueButton = document.querySelector('[data-action="continue"]');
  const switchButton = document.querySelector('[data-action="switch"]');
  const google = document.querySelector('[data-action="google"]');
  const guest = document.querySelector('[data-action="guest"]');
  const logout = document.querySelector('[data-action="logout"]');
  return JSON.stringify(
    {
      continueHidden: continueButton?.hidden ?? null,
      continueText: continueButton?.textContent.trim() ?? '',
      switchHidden: switchButton?.hidden ?? null,
      googleHidden: google?.hidden ?? null,
      guestHidden: guest?.hidden ?? null,
      logoutHidden: logout?.hidden ?? null,
      logoutText: logout?.textContent.trim() ?? '',
      lead: document.querySelector('.login-lead')?.textContent.trim() ?? '',
    },
    null,
    2,
  );
})();
