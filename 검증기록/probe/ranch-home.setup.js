// 목장 동물·생산품 홈 UI (2026-10-24): 동물 3마리, 오른쪽 생산품 아이콘, 수령.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/ranch-home.png 1280 720 검증기록/probe/ranch-home.setup.js 350
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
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
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, day: 10, period: '낮', money: 50000 };
  career.ranch = {
    animals: [
      { id: 'ranch-miltank-1', kind: 'miltank', slot: 0, ready: true },
      { id: 'ranch-mareep-1', kind: 'mareep', slot: 0, ready: true },
      { id: 'ranch-porygon-1', kind: 'porygon', slot: 0, ready: false },
    ],
  };
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]')?.click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  await wait(950);

  checks.animals = document.querySelectorAll('.home-ranch-animal').length === 3;
  checks.miltankSpot = document.querySelector('.home-ranch-animal[data-kind="miltank"]')?.style.left !== '';
  checks.bubbles = document.querySelectorAll('.home-ranch-bubbles').length === 2;
  const bubble = document.querySelector('.home-ranch-product-bubble');
  const bubbleBox = bubble?.getBoundingClientRect();
  const topElement = bubbleBox
    ? document.elementFromPoint(bubbleBox.left + bubbleBox.width / 2, bubbleBox.top + bubbleBox.height / 2)
    : null;
  checks.bubbleOnTop = Boolean(bubble && (topElement === bubble || bubble.contains(topElement)));
  result.bubbleDebug = {
    rect: bubbleBox ? { x: Math.round(bubbleBox.x), y: Math.round(bubbleBox.y), w: Math.round(bubbleBox.width), h: Math.round(bubbleBox.height) } : null,
    top: topElement ? `${topElement.tagName}.${topElement.className}` : null,
    topText: topElement?.textContent?.slice(0, 30) ?? null,
    bubbles: [...document.querySelectorAll('.home-ranch-product-bubble')].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    }),
  };
  checks.bubbleLayer = Boolean(document.querySelector('.home-ranch-bubbles-layer .home-ranch-bubbles'));
  checks.dock = document.querySelectorAll('.home-ranch-product').length === 2;
  checks.dockMilk = Boolean(document.querySelector('.home-ranch-product[data-product="milk"]'));
  const imagesReady = [...document.querySelectorAll('.home-ranch-animal img')].every((img) => img.complete && img.naturalWidth > 0);
  checks.images = imagesReady;
  const sheet = document.querySelector('.home-ranch-sheet');
  const frameBefore = sheet?.style.transform ?? '';
  await wait(700);
  checks.idleAnimation = Boolean(sheet) && sheet.style.transform !== frameBefore;
  if (topElement) topElement.click();
  else bubble?.click();
  await wait(500);
  checks.collected = (window.__pbl.career.inventory?.milk ?? 0) === 1;
  checks.dockMilkGone = !document.querySelector('.home-ranch-product[data-product="milk"]');
  checks.saved = ((await store.load(0))?.inventory?.milk ?? 0) === 1;
  result.remainingDock = [...document.querySelectorAll('.home-ranch-product')].map((el) => el.dataset.product);
  return done();
})();