// 업그레이드를 사면 목장 오른쪽 위 HUD 돈이 바로 바뀌는지 (2026-10-26 보고: 사기 전 돈으로 남는다)
// 화면마다: 열기 → 업그레이드 → 구매 → (화면 안 소지금, 목장 HUD 돈, 세이브 돈) 비교
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/upgrade-hud-money.png 1280 720 검증기록/probe/upgrade-hud-money.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { screens: {} };
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 500000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(800);
    const hudMoney = () => farm.hud.getState().money;
    const hudText = () => [...document.querySelectorAll('#dev-home-screen *')].find((n) => n.children.length === 0 && / G$/.test(n.textContent ?? ''))?.textContent;
    const q = (sel) => document.querySelector(sel);
    const clickWhen = async (sel, ms = 6000) => { const n = await until(() => { const e = q(sel); return e && !e.disabled ? e : null; }, ms); n?.click(); return Boolean(n); };

    const cases = [
      { id: 'battle', open: () => farm.onMenuSelect('battle', ''), up: '[data-action="battle-upgrade"]', close: '[data-action="battle-close"]' },
      { id: 'explore', open: () => farm.onMenuSelect('outing', '탐험'), up: '[data-action="explore-upgrade-open"]', close: '[data-action="explore-close"]' },
      { id: 'center', open: () => farm.onMenuSelect('manage', '포켓몬센터'), up: '[data-action="center-upgrade"]', close: '[data-action="center-close"]' },
      { id: 'hatchery', open: () => farm.onMenuSelect('manage', '알 부화장'), up: '[data-action="hatchery-upgrade-open"]', close: '[data-action="hatchery-close"]' },
      { id: 'parttime', open: () => farm.onMenuSelect('outing', '아르바이트'), up: '[data-action="open-upgrade"]', close: null },
      { id: 'training', open: () => farm.onMenuSelect('training', '트레이닝'), up: '[data-action="open-upgrade"]', close: null },
    ];
    for (const kase of cases) {
      const row = {};
      try {
        const before = (await store.load(0)).player.money;
        kase.open();
        row.opened = await clickWhen(kase.up, 8000);
        await wait(200);
        row.bought = await clickWhen('[data-action="upgrade-buy"], [data-action="buy-upgrade"]', 4000);
        await wait(600);
        const saved = (await store.load(0)).player.money;
        row.money = { before, saved, hud: hudMoney(), hudText: hudText() };
        row.spent = saved < before;
        row.hudSynced = hudMoney() === saved;
        // 화면을 닫는다 (Esc 여러 번)
        if (kase.close) q(kase.close)?.click();
        for (let i = 0; i < 4; i++) { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); await wait(150); }
        await wait(400);
      } catch (error) {
        row.error = String(error);
      }
      info.screens[kase.id] = row;
      checks[`${kase.id}Spent`] = Boolean(row.spent);
      checks[`${kase.id}HudSynced`] = Boolean(row.hudSynced);
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
