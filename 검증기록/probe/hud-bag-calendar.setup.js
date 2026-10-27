// 홈 바로가기 (2026-10-25): 가방(왼쪽 위 설정 톱니바퀴 아래) · 일정(HUD 왼쪽) 아이콘과 클릭 동작.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/hud-bag-calendar.png 1280 720 검증기록/probe/hud-bag-calendar.setup.js 350
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 20; t++) {
      const value = await fn();
      if (value) return value;
      await wait(20);
    }
    return null;
  };
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 10, period: '낮', money: 50000 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(300);

  const bag = farm.querySelector('[data-home-hud-bag]');
  const calendar = farm.querySelector('[data-home-hud-calendar]');
  const hud = farm.querySelector('.pobre-hud');
  const gear = farm.querySelector('[data-home-settings]');
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const bagBox = rect(bag);
  const calBox = rect(calendar);
  const hudBox = rect(hud);
  const gearBox = rect(gear);
  const bagImg = bag?.querySelector('img');
  const calImg = calendar?.querySelector('img');
  const label = calendar?.querySelector('.home-hud-calendar-label');

  const checks = {
    bagExists: Boolean(bag),
    calendarExists: Boolean(calendar),
    bagImage: Boolean(bagImg?.getAttribute('src')?.includes('ui/home/backpack2.webp')),
    calendarImage: Boolean(calImg?.getAttribute('src')?.includes('ui/home/calander.webp')),
    calendarLabel: label?.textContent === '일정',
    bagBelowGear:
      Boolean(bagBox && gearBox) &&
      bagBox.top >= gearBox.bottom + 6 &&
      Math.abs((bagBox.left + bagBox.right) / 2 - (gearBox.left + gearBox.right) / 2) < 1.5,
    calendarLeftOfHud: Boolean(calBox && hudBox) && calBox.right <= hudBox.left - 4,
    calendarNearTop: Boolean(calBox && hudBox) && calBox.top >= hudBox.top && calBox.top <= hudBox.top + 16,
    noScheduleInManage: ![
      ...farm.querySelectorAll('.home-menu-item[data-menu="manage"] .home-menu-row'),
    ].some((row) => row.dataset.item === '일정'),
  };

  // 일정: 달력 아이콘 → 14일 달력 팝업 (2026-10-27)
  calendar?.click();
  const schedule = await until(() => document.querySelector('.schedule-screen'));
  checks.scheduleOpens = Boolean(schedule);
  schedule?.querySelector('[data-action="exit"]')?.click();
  await wait(120);
  checks.scheduleCloses = !document.querySelector('.schedule-screen');

  // 가방: HUD 아래 아이콘 → 가방 화면
  bag?.click();
  const bagScreen = await until(() => document.querySelector('.bag-overlay'));
  checks.bagOpens = Boolean(bagScreen);
  bagScreen?.querySelector('[data-action="bag-close"]')?.click();
  await wait(120);
  checks.bagCloses = !document.querySelector('.bag-overlay');

  return {
    checks,
    failed: Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([name]) => name),
    boxes: { hud: hudBox, gear: gearBox, bag: bagBox, calendar: calBox },
  };
})();
