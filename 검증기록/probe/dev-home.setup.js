// 로그인 화면 DEV 버튼 → 홈 UI 개발 화면 → 포켓몬 불러오기/드래그/휴지통 삭제까지 확인.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/dev-home.png 1280 760 검증기록/probe/dev-home.setup.js 800
(async () => {
  // 배치는 세계 px(4320×2640)로 v3 키에 저장한다. 시점 키도 비워 기본 시점에서 시작한다.
  const KEY = 'pbl-dev-home-v3';
  const VIEW_KEY = 'pbl-dev-home-view-v2';
  const previous = localStorage.getItem(KEY);
  const previousView = localStorage.getItem(VIEW_KEY);
  localStorage.removeItem(KEY);
  localStorage.removeItem(VIEW_KEY);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const saved = () => JSON.parse(localStorage.getItem(KEY) ?? '[]');
  const result = {};
  const checks = {};

  try {
    // 1) 로그인 화면 우측 하단 DEV 버튼과 두 갈래 메뉴
    const toggle = document.querySelector('[data-dev-toggle]');
    checks.devButton = Boolean(toggle);
    toggle?.click();
    const menu = document.querySelector('.login-dev-menu');
    checks.devMenuOpen = Boolean(menu && !menu.hidden);
    const optionNames = [...document.querySelectorAll('.login-dev-option-name')].map((el) => el.textContent);
    checks.menuHasBattle = optionNames.includes('배틀 시뮬레이터');
    checks.menuHasHome = optionNames.includes('홈 UI 개발중');

    // 2) 홈 UI 개발 화면으로 진입 (로그인/게스트 저장 흐름을 타지 않는다)
    document.querySelector('[data-dev="home"]')?.click();
    // 동적 import 가 끝나기 전에도 선택 화면(남색)이 아니라 지도 배경이 보여야 한다.
    const pendingDuringLoad = document.getElementById('dev-home-pending');
    const pendingBackground = pendingDuringLoad?.style.backgroundImage ?? '';
    // DEV 홈 화면은 처음 열 때 동적 import 로 불러오므로 청크 로딩을 기다린다.
    await wait(700);
    const home = document.getElementById('dev-home-screen');
    checks.loginRemoved = !document.getElementById('login-screen');
    checks.homeVisible = Boolean(home && !home.hidden);
    checks.bodyDevHome = document.body.classList.contains('dev-home-open');
    // body 는 어딜 눌러도 :active 가 된다. 버튼용 :active 규칙이 body 에 걸리면 화면 전체가
    // 눌릴 때마다 흔들린다 (예전에 버튼 클래스가 body 클래스와 같은 `dev-home-open` 이었다).
    const activeRulesOnBody = [];
    for (const sheet of document.styleSheets) {
      let rules;
      try { rules = sheet.cssRules; } catch { continue; }
      for (const rule of rules) {
        if (!rule.selectorText?.includes(':active')) continue;
        for (const sel of rule.selectorText.split(',')) {
          if (!sel.includes(':active')) continue;
          try {
            if (document.body.matches(sel.replace(/:active/g, '').trim())) activeRulesOnBody.push(sel.trim());
          } catch { /* 브라우저가 모르는 선택자 */ }
        }
      }
    }
    result.activeRulesOnBody = activeRulesOnBody;
    checks.noActiveRuleOnBody = activeRulesOnBody.length === 0;
    checks.devPendingDuringLoad = Boolean(pendingDuringLoad);
    checks.devPendingUsesMap = pendingBackground.includes('map-screen-1920.png');
    // body 는 16:9 액자다. 홈 화면은 액자를 초록으로 칠하고, 액자 밖 html 띠는 검정 그대로 둔다.
    const bodyRect = document.body.getBoundingClientRect();
    checks.bodyIs16by9Frame = Math.abs(bodyRect.width / bodyRect.height - 16 / 9) < 0.01;
    checks.frameGreenBarsBlack =
      getComputedStyle(document.body).getPropertyValue('--game-bg').trim() === '#6cbf3a' &&
      getComputedStyle(document.documentElement).backgroundColor === 'rgb(0, 0, 0)';
    checks.noCareerStore = !window.__pbl?.careerStore;
    // 화면이 창을 꽉 채우는지 진단 (네이비 바디가 비치면 여기서 드러난다).
    const homeRect = home.getBoundingClientRect();
    const homeStyle = getComputedStyle(home);
    result.homeGeometry = {
      inner: [window.innerWidth, window.innerHeight],
      rect: [Math.round(homeRect.x), Math.round(homeRect.y), Math.round(homeRect.width), Math.round(homeRect.height)],
      position: homeStyle.position,
      inset: homeStyle.inset,
      size: [homeStyle.width, homeStyle.height],
      overflow: homeStyle.overflow,
      zIndex: homeStyle.zIndex,
      bodyHeight: getComputedStyle(document.body).height,
      docClientHeight: document.documentElement.clientHeight,
    };
    const before = document.querySelectorAll('.dev-home-mon').length;

    // 3) 목록 열기: 스크롤·검색
    document.querySelector('[data-dev-home="open-picker"]')?.click();
    await wait(500);
    const picker = document.querySelector('[data-dev-home-picker]');
    const list = document.querySelector('[data-dev-home-list]');
    checks.pickerOpen = Boolean(picker && !picker.hidden);
    checks.pickCount = (list?.querySelectorAll('.dev-home-pick').length ?? 0) > 1000;
    checks.listScrollable = Boolean(list && list.scrollHeight > list.clientHeight + 4);

    const search = document.querySelector('.dev-home-search');
    search.value = '피카츄';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(350);
    const filtered = [...(list?.querySelectorAll('.dev-home-pick') ?? [])];
    checks.searchWorks = filtered.length > 0 && filtered.length < 20;
    checks.searchHasPikachu = filtered.some((button) => button.dataset.key === '0025');

    // 4) 목록에서 골라 지도에 풀어 놓기
    filtered[0]?.click();
    await wait(150);
    checks.added = document.querySelectorAll('.dev-home-mon').length === before + 1;
    checks.savedAfterAdd = saved().length === before + 1;

    document.querySelector('[data-dev-home="close-picker"]')?.click();
    await wait(60);
    checks.pickerClosed = Boolean(picker?.hidden);

    // 5) 마우스 드래그로 위치 옮기기 (창 기준 40% / 50%)
    const mons = [...document.querySelectorAll('.dev-home-mon')];
    const mon = mons[mons.length - 1];
    const start = mon.getBoundingClientRect();
    mon.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 1,
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: start.left + start.width / 2,
        clientY: start.top + start.height / 2,
      }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 1,
        bubbles: true,
        cancelable: true,
        clientX: window.innerWidth * 0.4,
        clientY: window.innerHeight * 0.5,
      }),
    );
    // 잡고 있는 동안 Hurt(또는 빌려온 정면 모션)가 보여야 한다.
    const duringDragSheet = [...mon.querySelectorAll('.dev-home-mon-sheet')].find(
      (img) => getComputedStyle(img).display !== 'none',
    );
    checks.hurtDuringDrag = Boolean(
      duringDragSheet &&
        (duringDragSheet.src.includes('Hurt') || /,\s*0px\)$/.test(duringDragSheet.style.transform)),
    );
    window.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerId: 1,
        bubbles: true,
        cancelable: true,
        clientX: window.innerWidth * 0.4,
        clientY: window.innerHeight * 0.5,
      }),
    );
    await wait(100);
    // 놓은 자리: 포켓몬 중심이 포인터(창 40%, 50%) 아래에 있고, 그 세계 좌표가 저장된다.
    const dropped = mon.getBoundingClientRect();
    checks.dragged =
      Math.abs(dropped.left + dropped.width / 2 - window.innerWidth * 0.4) < 2 &&
      Math.abs(dropped.top + dropped.height / 2 - window.innerHeight * 0.5) < 2;
    checks.savedAfterDrag = saved().some(
      (item) =>
        item.id === mon.dataset.id &&
        Math.abs(item.x - parseFloat(mon.style.left)) < 1 &&
        Math.abs(item.y - parseFloat(mon.style.top)) < 1,
    );

    // 6) 휴지통에 끌어다 놓으면 삭제
    const trash = document.querySelector('[data-dev-home-trash]');
    const trashRect = trash.getBoundingClientRect();
    const now = mon.getBoundingClientRect();
    mon.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 2,
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: now.left + now.width / 2,
        clientY: now.top + now.height / 2,
      }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 2,
        bubbles: true,
        cancelable: true,
        clientX: trashRect.left + trashRect.width / 2,
        clientY: trashRect.top + trashRect.height / 2,
      }),
    );
    checks.trashHighlight = trash.classList.contains('is-over');
    window.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerId: 2,
        bubbles: true,
        cancelable: true,
        clientX: trashRect.left + trashRect.width / 2,
        clientY: trashRect.top + trashRect.height / 2,
      }),
    );
    await wait(100);
    checks.removedOnTrash = document.querySelectorAll('.dev-home-mon').length === before;
    checks.savedAfterTrash = saved().length === before;

    // 7) 캡처용 + 산책/대기 모션 검사: 목록을 다시 열고 한 마리 풀어 둔다
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(320);
    document.querySelector('[data-dev-home="open-picker"]')?.click();
    await wait(220);
    list?.querySelector('.dev-home-pick')?.click();
    await wait(220);
    result.finalVisible = document.querySelectorAll('.dev-home-mon').length;
    const last = [...document.querySelectorAll('.dev-home-mon')].pop();
    const art = last?.querySelector('.dev-home-mon-art');
    const sheet = art?.querySelector('.dev-home-mon-sheet');
    result.dom = {
      mon: last ? [Math.round(last.getBoundingClientRect().width), Math.round(last.getBoundingClientRect().height)] : null,
      art: art ? [Math.round(art.getBoundingClientRect().width), Math.round(art.getBoundingClientRect().height)] : null,
      artStyle: art ? [art.style.width, art.style.height] : null,
      sheetStyle: sheet ? [sheet.style.width, sheet.style.height] : null,
      sheetNatural: sheet ? [sheet.naturalWidth, sheet.naturalHeight] : null,
    };
    checks.spriteLoaded = Boolean(sheet && sheet.naturalWidth > 0);
    // 배틀과 같은 배율(약 2.55)로 그린다. 피카츄(32px 칸)면 화면(1280×720) 기준 약 82px.
    checks.spriteScaled = Boolean(last && last.offsetWidth >= 64);
    checks.noMonFilter = Boolean(last && getComputedStyle(last).filter === 'none');
    checks.noMonOutline = Boolean(last && getComputedStyle(last).outlineStyle === 'none');
    checks.mapSceneRemoved = !document.getElementById('map-screen');

    // 산책/대기 모션: 위치가 바뀌고, 보이는 시트의 프레임 오프셋도 바뀌어야 한다.
    const visibleSheet = () =>
      [...(art?.querySelectorAll('.dev-home-mon-sheet') ?? [])].find(
        (img) => getComputedStyle(img).display !== 'none',
      );
    const posBefore = last ? [last.style.left, last.style.top] : ['', ''];
    const frameBefore = visibleSheet()?.style.transform ?? '';
    await wait(300);
    const frameWarm = visibleSheet()?.style.transform ?? '';
    await wait(3500);
    const frameAfter = visibleSheet()?.style.transform ?? '';
    const posAfter = last ? [last.style.left, last.style.top] : ['', ''];
    checks.motionMoves = posBefore[0] !== posAfter[0] || posBefore[1] !== posAfter[1];
    checks.animationRuns = Boolean(
      frameWarm && frameAfter && (frameWarm !== frameAfter || frameBefore !== frameAfter),
    );
  } finally {
    if (previous === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, previous);
    if (previousView === null) localStorage.removeItem(VIEW_KEY);
    else localStorage.setItem(VIEW_KEY, previousView);
  }

  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  result.pass = result.failed.length === 0;
  return JSON.stringify(result, null, 2);
})();
