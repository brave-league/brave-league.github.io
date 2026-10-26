// 트레이닝: 처음엔 아무도 안 골라져 있음 · 여러 마리 훈련 결과가 스크롤 없이 다 보임 (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/training-multi-result.png 1280 720 검증기록/probe/training-multi-result.setup.js 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    for (const key of ['0001', '0007', '0025']) {
      const mon = createStarterOwned(byKey.get(key));
      c.owned.push(mon);
      c.party.push(mon.id);
    }
    c.training = { gear: 0, safety: 0, space: 9 };
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 5000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(800);
    window.__pbl.farm.onMenuSelect('training', '트레이닝');
    await until(() => document.querySelector('.sky-mon-card[data-id]'), 8000);
    await wait(300);
    info.selectedAtOpen = [...document.querySelectorAll('.sky-mon-card.is-selected, .sky-mon-card.is-picked, .sky-mon-card[aria-pressed="true"]')].length;
    const choose = document.querySelector('[data-action="choose"]');
    checks.noneSelectedAtOpen = info.selectedAtOpen === 0 && choose?.disabled === true;
    const cards = [...document.querySelectorAll('.sky-mon-card[data-id]')].slice(0, 3);
    for (const card of cards) { card.click(); await wait(80); }
    (await until(() => { const b = document.querySelector('[data-action="choose"]'); return b && !b.disabled ? b : null; }, 3000)).click();
    await until(() => document.querySelector('.training-team-stack'), 8000);
    await wait(1200);
    (await until(() => { const b = document.querySelector('[data-action="start"]'); return b && !b.disabled ? b : null; }, 8000)).click();
    await until(() => document.querySelectorAll('.training-team-verdict').length >= 3, 15000);
    await wait(700);
    const scene = document.querySelector('.sky-scene.is-training');
    const verdicts = [...document.querySelectorAll('.training-team-verdict')];
    const body = document.body.getBoundingClientRect();
    info.verdicts = verdicts.map((v) => ({ text: v.textContent, inStrip: (() => { const r = v.getBoundingClientRect(); const s = v.closest('.training-team-strip').getBoundingClientRect(); return r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top && r.bottom <= s.bottom; })() }));
    checks.allResultsShown = verdicts.length === 3 && verdicts.every((v) => /노력치 \+\d+/.test(v.textContent));
    checks.resultsInsideStrips = info.verdicts.every((v) => v.inStrip);
    checks.noOldList = !document.querySelector('.training-results');
    const sceneBody = scene?.querySelector('.sky-scene-body');
    info.sceneBody = sceneBody ? [sceneBody.scrollHeight, sceneBody.clientHeight] : null;
    checks.noSceneScroll = !scene || (scene.scrollHeight <= scene.clientHeight + 1 && (!sceneBody || sceneBody.scrollHeight <= sceneBody.clientHeight + 1));
    checks.onScreen = verdicts.every((v) => v.getBoundingClientRect().bottom <= body.bottom);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
