// 피로도/부상 시스템 검증 (2026-10-23).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/fatigue-info.png 1280 760 검증기록/probe/fatigue.setup.js 500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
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
  await until(() => window.__pbl);
  const F = await import('/src/app/fatigue.ts');
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  checks.bands =
    F.fatigueBand(0).chance === 0.03 &&
    F.fatigueBand(20).chance === 0.05 &&
    F.fatigueBand(50).chance === 0.08 &&
    F.fatigueBand(80).chance === 0.15 &&
    F.fatigueBand(100).key === 'unable';

  const career = createStarterCareer('피로검증', byKey.get('0001'));
  for (const key of ['0004', '0007']) career.owned.push(createStarterOwned(byKey.get(key)));
  career.party = career.owned.map((mon) => mon.id);
  const injured = career.owned[0];
  injured.fatigue = 55;
  injured.injuries = ['leg', 'waist'];
  injured.notices = { injury: { at: Date.now(), snoozed: false } };
  career.owned[1].fatigue = 100;
  career.owned[2].fatigue = 10;
  const stages = F.injuryStages(injured);
  checks.injuryStages = stages.spe === -2 && F.injuryHpScale(injured) === 0.8;
  const sample = { ...career, owned: career.owned.map((mon) => ({ ...mon })) };
  const sampleMon = sample.owned[1];
  sampleMon.fatigue = 50;
  sampleMon.injuries = [];
  sampleMon.notices = {};
  const rolled = F.applyActionFatigue(sample, [sampleMon.id], 20, () => 0, 123);
  const afterMon = rolled.career.owned.find((mon) => mon.id === sampleMon.id);
  checks.injuryRoll = afterMon.fatigue === 70 && afterMon.injuries.length === 1 && afterMon.notices.injury?.at === 123 && rolled.injuries.length === 1;
  sampleMon.injuries = ['leg', 'head', 'body', 'back', 'arm', 'waist'];
  const noMore = F.applyActionFatigue(sample, [sampleMon.id], 10, () => 0, 124);
  checks.injuryUnique = noMore.injuries.length === 0 && noMore.career.owned.find((mon) => mon.id === sampleMon.id).injuries.length === 6;

  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farm = Boolean(farm);
  if (!farm) return done();
  await wait(600);
  const bubble = await until(() => farm.querySelector('.home-injury-bubble'));
  checks.bubble = Boolean(bubble);
  const alert = farm.querySelector('[data-alert="injury"]');
  checks.alert = Boolean(alert) && !alert.hidden;
  bubble?.click();
  const popup = await until(() => document.querySelector('.injury-overlay'));
  checks.popup = Boolean(popup);
  if (popup) {
    await wait(200);
    checks.popupRows = popup.querySelectorAll('.injury-row').length === 2;
    const rect = popup.querySelector('.injury-panel')?.getBoundingClientRect();
    checks.popupInside = Boolean(rect) && rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight;
    popup.querySelector('[data-action="injury-close"]')?.click();
    await wait(300);
    checks.popupClosed = !document.querySelector('.injury-overlay');
    checks.bubbleSnoozed = !farm.querySelector('.home-injury-bubble');
    checks.alertRemains = Boolean(farm.querySelector('[data-alert="injury"]'));
  }

  // 박스 칸에 피로도 바/부상 배지
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
  await wait(60);
  menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="박스"]')?.click();
  const box = await until(() => document.querySelector('.box-screen'));
  checks.boxOpened = Boolean(box);
  if (box) {
    await wait(250);
    checks.boxBars = box.querySelectorAll('.box-fatigue').length >= 3;
    checks.boxInjury = box.querySelectorAll('.box-injury').length >= 1;
    box.querySelector('[data-action="close"]')?.click();
    await wait(200);
  }
  // 피로도 100 카드는 훈련에서 잠긴다
  menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-button').click();
  await wait(60);
  menu.querySelector('.home-menu-item[data-menu="training"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="트레이닝"]')?.click();
  const training = await until(() => document.querySelector('.sky-scene.is-training'));
  checks.trainBlocked = Boolean(training?.querySelector('.sky-mon-card.is-blocked'));
  checks.trainBlockedLabel = training?.querySelector('.sky-mon-block')?.textContent?.includes('행동불가') ?? false;
  training?.querySelector('.sky-scene-foot [data-action="quit"]')?.click();
  await wait(200);

  // 정보창: 경험치/피로도 두 게이지 + 부상 배지
  const { MonInfoPanel } = await import('/src/ui/monInfoPanel.ts');
  const panel = new MonInfoPanel(farm);
  panel.open(byKey.get(injured.speciesKey), injured);
  await wait(350);
  checks.gauges = panel.root.querySelectorAll('.mi-gauge-row').length === 2 && Boolean(panel.root.querySelector('.mi-fatigue-track'));
  checks.fatigueText = panel.root.querySelector('.mi-fatigue-value')?.textContent?.includes('55') && panel.root.querySelector('.mi-fatigue-value')?.textContent?.includes('부상확률');
  checks.injuryBadges = panel.root.querySelectorAll('.mi-injury').length === 2;
  const gaugeRect = panel.root.querySelector('.mi-gauges')?.getBoundingClientRect();
  const panelRect = panel.root.getBoundingClientRect();
  checks.gaugesCentered = Boolean(gaugeRect) && Math.abs((gaugeRect.left + gaugeRect.width / 2) - (panelRect.left + panelRect.width / 2)) < 2;
  result.panel = { top: Math.round(panelRect.top), bottom: Math.round(panelRect.bottom) };
  return done();
})();
