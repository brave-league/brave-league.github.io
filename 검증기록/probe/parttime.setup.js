// 아르바이트 검증 (2026-10-20, 외출 > 아르바이트, src/ui/partTimeScreen.ts · 규칙 src/app/partTime.ts)
//  1) 규칙: 결과 경계(기본 .2/.8/.9, 기술 +15%면 .2/.95/.975 — 2026-10-23 우대는 성공률이 아니라 시급 +20%)·2만 번 비율, 수당 범위(10G 단위),
//     결과별 실패 문구 수(대성공 0 / 성공 1~2 / 실패 3 / 대실패 4~5)·5줄·겹침 없음·조사, 우대 판정, 돈 넣기
//  2) 화면: 외출 세 번째 아르바이트 → 7카드(미리보기 그림·우대 타입·시급 +20%) → 포켓몬 목록(우대 표시) → 시설 배경 장면
//     → 5초 좌우 왕복(오른쪽·왼쪽 행 모두, x 왕복)·게이지·1초마다 문구·버튼 없음 → 결과 팝업 글자 → 닫기 = 돈 + 턴 1 + HUD
//     · 시작 전 뒤로/Esc 는 턴 없음
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/parttime.png 1280 760 검증기록/probe/parttime.setup.js 300
// 캡처용: 파일 앞에 window.__partTimeProbe = { stop: 'jobs' | 'pick' | 'ready' | 'working' | 'result' }; 를 붙인 사본 (대기 0).
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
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
  const opts = window.__partTimeProbe ?? {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const P = await import('/src/app/partTime.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const pika = byKey.get('0025');
  const bulbaE = byKey.get('0001');
  const power = P.jobById('power');
  const center = P.jobById('center');

  // ── 1) 규칙 ──
  checks.sevenJobs = P.PART_TIME_JOBS.length === 7 && JSON.stringify(P.PART_TIME_JOBS.map((j) => j.name)) === JSON.stringify(['발전소', '공사현장', '택배 서비스', '포켓몬센터', '약제실', '심령스팟', '극지 탐험']);
  checks.linePools = P.PART_TIME_JOBS.every((j) => j.lines.normal.length >= 6 && j.lines.good.length >= 4 && j.lines.bad.length >= 6);
  checks.preferred = P.isPreferred(pika, power) && !P.isPreferred(pika, center) && P.isPreferred(bulbaE, center) && !P.isPreferred(bulbaE, power);
  // 첫 난수가 결과, 나머지는 0.5
  const seq = (first) => {
    let i = 0;
    return () => (i++ === 0 ? first : 0.5);
  };
  const g = (entry, job, r, bonus = 0) => P.rollPartTime(job, entry, '피카츄', seq(r), bonus).grade;
  checks.oddsBase = g(bulbaE, power, 0.19) === 'great' && g(bulbaE, power, 0.2) === 'good' && g(bulbaE, power, 0.79) === 'good' &&
    g(bulbaE, power, 0.8) === 'fail' && g(bulbaE, power, 0.89) === 'fail' && g(bulbaE, power, 0.91) === 'disaster';
  // 2026-10-23: 우대 타입은 성공률에 영향을 주지 않는다 (시급 +20%만)
  checks.oddsPreferred = g(pika, power, 0.19) === 'great' && g(pika, power, 0.79) === 'good' && g(pika, power, 0.8) === 'fail' &&
    g(pika, power, 0.89) === 'fail' && g(pika, power, 0.91) === 'disaster';
  checks.oddsSkill = g(pika, power, 0.19, 0.15) === 'great' && g(pika, power, 0.94, 0.15) === 'good' &&
    g(pika, power, 0.95, 0.15) === 'fail' && g(pika, power, 0.974, 0.15) === 'fail' && g(pika, power, 0.975, 0.15) === 'disaster';
  const count = (entry, bonus = 0) => {
    const n = { great: 0, good: 0, fail: 0, disaster: 0 };
    for (let i = 0; i < 20000; i++) n[P.rollPartTime(power, entry, 'x', Math.random, bonus).grade]++;
    return n;
  };
  result.base = count(bulbaE);
  result.pref = count(pika);
  const near = (a, b) => Math.abs(a / 20000 - b) < 0.015;
  checks.ratioBase = near(result.base.great, 0.2) && near(result.base.good, 0.6) && near(result.base.fail, 0.1) && near(result.base.disaster, 0.1);
  checks.ratioPreferred = near(result.pref.great, 0.2) && near(result.pref.good, 0.6) && near(result.pref.fail, 0.1) && near(result.pref.disaster, 0.1);
  result.skill = count(pika, 0.15);
  checks.ratioSkill = near(result.skill.great, 0.2) && near(result.skill.good, 0.75) && near(result.skill.fail, 0.025) && near(result.skill.disaster, 0.025);
  let moneyOk = true;
  let badOk = true;
  let fiveOk = true;
  const badSeen = { great: new Set(), good: new Set(), fail: new Set(), disaster: new Set() };
  for (let i = 0; i < 3000; i++) {
    const job = P.PART_TIME_JOBS[i % 7];
    const roll = P.rollPartTime(job, bulbaE, '이상해씨');
    const range = P.PART_TIME_GRADES[roll.grade];
    if (roll.money < range.min || roll.money > range.max || roll.money % 10 !== 0) moneyOk = false;
    const bad = roll.lines.filter((l) => l.bad).length;
    badSeen[roll.grade].add(bad);
    if (roll.lines.length !== 5 || new Set(roll.lines.map((l) => l.text)).size !== 5) fiveOk = false;
    if (roll.lines.some((l) => !l.text.startsWith('이상해씨') && !l.text.includes('이상해씨'))) fiveOk = false;
  }
  result.badSeen = Object.fromEntries(Object.entries(badSeen).map(([k, v]) => [k, [...v].sort()]));
  badOk = JSON.stringify(result.badSeen) === JSON.stringify({ great: [0], good: [1, 2], fail: [3], disaster: [4, 5] });
  checks.moneyRange = moneyOk;
  checks.badLineCounts = badOk;
  checks.fiveUniqueLines = fiveOk;
  checks.josa = P.fillLine('{이가} 약품을 엎질렀다!', '피카츄') === '피카츄가 약품을 엎질렀다!' && P.fillLine('{이가} 약품을 엎질렀다!', '이상해씨') === '이상해씨가 약품을 엎질렀다!' &&
    P.fillLine('{이가} 졸고 있다', '파이리') === '파이리가 졸고 있다' && P.fillLine('반장님이 {을를} 칭찬했다!', '꼬부기') === '반장님이 꼬부기를 칭찬했다!' &&
    P.fillLine('{이가} 졸고 있다', '리자몽') === '리자몽이 졸고 있다';

  // 세이브: 파이리(파트너) + 피카츄
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const pikaMon = createStarterOwned(pika);
  career.owned.push(pikaMon);
  career.party.push(pikaMon.id);
  career.player = { ...career.player, period: '낮', day: 3, season: 1, money: 1000 };
  // 이번 주 경제 배율을 모두 1.0 으로 고정해 기존 금액 경계를 그대로 확인한다.
  career.economy = {
    season: 1,
    week: 1,
    multipliers: Object.fromEntries(P.PART_TIME_JOBS.map((job) => [job.id, 1])),
    up: [],
    down: [],
  };
  checks.applyMoney = P.applyPartTime(career, 640).player.money === 1640 && P.applyPartTime(career, 640).player.period === '낮';

  // ── 2) 화면 ──
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  await wait(600);
  const menu = farmEl.querySelector('.home-menu');
  const hud = (name) => farmEl.querySelector(`.pobre-hud-${name}`)?.textContent;
  result.hudBefore = { period: hud('period'), money: farmEl.querySelector('.pobre-hud-money')?.textContent };
  menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
  await wait(50);
  const outRows = [...menu.querySelectorAll('.home-menu-item[data-menu="outing"] .home-menu-row')];
  checks.outingThird = JSON.stringify(outRows.map((r) => r.textContent)) === JSON.stringify(['사파리존', '아르바이트', '카지노', '탐험']); // 탐험은 2026-10-23 추가
  const open = async () => {
    if (!menu.querySelector('.home-menu-item[data-menu="outing"].is-open')) menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-button').click();
    (await until(() => menu.querySelector('.home-menu-item[data-menu="outing"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="아르바이트"]'))).click();
    return until(() => document.querySelector('.sky-scene.is-parttime'));
  };
  let scene = await open();
  checks.opened = Boolean(scene);
  if (!scene) return done();
  let screen = window.__pbl.partTime;
  await wait(260);
  const k = document.querySelector('#dev-home-screen').getBoundingClientRect().width / 1280;
  const size = (node) => {
    const r = node.getBoundingClientRect();
    return { x: r.left / k, y: r.top / k, w: r.width / k, h: r.height / k, bottom: r.bottom / k };
  };
  result.scene = size(scene);
  checks.lobbySize = Math.abs(result.scene.w - 940) < 1 && result.scene.bottom <= 746;
  const title = scene.querySelector('.sky-scene-title');
  checks.hourglassFirst = title.firstElementChild?.classList.contains('turn-cost') && title.textContent.endsWith('아르바이트');
  const jobCards = [...scene.querySelectorAll('.parttime-card')];
  await until(() => jobCards.every((c) => c.querySelector('img').complete));
  result.jobCards = jobCards.map((c) => c.textContent);
  const tops = [...new Set(jobCards.map((c) => Math.round(size(c).y)))];
  checks.grid43 = jobCards.length === 7 && tops.length === 2 && jobCards.filter((c) => Math.round(size(c).y) === tops[0]).length === 4;
  checks.previews = jobCards.every((c) => c.querySelector('img').naturalWidth === 250) && jobCards[0].querySelector('img').src.endsWith('ui/parttime/power.png');
  const pref = jobCards[0].querySelector('.parttime-pref');
  const pills = [...pref.querySelectorAll('.parttime-type-pill')];
  const prefLabel = pref.querySelector('.parttime-pref-label');
  const typesBox = pref.querySelector('.parttime-types');
  const payEl = jobCards[0].querySelector('.parttime-pay');
  const multEl = jobCards[0].querySelector('.parttime-pay-mult');
  checks.prefText = prefLabel?.textContent === '우대' && pills.map((pill) => pill.textContent).join() === '전기,강철,불꽃';
  checks.typeBelowLabel = Boolean(prefLabel && typesBox) && typesBox.getBoundingClientRect().top >= prefLabel.getBoundingClientRect().bottom - 1;
  checks.multBelowPay = Boolean(multEl && payEl) && multEl.getBoundingClientRect().top >= payEl.getBoundingClientRect().bottom - 1;
  checks.bonusHidden = getComputedStyle(jobCards[0].querySelector('.parttime-bonus')).display === 'none';
  checks.noScroll = document.querySelector('.sky-scene.is-training').scrollHeight <= document.querySelector('.sky-scene.is-training').clientHeight + 1;
  if (opts.stop === 'jobs') return done();

  // 발전소 → 포켓몬 목록 (피카츄 우대)
  jobCards[0].click();
  await wait(30);
  const monCards = () => [...scene.querySelectorAll('.sky-mon-card')];
  checks.pickList = screen.state().phase === 'pick' && monCards().length === 2 && monCards()[0].classList.contains('is-selected');
  // 발전소 우대 = 전기·강철·불꽃 → 파이리(불꽃)·피카츄(전기) 둘 다 우대
  checks.prefBadge = monCards().every((c) => c.querySelector('.stage-pick-badge')?.textContent === '우대');
  monCards()[1].click();
  await wait(30);
  checks.pickPika = screen.state().monId === pikaMon.id;
  if (opts.stop === 'pick') return done();
  scene.querySelector('[data-action="choose"]').click();
  await until(() => screen.state().stage.loaded);
  await wait(60);
  const stage = scene.querySelector('.training-stage');
  checks.stageBg = getComputedStyle(stage).backgroundImage.includes('ui/parttime/power.png') && Math.abs(size(stage).w - 600) < 1;
  checks.readyPlate = scene.querySelector('.training-nameplate')?.textContent === '피카츄 Lv.5 우대';
  if (opts.stop === 'ready') return done();

  // 일하기 (기본 5초, 첫 난수 0.5 → 우대 성공)
  screen.rng = seq(0.5);
  const t0 = performance.now();
  scene.querySelector('[data-action="start"]').click();
  await wait(50);
  checks.working = screen.state().phase === 'working' && !scene.querySelector('.sky-scene-foot') &&
    scene.querySelector('.training-gauge-text')?.textContent === '아르바이트 중...' && screen.state().stage.anim === 'Walk';
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
  checks.escIgnored = Boolean(window.__pbl.partTime);
  const lineTimes = [];
  const xs = [];
  while (screen.state().phase === 'working' && performance.now() - t0 < 7000) {
    const shown = scene.querySelectorAll('.parttime-line').length;
    if (shown > lineTimes.length) lineTimes.push(Math.round(performance.now() - t0));
    xs.push(screen.state().stage.x);
    if (opts.stop === 'working' && performance.now() - t0 > 3000) return done();
    await wait(20);
  }
  const took = performance.now() - t0;
  result.workMs = Math.round(took);
  result.lineTimes = lineTimes;
  checks.fiveSeconds = took > 4900 && took < 5500;
  checks.linesEverySecond = lineTimes.length >= 4 && lineTimes.slice(0, 4).every((t, i) => Math.abs(t - (i + 0.5) * 1000) < 200);
  const st = screen.state();
  result.stage = st.stage;
  checks.paces = st.stage.turns >= 2 && JSON.stringify(st.stage.rowsSeen) === '[2,6]' && Math.min(...xs) < 160 && Math.max(...xs) > 440;
  checks.resultGood = st.phase === 'result' && st.roll.grade === 'good' && st.roll.money >= 1000 && st.roll.money <= Math.round(1300 * 1.2) && st.stage.frozen /* 2026-10-30 성공 1,000~1,300 (우대 ×1.2 까지) */;
  const lines = [...scene.querySelectorAll('.parttime-line')];
  checks.resultLines = lines.length === 5 && [1, 2].includes(lines.filter((l) => l.classList.contains('is-bad')).length);
  await wait(300);
  const pops = [...scene.querySelectorAll('.stage-fx .fx-text')].map((t) => t.textContent);
  result.pops = pops;
  checks.popupText = pops.includes('성공!') && pops.includes(`+${st.roll.money.toLocaleString('ko-KR')}G`);
  if (opts.stop === 'result') return done();
  const money = st.roll.money;
  scene.querySelector('[data-action="close"]').click();
  await wait(150);
  const saved = await store.load(0);
  result.hudAfter = { period: hud('period'), money: farmEl.querySelector('.pobre-hud-money')?.textContent };
  checks.paid = saved.player.money === 1000 + money && saved.player.period === '황혼' && hud('period') === '황혼' && !window.__pbl.partTime;
  checks.hudMoney = (farmEl.querySelector('.pobre-hud-money')?.textContent ?? '').replace(/[^0-9]/g, '') === String(1000 + money);

  // 시작 전 뒤로·Esc → 턴 없음
  scene = await open();
  scene.querySelector('.parttime-card[data-job="center"]').click();
  await wait(30);
  // 포켓몬센터 우대 = 페어리·풀·물 → 둘 다 우대 아님
  checks.noPrefBadge = [...scene.querySelectorAll('.sky-mon-card')].every((c) => !c.querySelector('.stage-pick-badge'));
  checks.backToJobs = (() => {
    scene.querySelector('[data-action="back"]').click();
    return true;
  })();
  await wait(30);
  checks.backToJobs = window.__pbl.partTime.state().phase === 'jobs';
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
  await wait(60);
  const afterQuit = await store.load(0);
  checks.quitNoTurn = !window.__pbl.partTime && afterQuit.player.period === '황혼' && afterQuit.player.money === 1000 + money;

  // 대실패 (짧게): 이상해씨 없음 → 파이리로 발전소, 첫 난수 0.99
  scene = await open();
  screen = window.__pbl.partTime;
  scene.querySelector('.parttime-card[data-job="haunt"]').click();
  await wait(30);
  scene.querySelector('[data-action="choose"]').click();
  await until(() => screen.state().stage.loaded);
  checks.hauntBg = getComputedStyle(scene.querySelector('.training-stage')).backgroundImage.includes('ui/parttime/haunt.png');
  screen.rng = seq(0.99);
  screen.workMs = 500;
  scene.querySelector('[data-action="start"]').click();
  await until(() => screen.state().phase === 'result', 3000);
  await wait(200);
  const r2 = screen.state().roll;
  checks.disaster = r2.grade === 'disaster' && r2.money >= 200 /* 2026-10-30 대실패도 기본급 300 (경제 ÷1.5 면 200) */ && [4, 5].includes(scene.querySelectorAll('.parttime-line.is-bad').length) &&
    [...scene.querySelectorAll('.stage-fx .fx-text')].some((t) => t.textContent === '대실패...');
  scene.querySelector('[data-action="close"]').click();
  await wait(150);
  const last = await store.load(0);
  checks.disasterTurn = last.player.period === '밤' && last.player.money === 1000 + money + r2.money;
  return done();
})();
