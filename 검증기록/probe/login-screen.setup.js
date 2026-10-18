// 로그인 화면(Google 전용) 확인: 배경·로고·Google 버튼·게스트 버튼·법적 링크.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-screen.png 1672 941 검증기록/probe/login-screen.setup.js 1200
(() => {
  const root = document.getElementById('login-screen');
  const logo = document.querySelector('.login-logo');
  const panel = document.querySelector('.login-panel');
  const google = document.querySelector('[data-action="google"]');
  const guest = document.querySelector('[data-action="guest"]');
  const continueButton = document.querySelector('[data-action="continue"]');
  const panelRect = panel?.getBoundingClientRect();
  const logoRect = logo?.getBoundingClientRect();
  const rootStyle = root ? getComputedStyle(root) : null;
  return JSON.stringify(
    {
      exists: Boolean(root),
      authConfigured: root?.dataset.authConfigured ?? null,
      bodyLoginOpen: document.body.classList.contains('login-open'),
      background: rootStyle
        ? {
            image: rootStyle.backgroundImage,
            size: rootStyle.backgroundSize,
            position: rootStyle.backgroundPosition,
          }
        : null,
      logo: logo
        ? {
            loaded: logo.complete && logo.naturalWidth > 0,
            natural: [logo.naturalWidth, logo.naturalHeight],
            rect: logoRect ? [Math.round(logoRect.width), Math.round(logoRect.height)] : null,
            filter: getComputedStyle(logo).filter,
          }
        : null,
      panel: panelRect
        ? { width: Math.round(panelRect.width), height: Math.round(panelRect.height) }
        : null,
      google: google
        ? {
            text: google.textContent.trim(),
            logo: Boolean(google.querySelector('.login-google-logo')),
            hidden: google.hidden,
          }
        : null,
      guest: guest ? { text: guest.textContent.trim(), hidden: guest.hidden } : null,
      continueHidden: continueButton ? continueButton.hidden : null,
      legalLinks: [...document.querySelectorAll('.login-legal a')].map((a) => a.textContent.trim()),
      status: document.querySelector('.login-status')?.textContent.trim() ?? '',
      focused: document.activeElement === google,
    },
    null,
    2,
  );
})();
