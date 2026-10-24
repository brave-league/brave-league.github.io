// 개발자 효과음 탭: 탐험 복귀·퇴원·알 부화 카테고리 (2026-10-24).
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/sound-sfx-new.png 1280 720 검증기록/probe/sound-sfx-new.setup.js 300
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
  await __pbl.toggleDevTools();
  await wait(300);
  const tab = [...document.querySelectorAll('.dev-tabs .segment')].find(
    (button) => (button.textContent || '').trim() === '효과음',
  );
  tab?.click();
  await wait(500);
  const panels = [...document.querySelectorAll('.sound-dev')].filter((panel) => !panel.hidden);
  const cards = [...(panels[0]?.querySelectorAll('.sound-dev-category') ?? [])];
  const names = cards.map((card) => card.querySelector('.sound-dev-category-title strong')?.textContent ?? '');
  const ids = cards.map((card) => card.dataset.category ?? '');
  const checks = {
    sfxTab: Boolean(tab),
    cards: cards.length === 22,
    explorationReturn: ids.includes('exploration-return') && names.includes('탐험 복귀'),
    discharge: ids.includes('discharge') && names.includes('퇴원'),
    eggHatch: ids.includes('egg-hatch') && names.includes('알 부화'),
    volumes: panels[0]?.querySelectorAll('.sound-dev-mix input').length === 22,
    drops: panels[0]?.querySelectorAll('.sound-dev-drop').length === 22,
  };
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
    cards: cards.length,
    names,
  };
})();
