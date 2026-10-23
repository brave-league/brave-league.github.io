// 일요일 휴일: HUD/달력 빨강은 일요일만, 외출 잠금 + 휴일 안내 팝업 (2026-10-23).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/holiday.png 1280 720 검증기록/probe/holiday.setup.js 700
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
  const career = createStarterCareer('휴일검증', byKey.get('0004'));
  career.player = { ...career.player, season: 1, day: 7, period: '낮', rank: '주니어', money: 500 };
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  await wait(400);

  const weekday = farm.querySelector('.pobre-hud-weekday');
  result.hudWeekday = weekday?.textContent;
  checks.hudSunday = weekday?.textContent === '일' && weekday.classList.contains('is-weekend');
  checks.hudRed = getComputedStyle(weekday).color === 'rgb(208, 38, 27)';

  const outing = farm.querySelector('.home-menu-item[data-menu="outing"]');
  checks.outingBlocked = Boolean(outing) && outing.classList.contains('is-blocked');
  checks.outingGray = Boolean(outing) && getComputedStyle(outing.querySelector('.home-menu-button')).filter.includes('grayscale');
  checks.otherTabsOpen = !farm.querySelector('.home-menu-item[data-menu="training"]')?.classList.contains('is-blocked') &&
    !farm.querySelector('.home-menu-item[data-menu="battle"]')?.classList.contains('is-blocked');

  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(60);
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="일정"]')?.click();
  const schedule = await until(() => document.querySelector('.schedule-screen'));
  checks.scheduleOpened = Boolean(schedule);
  if (schedule) {
    await wait(250);
    result.weekends = [...schedule.querySelectorAll('.schedule-day.is-weekend')].map((node) => node.dataset.day);
    checks.weekends = result.weekends.join(',') === '7,14,21';
    checks.saturdayNotRed = !schedule.querySelector('.schedule-day[data-day="6"]')?.classList.contains('is-weekend');
    checks.legend = schedule.querySelector('.schedule-legend')?.textContent?.includes('빨강 = 일요일') ?? false;
    schedule.querySelector('[data-action="exit"]')?.click();
    await wait(200);
  }

  farm.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button')?.click();
  const notice = await until(() => farm.querySelector('.home-match-notice'));
  checks.notice = Boolean(notice) && notice.dataset.holiday === 'true';
  checks.noticeTitle = notice?.querySelector('.home-match-notice-title')?.textContent === '휴일에는 외출을 할 수 없습니다!';
  checks.noticeText = notice?.textContent?.includes('일요일에는 외출할 수 없습니다') ?? false;
  result.periodAfter = document.querySelector('.pobre-hud-period')?.textContent;
  checks.noTurn = result.periodAfter === '낮';
  return done();
})();
