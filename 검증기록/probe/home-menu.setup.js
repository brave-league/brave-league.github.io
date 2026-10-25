// DEV 홈 UI 왼쪽 아래 스카이 메뉴 검증 (포켓몬 / 훈련 / 운영 / 상점 / 배틀 / 외출, 누르면 위로 펼쳐짐 — 2026-10-23 배틀은 팝업 직결).
// 포켓몬: 박스·가방·포켓몬 목록, 훈련: 트레이닝, 운영: 순위표·뉴스·포켓몬센터·목장·알 부화장(일정은 HUD 달력으로 이동, 2026-10-25), 상점: 도구, 배틀: 하위 메뉴 없이 바로 팝업, 외출: 사파리존·아르바이트·카지노·탐험.
// 캡처를 배틀 메뉴 펼침으로 하려면 맨 앞에 window.__menuOpen = 'battle'; 를 붙인다. 다른 버튼·메뉴 밖·Esc 로 접힘. 끝 상태는 포켓몬 메뉴 펼침(캡처용).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/home-menu.png 1280 760 검증기록/probe/home-menu.setup.js 600
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  document.querySelector('[data-dev-toggle]')?.click();
  document.querySelector('[data-dev="home"]')?.click();
  await wait(1500);
  const root = document.getElementById('dev-home-screen');
  const menu = root.querySelector('.home-menu');
  const items = [...menu.querySelectorAll('.home-menu-item')];
  const button = (id) => menu.querySelector(`.home-menu-item[data-menu="${id}"] .home-menu-button`);
  const panel = (id) => menu.querySelector(`.home-menu-item[data-menu="${id}"] .home-menu-panel`);
  const openIds = () => items.filter((it) => it.querySelector('.home-menu-panel') && !it.querySelector('.home-menu-panel').hidden).map((it) => it.dataset.menu);

  // 1) 여섯 버튼, 이름, 처음엔 모두 접힘
  result.labels = items.map((it) => it.querySelector('.home-menu-button').textContent);
  checks.sixButtons = JSON.stringify(result.labels) === JSON.stringify(['포켓몬', '훈련', '운영', '상점', '배틀', '외출']);
  checks.closedAtStart = openIds().length === 0;

  // 2) 자리: 화면 왼쪽 아래, 휴지통과 겹치지 않음. 버튼은 원본(360×72)의 0.825배 높이, 가로는 글자에 맞게 원본보다 좁다
  const k = root.getBoundingClientRect().width / 1280;
  const local = (el) => {
    const r = el.getBoundingClientRect();
    const f = root.getBoundingClientRect();
    return { left: (r.left - f.left) / k, top: (r.top - f.top) / k, right: (r.right - f.left) / k, bottom: (r.bottom - f.top) / k };
  };
  const bar = local(menu);
  result.bar = Object.fromEntries(Object.entries(bar).map(([key, v]) => [key, Math.round(v)]));
  // 메뉴 컨테이너는 화면 폭 전체를 잡고 버튼만 왼쪽에 붙는다 — 첫 버튼 자리로 본다.
  const firstButton = local(button('pokemon'));
  checks.bottomLeft = Math.abs(firstButton.left - 16) < 1 && firstButton.bottom <= 720 && firstButton.bottom > 690;
  const btn = local(button('pokemon'));
  result.buttonSize = [Math.round(btn.right - btn.left), Math.round((btn.bottom - btn.top) * 10) / 10];
  checks.buttonHeight15x = Math.abs(btn.bottom - btn.top - 72 * 0.825) < 0.6;
  checks.buttonFitsText = btn.right - btn.left < 360 * 0.825 * 0.6;
  // 그림은 border-image 대신 미리 자른 9조각을 겹쳐 깐다 (소수 배율에서 조각 사이 틈이 비치지 않게, skyArt.css)
  const buttonStyle = getComputedStyle(button('pokemon'));
  checks.buttonArt9Slice =
    buttonStyle.borderImageSource === 'none' &&
    ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'].every((p) => buttonStyle.backgroundImage.includes(`/ui/home/sky/button-${p}.png`));
  const trash = local(root.querySelector('[data-dev-home-trash]'));
  checks.clearOfTrash = local(button('outing')).right < trash.left;

  // 3) 포켓몬 → 박스가 버튼 위로 펼쳐짐
  button('pokemon').click();
  await wait(50);
  checks.pokemonOpens = JSON.stringify(openIds()) === JSON.stringify(['pokemon']);
  const rows = [...panel('pokemon').querySelectorAll('.home-menu-row')].map((r) => r.textContent);
  result.pokemonRows = rows;
  checks.pokemonRows = JSON.stringify(rows) === JSON.stringify(['박스', '가방', '포켓몬 목록']);
  checks.panelAboveButton = local(panel('pokemon')).bottom <= local(button('pokemon')).top + 0.5;
  const panelStyle = getComputedStyle(panel('pokemon'));
  checks.panelArt =
    panelStyle.borderImageSource === 'none' &&
    ['l', 'm', 'r'].every((p) => panelStyle.backgroundImage.includes(`/ui/home/sky/expanded_3-${p}.png`));
  // 펼친 판도 글자에 맞춘 폭: 버튼보다 좁지 않고, 원본 폭(360×0.825)보다는 좁다
  const pw = local(panel('pokemon')).right - local(panel('pokemon')).left;
  const bw = local(button('pokemon')).right - local(button('pokemon')).left;
  result.panelWidth = Math.round(pw);
  checks.panelFitsText = pw >= bw - 0.5 && pw < 360 * 0.825 * 0.9;
  checks.firstRowWhite = getComputedStyle(panel('pokemon').querySelector('.home-menu-row')).color === 'rgb(255, 255, 255)';

  // 4) 박스는 무반응 (메뉴도 그대로, 다른 화면이 열리지 않음)
  // (innerHTML 길이는 걷는 포켓몬의 좌표 숫자로 흔들려서, 요소 수와 새 창이 없는지로 본다 — 2026-10-21)
  const before = document.querySelectorAll('*').length;
  for (const row of panel('pokemon').querySelectorAll('.home-menu-row')) row.click();
  await wait(50);
  result.noopElements = [before, document.querySelectorAll('*').length];
  checks.boxTrainingNoop = JSON.stringify(openIds()) === JSON.stringify(['pokemon']) && document.querySelectorAll('*').length === before &&
    !document.querySelector('.sky-scene, .sky-scene-backdrop');

  // 4-2) 훈련 ▸ 트레이닝 (2026-10-20)
  button('training').click();
  await wait(30);
  checks.trainingRows = JSON.stringify(openIds()) === JSON.stringify(['training']) &&
    JSON.stringify([...panel('training').querySelectorAll('.home-menu-row')].map((r) => r.textContent)) === JSON.stringify(['트레이닝']);

  // 5) 다른 버튼 → 바뀐다. 운영: 순위표·뉴스·포켓몬센터·목장·알 부화장, 상점: 도구 (2026-10-25).
  let othersOk = true;
  button('manage').click();
  await wait(30);
  const manageRows = [...panel('manage').querySelectorAll('.home-menu-row')];
  result.manageRows = manageRows.map((r) => r.textContent);
  if (JSON.stringify(openIds()) !== JSON.stringify(['manage']) ||
    JSON.stringify(result.manageRows) !== JSON.stringify(['순위표', '뉴스', '포켓몬센터', '목장', '알 부화장']) ||
    result.manageRows.includes('일정') ||
    manageRows.some((row) => row.classList.contains('is-soon'))) othersOk = false;
  button('shop').click();
  await wait(30);
  const shopLabels = [...panel('shop').querySelectorAll('.home-menu-row')].map((r) => r.textContent);
  if (JSON.stringify(openIds()) !== JSON.stringify(['shop']) || JSON.stringify(shopLabels) !== JSON.stringify(['도구'])) othersOk = false;
  checks.othersRows = othersOk;
  // 배틀: 2026-10-23부터 하위 메뉴 없이 누르면 팝업(플레이어 목장). 개발 홈은 콜백이 없어 아무 창도 열리지 않는다.
  button('battle').click();
  await wait(30);
  checks.battleDirect = !panel('battle') && openIds().length === 0 && !document.querySelector('.battle-hub-overlay');
  checks.battleBetween = local(button('shop')).right <= local(button('battle')).left + 1 && local(button('battle')).right <= local(button('outing')).left + 1;
  button('outing').click();
  await wait(30);
  result.outingRows = [...panel('outing').querySelectorAll('.home-menu-row')].map((r) => r.textContent);
  checks.outingRows = JSON.stringify(result.outingRows) === JSON.stringify(['사파리존', '아르바이트', '카지노', '탐험']);
  // 개발 홈에는 배틀 콜백이 없다: 눌러도 메뉴가 그대로 있고 새 씬은 열리지 않는다.
  panel('outing').querySelector('.home-menu-row').click();
  await wait(50);
  checks.outingNoop = openIds().length === 1 && !document.querySelector('.sky-scene');
  // 같은 버튼을 다시 누르면 접힘
  button('outing').click();
  await wait(30);
  button('outing').click();
  await wait(30);
  button('outing').click();
  await wait(30);
  checks.toggleCloses = openIds().length === 0;

  // 6) Esc · 메뉴 밖 클릭으로 접힘
  button('shop').click();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
  await wait(30);
  checks.escCloses = openIds().length === 0;
  button('manage').click();
  root.querySelector('[data-dev-home-world]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 300, clientY: 300 }));
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 300, clientY: 300 }));
  await wait(30);
  checks.outsideCloses = openIds().length === 0;

  // 캡처: 포켓몬(또는 __menuOpen) 메뉴를 펼친 상태
  button(window.__menuOpen ?? 'pokemon').click();
  await wait(300);
  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
