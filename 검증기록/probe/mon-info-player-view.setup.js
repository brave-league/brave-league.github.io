window.__infoTarget = 'player';
window.__infoKeepOpen = true;
// 목장 포켓몬 정보 검증 (src/ui/devHomeScreen.ts · monInfoPanel.ts):
//  포켓몬 클릭(제자리에서 짧게) → 바로 오른쪽 아래 정보창 (초상화·육각형 6값·HP 현재/최대·성격 색·특성·기술 4개)
//  머리 위 [정보] 버튼은 없앴다 (2026-10-21) · 끌기·길게 누르기는 클릭으로 보지 않는다 · 빈 땅을 누르거나 Esc 를 누르면 닫힌다.
// 대상: window.__infoTarget = 'dev'(기본, DEV 홈에 리자몽을 불러옴) | 'player'(게스트 세이브가 있는 상태의 플레이어 목장)
// 정보창을 연 채로 캡처하려면 맨 앞에 window.__infoKeepOpen = true; 를 붙인다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/mon-info.png 1280 760 검증기록/probe/mon-info.setup.js 500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 8000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const TARGET = window.__infoTarget ?? 'dev';
  const KEEP_OPEN = window.__infoKeepOpen ?? false;
  const checks = {};
  const result = { target: TARGET };
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };
  const { ownedStats } = await import('/src/app/career.ts');
  const { NATURES } = await import('/src/game/build.ts');
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((e) => [e.key, e]));

  let root;
  if (TARGET === 'dev') {
    document.querySelector('[data-dev-toggle]')?.click();
    document.querySelector('[data-dev="home"]')?.click();
    root = await until(() => {
      const home = document.getElementById('dev-home-screen');
      return home && !home.hidden ? home : null;
    });
    await wait(800);
    // 리자몽을 한 마리 불러온다 (Lv.50 랜덤 개체)
    root.querySelector('[data-dev-home="open-picker"]').click();
    const pickBtn = await until(() => root.querySelector('.dev-home-pick[data-key="0006"]'));
    pickBtn.click();
    root.querySelector('[data-dev-home="close-picker"]').click();
  } else {
    document.querySelector('[data-action="guest"]').click();
    root = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  }
  await wait(900);
  const mons = [...root.querySelectorAll('.dev-home-mon')];
  const monEl = TARGET === 'dev' ? mons.filter((m) => m.dataset.key === '0006').pop() : mons[0];
  checks.monFound = Boolean(monEl);
  if (!monEl) return done();
  const panel = root.querySelector('.mi-panel');

  const press = (target, dx = 0, dy = 0, holdMs = 60) => {
    const r = target.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: x, clientY: y, pointerId: 1 }));
    return wait(holdMs).then(() => {
      if (dx || dy) window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x + dx, clientY: y + dy, pointerId: 1 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, clientX: x + dx, clientY: y + dy, pointerId: 1 }));
    });
  };

  // 1) 끌기(40px)는 클릭이 아니다 → 정보창 안 열림
  await press(monEl, 40, 0, 120);
  await wait(100);
  checks.dragIsNotClick = panel.hidden;
  // 1-2) 길게 누르기(제자리 600ms)도 클릭이 아니다
  await press(monEl, 0, 0, 600);
  await wait(100);
  checks.longPressIsNotClick = panel.hidden;
  // 2) 클릭 → 바로 정보창 ([정보] 버튼 없음)
  await press(monEl);
  await wait(200);
  checks.noInfoButton = !root.querySelector('.home-info-button');
  checks.panelOpen = !panel.hidden;
  const pr = panel.getBoundingClientRect();
  const sr = root.getBoundingClientRect();
  const k = sr.width / 1280;
  result.panelRect = [Math.round((pr.left - sr.left) / k), Math.round((pr.top - sr.top) / k), Math.round(pr.width / k), Math.round(pr.height / k)];
  checks.panelBottomRight = pr.right <= sr.right && pr.bottom <= sr.bottom && (pr.left - sr.left) / k > 600;
  // 내용: 그 포켓몬의 개체 정보와 같은지
  const key = panel.dataset.key;
  const entry = byKey.get(key);
  const owned =
    TARGET === 'dev'
      ? JSON.parse(localStorage.getItem('pbl-dev-home-v3')).find((m) => m.id === monEl.dataset.id)?.owned
      : (await (await import('/src/app/save.ts')).LocalCareerStore.prototype.load.call(new (await import('/src/app/save.ts')).LocalCareerStore((await import('/src/app/save.ts')).guestDbName()), 0)).owned[0];
  result.owned = owned && { level: owned.level, nature: owned.nature, ability: owned.ability, moves: owned.moves, ivs: owned.ivs };
  const stats = ownedStats(entry, owned);
  result.stats = stats;
  const values = [...panel.querySelectorAll('.mi-hex-value')].map((t) => t.textContent);
  result.hexValues = values;
  // 꼭짓점 순서: HP·공격·방어·스피드·특수방어·특수공격
  const want = [`${Math.min(owned.hp, stats.hp)}/${stats.hp}`, stats.atk, stats.def, stats.spe, stats.spd, stats.spa].map(String);
  checks.hexValues = JSON.stringify(values) === JSON.stringify(want);
  const nature = NATURES.find((n) => n.id === owned.nature);
  const labels = [...panel.querySelectorAll('.mi-hex-label')];
  const order = ['hp', 'atk', 'def', 'spe', 'spd', 'spa'];
  checks.natureColors = !nature?.up || (labels[order.indexOf(nature.up)].classList.contains('is-up') && labels[order.indexOf(nature.down)].classList.contains('is-down'));
  checks.portrait = panel.querySelector('.mi-face').src.includes(`/${entry.key}.png`);
  checks.level = panel.querySelector('.mi-level').textContent === `Lv.${owned.level}`;
  const { expForLevel, EXP_LEVEL_MAX } = await import('/src/game/exp.ts');
  const infoLevel = Math.max(1, Math.min(EXP_LEVEL_MAX, owned.level));
  const startExp = expForLevel(entry.no, infoLevel);
  const endExp = infoLevel >= EXP_LEVEL_MAX ? startExp : expForLevel(entry.no, infoLevel + 1);
  const needExp = Math.max(0, endExp - startExp);
  const gotExp = Math.max(0, Math.min(needExp, (owned.exp ?? startExp) - startExp));
  const wantExp = infoLevel >= EXP_LEVEL_MAX ? 'MAX' : `${gotExp.toLocaleString('ko-KR')} / ${needExp.toLocaleString('ko-KR')}`;
  checks.expBar = Boolean(panel.querySelector('.mi-exp-track')) && Boolean(panel.querySelector('.mi-exp-fill'));
  checks.expValue = panel.querySelector('.mi-exp-value')?.textContent === wantExp;
  checks.expWidth = Math.abs(parseFloat(panel.querySelector('.mi-exp-fill')?.style.width ?? '0') - (needExp > 0 ? (gotExp / needExp) * 100 : 100)) < 0.2;
  const { DATA } = await import('/src/game/data.ts');
  checks.ability = panel.querySelector('.mi-ability-name').textContent === (DATA.abilities[owned.ability]?.ko ?? owned.ability);
  // 2026-10-21: 이름 밑 가로 타입 + 오른쪽 성격 (타입 수·한글 이름·타입 아이콘·이름 아래·성격 자리 고정 = 타입 칸 132 + 8)
  const typeBadges = [...panel.querySelectorAll('.mi-type-row .mi-type')];
  result.types = typeBadges.map((b) => b.textContent);
  checks.typesUnderFace = typeBadges.length === entry.types.length &&
    typeBadges.every((b, i) => b.textContent === (DATA.types[entry.types[i]]?.ko ?? entry.types[i]) && b.querySelector('img').src.includes(`/types/${entry.types[i].toLowerCase()}.png`)) &&
    typeBadges[0].getBoundingClientRect().top >= panel.querySelector('.mi-title').getBoundingClientRect().bottom - 0.5;
  {
    const row = panel.querySelector('.mi-type-row');
    const natureEl = row.querySelector('.mi-sub');
    const headText = panel.querySelector('.mi-head-text');
    const groupLeft = Math.min(typeBadges[0].getBoundingClientRect().left, natureEl.getBoundingClientRect().left);
    const groupRight = Math.max(typeBadges[typeBadges.length - 1].getBoundingClientRect().right, natureEl.getBoundingClientRect().right);
    const target = headText.getBoundingClientRect().left + headText.getBoundingClientRect().width / 2;
    result.typeGroupCenter = { group: (groupLeft + groupRight) / 2, target };
    checks.natureCentered = natureEl.textContent.endsWith('\uC131\uACA9') && Math.abs((groupLeft + groupRight) / 2 - target) < 3;
    const face = panel.querySelector('.mi-face').getBoundingClientRect();
    const title = panel.querySelector('.mi-title');
    const parts = [...title.children].map((child) => child.getBoundingClientRect());
    const titleLeft = Math.min(...parts.map((rect) => rect.left));
    const titleRight = Math.max(...parts.map((rect) => rect.right));
    const panelRect = panel.getBoundingClientRect();
    const center = panelRect.left + panelRect.width / 2;
    checks.headerCentered = Math.abs(face.left + face.width / 2 - center) < 2 &&
      Math.abs((titleLeft + titleRight) / 2 - center) < 2;
  }
  const moveNames = [...panel.querySelectorAll('.mi-move-name')].map((n) => n.textContent);
  result.moveNames = moveNames;
  checks.moves = JSON.stringify(moveNames) === JSON.stringify(owned.moves.map((m) => DATA.moves[m].ko));
  checks.movePp = [...panel.querySelectorAll('.mi-move-pp')].every((p, i) => p.textContent === `${owned.pp[i]}/${DATA.moves[owned.moves[i]].pp}`);

  // 4) 판(후보 E): 특성 설명이 생략되지 않고(줄 수 제한·말줄임 없음) 내용이 판 밖으로 넘치지 않는다
  const desc = panel.querySelector('.mi-ability-desc');
  checks.abilityDescFull = desc.scrollHeight <= desc.clientHeight + 1 && getComputedStyle(desc).webkitLineClamp === 'none';
  checks.noOverflow = panel.scrollHeight <= panel.clientHeight + 1 && panel.scrollWidth <= panel.clientWidth + 1;
  checks.battleMoveArt = [...panel.querySelectorAll('.mi-move')].every((m) => getComputedStyle(m).backgroundImage.includes('-m.png'));
  if (KEEP_OPEN) return done();
  // 5) 닫기: 빈 땅 → 닫힘, Esc → 닫힘
  const world = root.querySelector('[data-dev-home-world]');
  world.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: sr.left + 300 * k, clientY: sr.top + 400 * k, pointerId: 2 }));
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, clientX: sr.left + 300 * k, clientY: sr.top + 400 * k, pointerId: 2 }));
  await wait(100);
  checks.closeOnMap = panel.hidden;
  await press(monEl);
  await wait(150);
  checks.reopenOnClick = !panel.hidden;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
  await wait(100);
  checks.closeOnEsc = panel.hidden;
  return done();
})();
