// 개발자 모드 '뉴스' 탭 검증 (2026-10-22).
// 로그인 DEV 메뉴 → 배틀 시뮬레이터 → 개발자 모드(F2) → 뉴스 탭 → 폼 미리보기 + 주간 4건 예시.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/news-dev.png 1280 720 검증기록/probe/news-dev.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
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
  const toggle = await until(() => document.querySelector('[data-dev-toggle]'));
  checks.loginDevMenu = Boolean(toggle);
  toggle?.click();
  const battle = await until(() => {
    const menu = document.querySelector('.login-dev-menu');
    return menu && !menu.hidden ? document.querySelector('[data-dev="battle"]') : null;
  });
  checks.battleOption = Boolean(battle);
  battle?.click();

  const devButton = await until(() => document.querySelector('.btn-dev'));
  checks.battleSimulator = Boolean(devButton);
  devButton?.click();
  const dev = await until(() => document.querySelector('.dev:not([hidden])'));
  checks.devTools = Boolean(dev);
  if (!dev) return done();

  const newsTab = [...dev.querySelectorAll('.dev-tabs .segment')].find((button) => button.textContent?.trim() === '뉴스');
  checks.newsTab = Boolean(newsTab);
  newsTab?.click();
  await wait(100);
  const panel = dev.querySelector('.dev-news');
  checks.newsPanel = Boolean(panel) && !panel.hidden;

  const slots = [...panel.querySelectorAll('[data-image-slot]')];
  checks.imageSlots = slots.length === 12 && slots.filter((slot) => slot.dataset.imageSlot?.startsWith('weather:')).length === 9;
  // 실제 PNG 를 드롭해서 PNG 변환 → 업로드 → 미리보기 → 지우기까지 확인
  const source = await fetch('/assets/ui/parttime/power.png', { cache: 'no-store' });
  const blob = await source.blob();
  const file = new File([blob], 'probe.png', { type: 'image/png' });
  const transfer = new DataTransfer();
  transfer.items.add(file);
  const championSlot = panel.querySelector('[data-image-slot="news:champion"]');
  championSlot?.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  const saved = await until(() => panel.querySelector('.dev-news-image-status')?.textContent?.includes('저장됨'), 8000);
  checks.imageUpload = Boolean(saved);
  const uploaded = championSlot?.querySelector('img');
  await until(() => (uploaded?.naturalWidth ?? 0) > 0, 5000);
  checks.imagePreview = (uploaded?.naturalWidth ?? 0) > 0;
  result.preview = { src: uploaded?.getAttribute('src'), complete: uploaded?.complete, width: uploaded?.naturalWidth, hidden: uploaded?.hidden };
  const served = await fetch('/assets/ui/news/champion.png?t=' + Date.now(), { cache: 'no-store' });
  checks.imageServed = served.ok;
  const servedBlob = await served.clone().blob();
  result.served = { status: served.status, type: served.headers.get('content-type'), size: servedBlob.size };
  championSlot?.querySelector('.dev-news-image-remove')?.click();
  const removed = await until(() => panel.querySelector('.dev-news-image-status')?.textContent?.includes('지웠습니다'), 5000);
  checks.imageRemoved = Boolean(removed);
  const gone = await fetch('/assets/ui/news/champion.png?t=' + Date.now(), { cache: 'no-store' });
  checks.imageGone = gone.status === 404;

  // 날씨 슬롯도 같은 방식으로 (ui/news/weather/<id>.png)
  const weatherSlot = panel.querySelector('[data-image-slot="weather:heatwave"]');
  checks.weatherSlot = Boolean(weatherSlot);
  const weatherFileInput = new File([blob], 'weather.png', { type: 'image/png' });
  const weatherTransfer = new DataTransfer();
  weatherTransfer.items.add(weatherFileInput);
  weatherSlot?.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: weatherTransfer }));
  const weatherSaved = await until(() => panel.querySelector('.dev-news-image-status')?.textContent?.includes('저장됨'), 8000);
  checks.weatherUpload = Boolean(weatherSaved);
  result.weatherStatus = panel.querySelector('.dev-news-image-status')?.textContent;
  const weatherFile = await fetch('/assets/ui/news/weather/heatwave.png?t=' + Date.now(), { cache: 'no-store' });
  checks.weatherServed = weatherFile.ok && weatherFile.headers.get('content-type') === 'image/png';
  weatherSlot?.querySelector('.dev-news-image-remove')?.click();
  const weatherRemoved = await until(() => panel.querySelector('.dev-news-image-status')?.textContent?.includes('지웠습니다'), 5000);
  checks.weatherRemoved = Boolean(weatherRemoved);

  const field = (name) => panel?.querySelector(`[data-news-field="${name}"]`);
  const kind = field('kind');
  const title = field('title');
  const body = field('body');
  const image = field('image');
  checks.formFields = Boolean(kind && title && body && image);
  kind.value = 'weather';
  title.value = '테스트 속보';
  body.value = '첫 번째 문단입니다.\n두 번째 문단입니다.';
  image.value = '';
  panel?.querySelector('[data-news-action="preview"]')?.click();

  const popup = await until(() => document.querySelector('.news-overlay'));
  checks.previewOpened = Boolean(popup);
  if (!popup) return done();
  await wait(250);
  checks.previewKicker = popup.querySelector('.news-kicker')?.textContent === '뉴스 개발 미리보기';
  checks.previewTitle = popup.querySelector('.news-title')?.textContent === '테스트 속보';
  checks.previewLines = popup.querySelectorAll('.news-line').length === 2;
  checks.previewKind = popup.querySelector('.news-kind')?.textContent === '날씨 소식';
  checks.previewTypes = popup.querySelectorAll('.news-type-chip').length === 4;
  checks.previewPager = popup.querySelector('.news-page')?.textContent === '1 / 1';
  checks.previewNoNext = popup.querySelector('[data-news="next"]')?.disabled === true;
  popup.querySelector('[data-news="done"]')?.click();
  await wait(200);
  checks.previewClosed = !document.querySelector('.news-overlay');

  panel?.querySelector('[data-news-action="week"]')?.click();
  const week = await until(() => document.querySelector('.news-overlay'));
  checks.weekOpened = Boolean(week);
  if (!week) return done();
  await wait(300);
  checks.weekCount = week.querySelector('.news-page')?.textContent === '1 / 4';
  checks.weekChampion = (week.querySelector('.news-title')?.textContent ?? '').includes('레드');
  checks.weekKinds = week.querySelector('.news-kind')?.textContent === '리그 소식';
  week.querySelector('[data-news="next"]')?.click();
  await wait(80);
  week.querySelector('[data-news="next"]')?.click();
  await wait(80);
  week.querySelector('[data-news="next"]')?.click();
  await wait(200);
  await until(() => !week.querySelector('.news-figure'), 8000);
  checks.weekEconomy = week.querySelector('.news-page')?.textContent === '4 / 4' && week.querySelector('.news-kind')?.textContent === '경제 소식';
  checks.weekEconomyRows = week.querySelectorAll('.news-economy-row').length === 7;
  checks.weekEconomyNoFigure = !week.querySelector('.news-figure');
  checks.popupOverDev = Number(getComputedStyle(week).zIndex) > Number(getComputedStyle(dev).zIndex);
  result.devTab = newsTab?.textContent?.trim() ?? '';
  return done();
})();
