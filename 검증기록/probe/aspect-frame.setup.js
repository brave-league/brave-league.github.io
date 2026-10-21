// 앱 전체 1280×720 화면 검증: 창 크기·비율과 무관하게 body(1280×720 고정)가 창에 맞게 통째로
// 확대·축소되어 16:9 로 가운데 놓이고, 로그인·배틀 무대·홈 UI 가 그 화면을 채우며 요소 비율이 같은지 본다.
// 창 크기를 바꿔 여러 번 돌리고, uiRatio(로그인 판 너비 ÷ 화면 너비)가 모든 크기에서 같은지 비교한다.
// 실행 (로그인 화면 → DEV 홈 UI 까지 확인):
//   $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/aspect-wide.png 1500 650 검증기록/probe/aspect-frame.setup.js 800
//   $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/aspect-tall.png 900 1000 검증기록/probe/aspect-frame.setup.js 800
//   $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/aspect-tiny.png 330 260 검증기록/probe/aspect-frame.setup.js 800
// 배틀 무대만 (로그인 건너뜀):
//   npx electron scripts/shot-main.cjs 검증기록/probe/aspect-battle.png 1500 650 검증기록/probe/aspect-frame.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10);
  };
  const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 1);

  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const frame = box(document.body);
  const [fx, fy, fw, fh] = frame;
  result.viewport = [vw, vh];
  result.frame = frame;
  checks.frameIs16by9 = Math.abs(fw / fh - 16 / 9) < 0.01;
  // 한쪽 변은 창을 꽉 채우고, 다른 쪽은 남는 만큼 양쪽에 같은 띠가 생긴다.
  checks.frameFitsWindow = (Math.abs(fw - vw) <= 1 && fh <= vh + 1) || (Math.abs(fh - vh) <= 1 && fw <= vw + 1);
  checks.frameCentered = Math.abs(fx - (vw - fw - fx)) <= 1 && Math.abs(fy - (vh - fh - fy)) <= 1;
  checks.barsBlack = getComputedStyle(document.documentElement).backgroundColor === 'rgb(0, 0, 0)';
  // 안쪽은 언제나 1280×720 으로 그리고, 배율만 창에 맞춘다.
  result.logical = [document.body.offsetWidth, document.body.offsetHeight];
  result.scale = Math.round((fw / document.body.offsetWidth) * 10000) / 10000;
  checks.logical1280x720 = result.logical[0] === 1280 && result.logical[1] === 720;
  checks.scaleMatchesWindow = Math.abs(result.scale - Math.min(vw / 1280, vh / 720)) < 0.002;

  const stage = document.getElementById('stage');
  result.stage = box(stage);
  checks.stageFillsFrame = same(result.stage, frame);

  const login = document.getElementById('login-screen');
  if (login) {
    result.login = box(login);
    checks.loginFillsFrame = same(result.login, frame);
    // 창이 아무리 작아도 로그인 판이 잘리거나 스크롤되지 않고, 화면 대비 크기가 같다.
    checks.loginNoScroll = login.scrollHeight <= login.clientHeight + 1 && login.scrollWidth <= login.clientWidth + 1;
    const panel = document.querySelector('.login-panel');
    const pr = panel.getBoundingClientRect();
    result.uiRatio = [pr.width / fw, pr.height / fh, (pr.left - fx) / fw, (pr.top - fy) / fh].map((v) => Math.round(v * 10000) / 10000);

    // DEV → 홈 UI 로 들어가 홈 화면도 액자를 채우는지, 포켓몬을 끌면 포인터를 따라가는지 본다.
    document.querySelector('[data-dev-toggle]')?.click();
    document.querySelector('[data-dev="home"]')?.click();
    await wait(800);
    const home = document.getElementById('dev-home-screen');
    result.home = home && box(home);
    checks.homeFillsFrame = Boolean(home) && same(result.home, frame);
    checks.homeBarsStillBlack = getComputedStyle(document.documentElement).backgroundColor === 'rgb(0, 0, 0)';

    const loadButton = document.querySelector('.dev-home-load');
    result.loadButton = loadButton && box(loadButton);
    // 우측 상단 버튼이 창이 아니라 액자의 우측 상단에 붙는다.
    checks.loadButtonInsideFrame =
      Boolean(loadButton) && result.loadButton[0] + result.loadButton[2] <= fx + fw && result.loadButton[1] >= fy;

    // 포켓몬 하나를 놓고 액자 안 한 점으로 끌어 본다 (창 좌표 → 액자 백분율 변환 확인).
    const KEY = 'pbl-dev-home-v3';
    const previous = localStorage.getItem(KEY);
    document.querySelector('[data-dev-home="open-picker"]')?.click();
    await wait(400);
    document.querySelector('.dev-home-pick')?.click();
    await wait(400);
    const mon = [...document.querySelectorAll('.dev-home-mon')].pop();
    if (mon) {
      const r = mon.getBoundingClientRect();
      const sx = r.left + r.width / 2;
      const sy = r.top + r.height / 2;
      const tx = fx + fw * 0.3;
      const ty = fy + fh * 0.6;
      const opts = { bubbles: true, cancelable: true, pointerId: 7, button: 0, buttons: 1, isPrimary: true };
      mon.dispatchEvent(new PointerEvent('pointerdown', { ...opts, clientX: sx, clientY: sy }));
      window.dispatchEvent(new PointerEvent('pointermove', { ...opts, clientX: tx, clientY: ty }));
      const after = mon.getBoundingClientRect();
      result.dragCenter = [after.left + after.width / 2, after.top + after.height / 2].map(Math.round);
      result.dragTarget = [tx, ty].map(Math.round);
      checks.dragFollowsPointer =
        Math.abs(after.left + after.width / 2 - tx) <= 2 && Math.abs(after.top + after.height / 2 - ty) <= 2;
      window.dispatchEvent(new PointerEvent('pointerup', { ...opts, buttons: 0, clientX: tx, clientY: ty }));
    } else {
      checks.dragFollowsPointer = false;
    }
    if (previous === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, previous);
  }

  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
