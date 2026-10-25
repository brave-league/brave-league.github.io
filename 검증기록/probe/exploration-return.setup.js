// 탐험 귀환 순서 (2026-10-24): 날짜가 바뀌면 주간 뉴스 → 탐험 귀환 팝업.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/exploration-return.png 1280 720 검증기록/probe/exploration-return.setup.js 300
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
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const hero = createStarterOwned(byKey.get('0001'));
  const friend = createStarterOwned(byKey.get('0004'));
  career.owned.push(hero, friend);
  career.party.push(hero.id);
  career.player = { ...career.player, day: 7, period: '밤' };
  hero.fatigue = 30;
  hero.exploring = true;
  career.exploration = { kind: 'simple', monId: hero.id, season: career.player.season, departDay: 6, returnDay: 8 };
  const beforeInventory = JSON.stringify(career.inventory ?? {});
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(200);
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
  document.querySelector(`.center-row[data-mon="${hero.id}"]`)?.click();
  await wait(120);
  document.querySelector('[data-action="center-heal-selected"]')?.click();
  await wait(3250);
  document.querySelector('[data-action="center-heal-done"]')?.click();
  await wait(1200);

  const first = await until(() => document.querySelector('.news-overlay'));
  checks.firstPopup = Boolean(first);
  checks.newsFirst = first?.querySelector('.news-kicker')?.textContent === '이번 주 뉴스';
  checks.noReturnYet = first?.querySelector('.news-kicker')?.textContent !== '탐험 귀환';
  first?.querySelector('[data-news="done"]')?.click();

  const second = await until(() => document.querySelector('.explore-return-overlay'));
  checks.returnPopup = Boolean(second);
  checks.returnKicker = second?.querySelector('.explore-return-kicker')?.textContent === '탐험 귀환';
  const title = second?.querySelector('.explore-return-title')?.textContent ?? '';
  const lead = second?.querySelector('.explore-return-lead')?.textContent ?? '';
  const tail = second?.querySelector('.explore-return-tail')?.textContent ?? '';
  const portrait = second?.querySelector('.explore-return-portrait img');
  const rewardIcon = second?.querySelector('.explore-return-item-icon img');
  if (rewardIcon) {
    await until(() => rewardIcon.complete && rewardIcon.naturalWidth > 0, 5000);
  }
  const itemName = second?.querySelector('.explore-return-item-copy strong')?.textContent ?? '';
  const code = itemName.charCodeAt(itemName.length - 1);
  const expectedParticle = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 > 0 ? '을' : '를';
  checks.returnTitle = title === `${hero.nickname ?? '이상해씨'}가 탐험에서 돌아왔다!`;
  checks.returnLead = lead === '간단한 탐험에서';
  checks.returnTail = tail === `${expectedParticle} 가지고 왔다.`;
  checks.itemAsIcon = Boolean(rewardIcon) && rewardIcon.complete && rewardIcon.naturalWidth > 0;
  checks.gradeBadge = ['일반', '레어', '유니크'].includes(
    second?.querySelector('.explore-return-reward .item-grade-badge')?.textContent ?? '',
  );
  result.reward = { itemName, grade: second?.querySelector('.explore-return-reward .item-grade-badge')?.textContent ?? '', particle: tail.slice(0, 1) };
  checks.noBigItemFigure = !second?.querySelector('.news-figure');
  checks.portraitCentered = (() => {
    if (!portrait) return false;
    const panel = second.querySelector('.explore-return-panel').getBoundingClientRect();
    const box = portrait.closest('.explore-return-portrait').getBoundingClientRect();
    return Math.abs(box.left + box.width / 2 - (panel.left + panel.width / 2)) < 2;
  })();
  checks.portraitAboveText = (() => {
    if (!portrait) return false;
    const box = portrait.closest('.explore-return-portrait').getBoundingClientRect();
    const heading = second.querySelector('.explore-return-title').getBoundingClientRect();
    return heading.top >= box.bottom;
  })();
  const after = window.__pbl.career;
  const returned = after.owned.find((mon) => mon.id === hero.id);
  checks.cleared = !after.exploration && returned?.exploring === false;
  checks.itemAdded = JSON.stringify(after.inventory ?? {}) !== beforeInventory;
  checks.lockedReleased = !farm
    .querySelector('.home-menu-row[data-item="탐험"]')
    ?.classList.contains('is-exploring-locked');
  return done();
})();
