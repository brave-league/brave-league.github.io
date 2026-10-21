// DEV 홈 UI 우측 상단 HUD(자료/ui/pobre_ui_v2) + 톱니바퀴 설정 판 + 왼쪽으로 옮긴 '포켓몬 불러오기' 검증.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-home-hud.png 1280 760 검증기록/probe/dev-home-hud.setup.js 600
(async () => {
  const HUD_KEY = 'pbl-dev-home-hud-v1';
  const prevHud = localStorage.getItem(HUD_KEY);
  localStorage.removeItem(HUD_KEY);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  // 화면(1280×720) 좌표로 바꾼 사각형 (창 배율·띠를 뺀다)
  const local = (el) => {
    const f = document.body.getBoundingClientRect();
    const k = f.width / document.body.offsetWidth;
    const r = el.getBoundingClientRect();
    return [(r.left - f.left) / k, (r.top - f.top) / k, r.width / k, r.height / k].map((v) => Math.round(v * 10) / 10);
  };
  // 계절 칸은 2026-10-20부터 '<계절>(n년차)' 이다. 계절 이름만 비교하고, 년차는 따로 본다.
  const text = (name) =>
    document.querySelector(name === 'season' ? '.pobre-hud-season-name' : `.pobre-hud-${name}`)?.textContent ?? null;
  const setField = (name, value) => {
    const el = document.querySelector(`[data-pobre-settings] [data-field="${name}"]`);
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  try {
    document.querySelector('[data-dev-toggle]')?.click();
    document.querySelector('[data-dev="home"]')?.click();
    await wait(900);

    // 1) 우측 상단 HUD: 기본 배율 1.12, 여백 4px → 오른쪽 위 모서리에 붙은 약 275.5×170.2
    const hud = document.querySelector('.pobre-hud');
    checks.hudExists = Boolean(hud);
    result.hudRect = local(hud);
    const [hx, hy, hw, hh] = result.hudRect;
    checks.hudTopRight = Math.abs(hx + hw - (1280 - 4)) <= 1 && Math.abs(hy - 4) <= 1;
    checks.hudDefaultSize = Math.abs(hw - 246 * 1.12) <= 1 && Math.abs(hh - 152 * 1.12) <= 1;
    checks.hudImagesLoaded = [...hud.querySelectorAll('img')].every((img) => img.complete && img.naturalWidth > 0);
    checks.hudIgnoresPointer = getComputedStyle(hud).pointerEvents === 'none';
    result.defaultTexts = ['season', 'day', 'period', 'rank', 'money'].map(text);
    // 2026-10-21: 계절 아래 'n년차 · n주', 날은 'n일(요일)'
    checks.yearText = document.querySelector('.pobre-hud-year')?.textContent === '1년차 · 1주';
    checks.defaultTexts =
      text('season') === '가을' && text('day') === '1일(월)' && text('period') === '낮' &&
      text('rank') === '주니어 트레이너' && text('money') === '800 G';
    checks.pixelFont = getComputedStyle(document.querySelector('.pobre-hud-day')).fontFamily.includes('Galmuri11B');
    const visibleIcon = () => [...hud.querySelectorAll('.pobre-hud-icon')].find((img) => !img.hidden)?.src ?? '';
    checks.dayIcon = visibleIcon().endsWith('/ui/pobre/day.png');

    // 2) 톱니바퀴: HUD 바로 밑, 오른쪽 끝 맞춤
    const gear = document.querySelector('[data-pobre-gear]');
    result.gearRect = local(gear);
    checks.gearUnderHud = result.gearRect[1] >= hy + hh && result.gearRect[1] <= hy + hh + 10 &&
      Math.abs(result.gearRect[0] + result.gearRect[2] - (hx + hw)) <= 1;

    // 3) 설정 판에서 수치 바꾸기
    gear.click();
    await wait(100);
    const panel = document.querySelector('[data-pobre-settings]');
    checks.settingsOpen = Boolean(panel && !panel.hidden);
    setField('season', '겨울');
    setField('day', 12);
    setField('period', '밤');
    setField('rank', '챔피언');
    setField('money', 1234567);
    await wait(50);
    result.changedTexts = ['season', 'day', 'period', 'rank', 'money'].map(text);
    checks.textsChanged =
      text('season') === '겨울' && text('day') === '12일(금)' && text('period') === '밤' &&
      text('rank') === '챔피언' && text('money') === '1,234,567 G'; // 챔피언은 '트레이너' 없이 (2026-10-21)
    checks.nightIcon = visibleIcon().endsWith('/ui/pobre/night.png');
    // 긴 금액은 칸(88px)에 들어오도록 글자가 줄어든다.
    const moneyEl = document.querySelector('.pobre-hud-money');
    result.moneyFont = moneyEl.style.fontSize;
    checks.moneyFits = moneyEl.offsetWidth <= 88 + 2;
    // 범위 밖 값은 맞춘다 (일 1~999).
    setField('day', 5000);
    checks.dayClamped = text('day').startsWith('999일');

    // 자리·크기 바꾸기: 배율 1.5, 오른쪽 20, 위 30
    setField('scale', 1.5);
    setField('right', 20);
    setField('top', 30);
    await wait(50);
    const moved = local(hud);
    result.movedRect = moved;
    checks.layoutChanged = Math.abs(moved[2] - 246 * 1.5) <= 1 && Math.abs(moved[0] + moved[2] - 1260) <= 1 && Math.abs(moved[1] - 30) <= 1;
    const gearMoved = local(gear);
    checks.gearFollowsHud = gearMoved[1] >= moved[1] + moved[3] && Math.abs(gearMoved[0] + gearMoved[2] - 1260) <= 1;
    const saved = JSON.parse(localStorage.getItem(HUD_KEY) ?? 'null');
    result.saved = saved;
    checks.saved = saved?.state?.season === '겨울' && saved?.state?.day === 999 && saved?.layout?.scale === 1.5;

    // 기본값으로 되돌리기
    panel.querySelector('[data-pobre-reset]')?.click();
    await wait(50);
    checks.resetWorks = text('season') === '가을' && Math.abs(local(hud)[2] - 246 * 1.12) <= 1;

    // 4) '포켓몬 불러오기'는 왼쪽 위 줄로 옮겼고, 목록도 왼쪽에 열린다.
    const load = document.querySelector('[data-dev-home="open-picker"]');
    result.loadRect = local(load);
    checks.loadOnLeft = result.loadRect[0] < 400 && result.loadRect[1] < 60;
    load.click();
    await wait(300);
    const picker = document.querySelector('[data-dev-home-picker]');
    result.pickerRect = local(picker);
    checks.pickerOnLeft = !picker.hidden && result.pickerRect[0] < 40;
    checks.pickerClearOfHud = result.pickerRect[0] + result.pickerRect[2] < 1280 - 246 * 1.12 - 4;

    // 화면 캡처용: 설정 판을 연 상태로 둔다 (기본 수치에 밤·챔피언만 바꿔 보여 준다).
    load.click();
    setField('period', '황혼');
    setField('rank', '챔피언');
    setField('money', 12800);
  } finally {
    if (prevHud === null) localStorage.removeItem(HUD_KEY);
    else localStorage.setItem(HUD_KEY, prevHud);
  }
  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
