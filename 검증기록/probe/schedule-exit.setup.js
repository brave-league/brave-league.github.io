// 일정 [나가기] 무반응 (2026-10-26): 나가기 위를 덮는 것이 없는지, 두 번 눌러 열어도 창이 하나이고 나가기로 닫히는지
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 20; t++) { const v = await fn(); if (v) return v; await wait(20); } return null; };
  const checks = {};
  const info = {};
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 3, season: 1, period: '낮' };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
  await wait(800);
  const icon = document.querySelector('.home-hud-calendar');
  icon.click(); icon.click(); icon.click();
  await until(() => document.querySelector('.schedule-screen'));
  await wait(800);
  checks.oneScreen = document.querySelectorAll('.schedule-screen').length === 1;
  const exit = document.querySelector('.schedule-exit');
  const box = exit.getBoundingClientRect();
  const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  info.top = top?.className;
  checks.exitOnTop = top === exit || exit.contains(top);
  // 실제 마우스처럼: pointerdown → click
  exit.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  exit.click();
  await wait(300);
  checks.closed = document.querySelectorAll('.schedule-screen').length === 0;
  // 다시 열고 Esc
  icon.click();
  await until(() => document.querySelector('.schedule-screen'));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
  await wait(300);
  checks.escCloses = document.querySelectorAll('.schedule-screen').length === 0;
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
