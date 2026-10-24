// 팝업 효과음 연결: 탐험 복귀·퇴원·알 부화 (2026-10-24).
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/sound-popup-hooks.png 1280 720 검증기록/probe/sound-popup-hooks.setup.js 250
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let i = 0; i < ms / 50; i++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  await until(() => window.__pbl);
  const { sound } = await import('/src/app/sound.ts');
  const { DATA } = await import('/src/game/data.ts');
  const { ExplorationReturnPopup } = await import('/src/ui/explorationReturnPopup.ts');
  const { EarlyDischargePopup } = await import('/src/ui/earlyDischargePopup.ts');
  const { EggHatchPopup } = await import('/src/ui/eggHatchPopup.ts');
  const calls = [];
  const original = sound.playSfx;
  sound.playSfx = async (id) => {
    calls.push(id);
  };
  const itemId = Object.keys(DATA.items)[0];
  const exploration = new ExplorationReturnPopup({
    monName: '이상해씨',
    portrait: null,
    kind: 'simple',
    itemId,
    grade: 'normal',
    egg: false,
    early: false,
    onClose: () => {},
  });
  exploration.show();
  exploration.close();
  const discharge = new EarlyDischargePopup({
    mons: [{ id: 'test', name: '이상해씨', portrait: null }],
    onClose: () => {},
  });
  discharge.show();
  discharge.close();
  const hatch = new EggHatchPopup({
    mons: [{ id: 'test', name: '이상해씨', portrait: null, ivCount: 3, shiny: false }],
    onClose: () => {},
  });
  hatch.show();
  hatch.close();
  sound.playSfx = original;
  const checks = {
    explorationReturn: calls.includes('exploration-return'),
    discharge: calls.includes('discharge'),
    eggHatch: calls.includes('egg-hatch'),
    order: calls.join(',') === 'exploration-return,discharge,egg-hatch',
    cleaned: !document.querySelector('.explore-return-overlay') &&
      !document.querySelector('.early-discharge-overlay') &&
      !document.querySelector('.egg-hatch-overlay'),
  };
  return { checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name), calls };
})();
