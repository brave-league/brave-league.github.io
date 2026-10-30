// 경제 소식 → 아르바이트 시급 배율 검증 (2026-10-22).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/economy-parttime.png 1280 720 검증기록/probe/economy-parttime.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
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
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const { PART_TIME_JOBS } = await import('/src/app/partTime.ts');
  const E = await import('/src/app/economy.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('경제검증', byKey.get('0004'));
  career.player = { ...career.player, day: 3, season: 1, period: '낮', money: 1000 };
  const multipliers = Object.fromEntries(PART_TIME_JOBS.map((job) => [job.id, 1]));
  multipliers.power = 1.5;
  multipliers.center = 1 / 1.5;
  career.economy = {
    season: 1,
    week: 1,
    multipliers,
    up: [{ jobId: 'power', cause: '대규모 정전 복구 지원 요청이 몰리면서' }],
    down: [{ jobId: 'center', cause: '예약제 전환으로 대기 인력이 줄면서' }],
  };
  checks.multiplierPower = E.partTimeMultiplier(career, 'power') === 1.5;
  checks.multiplierCenter = Math.abs(E.partTimeMultiplier(career, 'center') - 1 / 1.5) < 1e-9;
  checks.rewardPower = E.partTimeReward(career, 'power', 300) === 450;
  checks.rewardCenter = E.partTimeReward(career, 'center', 300) === 200;

  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  await wait(600);
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  await wait(80);
  menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="아르바이트"]')?.click();
  const scene = await until(() => document.querySelector('.sky-scene.is-parttime'));
  checks.opened = Boolean(scene);
  if (!scene) return done();
  const screen = window.__pbl.partTime;
  await wait(300);
  const card = (id) => scene.querySelector(`.parttime-card[data-job="${id}"]`);
  const payText = (id) => card(id)?.querySelector('.parttime-pay')?.textContent ?? '';
  const badge = (id) => card(id)?.querySelector('.parttime-pay-mult')?.textContent ?? '';
  result.power = payText('power');
  result.center = payText('center');
  result.delivery = payText('delivery');
  // 2026-10-23: 우대 타입 시급 +20%가 경제 배율과 곱해진다. 2026-10-30 기본급: 하루 300(대실패) ~ 1,800(대성공 최대) × 배율
  checks.powerPay = payText('power').includes('540 ~ 3,240G') && badge('power').includes('×1.8');
  checks.centerPay = payText('center').includes('200 ~ 1,200G') && badge('center').includes('÷1.5');
  checks.deliveryPay = payText('delivery').includes('300 ~ 1,800G') && badge('delivery') === '';

  // 발전소(×1.8)에서 결과 금액도 배율이 붙는지: 기준 성공 1,150G(1,000~1,300 가운데, 2026-10-30) → ×1.8 = 2,070G
  card('power').click();
  await wait(50);
  scene.querySelector('[data-action="choose"]')?.click();
  await until(() => screen.state().phase === 'ready' && screen.state().stage.loaded, 15000);
  screen.rng = () => 0.5;
  screen.workMs = 350;
  scene.querySelector('[data-action="start"]')?.click();
  await until(() => screen.state().phase === 'result', 5000);
  const roll = screen.state().roll;
  result.roll = roll;
  checks.resultScaled = roll?.grade === 'good' && roll.money === 2070;
  await wait(200);
  const pops = [...scene.querySelectorAll('.stage-fx .fx-text')].map((node) => node.textContent);
  result.pops = pops;
  checks.resultPopup = pops.includes('+2,070G');
  scene.querySelector('[data-action="close"]')?.click();
  await wait(250);
  const saved = await store.load(0);
  result.savedMoney = saved?.player.money;
  checks.savedReward = saved?.player.money === 3070;

  return done();
})();
