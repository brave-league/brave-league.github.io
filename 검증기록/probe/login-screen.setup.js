// 로그인 화면(비주얼) 확인: 배경 그림·로고·판·버튼·포커스가 의도대로 떠 있는지.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-screen.png 1672 941 검증기록/probe/login-screen.setup.js 1200
(() => {
  const root = document.getElementById('login-screen');
  const logo = document.querySelector('.login-logo');
  const panel = document.querySelector('.login-panel');
  const buttons = [...document.querySelectorAll('.login-button')].map((button) => button.textContent.trim());
  const id = document.getElementById('login-id');
  const panelRect = panel?.getBoundingClientRect();
  const logoRect = logo?.getBoundingClientRect();
  const rootStyle = root ? getComputedStyle(root) : null;
  const logoStyle = logo ? getComputedStyle(logo) : null;
  return JSON.stringify(
    {
      exists: Boolean(root),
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
            filter: logoStyle?.filter,
          }
        : null,
      panel: panelRect
        ? {
            width: Math.round(panelRect.width),
            height: Math.round(panelRect.height),
            border: getComputedStyle(panel).borderColor,
          }
        : null,
      buttons,
      focused: document.activeElement === id,
    },
    null,
    2,
  );
})();
