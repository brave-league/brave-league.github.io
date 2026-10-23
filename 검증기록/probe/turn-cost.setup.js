// 턴을 쓰는 행동 표시 검증 (2026-10-20, 2026-10-21 배틀 메뉴로 바뀜): 배틀 > 프리배틀 로비
//  - 로비 제목 '프리배틀' 앞에 모래시계(ui/icons/timer-icon.png, 30px). 난이도 칸(초급·중급·고급)에는 없다.
//  - 모래시계에 마우스를 올리면 '이 행동은 턴을 소모합니다' 팝업, 내리면 닫힘.
//  - (예전 로비 첫 화면의 프리배틀/타이틀 매치 고르기는 홈 메뉴 '배틀' 칸으로 옮겼다)
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/turn-cost.png 1280 760 검증기록/probe/turn-cost.setup.js 400
// 끝 상태(캡처): 모래시계 팝업 열림.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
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
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(createStarterCareer('게스트', byKey.get('0004')));

  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await wait(300);
  farmEl.querySelector('.home-menu-item[data-menu="battle"] .home-menu-button').click();
  const row = await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="프리배틀"]'));
  row.click();
  const scene = await until(() => document.querySelector('.sky-scene-backdrop .sky-scene'));
  checks.lobbyOpen = Boolean(scene);
  if (!scene) return done();
  const title = scene.querySelector('.sky-scene-title');
  checks.titleText = title.textContent.endsWith('프리배틀');
  const icon = title.querySelector('[data-turn-cost] img.turn-cost-icon');
  checks.iconOnTitle = Boolean(icon);
  if (!icon) return done();
  await until(() => icon.complete, 3000);
  checks.iconLoaded = icon.naturalWidth === 158 && icon.naturalHeight === 237;
  const titleRect = title.getBoundingClientRect();
  const iconRect = icon.getBoundingClientRect();
  checks.besideTitle = iconRect.top >= titleRect.top - 6 && iconRect.bottom <= titleRect.bottom + 6;
  const textRect = title.querySelector(':scope > span:last-child').getBoundingClientRect();
  checks.beforeText = iconRect.right <= textRect.left;
  checks.iconSize30 = Math.abs(iconRect.height / (scene.getBoundingClientRect().height / scene.offsetHeight) - 30) < 1.5;
  // 난이도 칸에는 모래시계가 없다
  checks.noIconOnTiers = document.querySelectorAll('.sky-choice[data-tier]').length === 9 && !document.querySelector('.sky-choice[data-tier] [data-turn-cost]');

  // 팝업
  const wrap = title.querySelector('[data-turn-cost]');
  const tip = wrap.querySelector('.turn-cost-tip');
  const shown = () => parseFloat(getComputedStyle(tip).opacity) > 0.9;
  checks.tipHiddenFirst = !shown();
  checks.tipText = tip.textContent === '이 행동은 턴을 소모합니다';
  wrap.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false }));
  await wait(200);
  checks.tipOpens = shown();
  checks.tipInsidePanel = tip.getBoundingClientRect().left >= scene.getBoundingClientRect().left;
  wrap.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false }));
  await wait(200);
  checks.tipClosesOnLeave = !shown();
  wrap.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false }));
  await wait(300);
  return done();
})();
