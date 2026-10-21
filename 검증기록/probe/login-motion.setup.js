// 로그인 화면 움직이는 배경 검증 (2026-10-20, 자료/ui/web_motion_asset → src/ui/braveMotion.ts)
//  - 캔버스 1672×941 이 로그인 화면을 꽉 채우고, 로고·버튼 판 뒤(z-index −1)·클릭 통과
//  - 그림 둘을 읽어 준비되면 보인다(is-ready), 재생 중, 로그인 화면에는 몬스터볼 없음(ballOpacity 0)
//  - 시간이 흐르면 장면이 바뀐다 (가운데 몬스터볼 둘레·오른쪽 보라 줄 자리 픽셀 비교)
//  - 게스트로 들어가 로그인 화면이 닫히면 장면을 풀고(destroy) 캔버스가 사라진다
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/login-motion.png 1280 760 검증기록/probe/login-motion.setup.js 200
// 캡처용: 파일 앞에 window.__motionProbe = { stop: true, at: 초, glow: 'low' | 'high' }; 를 붙이면 그 시각 장면·후광 세기에서 멈춰 찍는다.
//  - 로고 금빛 후광(2026-10-20): 테두리 모양대로(drop-shadow 세 겹) 3.2초 주기로 숨쉬듯
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };
  const opts = window.__motionProbe ?? {};
  const root = await until(() => document.querySelector('#login-screen'));
  checks.loginShown = Boolean(root);
  if (!root) return done();
  const canvas = root.querySelector('.login-motion');
  checks.canvas = Boolean(canvas);
  const ready = await until(() => canvas?.classList.contains('is-ready'), 20000);
  checks.ready = Boolean(ready);
  checks.resolution = canvas.width === 1672 && canvas.height === 941;
  const r = canvas.getBoundingClientRect();
  const rr = root.getBoundingClientRect();
  checks.fillsScreen = Math.abs(r.left - rr.left) < 1 && Math.abs(r.top - rr.top) < 1 && Math.abs(r.width - rr.width) < 1 && Math.abs(r.height - rr.height) < 1;
  const style = getComputedStyle(canvas);
  checks.behindAndPassThrough = style.zIndex === '-1' && style.pointerEvents === 'none' && parseFloat(style.opacity) > 0.9;
  const scene = window.__pbl?.login?.motion;
  checks.sceneExposed = Boolean(scene);
  // 로그인 화면에는 돌아가는 몬스터볼이 없다 (2026-10-20 사용자 지시, 볼은 로딩 막에만)
  checks.noBall = scene?.options.ballOpacity === 0;
  checks.playing = scene?.playing === true;
  // 로고 금빛 후광: 테두리 모양대로(drop-shadow) 숨쉬듯 세기가 오르내린다
  const logo = root.querySelector('.login-logo');
  const ls = getComputedStyle(logo);
  result.logoAnim = [ls.animationName, ls.animationDuration, ls.animationIterationCount];
  checks.logoGlowAnim = ls.animationName === 'login-logo-breathe' && ls.animationIterationCount === 'infinite';
  checks.logoGlowShape = /drop-shadow/.test(ls.filter) && /255, 2\d\d, \d+/.test(ls.filter);
  {
    // 숨 들이쉰 때(50%)와 내쉰 때(0%)의 후광 세기가 다르다
    const anim = logo.getAnimations().find((x) => x.animationName === 'login-logo-breathe');
    anim.pause();
    anim.currentTime = 0;
    const low = getComputedStyle(logo).filter;
    anim.currentTime = 1600;
    const high = getComputedStyle(logo).filter;
    result.glow = { low, high };
    checks.logoBreathes = low !== high;
    if (opts.glow) anim.currentTime = opts.glow === 'high' ? 1600 : 0;
    else anim.play();
  }
  if (opts.stop) {
    scene.pause();
    scene.seek(opts.at ?? 0);
    await wait(400);
    return done();
  }

  // 두 시점 비교: 0초 와 3초 (볼이 없으니 가운데는 그대로, 줄·입자는 이동)
  const ctx = canvas.getContext('2d');
  const sample = () => {
    // 몬스터볼 띠(가운데에서 오른쪽 반지름 0.3H 근처)와 오른쪽 보라 줄 근처 띠
    const a = ctx.getImageData(836 + 200, 470 - 100, 60, 200).data;
    const b = ctx.getImageData(1150, 300, 300, 300).data;
    return [a, b];
  };
  scene.pause();
  scene.seek(0);
  const [a0, b0] = sample();
  scene.seek(3);
  const [a1, b1] = sample();
  const diff = (x, y) => {
    let d = 0;
    for (let i = 0; i < x.length; i += 4) d += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]);
    return d / (x.length / 4);
  };
  result.diff = { ball: Math.round(diff(a0, a1) * 10) / 10, rails: Math.round(diff(b0, b1) * 10) / 10 };
  checks.centerStill = result.diff.ball < 2;
  checks.railsMove = result.diff.rails > 2;
  scene.play();
  // 재생 중 시간이 흐른다
  const t0 = scene.time;
  await wait(500);
  checks.timeAdvances = scene.time > t0 + 0.3;

  // 게스트로 들어가 목장이 열리면 로그인 화면이 닫히고 장면을 푼다
  // (처음 시작이면 로그인 화면은 파트너 고르기 화면 밑에 남아 있다가 목장이 열릴 때 닫힌다 → 파트너를 고른 세이브로 바로 목장)
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  await store.save(createStarterCareer('게스트', byKey.get('0004')));
  root.querySelector('[data-action="guest"]').click();
  await until(() => document.querySelector('#dev-home-screen:not([hidden])'), 15000);
  await until(() => !document.querySelector('#login-screen'), 3000);
  checks.destroyedOnClose = scene.destroyed === true && scene.playing === false && !document.querySelector('.login-motion');
  return done();
})();
