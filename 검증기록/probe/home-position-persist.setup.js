// 플레이어 목장 포켓몬 위치가 다른 화면에 다녀와도 유지되는지 (2026-10-25).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/home-position-persist.png 1280 720 검증기록/probe/home-position-persist.setup.js 400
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
  const { createStarterCareer, createStarterOwned, partyMons } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const friend = createStarterOwned(byKey.get('0001'));
  career.owned.push(friend);
  career.party.push(friend.id);
  career.player = { ...career.player, day: 10, period: '낮' };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  window.localStorage.removeItem('pbl-player-home-positions-v1');
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(500);
  const mon = document.querySelector(`.dev-home-mon[data-id="${career.owned[0].id}"]`);
  const before = mon ? { x: parseFloat(mon.style.left), y: parseFloat(mon.style.top) } : null;
  const rect = mon?.getBoundingClientRect();
  let storedAfterDrag = null;
  if (mon && rect) {
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    mon.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: x, clientY: y, pointerId: 7 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1, clientX: x + 90, clientY: y + 30, pointerId: 7 }));
    await wait(80);
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, clientX: x + 90, clientY: y + 30, pointerId: 7 }));
    await wait(250);
    const raw = window.localStorage.getItem('pbl-player-home-positions-v1');
    storedAfterDrag = raw ? JSON.parse(raw)[career.owned[0].id] ?? null : null;
  }
  const latest = window.__pbl.career;
  window.__pbl.farm?.refreshPartners(partyMons(latest, byKey));
  await wait(500);
  const afterEl = document.querySelector(`.dev-home-mon[data-id="${career.owned[0].id}"]`);
  const after = afterEl ? { x: parseFloat(afterEl.style.left), y: parseFloat(afterEl.style.top) } : null;
  const delta = before && after ? Math.hypot(after.x - before.x, after.y - before.y) : 0;
  const storedDelta = storedAfterDrag && after
    ? Math.hypot(after.x - storedAfterDrag.x, after.y - storedAfterDrag.y)
    : Infinity;
  const checks = {
    moved: Boolean(before && storedAfterDrag) && Math.hypot(storedAfterDrag.x - before.x, storedAfterDrag.y - before.y) > 20,
    stored: Boolean(storedAfterDrag && Number.isFinite(storedAfterDrag.x)),
    restored: delta > 20,
    exactAfterRefresh: storedDelta < 2,
    twoMons: document.querySelectorAll('.dev-home-mon').length === 2,
  };
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
    before,
    storedAfterDrag,
    after,
  };
})();
