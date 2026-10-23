// 주간 뉴스 팝업 + 운영 > 뉴스 목록 검증 (2026-10-22).
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/news-weekly.png 1280 720 검증기록/probe/news-weekly.setup.js 1500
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
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('뉴스검증', byKey.get('0004'));
  career.player = { ...career.player, day: 1, season: 1, period: '낮', money: 500 };
  career.league = { season: 1, week: 1, schedule: [], standings: {} };
  career.news = { items: [], lastWeekKey: '', lastSeenKey: '', champion: '레드' };
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  checks.noFarmDevButton = Boolean(farm) && !farm.querySelector('[data-home-dev-news]');
  if (!farm) return done();
  await until(() => farm.querySelector('.home-bubbles'));

  const overlay = await until(() => document.querySelector('.news-overlay'));
  checks.popupAppeared = Boolean(overlay);
  if (!overlay) return done();
  await wait(500);
  const panel = overlay.querySelector('.news-panel');
  const page = () => overlay.querySelector('.news-page')?.textContent;
  const title = () => overlay.querySelector('.news-title')?.textContent;
  const kind = () => overlay.querySelector('.news-kind')?.textContent;
  checks.count4 = page() === '1 / 4';
  checks.championTitle = (title() ?? '').startsWith('트레이너 레드, 챔피언 등극!');
  checks.championKind = kind() === '리그 소식';
  checks.championPlaceholder = overlay.querySelector('.news-figure-empty')?.textContent?.includes('CHAMPION') ?? false;
  const k = farm.getBoundingClientRect().width / 1280;
  result.panelSize = { w: Math.round(panel.getBoundingClientRect().width / k), h: Math.round(panel.getBoundingClientRect().height / k) };
  checks.panelSize = result.panelSize.w === 1040 && result.panelSize.h === 650;
  checks.boxLook = getComputedStyle(panel).borderRadius === '24px' && getComputedStyle(panel).backgroundImage !== 'none';
  checks.covers = overlay.getBoundingClientRect().width >= window.innerWidth && overlay.getBoundingClientRect().height >= window.innerHeight;

  overlay.querySelector('[data-news="next"]').click();
  await wait(120);
  checks.leagueSecond = page() === '2 / 4' && (title() ?? '').includes('친선전') && kind() === '리그 소식';
  await wait(350);
  const leagueFigure = overlay.querySelector('.news-figure');
  checks.leaguePortrait = Boolean(leagueFigure?.classList.contains('is-portrait'));
  checks.leagueSquare = Boolean(leagueFigure) && Math.abs(leagueFigure.getBoundingClientRect().width - leagueFigure.getBoundingClientRect().height) < 2;
  checks.leagueImageLoaded = Boolean(leagueFigure?.querySelector('img')?.naturalWidth);

  overlay.querySelector('[data-news="next"]').click();
  await wait(250);
  checks.weatherThird = page() === '3 / 4' && kind() === '날씨 소식' && (title() ?? '').includes('이번 주는');
  const weatherRows = overlay.querySelectorAll('.news-weather-row');
  const chips = overlay.querySelectorAll('.news-type-chip');
  checks.weatherRows = weatherRows.length === 2 && weatherRows[0].classList.contains('is-up') && weatherRows[1].classList.contains('is-down');
  checks.weatherChips = chips.length === 4 && [...chips].every((chip) => chip.querySelector('img')?.getAttribute('src')?.includes('/ui/brave/types/'));
  checks.weatherLabels = weatherRows[0].querySelector('.news-weather-label')?.textContent === '노력치 2배' && weatherRows[1].querySelector('.news-weather-label')?.textContent === '성공률 15% 감소';
  await wait(200);
  checks.weatherIconsLoaded = [...chips].every((chip) => chip.querySelector('img')?.naturalWidth > 0);

  overlay.querySelector('[data-news="next"]').click();
  await wait(450);
  checks.economyFourth = page() === '4 / 4' && kind() === '경제 소식' && title() === '경제 소식입니다';
  const rows = [...overlay.querySelectorAll('.news-economy-row')];
  const mults = rows.map((row) => row.querySelector('.news-economy-mult')?.textContent);
  result.multipliers = mults;
  checks.economySeven = rows.length === 7;
  checks.economyUp = rows.filter((row) => row.classList.contains('is-up')).length === 1;
  checks.economyDown = rows.filter((row) => row.classList.contains('is-down')).length === 1;
  checks.economyWage = mults.filter((text) => text === '×1.5').length === 1 && mults.filter((text) => text === '÷1.5').length === 1;
  checks.nextDisabled = overlay.querySelector('[data-news="next"]').disabled === true;
  overlay.querySelector('[data-news="prev"]').click();
  await wait(120);
  checks.prevWorks = page() === '3 / 4';

  overlay.querySelector('[data-news="done"]').click();
  await wait(250);
  checks.closed = !document.querySelector('.news-overlay');
  const saved = await store.load(0);
  result.news = { count: saved.news?.items.length, lastWeekKey: saved.news?.lastWeekKey, lastSeenKey: saved.news?.lastSeenKey, champion: saved.news?.champion };
  checks.seenSaved = saved.news?.lastSeenKey === saved.news?.lastWeekKey && saved.news?.lastWeekKey === '1:1';
  checks.tenMax = (saved.news?.items.length ?? 99) <= 10;
  await wait(900);
  checks.noRepeat = !document.querySelector('.news-overlay');

  // 운영 > 뉴스 목록
  const menu = farm.querySelector('.home-menu');
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(80);
  const newsRow = menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="뉴스"]');
  checks.menuNews = Boolean(newsRow);
  newsRow?.click();
  const archive = await until(() => document.querySelector('.news-archive-screen'));
  checks.archiveOpened = Boolean(archive);
  if (!archive) return done();
  await wait(250);
  const archivePanel = archive.querySelector('.news-archive-panel');
  result.archiveSize = { w: Math.round(archivePanel.getBoundingClientRect().width / k), h: Math.round(archivePanel.getBoundingClientRect().height / k) };
  checks.archiveSize = result.archiveSize.w === 1120 && result.archiveSize.h === 650;
  const groups = [...archive.querySelectorAll('.news-archive-row')];
  result.groups = groups.map((row) => row.textContent);
  checks.archiveOneGroup = groups.length === 1 && groups[0].querySelector('.news-archive-week')?.textContent === '1년 1주차 뉴스';
  checks.archiveCount = groups[0]?.querySelector('.news-archive-sub')?.textContent?.includes('4건') ?? false;
  groups[0]?.click();
  const replay = await until(() => document.querySelector('.news-overlay .news-panel'));
  checks.archiveReplay = Boolean(replay) && document.querySelector('.news-page')?.textContent === '1 / 4';
  replay?.querySelector('[data-news="done"]').click();
  await wait(200);
  checks.backToArchive = Boolean(document.querySelector('.news-archive-screen')) && !document.querySelector('.news-overlay');
  archive.querySelector('[data-action="close"]').click();
  await wait(150);
  checks.archiveClosed = !document.querySelector('.news-archive-screen');

  // 캡처용: 뉴스 팝업을 다시 열어 둔 채 끝낸다 (첫 뉴스 = 챔피언)
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-button').click();
  await wait(80);
  menu.querySelector('.home-menu-item[data-menu="manage"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="뉴스"]')?.click();
  const archive2 = await until(() => document.querySelector('.news-archive-screen'));
  archive2?.querySelector('.news-archive-row')?.click();
  await until(() => document.querySelector('.news-overlay'));

  return done();
})();
