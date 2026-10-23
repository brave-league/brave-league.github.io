// 경기일(봄 1주차 토요일 낮): 농장 경기 버튼·초기화 버튼 왼쪽 위·훈련/배틀/외출 탭 잠금·안내 팝업.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/match-day.png 1280 720 검증기록/probe/match-day.setup.js 900
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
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
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, season: 1, day: 6, period: '낮', rank: '주니어', money: 500 };
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  const match = await until(() => farm.querySelector('.home-match:not([hidden])'));
  checks.matchButton = Boolean(match);
  if (!match) return done();
  await wait(300);

  const rect = match.getBoundingClientRect();
  result.matchRect = { left: Math.round(rect.left), top: Math.round(rect.top), right: Math.round(rect.right), bottom: Math.round(rect.bottom) };
  checks.bottomRight = rect.right > 1180 && rect.bottom > 640;
  checks.label = match.querySelector('.home-match-label')?.textContent === '친선전';
  checks.sub = (match.querySelector('.home-match-sub')?.textContent ?? '').includes('1주차');
  checks.sidebar = (match.querySelector('.home-match-sidebar')?.getAttribute('src') ?? '').includes('sidebar_left.png');
  checks.copy = Boolean(match.querySelector('.home-match-copy'));
  checks.labelSize = getComputedStyle(match.querySelector('.home-match-label')).fontSize === '30px';
  checks.noSkyPlaque = !match.querySelector('.home-match-plaque');
  checks.theme = match.dataset.theme === 'charcoal-gold';

  const reset = farm.querySelector('.home-reset');
  const rr = reset?.getBoundingClientRect();
  result.resetRect = rr ? { left: Math.round(rr.left), top: Math.round(rr.top) } : null;
  checks.resetTopLeft = Boolean(rr) && rr.left < 40 && rr.top < 60;

  const blocked = [...farm.querySelectorAll('.home-menu-item.is-blocked')].map((item) => item.dataset.menu);
  result.blocked = blocked;
  checks.blockedTabs = blocked.length === 3 && ['training', 'battle', 'outing'].every((id) => blocked.includes(id));
  checks.otherTabsOpen = !farm.querySelector('.home-menu-item[data-menu="pokemon"]')?.classList.contains('is-blocked') &&
    !farm.querySelector('.home-menu-item[data-menu="manage"]')?.classList.contains('is-blocked');

  farm.querySelector('.home-menu-item[data-menu="training"] .home-menu-button')?.click();
  const notice = await until(() => farm.querySelector('.home-match-notice'));
  checks.notice = Boolean(notice);
  const noticeText = notice?.textContent ?? '';
  checks.noticeMessage = noticeText.includes('경기를 먼저 진행해야 합니다!');
  checks.noticeClosed = false;
  notice?.querySelector('.home-match-notice-ok')?.click();
  await wait(100);
  checks.noticeClosed = !farm.querySelector('.home-match-notice');

  match.click();
  const friendly = await until(() => document.querySelector('.friendly-screen'));
  checks.friendlyOpened = Boolean(friendly);
  if (friendly) {
    const exit = [...friendly.querySelectorAll('button')].find((button) => button.textContent.trim() === '나가기');
    exit?.click();
    const back = await until(
      () => document.querySelector('#dev-home-screen.is-player:not([hidden]) .home-match:not([hidden])'),
      8000,
    );
    await wait(600);
    checks.backToFarm = Boolean(back);
    checks.stillBlocked = document.querySelectorAll('.home-menu-item.is-blocked').length === 3;
  }
  return done();
})();
