(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => {
    for (let i = 0; i < ms / 20; i++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  await until(() => window.__pbl);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const { PromotionPopup } = await import('/src/ui/promotionPopup.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const career = createStarterCareer('플레이어', byKey.get('0004'));
  career.player = { ...career.player, day: 10, period: '낮', rank: '슈퍼' };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(350);
  const popup = new PromotionPopup({
    previousRank: '주니어',
    rank: '슈퍼',
    capacity: 9,
    levelCap: 30,
    unlockedGroup: '중급',
    portrait: '/assets/ui/character/male-portrait.png',
    champion: false,
  }, () => {});
  popup.show();
  await wait(400);
  return { checks: { home: !document.querySelector('#dev-home-screen').hidden, popup: Boolean(document.querySelector('.promotion-popup-overlay')) } };
})();