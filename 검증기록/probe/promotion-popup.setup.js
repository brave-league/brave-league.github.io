(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 12000) => {
    for (let i = 0; i < ms / 20; i++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  await until(() => window.__pbl);
  const { PromotionPopup } = await import('/src/ui/promotionPopup.ts');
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
  await wait(500);
  const img = popup.root.querySelector('.promotion-popup-portrait img');
  if (img) await until(() => img.complete && img.naturalWidth > 0, 4000);
  const checks = {
    title: popup.root.querySelector('.promotion-popup-title')?.textContent === '슈퍼 트레이너로 승급했다!',
    capacity: popup.root.textContent?.includes('9마리로 늘어났다') === true,
    levelCap: popup.root.textContent?.includes('포켓몬의 레벨 제한이 Lv.30까지 상승했다') === true,
    land: popup.root.textContent?.includes('목장의 땅이 더 커졌다') === true,
    unlock: popup.root.textContent?.includes('중급배틀이 해금됐다') === true,
    portrait: Boolean(img) && img.complete && img.naturalWidth > 0,
  };
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();