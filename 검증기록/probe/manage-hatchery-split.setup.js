// 운영 메뉴: 목장·알 부화장을 별도 항목으로, 일정은 HUD 달력 아이콘으로 이동 (2026-10-25).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/manage-hatchery-split.png 1280 720 검증기록/probe/manage-hatchery-split.setup.js 350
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
  await wait(250);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(250);
  const panel = menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden])');
  const rows = [...(panel?.querySelectorAll('.home-menu-row') ?? [])];
  const labels = rows.map((row) => row.dataset.item);
  const box = panel?.getBoundingClientRect();
  const image = panel ? getComputedStyle(panel).backgroundImage : '';
  const checks = {
    open: Boolean(panel),
    fiveRows: rows.length === 5,
    noSchedule: !labels.includes('일정'),
    ranch: labels.includes('목장'),
    hatchery: labels.includes('알 부화장'),
    order: labels.slice(-2).join(',') === '목장,알 부화장',
    fiveRowArt: image.includes('expanded_5'),
    height: Boolean(box && box.height > 250),
  };
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
    labels,
    height: box ? Math.round(box.height) : null,
  };
})();
