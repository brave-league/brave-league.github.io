// 조기 퇴원 전용 팝업 (2026-10-24): 간호순 LV.1, 남은 3턴에서 성공 → 전용 팝업, 대기열 해제.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/early-discharge.png 1280 720 검증기록/probe/early-discharge.setup.js 350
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
  const checks = {};
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const { tickHospital } = await import('/src/app/center.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const helper = career.owned[0];
  helper.fatigue = 5;
  const patient = createStarterOwned(byKey.get('0001'));
  const patientName = patient.nickname || byKey.get('0001').ko;
  patient.fatigue = 0;
  patient.hospitalTurns = 3;
  career.owned.push(patient);
  career.party.push(patient.id);
  career.center = { facility: 0, nurse: 1 };
  career.player = { ...career.player, day: 3, period: '밤' };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);

  // 마지막 1턴에서 성공한 것은 조기 퇴원이 아니다.
  const lastTurn = tickHospital(
    { ...career, owned: [{ ...patient, hospitalTurns: 1 }], pendingEarlyDischarges: [] },
    () => 0,
  );
  checks.notEarlyOnFinalTurn =
    lastTurn.pendingEarlyDischarges?.length === 0 &&
    lastTurn.pendingNormalDischarges?.length === 1 &&
    lastTurn.owned[0]?.hospitalTurns === 0;

  const originalRandom = Math.random;
  Math.random = () => 0;
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(50);
  menu
    .querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="포켓몬센터"]')
    .click();
  await until(() => document.querySelector('.center-panel'));
  await wait(150);
  document.querySelector('.art-choice-card')?.click();
  await wait(100);
  document.querySelector(`.center-row[data-mon="${helper.id}"]`)?.click();
  await wait(120);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  await wait(3250);
  document.querySelector('[data-action="center-heal-done"]')?.click();
  await wait(1200);

  const popup = await until(() => document.querySelector('.early-discharge-overlay'));
  Math.random = originalRandom;
  checks.popup = Boolean(popup);
  checks.separateFromExploration = !popup?.querySelector('.explore-return-panel');
  checks.title = popup?.querySelector('.early-discharge-title')?.textContent ===
    '간호순의 빠른 처치로 일찍 퇴원했습니다!';
  checks.kicker = popup?.querySelector('.early-discharge-kicker')?.textContent === '조기 퇴원';
  checks.name = popup?.querySelector('.early-discharge-name')?.textContent === patientName;
  const portrait = popup?.querySelector('.early-discharge-portrait img');
  if (portrait) await until(() => portrait.complete && portrait.naturalWidth > 0, 5000);
  checks.portrait = Boolean(portrait) && portrait.complete && portrait.naturalWidth > 0;
  const after = window.__pbl.career;
  result.day = after.player.day;
  result.pendingAtOpen = after.pendingEarlyDischarges ?? [];
  checks.turnsCleared = after.owned.find((mon) => mon.id === patient.id)?.hospitalTurns === 0;
  checks.pendingAtOpen = after.pendingEarlyDischarges?.includes(patient.id) === true;
  checks.savedAtOpen = (await store.load(0))?.pendingEarlyDischarges?.includes(patient.id) === true;

  popup?.querySelector('[data-action="early-discharge-done"]')?.click();
  await wait(400);
  const closed = window.__pbl.career;
  checks.closed = !document.querySelector('.early-discharge-overlay');
  checks.pendingCleared = (closed.pendingEarlyDischarges ?? []).length === 0;
  checks.savedCleared = ((await store.load(0))?.pendingEarlyDischarges ?? []).length === 0;
  return done();
})();
