// 입원 기간이 끝난 정상 퇴원 팝업 (2026-10-25).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/normal-discharge.png 1280 720 검증기록/probe/normal-discharge.setup.js 350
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
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const { tickHospital } = await import('/src/app/center.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const patient = createStarterOwned(byKey.get('0001'));
  patient.hospitalTurns = 1;
  career.owned.push(patient);
  career.party.push(patient.id);
  career.center = { facility: 0, nurse: 0 };
  career.player = { ...career.player, day: 7, period: '낮' };
  const ticked = tickHospital({ ...career, owned: [{ ...patient, hospitalTurns: 1 }] }, () => 0);
  const tickChecks = {
    normalQueued: ticked.pendingNormalDischarges?.includes(patient.id) === true,
    notEarly: (ticked.pendingEarlyDischarges ?? []).length === 0,
    cleared: ticked.owned[0]?.hospitalTurns === 0,
  };
  career.owned = career.owned.map((mon) => (mon.id === patient.id ? { ...mon, hospitalTurns: 0 } : mon));
  career.pendingNormalDischarges = [patient.id];
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  const popup = await until(() => document.querySelector('.early-discharge-overlay'), 12000);
  await wait(250);
  const name = patient.nickname || byKey.get('0001').ko;
  const checks = {
    ...tickChecks,
    popup: Boolean(popup),
    kind: popup?.getAttribute('data-discharge-kind') === 'normal',
    kicker: popup?.querySelector('.early-discharge-kicker')?.textContent === '퇴원',
    title: popup?.querySelector('.early-discharge-title')?.textContent === '퇴원했습니다!',
    name: popup?.querySelector('.early-discharge-name')?.textContent === name,
    pendingSaved: (window.__pbl.career.pendingNormalDischarges ?? []).includes(patient.id),
  };
  popup?.querySelector('[data-action="early-discharge-done"]')?.click();
  await wait(500);
  checks.closed = !document.querySelector('.early-discharge-overlay');
  checks.pendingCleared = ((await store.load(0))?.pendingNormalDischarges ?? []).length === 0;
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
  };
})();
