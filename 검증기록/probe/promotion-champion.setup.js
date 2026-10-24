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
    rank: '챔피언',
    capacity: 18,
    levelCap: 100,
    unlockedGroup: null,
    portrait: '/assets/ui/character/male-portrait.png',
    champion: true,
  }, () => {});
  popup.show();
  await wait(500);
  const img = popup.root.querySelector('.promotion-popup-portrait img');
  if (img) await until(() => img.complete && img.naturalWidth > 0, 4000);
  const checks = {
    title: popup.root.querySelector('.promotion-popup-title')?.textContent === '당신은 이제 챔피언이다!',
    capacity: popup.root.textContent?.includes('앞으로도 목표를 향해 달려나가자') === true,
    levelCap: popup.root.textContent?.includes('포켓몬의 레벨 제한이 Lv.100까지 상승했다') === true,
    portrait: Boolean(img) && img.complete && img.naturalWidth > 0,
  };
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();