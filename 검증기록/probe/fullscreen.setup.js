// 로그인 화면 [전체화면] 버튼 검증 (2026-10-21, src/ui/fullscreen.ts · loginScreen.ts · PWA manifest)
//  - 오른쪽 위 끝에 '전체화면' 버튼, 누르면 전체화면·글자 '창 모드', 다시 누르면 원래대로
//  - (일렉트론 executeJavaScript 의 userGesture 로 사용자 동작으로 인정받는다)
//  - manifest(전체화면·가로)·아이콘 3개·iOS 메타
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/fullscreen.png 1280 760 검증기록/probe/fullscreen.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const button = document.querySelector('#login-screen .login-fullscreen');
  checks.buttonShown = Boolean(button) && !button.hidden && button.textContent === '전체화면';
  if (button) {
    const r = button.getBoundingClientRect();
    const k = document.body.getBoundingClientRect().width / 1280;
    const b = document.body.getBoundingClientRect();
    result.pos = { right: Math.round((b.right - r.right) / k), top: Math.round((r.top - b.top) / k) };
    checks.topRight = result.pos.right < 30 && result.pos.top < 30;
    const changed = () => new Promise((resolve) => document.addEventListener('fullscreenchange', resolve, { once: true }));
    let next = changed();
    button.click();
    await Promise.race([next, wait(2000)]);
    checks.entersFullscreen = Boolean(document.fullscreenElement) && button.textContent === '창 모드';
    next = changed();
    button.click();
    await Promise.race([next, wait(2000)]);
    checks.exitsFullscreen = !document.fullscreenElement && button.textContent === '전체화면';
  }
  const manifest = await (await fetch(document.querySelector('link[rel="manifest"]').href)).json();
  checks.manifest = manifest.display === 'fullscreen' && manifest.orientation === 'landscape' && manifest.icons.length === 3;
  const icons = await Promise.all(manifest.icons.map((icon) => fetch(new URL(icon.src, document.querySelector('link[rel="manifest"]').href)).then((res) => res.ok)));
  checks.icons = icons.every(Boolean);
  checks.iosMeta = Boolean(document.querySelector('meta[name="apple-mobile-web-app-capable"][content="yes"]')) && Boolean(document.querySelector('link[rel="apple-touch-icon"]'));
  // PC(마우스)에서는 왼쪽 위 '다시 켜기' 버튼·첫 터치 전체화면이 없다
  checks.noMobileButtonOnPc = !document.querySelector('.fullscreen-button');
  result.checks = checks;
  result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  return result;
})();
