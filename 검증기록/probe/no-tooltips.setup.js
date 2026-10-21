// 마우스를 올렸을 때 뜨는 브라우저 기본 말풍선(title 속성)이 어느 화면에도 남지 않는지 검증한다.
// 선택 화면(기술·도구·성별·배틀장 등) → DEV 홈 UI(목록 열기·포켓몬 놓기)를 돌며 [title] 이 하나도 없는지 본다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/no-tooltips.png 1280 760 검증기록/probe/no-tooltips.setup.js 500
(async () => {
  const KEY = 'pbl-dev-home-v3';
  const previous = localStorage.getItem(KEY);
  localStorage.removeItem(KEY);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const titled = () => [...document.querySelectorAll('[title]')].map((el) => `${el.tagName}.${el.className}`);
  try {
    // 1) 로그인 화면 + 뒤에 깔린 선택 화면 (선택 화면은 로그인 뒤에서 이미 만들어져 있다)
    await wait(300);
    result.loginTitled = titled();
    checks.noTitleOnLoginAndSelect = result.loginTitled.length === 0;
    // 설명은 버리지 않고 낭독기용 aria-description 으로 옮겨 둔다.
    result.described = document.querySelectorAll('[aria-description]').length;
    checks.hintsKeptForScreenReaders = result.described > 10;

    // 2) 선택 화면 탭을 돌며 새로 그려지는 칸(기술·도구 등)도 확인
    for (const tab of document.querySelectorAll('.select [data-tab], .select .tab')) {
      tab.click();
      await wait(80);
    }
    result.afterTabsTitled = titled();
    checks.noTitleAfterTabs = result.afterTabsTitled.length === 0;

    // 3) DEV 홈 UI: 목록 열기 → 포켓몬 놓기
    document.querySelector('[data-dev-toggle]')?.click();
    document.querySelector('[data-dev="home"]')?.click();
    await wait(800);
    document.querySelector('[data-dev-home="open-picker"]')?.click();
    await wait(300);
    document.querySelector('.dev-home-pick')?.click();
    await wait(300);
    result.homeTitled = titled();
    checks.homeMonPlaced = document.querySelectorAll('.dev-home-mon').length > 0;
    checks.noTitleOnHome = result.homeTitled.length === 0;
    // 홈 포켓몬 이름은 aria-description 으로 남아 있다.
    result.homeMonDescription = document.querySelector('.dev-home-mon')?.getAttribute('aria-description') ?? null;
    checks.homeMonDescribed = Boolean(result.homeMonDescription);
  } finally {
    if (previous === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, previous);
  }
  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
