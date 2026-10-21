// 개발자 모드 'UI 테마' 탭 검증: 양옆 교체 줄 테마(v2 8색 + 흑백 반전)를 고르고, 배틀에 그대로 입혀지는지 본다.
// 기술 칸은 테마가 없고 기술박스 v3(타입 색 그림 + 네모 타입 아이콘 + `n/m` PP)이며, 쿨타임은 게이지 막대 없이
// 칸 전체를 덮은 어두운 막이 왼쪽부터 걷히는 것인지 본다. 위 HUD 는 테마와 무관한 hud07 인지도 확인한다.
// 실행 (배틀 화면 캡처): npx electron scripts/shot-main.cjs 검증기록/probe/ui-theme.png 1280 760 검증기록/probe/ui-theme.setup.js 1500
// 개발자 모드 창을 연 채로 캡처하려면 맨 앞에 window.__uiThemeFinal = 'panel'; 을 붙인다.
(async () => {
  const FINAL = window.__uiThemeFinal ?? 'battle';
  const KEYS = ['pbl-brave-theme-side'];
  const previous = Object.fromEntries(KEYS.map((key) => [key, localStorage.getItem(key)]));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const stage = document.getElementById('stage');
  const f2 = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F2', key: 'F2', bubbles: true }));
  try {
    for (const key of KEYS) localStorage.removeItem(key);
    // 1) 개발자 모드 → UI 테마 탭
    f2();
    await wait(1200);
    const tab = [...document.querySelectorAll('.dev-tabs .segment')].find((b) => b.textContent === 'UI 테마');
    checks.themeTab = Boolean(tab);
    tab?.click();
    await wait(300);
    const panel = document.querySelector('.dev-themes');
    checks.panelShown = Boolean(panel && !panel.hidden);
    const cards = (area) => [...document.querySelectorAll(`.dev-theme-card[data-area="${area}"]`)];
    // 테마 수는 목록 길이로 센다 (v2 8색 + 흑백 반전 = 9)
    const themeCount = window.__pbl.braveThemes.length;
    result.themeCount = themeCount;
    checks.cardPerTheme = themeCount >= 9 && cards('side').length === themeCount;
    checks.noMovesArea = cards('moves').length === 0 && document.querySelectorAll('.dev-theme-area').length === 1;
    checks.defaultMarked =
      cards('side').find((c) => c.getAttribute('aria-pressed') === 'true')?.dataset.theme === '01_white_black';
    const previews = [...document.querySelectorAll('.dev-theme-preview img')];
    await wait(600);
    checks.previewsLoaded = previews.length === themeCount * 2 && previews.every((img) => img.complete && img.naturalWidth > 0);

    // 2) 교체 줄 = 04 블루
    cards('side').find((c) => c.dataset.theme === '04_blue_red')?.click();
    await wait(100);
    result.sideTheme = stage.dataset.sideTheme;
    checks.applied = stage.dataset.sideTheme === '04_blue_red';
    checks.saved = localStorage.getItem('pbl-brave-theme-side') === '04_blue_red';
    checks.markedAfterPick =
      cards('side').find((c) => c.getAttribute('aria-pressed') === 'true')?.dataset.theme === '04_blue_red';

    if (FINAL === 'panel') {
      result.checks = checks;
      return result;
    }

    // 3) 창을 닫고 배틀 → 교체 줄에 고른 테마가 보인다
    f2();
    await wait(200);
    const pbl = window.__pbl;
    const mk = (entry) => ({ entry, build: pbl.defaultBuild(entry), shiny: false, gender: 'male' });
    await pbl.startBattle(
      { members: [mk(pbl.roster[0]), mk(pbl.roster[1]), mk(pbl.roster[2])], control: 'manual', autoSend: false, mega: 'auto' },
      { members: [mk(pbl.roster[3]), mk(pbl.roster[4])], control: 'ai', autoSend: true, mega: 'auto' },
    );
    await wait(1200);
    const leftStrip = document.querySelector('.team-strip-left');
    result.stripBg = getComputedStyle(leftStrip).backgroundImage.slice(-60);
    checks.stripUsesSideTheme = getComputedStyle(leftStrip).backgroundImage.includes('/brave2/04_blue_red/sidebar_left.png');

    // 4) 기술 칸 v3: 칸마다 그 기술 타입 색 그림(쓰는 중이면 selected), 왼쪽 원 위 네모 타입 아이콘, PP 는 `n/m`
    const boxes = [...document.querySelectorAll('.move-box')];
    result.moveBoxes = boxes.length;
    const typeOf = (box) => box.querySelector('.move-type-icon').src.match(/types\/(\w+)\.png/)?.[1];
    checks.moveSkinIsType = boxes.length >= 4 && boxes.every((box) => {
      const bg = getComputedStyle(box).backgroundImage;
      const skin = box.dataset.type;
      const want = box.classList.contains('active') ? 'selected' : 'normal';
      // 그림은 3조각(왼쪽 원·가운데·PP 칸)으로 깐다
      return ['l', 'm', 'r'].every((piece) => bg.includes(`/ui/movebox/${skin}_${want}-${piece}.png`)) && (skin === typeOf(box) || skin === 'neutral');
    });
    result.moveTypes = boxes.map((box) => box.dataset.type);
    const loaded = await Promise.all(
      [...new Set(boxes.flatMap((box) => ['normal', 'selected'].flatMap((v) => ['l', 'm', 'r'].map((piece) => box.style.getPropertyValue(`--mv-${v}-${piece}`).slice(5, -2)))))].map(
        (src) => new Promise((resolve) => { const im = new Image(); im.onload = () => resolve(im.naturalHeight === 44); im.onerror = () => resolve(false); im.src = src; }),
      ),
    );
    checks.moveSkinsLoad = loaded.length > 0 && loaded.every(Boolean);
    checks.moveIconOnCircle = boxes.every((box) => {
      const b = box.getBoundingClientRect();
      const i = box.querySelector('.move-type-icon').getBoundingClientRect();
      const cx = (i.left + i.right) / 2 - b.left;
      return box.querySelector('.move-type-icon').complete && Math.abs(i.width - i.height) < 0.5 && cx > b.width * 0.06 && cx < b.width * 0.16;
    });
    result.ppTexts = boxes.map((box) => box.querySelector('.move-box-pp').textContent);
    checks.ppFormat = result.ppTexts.every((t) => t === '' || /^\d+\/\d+$/.test(t)) && result.ppTexts.some((t) => t !== '');
    checks.namesInside = boxes.every((box) => {
      const b = box.getBoundingClientRect();
      const n = box.querySelector('.move-box-name').getBoundingClientRect();
      // 기술명 칸은 원 오른쪽(그림 x43)부터 PP 칸 앞(오른쪽에서 81)까지
      const mvs = b.height / 44;
      return n.left >= b.left + 40 * mvs && n.right <= b.right - 78 * mvs && n.width > 0;
    });

    // 5) 쿨타임: 게이지 막대가 아니라 칸 전체를 덮는 어두운 막이 진행만큼 왼쪽부터 걷힌다. 다 차면 막이 없다.
    //    포켓몬이 기술을 쓰면 그 칸이 쿨타임에 들어간다 — 쿨타임 중인 칸이 생길 때까지 기다린다.
    let charging = null;
    for (let i = 0; i < 60 && !charging; i++) {
      charging = [...document.querySelectorAll('.move-box.charging')].find((box) => box.querySelector('.move-fill').style.clipPath.match(/([\d.]+)%/)?.[1] < 60) ?? null;
      if (!charging) await wait(100);
    }
    checks.chargingFound = Boolean(charging);
    if (charging) {
      const fill = charging.querySelector('.move-fill');
      const b = charging.getBoundingClientRect();
      const f = fill.getBoundingClientRect();
      const clip = fill.style.clipPath;
      result.chargingClip = clip;
      checks.overlayCoversBox = !fill.hidden && Math.abs(f.width - b.width) < 1 && Math.abs(f.height - b.height) < 1;
      checks.overlayDark = /rgba\(\d+, \d+, \d+, 0\.[3-9]/.test(getComputedStyle(fill).backgroundColor);
      checks.overlayClipsFromLeft = /^inset\(0(px)? 0(px)? 0(px)? [\d.]+%\)$/.test(clip);
      // 시간이 지나면 걷힌 몫이 늘어난다
      const pct = () => Number(fill.style.clipPath.match(/([\d.]+)%/)?.[1] ?? 100);
      const p0 = pct();
      await wait(600);
      result.chargingPct = [p0, pct()];
      checks.overlayRecedes = fill.hidden || pct() > p0;
      // 쌓는 순서: 아이콘·흰 PP 숫자는 막 아래(같이 어두워짐), 기술명은 막 위
      const order = [...charging.children].map((c) => c.className);
      checks.ppDarkenedUnderOverlay = order.indexOf('move-box-pp') < order.indexOf('move-fill') && order.indexOf('move-type-icon') < order.indexOf('move-fill');
      checks.nameAboveOverlay = order.indexOf('move-fill') < order.indexOf('move-box-name');
      // 막이 아직 PP 칸까지 걷히지 않았으면 흰 PP 숫자가 막 아래(어두운 쪽)에 있다. (막은 pointer-events:none 이라 위치로 본다)
      const ppRect = charging.querySelector('.move-box-pp').getBoundingClientRect();
      result.ppCover = { clipLeftPct: p0, ppLeftPct: Math.round(((ppRect.left - b.left) / b.width) * 1000) / 10 };
      checks.ppCoveredWhileCharging = !fill.hidden && p0 < result.ppCover.ppLeftPct;
    }
    checks.readyHasNoOverlay = [...document.querySelectorAll('.move-box:not(.charging)')].every((box) => box.querySelector('.move-fill').hidden);
    // 예전 가는 게이지 막대 / 테마 변수는 없다
    checks.noGaugeBar = [...document.querySelectorAll('.move-fill')].every((fill) => fill.style.width === '');
    checks.noMovesThemeVars = !stage.style.getPropertyValue('--bm-move-normal') && !stage.dataset.movesTheme;

    // 6) 위 HUD 는 테마와 무관한 hud07 (자세한 검사는 hud07.setup.js): 판 451×95(2/3배의 1.3배), 도트 글꼴, 타이머 판
    const hud = document.querySelector('.hud7--left');
    const k = stage.getBoundingClientRect().height / 720;
    result.hudSize = [Math.round(hud.getBoundingClientRect().width / k), Math.round(hud.getBoundingClientRect().height / k)];
    checks.hud07Size = result.hudSize[0] === 451 && result.hudSize[1] === 95;
    checks.hud07Font = getComputedStyle(hud.querySelector('.hud7-name')).fontFamily.includes('Galmuri');
    checks.hud07Timer = Boolean(document.querySelector('.hud7-timer:not([hidden]) .hud7-timer-num'));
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
