// 목장 울타리 옆 띠 다듬기 확인용 캡처: 안쪽 돌출이 있던 4재질(철망·벽돌·철제·밧줄) 소형 목장을 2×2 로 놓고 본다.
// 그림은 scripts/fence-trim.mjs 가 다듬은 public 울타리 PNG 를 그대로 쓴다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/fence-trim.png 1280 760 검증기록/probe/fence-trim.setup.js 1200
(async () => {
  const KEYS = ['pbl-dev-home-v3', 'pbl-dev-home-view-v2', 'pbl-dev-home-facilities-v1'];
  const previous = Object.fromEntries(KEYS.map((key) => [key, localStorage.getItem(key)]));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const result = {};
  try {
    for (const key of KEYS) localStorage.removeItem(key);
    localStorage.setItem('pbl-dev-home-v3', '[]');
    // 지도 가운데(격자 20, 11 근처)에 소형 목장 넷을 맞닿게 놓는다.
    localStorage.setItem(
      'pbl-dev-home-facilities-v1',
      JSON.stringify([
        { id: 'trim-chain', size: 's', fence: 'chain_link', floor: null, col: 14, row: 5 },
        { id: 'trim-brick', size: 's', fence: 'brick', floor: null, col: 20, row: 5 },
        { id: 'trim-iron', size: 's', fence: 'iron', floor: null, col: 14, row: 11 },
        { id: 'trim-rope', size: 's', fence: 'rope', floor: null, col: 20, row: 11 },
      ]),
    );
    document.querySelector('[data-dev-toggle]')?.click();
    document.querySelector('[data-dev="home"]')?.click();
    await wait(2200);
    const root = document.getElementById('dev-home-screen');
    const world = root.querySelector('[data-dev-home-world]');
    const r = root.getBoundingClientRect();
    // 한 칸 줄여 넷이 다 보이게 (세계 1152×1152 가 화면에 들어온다)
    world.dispatchEvent(
      new WheelEvent('wheel', { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, deltaY: 100, bubbles: true, cancelable: true }),
    );
    await wait(800);
    result.facilities = root.querySelectorAll('.home-facilities .home-facility-back').length;
    result.loaded = [...root.querySelectorAll('.home-facilities img')].every((img) => img.complete && img.naturalWidth > 0);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  }
  return result;
})();
