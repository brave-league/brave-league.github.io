// 도구 그림 연결 검증 (2026-10-21, 자료/item/item_images → public/assets/item/<id>.png, src/assets/itemIcon.ts)
//  - 대표 도구 그림이 40×40 으로 불러와진다 (먹다남은음식·기합의띠·구애스카프·리자몽나이트X·생명의구슬·통굽부츠)
//  - 배틀 아래 기술 패널: 도구 이름 앞 아이콘이 보인다 (양쪽), 매끈한 그림이라 보간을 켠다
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/item-icons.png 1280 760 검증기록/probe/item-icons.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await wait(50);
  const pbl = window.__pbl;
  const { itemIconUrl } = await import('/src/assets/itemIcon.ts');
  const load = (id) =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve([img.naturalWidth, img.naturalHeight]);
      img.onerror = () => resolve(null);
      img.src = itemIconUrl(id);
    });
  const ids = ['leftovers', 'focussash', 'choicescarf', 'charizarditex', 'lifeorb'];
  result.sizes = {};
  for (const id of ids) result.sizes[id] = await load(id);
  checks.iconsLoad40 = ids.every((id) => JSON.stringify(result.sizes[id]) === '[40,40]');
  // 통굽부츠는 나중에 넣은 그림이라 진짜 webp(160×160) — 이름만 .png 여도 브라우저가 내용으로 읽고, 화면에는 같은 크기로 줄여 그린다
  result.boots = await load('heavydutyboots');
  checks.bootsLoaded = Array.isArray(result.boots) && result.boots[0] > 0;

  const find = (id) => pbl.roster.find((e) => e.dataId === id);
  const pika = find('pikachu');
  const char = find('charmander');
  await pbl.startBattle(
    { members: [{ entry: pika, build: { ...pbl.defaultBuild(pika), item: 'lifeorb' }, shiny: false, gender: 'male' }], control: 'ai', autoSend: true, mega: 'auto' },
    { members: [{ entry: char, build: { ...pbl.defaultBuild(char), item: 'heavydutyboots' }, shiny: false, gender: 'male' }], control: 'ai', autoSend: true, mega: 'auto' },
  );
  await wait(1200);
  pbl.game.step = () => {};
  await wait(300);
  const marks = [...document.querySelectorAll('.move-item')];
  result.marks = marks.map((m) => [m.getAttribute('src'), m.naturalWidth, m.hidden]);
  checks.battleIcons = marks.length === 2 && marks.every((m) => !m.hidden && m.naturalWidth > 0) &&
    marks[0].getAttribute('src').endsWith('/item/lifeorb.png') && marks[1].getAttribute('src').endsWith('/item/heavydutyboots.png');
  checks.smoothScaling = marks.every((m) => getComputedStyle(m).imageRendering === 'auto');
  result.checks = checks;
  result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  return result;
})();
