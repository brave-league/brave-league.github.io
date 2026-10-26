window.__stopAt = 'cards';
// 훈련 > 연구소 (2026-10-26): 카드 2장(특성 3,000G / 성격 500G) → 목장 포켓몬 → 확인 → 결과. 턴은 그대로, 지금과 다른 결과.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/lab.png 1280 720 검증기록/probe/lab.setup.js 300
// window.__stopAt = 'cards' 이면 카드 화면에서 멈춰 사진을 찍는다 (lab-cards.setup.js).
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const { NATURES } = await import('/src/game/build.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    const charm = c.owned[0];
    charm.ability = 'blaze';
    charm.nature = 'hardy';
    // 특성이 하나뿐인 포켓몬 (메타몽: 유연·괴짜 → 2개이므로 대신 특성 1개짜리를 찾는다)
    const single = window.__pbl.roster.find((e) => e.key === e.no && new Set(e.abilities.map((a) => a.id)).size === 1);
    const one = createStarterOwned(single);
    c.owned.push(one);
    c.party.push(one.id);
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮', money: 4000 };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const farm = window.__pbl.farm;
    await wait(800);
    checks.menuRow = Boolean(farmEl.querySelector('.home-menu-item[data-menu="training"] .home-menu-row[data-item="연구소"]'));
    const turnBefore = { day: c.player.day, period: c.player.period };

    farm.onMenuSelect('training', '연구소');
    const cards = await until(() => (document.querySelectorAll('[data-lab]').length === 2 ? [...document.querySelectorAll('[data-lab]')] : null));
    info.cards = cards?.map((card) => [card.dataset.lab, card.querySelector('.explore-card-title')?.textContent, card.querySelector('.explore-card-days')?.textContent, card.querySelector('.lab-card-desc')?.textContent]);
    checks.twoCards = JSON.stringify(info.cards) === JSON.stringify([['ability', '특성 변경', '3,000G', '특성을 랜덤으로 변경합니다.'], ['nature', '성격 변경', '500G', '성격을 랜덤으로 변경합니다.']]);
    const bgLoaded = await Promise.all(cards.map((card) => new Promise((resolve) => { const url = getComputedStyle(card).getPropertyValue('--explore-art').match(/url\("?(.*?)"?\)/)?.[1]; const img = new Image(); img.onload = () => resolve(img.naturalWidth > 0); img.onerror = () => resolve(false); img.src = url; })));
    checks.cardImages = bgLoaded.every(Boolean);
    if (window.__stopAt === 'cards') return { checks, info };

    // 특성 변경
    cards[0].click();
    await until(() => document.querySelector(`[data-mon="${charm.id}"]`));
    const oneRow = document.querySelector(`[data-mon="${one.id}"]`);
    info.singleAbility = { species: single.ko, reason: oneRow?.querySelector('em')?.textContent };
    checks.singleAbilityBlocked = Boolean(oneRow?.disabled);
    document.querySelector(`[data-mon="${charm.id}"]`).click();
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 4000)).click();
    const result = await until(() => document.querySelector('.sky-dialog.is-alert .sky-dialog-message'), 6000);
    info.abilityResult = result?.textContent;
    let saved = await store.load(0);
    const after = saved.owned.find((m) => m.id === charm.id);
    checks.abilityChanged = after.ability !== 'blaze' && byKey.get('0004').abilities.some((a) => a.id === after.ability);
    checks.paid3000 = saved.player.money === 1000;
    checks.hudMoney = farm.hud.getState().money === 1000;
    checks.noTurnUsed = saved.player.day === turnBefore.day && saved.player.period === turnBefore.period;
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(200);
    // 돈이 1,000G 라 특성 변경은 막힌다
    checks.notEnoughMoney = document.querySelector(`[data-mon="${charm.id}"]`)?.disabled === true;

    // 성격 변경 (돌아가기 → 성격)
    document.querySelector('[data-action="lab-back"]').click();
    await wait(100);
    document.querySelector('[data-lab="nature"]').click();
    await until(() => document.querySelector(`[data-mon="${charm.id}"]`));
    document.querySelector(`[data-mon="${charm.id}"]`).click();
    (await until(() => document.querySelector('.sky-dialog [data-answer="yes"]'), 4000)).click();
    const result2 = await until(() => document.querySelector('.sky-dialog.is-alert .sky-dialog-message'), 6000);
    info.natureResult = result2?.textContent;
    saved = await store.load(0);
    const after2 = saved.owned.find((m) => m.id === charm.id);
    checks.natureChanged = after2.nature !== 'hardy' && NATURES.some((n) => n.id === after2.nature);
    checks.paid500 = saved.player.money === 500;
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(200);
    // 목장 포켓몬 정보에도 반영 (지도 위 개체)
    checks.farmUpdated = farm.mons.find((m) => m.owned?.id === charm.id)?.owned?.nature === after2.nature;
    // 여러 번 돌려도 늘 지금과 다른 값 (규칙 함수)
    const { useLab } = await import('/src/app/lab.ts');
    let same = 0;
    let cur = { ...saved, player: { ...saved.player, money: 1e9 } };
    for (let i = 0; i < 60; i++) {
      const before = cur.owned.find((m) => m.id === charm.id);
      const r = useLab(cur, i % 2 ? 'nature' : 'ability', charm.id, byKey);
      const now = r.career.owned.find((m) => m.id === charm.id);
      if ((i % 2 ? now.nature === before.nature : now.ability === before.ability)) same++;
      cur = r.career;
    }
    checks.alwaysDifferent = same === 0;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
