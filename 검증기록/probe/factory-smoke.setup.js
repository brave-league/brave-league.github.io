// 2026-10-31 배틀팩토리 첫 화면/드래프트/VS/허브 연결 확인.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/factory-smoke.png 1280 720 검증기록/probe/factory-smoke.setup.js 800
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
    const career = createStarterCareer('하나', byKey.get('0004'));
    career.flags = { ...career.flags, tutorialDone: true, exploredOnce: true };
    career.story = {
      active: null,
      done: Object.fromEntries(
        ['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }]),
      ),
    };
    career.player = { ...career.player, season: 1, day: 3, period: '낮', money: 50000 };
    career.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(career);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 6; i++) {
      document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
      await wait(150);
    }

    const hud = farmEl.querySelector('[data-home-hud-factory]');
    checks.hudIcon = Boolean(hud);
    hud?.click();
    const screen = await until(() => document.querySelector('.factory-screen'), 8000);
    checks.opened = Boolean(screen);
    checks.empty = Boolean(screen?.querySelector('.factory-empty'));
    const start = [...screen.querySelectorAll('button')].find((button) => button.textContent === '새 도전');
    checks.startButton = Boolean(start);
    start?.click();
    await until(() => document.querySelector('.factory-draft'), 8000);
    const chips = [...screen.querySelectorAll('.factory-draft-chip')];
    checks.draftSix = chips.length === 6;
    info.draftDom = { bodies: screen.querySelectorAll('.factory-body').length, drafts: screen.querySelectorAll('.factory-draft').length, children: screen.children.length };
    for (let i = 0; i < 3; i++) {
      screen.querySelectorAll('.factory-draft-chip')[i].click();
      await wait(150);
    }
    checks.draftThree = screen.querySelectorAll('.factory-draft-slot b').length === 3;
    const firstCard = screen.querySelector('.factory-draft-chip');
    const firstRect = firstCard?.getBoundingClientRect();
    checks.draftBigCards = Boolean(firstRect) && firstRect.width >= 150 && firstRect.height >= 160;
    const enter = [...screen.querySelectorAll('.factory-draft-side button')].find((button) => button.textContent === '출전');
    checks.enterEnabled = enter?.disabled === false;
    enter?.click();
    const vs = await until(() => document.querySelector('.friendly-screen'), 12000);
    checks.vs = Boolean(vs);
    checks.vsFoes = vs?.querySelectorAll('.friendly-foe').length;
    checks.vsHidden = (vs?.querySelectorAll('.friendly-foe.is-hidden').length ?? -1) === 0;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    await until(() => document.querySelector('.factory-team-cards .factory-mon'), 8000);
    const cards = [...screen.querySelectorAll('.factory-team-cards .factory-mon')];
    checks.teamThree = cards.length === 3;
    checks.cardDetails = cards.every((card) => card.querySelectorAll('.factory-moves span').length === 4 && card.querySelectorAll('.factory-stats span').length === 6 && Boolean(card.querySelector('.factory-item img')));
    const ability = screen.querySelector('.factory-ability');
    info.ability = ability ? { clientHeight: ability.clientHeight, scrollHeight: ability.scrollHeight, overflowY: getComputedStyle(ability).overflowY } : null;
    checks.abilityScrollable = Boolean(ability) && getComputedStyle(ability).overflowY === 'auto' && ability.clientHeight > 0;
    info.cards = cards.length;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return {
    checks,
    info,
    failed: Object.entries(checks)
      .filter(([, value]) => !value)
      .map(([key]) => key),
  };
})();





