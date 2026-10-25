// 뉴스 주인공 초상화가 순위표 프로필처럼 정사각형으로 잘리는지 (2026-10-25).
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/news-portrait-square.png 1280 720 검증기록/probe/news-portrait-square.setup.js 450
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  for (let i = 0; i < 300 && !window.__pbl; i++) await wait(30);
  const { NewsPopup } = await import('/src/ui/newsPopup.ts');
  const popup = new NewsPopup({
    items: [
      {
        id: 'portrait-square',
        kind: 'league',
        season: 1,
        day: 8,
        week: 2,
        title: '주인공 초상화 확인',
        lines: ['뉴스에 나오는 주인공 초상화가 정사각형 안에 들어오는지 확인합니다.'],
        image: 'ui/character/male-portrait.png',
        fallbackImage: null,
        portrait: true,
        species: null,
      },
    ],
    kicker: '이번 주 뉴스',
    onClose: () => {},
  });
  popup.show();
  await wait(500);
  const figure = popup.root.querySelector('.news-figure.is-portrait');
  const image = figure?.querySelector('img');
  if (image) {
    for (let i = 0; i < 100 && !(image.complete && image.naturalWidth > 0); i++) await wait(30);
  }
  const box = figure?.getBoundingClientRect();
  const style = image ? getComputedStyle(image) : null;
  const checks = {
    class: Boolean(figure),
    square: Boolean(box && box.width > 250 && Math.abs(box.width - box.height) < 1.5),
    cover: style?.objectFit === 'cover',
    imageLoaded: Boolean(image && image.complete && image.naturalWidth > 0),
    clipped: figure ? getComputedStyle(figure).overflow === 'hidden' : false,
  };
  return {
    checks,
    failed: Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name),
    box: box ? { width: Math.round(box.width), height: Math.round(box.height) } : null,
  };
})();
