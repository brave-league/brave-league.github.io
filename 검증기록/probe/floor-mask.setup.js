// 목장 바닥 마스크 확인용 캡처: 철망·철제·밧줄·목재 소형 목장에 진한 바닥(물·불꽃)을 깔아, 울타리 밖으로 바닥이 안 보이는지 본다.
// 바닥은 scripts/fence-trim.mjs 가 만든 울타리 모양 마스크(mask_<px>.png)로 잘린다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/floor-mask.png 1280 760 검증기록/probe/floor-mask.setup.js 1200
(async () => {
  const KEYS = ['pbl-dev-home-v3', 'pbl-dev-home-view-v2', 'pbl-dev-home-facilities-v1'];
  const previous = Object.fromEntries(KEYS.map((key) => [key, localStorage.getItem(key)]));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const result = {};
  try {
    for (const key of KEYS) localStorage.removeItem(key);
    localStorage.setItem('pbl-dev-home-v3', '[]');
    // 지도 가운데(격자 20, 11 근처)에 소형 목장 넷을 한 칸씩 띄워 놓는다 (사이로 바닥이 새는지 보이게).
    localStorage.setItem(
      'pbl-dev-home-facilities-v1',
      JSON.stringify([
        { id: 'mask-chain', size: 's', fence: 'chain_link', floor: 'water', col: 14, row: 5 },
        { id: 'mask-iron', size: 's', fence: 'iron', floor: 'fire', col: 21, row: 5 },
        { id: 'mask-rope', size: 's', fence: 'rope', floor: 'water', col: 14, row: 12 },
        { id: 'mask-wood', size: 's', fence: 'wood', floor: 'fire', col: 21, row: 12 },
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
    const floors = [...root.querySelectorAll('.home-facilities .home-facility-floor')];
    result.floors = floors.length;
    result.floorMasks = floors.map((img) => getComputedStyle(img).webkitMaskImage || getComputedStyle(img).maskImage);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  }
  return result;
})();
