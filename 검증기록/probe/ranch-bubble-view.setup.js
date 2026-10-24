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
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 10, period: '낮', money: 50000 };
  career.ranch = { animals: [
    { id: 'a', kind: 'miltank', slot: 0, ready: true },
    { id: 'b', kind: 'mareep', slot: 0, ready: true },
    { id: 'c', kind: 'porygon', slot: 0, ready: false },
  ] };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(600);
  const bubbles = [...document.querySelectorAll('.home-ranch-bubbles')];
  const images = [...document.querySelectorAll('.home-ranch-product-bubble .home-bubble-icon')];
  return { checks: { bubbles: bubbles.length === 2, images: images.length === 2, iconLoaded: images.every((img) => img.complete && img.naturalWidth > 0), bubbleForMilk: Boolean(document.querySelector('.home-ranch-product-bubble[data-product="milk"]')) }, bubbles: bubbles.length, images: images.length };
})();