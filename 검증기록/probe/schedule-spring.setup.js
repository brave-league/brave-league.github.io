// 운영 > 일정 (봄 1주차 토요일 5일): 친선전 3칸 + 오늘/주말 표시.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/schedule-spring.png 1280 720 검증기록/probe/schedule-spring.setup.js 900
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
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await until(() => farmEl.querySelector('.home-bubbles'));
  await wait(300);
  const findButton = (label) =>
    [...document.querySelectorAll('.home-menu button')].find((button) => button.textContent.trim() === label);
  findButton('운영')?.click();
  await wait(120);
  const schedule = findButton('일정');
  checks.hasScheduleMenu = Boolean(schedule);
  schedule?.click();

  const screen = await until(() => document.querySelector('.schedule-screen'));
  checks.screenOpened = Boolean(screen);
  if (!screen) return done();
  await wait(500);

  checks.days = screen.querySelectorAll('.schedule-day').length === 21;
  checks.weeks = screen.querySelectorAll('.schedule-week-label').length === 3;
  checks.rows = screen.querySelectorAll('.schedule-days').length === 3;
  checks.weekdays = screen.querySelectorAll('.schedule-weekday').length === 21;
  checks.weekends = screen.querySelectorAll('.schedule-day.is-weekend').length === 3;
  checks.events = screen.querySelectorAll('.schedule-day.is-event').length === 3;
  checks.today = screen.querySelectorAll('.schedule-day.is-today').length === 1;
  checks.todayDay = screen.querySelector('.schedule-day.is-today')?.dataset.day === '6';
  checks.todayEvent = screen.querySelector('.schedule-day.is-today')?.classList.contains('is-event') === true;
  const labels = [...screen.querySelectorAll('.schedule-event')].map((node) =>
    [...node.querySelectorAll('.schedule-event-line')].map((line) => line.textContent).join(' '),
  );
  result.labels = labels;
  checks.friendlyLabels = labels.length === 3 && labels.every((label) => label.startsWith('친선전'));
  checks.header = screen.querySelector('.schedule-meta-line b')?.textContent === '1년차 · 봄';
  checks.seasonLarge = parseFloat(getComputedStyle(screen.querySelector('.schedule-season')).fontSize) >= 30;
  checks.eventLines = [...screen.querySelectorAll('.schedule-event')].every(
    (item) => item.querySelectorAll('.schedule-event-line').length === 2,
  );
  checks.todayText = screen.querySelector('.schedule-today')?.textContent?.includes('6일 (토)') === true;
  result.state = { days: screen.querySelectorAll('.schedule-day').length, labels };
  return done();
})();
