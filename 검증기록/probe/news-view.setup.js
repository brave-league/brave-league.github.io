// 뉴스 팝업의 날씨·경제 레이아웃 검증 (2026-10-22). 손으로 만든 뉴스 두 건으로 표/타입 칩을 확인한다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/news-economy.png 1280 720 검증기록/probe/news-view.setup.js 500
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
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
  const { NewsPopup } = await import('/src/ui/newsPopup.ts');
  const { PART_TIME_JOBS } = await import('/src/app/partTime.ts');
  const multipliers = Object.fromEntries(PART_TIME_JOBS.map((job) => [job.id, 1.1]));
  multipliers.power = 1.5;
  multipliers.center = 1 / 1.5;
  const items = [
    {
      id: 'view-weather',
      kind: 'weather',
      season: 1,
      day: 1,
      week: 1,
      title: '이번 주는 폭염입니다!',
      lines: ['폭염 날씨가 이번 주를 덮칩니다.', '불꽃·드래곤 타입의 훈련 노력치가 2배가 됩니다.', '풀·얼음 타입의 훈련 성공률이 15% 감소합니다.'],
      image: 'ui/news/weather/heatwave.png',
      typesUp: ['Fire', 'Dragon'],
      typesDown: ['Grass', 'Ice'],
    },
    {
      id: 'view-economy',
      kind: 'economy',
      season: 1,
      day: 1,
      week: 1,
      title: '경제 소식입니다',
      lines: [
        '대규모 정전 복구 지원 요청이 몰리면서 발전소 시급이 1.5배 올랐습니다.',
        '예약제 전환으로 대기 인력이 줄면서 포켓몬센터 시급이 1.5배 떨어졌습니다.',
        '나머지 아르바이트도 이번 주 시급이 조정되었습니다.',
      ],
      image: 'ui/parttime/power.png',
      economy: {
        multipliers,
        up: [{ jobId: 'power', cause: '대규모 정전 복구 지원 요청이 몰리면서' }],
        down: [{ jobId: 'center', cause: '예약제 전환으로 대기 인력이 줄면서' }],
      },
    },
  ];
  const popup = new NewsPopup({ items, kicker: '이번 주 뉴스', onClose: () => {} });
  popup.show();
  await wait(350);
  const root = popup.root;
  checks.popup = Boolean(root.querySelector('.news-panel'));
  checks.weatherPlaceholder = root.querySelector('.news-figure-empty')?.textContent?.includes('날씨 이미지 자리') ?? false;
  checks.weatherChips = root.querySelectorAll('.news-type-chip').length === 4;
  root.querySelector('[data-news="next"]').click();
  await wait(350);
  const rowCount = root.querySelectorAll('.news-economy-row').length;
  result.multipliers = [...root.querySelectorAll('.news-economy-row')].map((row) => `${row.dataset.job}:${row.querySelector('.news-economy-mult')?.textContent}`);
  checks.economy = rowCount === 7 && root.querySelectorAll('.news-economy-row.is-up').length === 1 && root.querySelectorAll('.news-economy-row.is-down').length === 1;
  const economyBody = root.querySelector('.news-body');
  const economyFigure = root.querySelector('.news-figure');
  await until(() => Boolean(economyFigure && !economyFigure.hidden && !economyBody?.classList.contains('is-text-only')), 3000);
  checks.economyWithImage = Boolean(economyFigure?.querySelector('img')?.getAttribute('src')?.includes('ui/parttime/power.png')) && !economyFigure?.hidden && !economyBody?.classList.contains('is-text-only');
  const copy = root.querySelector('.news-copy');
  const last = [...root.querySelectorAll('.news-economy-row')].at(-1);
  const copyBox = copy.getBoundingClientRect();
  const lastBox = last.getBoundingClientRect();
  result.fit = { scrollHeight: copy.scrollHeight, clientHeight: copy.clientHeight, lastBottom: Math.round(lastBox.bottom), copyBottom: Math.round(copyBox.bottom) };
  checks.allRowsVisible = lastBox.bottom <= copyBox.bottom + 1;
  checks.noScroll = copy.scrollHeight <= copy.clientHeight + 1;
  checks.pager = root.querySelector('.news-page')?.textContent === '2 / 2';
  return done();
})();
