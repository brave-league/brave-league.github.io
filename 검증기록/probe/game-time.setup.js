// 게임 시간 검증 (2026-10-20, 2026-10-27 한 계절 14일 = 2주·요일):
//  1) 규칙: 행동 한 번마다 낮 → 황혼 → 밤, 밤 다음은 다음 날 낮. 첫 시작 0일 밤 → 1일 낮.
//     14일 밤 → 다음 계절 1일 낮, 겨울(차례 4) 14일 밤 → 봄(차례 5) 1일 = 2년차. 주차(1~2)·요일(1일 = 월, 토·일 주말).
//  2) HUD: 계절 아래 작은 'n년차 · n주', 큰 'n일' + 작은 '(요일)', 일요일만 빨강 · 때 아이콘
//  3) 조명: 루트 data-period 가 때를 따른다(낮 day / 황혼 dusk / 밤 night), 지도·포켓몬 그림에 필터, 말풍선·HUD 는 필터 없음,
//     계절이 바뀌면 지도 그림도 바뀜
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/game-time.png 1280 760 검증기록/probe/game-time.setup.js 800
// 때별 캡처: 파일 앞에 window.__timeProbe = { period: '황혼' | '밤' }; 를 붙인 사본으로 찍는다.
// (후보 비교 game-time-light-candidates.png 는 황혼 A/B/C·밤 A/B/C 를 찍어 붙였다. 고른 뒤 후보 CSS 는 지웠다.)
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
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
  const opts = window.__timeProbe ?? {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const { advancePlayerTime, seasonNameOf, yearOf, DAYS_PER_SEASON, weekOf, weekdayOf, isWeekend } = await import('/src/app/gameTime.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));

  // ── 1) 규칙 ──
  const label = (p) => `${yearOf(p.season)}년 ${seasonNameOf(p.season)} ${p.day}일 ${p.period}`;
  let player = { name: 't', money: 0, reputation: 0, season: 1, day: 0, period: '낮' };
  const walk = [label(player)];
  for (let i = 0; i < 4; i++) {
    player = advancePlayerTime(player);
    walk.push(label(player));
  }
  result.walk = walk;
  checks.firstDay = walk.join(' > ') === '1년 봄 0일 낮 > 1년 봄 0일 황혼 > 1년 봄 0일 밤 > 1년 봄 1일 낮 > 1년 봄 1일 황혼';
  checks.days14 = DAYS_PER_SEASON === 14;
  const endSpring = advancePlayerTime({ ...player, season: 1, day: 14, period: '밤' });
  checks.springToSummer = label(endSpring) === '1년 여름 1일 낮';
  const notYet = advancePlayerTime({ ...player, season: 1, day: 13, period: '밤' });
  checks.day13to14 = label(notYet) === '1년 봄 14일 낮';
  checks.weeks = [1, 7, 8, 14].map(weekOf).join() === '1,1,2,2';
  checks.weekdays = [1, 2, 3, 4, 5, 6, 7, 8, 14].map(weekdayOf).join('') === '월화수목금토일월일' && !isWeekend(6) && isWeekend(7) && !isWeekend(8) && isWeekend(14);
  const endWinter = advancePlayerTime({ ...player, season: 4, day: 14, period: '밤' });
  checks.winterToYear2 = label(endWinter) === '2년 봄 1일 낮' && endWinter.season === 5;
  checks.year3 = yearOf(9) === 3 && seasonNameOf(12) === '겨울';
  checks.oldSaveNoPeriod = advancePlayerTime({ ...player, period: undefined }).period === '황혼';

  // ── 2) 화면: 1년차 겨울 14일(2주차 일요일) 밤으로 시작 ──
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  career.player = { ...career.player, season: 4, day: 14, period: '밤' };
  career.owned[0].pendingMoves = ['flamethrower'];
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  const farm = window.__pbl.farm;
  await until(() => farmEl.querySelector('.home-bubbles'));
  await wait(400);
  const hudText = (name) => farmEl.querySelector(`.pobre-hud-${name}`)?.textContent;
  result.hud = { season: hudText('season'), day: hudText('day'), period: hudText('period') };
  checks.hudSeasonYear = farmEl.querySelector('.pobre-hud-season-name')?.textContent === '겨울' &&
    farmEl.querySelector('.pobre-hud-year')?.textContent === '1년차 · 2주' &&
    farmEl.querySelector('.pobre-hud-year').getBoundingClientRect().top >= farmEl.querySelector('.pobre-hud-season-name').getBoundingClientRect().bottom - 1;
  checks.hudDayPeriod = result.hud.day === '14일(일)' && result.hud.period === '밤';
  checks.weekendRed = getComputedStyle(farmEl.querySelector('.pobre-hud-weekday')).color === 'rgb(208, 38, 27)';
  // 년차 글자는 계절 글자보다 작고, 계절 칸(가운데 44 · 폭 74) 안에 들어간다
  const seasonEl = farmEl.querySelector('.pobre-hud-season');
  const nameSize = parseFloat(getComputedStyle(farmEl.querySelector('.pobre-hud-season-name')).fontSize);
  const yearSize = parseFloat(getComputedStyle(farmEl.querySelector('.pobre-hud-year')).fontSize);
  result.seasonFont = { name: nameSize, year: yearSize, width: seasonEl.offsetWidth };
  checks.yearSmall = yearSize < nameSize;
  checks.seasonFits = seasonEl.offsetWidth <= 76;
  checks.nightLight = farmEl.dataset.period === 'night';
  const art = farmEl.querySelector('.dev-home-mon-art');
  const bubble = farmEl.querySelector('.home-bubble');
  result.filters = { art: getComputedStyle(art).filter, bubble: getComputedStyle(bubble).filter, bg: getComputedStyle(farmEl.querySelector('.dev-home-bg')).filter };
  checks.artFiltered = result.filters.art !== 'none' && result.filters.bg !== 'none';
  checks.bubbleNotFiltered = !/home-light|brightness|sepia|hue-rotate/.test(result.filters.bubble);
  checks.filterDefs = farmEl.querySelectorAll('.home-light-defs filter').length === 2 && /home-light-night/.test(result.filters.art);
  checks.hudNotFiltered = getComputedStyle(farmEl.querySelector('.pobre-hud')).filter === 'none';

  // 한 번 더 행동(밤 → 다음 날): 겨울 14일 밤 → 2년차 봄 1일(월) 낮 — 지도 그림도 봄으로
  const next = advancePlayerTime(career.player);
  farm.setHudState({ season: seasonNameOf(next.season), year: yearOf(next.season), day: next.day, period: next.period });
  await wait(300);
  result.hudNext = { season: hudText('season'), day: hudText('day'), period: hudText('period'), map: farmEl.querySelector('.dev-home-bg').dataset.season };
  checks.hudYear2 = result.hudNext.season === '봄2년차 · 1주' && result.hudNext.day === '1일(월)' && result.hudNext.period === '낮' &&
    getComputedStyle(farmEl.querySelector('.pobre-hud-weekday')).color !== 'rgb(208, 38, 27)';
  checks.dayLight = farmEl.dataset.period === 'day' && getComputedStyle(art).filter === 'none';
  await until(() => farmEl.querySelector('.dev-home-bg').dataset.season === 'spring', 4000);
  checks.mapSpring = farmEl.querySelector('.dev-home-bg').dataset.season === 'spring';
  farm.setHudState({ period: '황혼' });
  checks.duskLight = farmEl.dataset.period === 'dusk' && /home-light-dusk/.test(getComputedStyle(art).filter);

  // 캡처: 기본은 2년차 봄 1일 황혼. 후보 캡처는 때·후보를 바꿔 찍는다.
  if (opts.period) farm.setHudState({ period: opts.period });
  if (opts.season) farm.setHudState({ season: opts.season });
  await wait(900);
  return done();
})();
