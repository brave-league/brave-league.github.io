// 홍보 영상: 로그인 화면의 움직이는 배경만 (사이트 첫 화면 뒤에 깐다 — 판·로고·버튼·접속자 수는 가린다). PBL_SHOW_LOGIN=1 로 찍는다.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const style = document.createElement('style');
  style.textContent = '.login-dev,.login-panel,.login-logo,.login-topbar,.login-links,.login-settings,.login-fan-notice,.login-hero img{visibility:hidden!important}';
  document.head.append(style);
  for (let t = 0; t < 200 && !document.querySelector('.login-panel'); t++) await wait(50);
  await wait(2500);
  return { ok: Boolean(document.querySelector('.login-panel')) };
})();
