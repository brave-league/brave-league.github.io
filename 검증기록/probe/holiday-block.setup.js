// 일요일 홈 UI: 배틀·외출 탭 잠금 + 안내 문구 (2026-10-25).
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let i = 0; i < ms / 50; i++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0001'));
  career.player = { ...career.player, day: 7, period: '낮', money: 50000 };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(700);
  document.querySelector('[data-news="close"]')?.click();
  await wait(200);

  const item = (menu) => farm?.querySelector(`.home-menu-item[data-menu="${menu}"]`);
  checks.battleBlocked = Boolean(item('battle')?.classList.contains('is-blocked'));
  checks.outingBlocked = Boolean(item('outing')?.classList.contains('is-blocked'));
  const filter = item('battle') ? getComputedStyle(item('battle').querySelector('.home-menu-button')).filter : '';
  checks.battleGray = filter.includes('grayscale');

  item('battle')?.querySelector('.home-menu-button')?.click();
  const notice = await until(() => document.querySelector('.home-match-notice'));
  checks.battleNotice = Boolean(notice);
  checks.noticeTitle = notice?.querySelector('.home-match-notice-title')?.textContent === '일요일에는 배틀과 외출을 할 수 없습니다!';
  checks.noticeText = notice?.querySelector('.home-match-notice-text')?.textContent?.includes('일요일에는 배틀과 외출을 할 수 없습니다');
  document.querySelector('.home-match-notice-ok')?.click();
  await wait(200);
  item('outing')?.querySelector('.home-menu-button')?.click();
  const notice2 = await until(() => document.querySelector('.home-match-notice'));
  checks.outingNotice = Boolean(notice2);
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key),
    day: career.player.day,
  };
})();
