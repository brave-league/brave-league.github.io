// 홈 UI 시뮬레이터 목장 배치 편집 (2026-10-24): 등급별 범위, 96px 동물 칸, 기존 설치 패널.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/home-layout-editor.png 1280 720 검증기록/probe/home-layout-editor.setup.js 350
(async () => {
  try {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const until = async (fn, ms = 15000) => {
      for (let t = 0; t < ms / 20; t++) {
        const value = await fn();
        if (value) return value;
        await wait(20);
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
    localStorage.removeItem('pbl-home-layout-v1');
    localStorage.removeItem('pbl-home-layout-v2');
    await until(() => document.querySelector('[data-dev-toggle]'));
    document.querySelector('[data-dev-toggle]')?.click();
    document.querySelector('[data-dev="home"]')?.click();
    await until(() => document.querySelector('#dev-home-screen:not([hidden])'));
    await wait(300);
    checks.buttons =
      Boolean(document.querySelector('[data-dev-home="edit-range"]')) &&
      Boolean(document.querySelector('[data-dev-home="edit-spots"]')) &&
      Boolean(document.querySelector('[data-dev-home="edit-structure"]'));
    document.querySelector('[data-dev-home="edit-range"]')?.click();
    await wait(150);
    const range = document.querySelector('[data-home-edit-range]');
    checks.rangeVisible = Boolean(range) && !range.hidden;
    checks.rangeSize = range?.style.width === '3840px' && range?.style.height === '840px';
    checks.activeButton = document.querySelector('[data-dev-home="edit-range"]')?.classList.contains('is-active') === true;
    checks.rankPicker = document.querySelectorAll('[data-home-edit-rank] .home-edit-rank').length === 6;
    checks.horizontalHandles = document.querySelectorAll('[data-home-edit-range] [data-range-handle="left"], [data-home-edit-range] [data-range-handle="right"]').length === 2;
    document.querySelector('[data-home-edit-rank] .home-edit-rank[data-rank="슈퍼"]')?.click();
    await wait(120);
    checks.rankSwitch = document.querySelector('.home-edit-range-label')?.textContent?.startsWith('슈퍼') === true;
    document.querySelector('[data-dev-home="edit-spots"]')?.click();
    await wait(120);
    checks.spotMarkers = document.querySelectorAll('[data-home-edit-markers] .home-edit-marker').length === 9;
    checks.rangeHidden = document.querySelector('[data-home-edit-range]')?.hidden === true;
    const firstSpot = document.querySelector('[data-home-edit-markers] .home-edit-marker');
    checks.spotLabel = firstSpot?.textContent === '밀탱크 1';
    checks.grid = document.querySelector('.home-edit-grid')?.style.getPropertyValue('--home-grid-size') === '96px';
    document.querySelector('[data-dev-home="edit-structure"]')?.click();
    await wait(150);
    checks.buildPanel = document.querySelector('.home-build')?.hidden === false;
    checks.moveTab = Boolean(document.querySelector('[data-build-mode="move"]'));
    checks.cameraButton = Boolean(document.querySelector('[data-dev-home="save-camera"]'));
    document.querySelector('[data-dev-home="save-camera"]')?.click();
    await wait(150);
    const savedLayout = JSON.parse(localStorage.getItem('pbl-home-layout-v2') || '{}');
    checks.defaultCameraSaved = Number.isFinite(savedLayout.defaultCamera?.x);
    document.querySelector('[data-dev-home="edit-range"]')?.click();
    await wait(120);
    checks.backToRange = document.querySelector('[data-home-edit-range]')?.hidden === false;
    result.range = range?.style.cssText ?? '';
    const { FARM_LAYOUT, HomeCamera } = await import('/src/ui/homeCamera.ts');
    const camera = new HomeCamera(1280, 720, {
      ...FARM_LAYOUT,
      cameraBounds: { left: 1000, top: 240, right: 3600, bottom: 1080 },
    });
    camera.setView({ x: 0 });
    const view = camera.visibleWorld();
    checks.cameraBounds = Math.abs(view.left - 1000) < 1 && view.left + view.width <= 3600.1;
    return done();
  } catch (error) {
    return { error: String(error), stack: error && error.stack };
  }
})();