// 홈 UI 포켓몬이 배틀과 같은 배율로 그려지는지 검증한다.
// 배틀은 모든 포켓몬을 같은 배율(SPRITE_SCALE × 근접 카메라 × 필드 칸 축소)로 그리므로, 홈에서도
// 큰 종족(리자몽·이상해꽃·아르세우스)과 작은 종족(피카츄)의 "스프라이트 1픽셀 = 화면 몇 px" 이 모두 같아야 한다.
// 홈 지도는 카메라로 보므로 기본 시점(세계 1920×1080 이 보이는 줌 2/3)에서 잰다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/home-sprite-scale.png 1280 760 검증기록/probe/home-sprite-scale.setup.js 800
(async () => {
  // 배치(v2)·시점 키를 비워 기본 시점(줌 2/3)에서 잰다.
  const KEYS = ['pbl-dev-home-v1', 'pbl-dev-home-v2', 'pbl-dev-home-v3', 'pbl-dev-home-view-v2', 'pbl-dev-home-facilities-v1'];
  const previous = Object.fromEntries(KEYS.map((key) => [key, localStorage.getItem(key)]));
  for (const key of KEYS) localStorage.removeItem(key);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  try {
    document.querySelector('[data-dev-toggle]')?.click();
    document.querySelector('[data-dev="home"]')?.click();
    await wait(800);
    document.querySelector('[data-dev-home="open-picker"]')?.click();
    await wait(300);
    const search = document.querySelector('.dev-home-search');
    // 번호로 고른다: 피카츄 0025, 리자몽 0006, 이상해꽃 0003, 아르세우스 0493
    const keys = ['0025', '0006', '0003', '0493'];
    for (const key of keys) {
      search.value = String(Number(key));
      search.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(200);
      document.querySelector(`.dev-home-pick[data-key="${key}"]`)?.click();
      await wait(100);
    }
    document.querySelector('[data-dev-home="close-picker"]')?.click();
    await wait(1500); // 스프라이트 시트 로딩

    // 배틀 공식: SPRITE_SCALE(3) × VIEW_H / (맵 높이 × viewFraction) × (1080 / VIEW_W)
    const map = window.__pbl?.map ?? null;
    result.mapInfo = map ? { height: map.height, viewFraction: map.viewFraction } : null;

    const mons = [...document.querySelectorAll('.dev-home-mon')];
    result.mons = mons.map((el) => {
      // Idle/Walk/Hurt 시트가 따로 있고 지금 재생 중인 것만 보인다.
      const sheet = [...el.querySelectorAll('.dev-home-mon-sheet')].find((img) => img.offsetWidth > 0);
      // 화면(1280×720)에 보이는 시트 너비 ÷ 원본 너비 = 화면 배율 (메가가 아니면 meta.scale 은 1).
      // 포켓몬은 세계 px 로 그리고 카메라가 줄여 보이므로, 창 배율을 뺀 실제 화면 크기로 잰다.
      const frameScale = document.body.getBoundingClientRect().width / document.body.offsetWidth;
      const scale = sheet && sheet.naturalWidth ? sheet.getBoundingClientRect().width / frameScale / sheet.naturalWidth : null;
      return { key: mons.length && el.dataset.key, w: el.offsetWidth, h: el.offsetHeight, scale: scale && Math.round(scale * 1000) / 1000 };
    });
    const scales = result.mons.map((m) => m.scale).filter((v) => v != null);
    checks.allLoaded = scales.length === keys.length;
    checks.sameScaleForAll = scales.length > 0 && Math.max(...scales) - Math.min(...scales) < 0.01;
    // 지금 맵들(높이 1211, viewFraction 0.7)에서 배틀 근접 배율은 약 2.55 다.
    checks.matchesBattleScale = scales.every((v) => Math.abs(v - 2.55) < 0.05);
    // (종족끼리 크기 비교는 하지 않는다: 칸 크기는 지금 재생 중인 모션(Idle/Walk)의 여백에 따라 달라져 흔들린다.
    //  같은 배율이면 그림 그대로의 크기 차이가 배틀과 같다.)
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  }
  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
