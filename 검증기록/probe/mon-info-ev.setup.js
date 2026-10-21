// 정보창 노력치 층·개체값 저지·nV 배지 검증 (2026-10-20, 원작 소드·실드식):
//  A 파이리: 6V, 노력치 HP 126 · 공격 252 · 스피드 252 → 노력치 면(축 끝 252: HP 절반·공격/스피드 끝), 반짝이는 공격·스피드만, 배지 6V 금색
//  B 이상해씨: 개체값 HP31 공격30 방어27 특공20 특방5 스피드0 → 저지 최고/훌륭함/꽤 좋음/괜찮음/그럭저럭/별로, 배지 1V 은색, 노력치 면 없음
//  C 꼬부기: 0V(전부 15) → 배지 없음, 전부 그럭저럭
//  공통: 평소엔 예전 육각형(노력치 면 안 보임, 능력치 면 진한 파랑). 오른쪽 아래 [노력치 확인] → 능력치 면 옅게 + 노력치 면·반짝이,
//        버튼 글자 '능력치 보기', 다시 누르면 원래대로. 노력치 0 이면 '아직 노력치가 없습니다'. 창을 새로 열면 원래 보기. 창이 화면 안.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/mon-info-ev.png 1280 760 검증기록/probe/mon-info-ev.setup.js 500
// 끝 상태(캡처): A 의 정보창(노력치 보기). 파일 앞에 window.__evProbe = { show: 'B' | 'C', ev: false }; 를 붙이면
// 그 포켓몬·그 보기로 끝난다.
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
  const opts = window.__evProbe ?? {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const spread = (hp, atk, def, spa, spd, spe) => ({ hp, atk, def, spa, spd, spe });
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const a = career.owned[0];
  const b = createStarterOwned(byKey.get('0001'));
  const c = createStarterOwned(byKey.get('0007'));
  career.owned.push(b, c);
  career.party = [a.id, b.id, c.id];
  a.ivs = spread(31, 31, 31, 31, 31, 31);
  a.evs = spread(126, 252, 0, 0, 0, 252);
  b.ivs = spread(31, 30, 27, 20, 5, 0);
  b.evs = spread(0, 0, 0, 0, 0, 0);
  c.ivs = spread(15, 15, 15, 15, 15, 15);
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farmEl);
  if (!farmEl) return done();
  const farm = window.__pbl.farm;
  await until(() => farm.mons.length === 3);
  await wait(300);
  const open = async (mon) => {
    farm.selectMon(mon.id);
    farm.openInfo();
    await wait(150);
    return farmEl.querySelector('.mi-panel');
  };
  const R = 62;
  const W = 240;
  const H = 236;
  const cx = W / 2;
  const cy = H / 2 + 2;
  const radii = (polygon) =>
    polygon.getAttribute('points').split(' ').map((pair) => {
      const [x, y] = pair.split(',').map(Number);
      return Math.round(Math.hypot(x - cx, y - cy) * 10) / 10;
    });
  const judges = (panel) => Object.fromEntries([...panel.querySelectorAll('.mi-hex-judge')].map((t) => [t.dataset.stat, t.textContent]));

  const shown = (el) => Boolean(el) && getComputedStyle(el).display !== 'none';
  const toggle = (panel) => panel.querySelector('.mi-ev-toggle');

  // A: 평소 보기
  const pa = await open(a);
  const box = pa.querySelector('.mi-hex-box');
  const fillNormal = getComputedStyle(pa.querySelector('.mi-hex-fill')).fill;
  result.fillNormal = fillNormal;
  checks.defaultLooksAsBefore = fillNormal === 'rgba(22, 133, 233, 0.7)' && !shown(pa.querySelector('.mi-hex-ev')) &&
    !shown(pa.querySelector('.mi-hex-sparkle'));
  const tRect = toggle(pa)?.getBoundingClientRect();
  const bRect = box.getBoundingClientRect();
  checks.toggleBottomRight = Boolean(tRect) && toggle(pa).textContent === '노력치 확인' &&
    Math.abs(tRect.right - bRect.right) < 2 && bRect.bottom - tRect.bottom < 6;
  // [노력치 확인]
  toggle(pa).click();
  await wait(80);
  checks.toggleOn = box.classList.contains('is-ev') && toggle(pa).textContent === '능력치 보기' &&
    toggle(pa).getAttribute('aria-pressed') === 'true' && shown(pa.querySelector('.mi-hex-ev'));
  const evShape = pa.querySelector('.mi-hex-ev');
  checks.aEvShape = Boolean(evShape);
  // 순서: hp, atk, def, spe, spd, spa
  result.aEvRadii = evShape && radii(evShape);
  checks.aEvRadii = Boolean(evShape) && JSON.stringify(result.aEvRadii) === JSON.stringify([31, R, 0, R, 0, 0]);
  checks.aEvOnTop = Boolean(evShape) && evShape.compareDocumentPosition(pa.querySelector('.mi-hex-fill')) & Node.DOCUMENT_POSITION_PRECEDING;
  const sparkles = [...pa.querySelectorAll('.mi-hex-sparkle')];
  result.aSparkles = [...new Set(sparkles.map((s) => s.dataset.stat))];
  checks.aSparkles = sparkles.length === 6 && result.aSparkles.sort().join() === 'atk,spe';
  checks.aBadge6 = pa.querySelector('.mi-v-badge')?.textContent === '6V' && pa.querySelector('.mi-v-badge').classList.contains('is-six');
  checks.aAllBest = Object.values(judges(pa)).every((label) => label === '최고');
  const fillStyle = getComputedStyle(pa.querySelector('.mi-hex-fill'));
  const evStyle = getComputedStyle(evShape);
  result.fills = [fillStyle.fill, evStyle.fill];
  checks.statLayerPale = parseFloat(fillStyle.fill.split(',')[3] ?? '1') < 0.5;
  const panelRect = pa.getBoundingClientRect();
  const rootRect = farmEl.getBoundingClientRect();
  checks.panelOnScreen = panelRect.top >= rootRect.top && panelRect.bottom <= rootRect.bottom + 1;
  // 다시 누르면 원래대로
  toggle(pa).click();
  await wait(80);
  checks.toggleOff = !box.classList.contains('is-ev') && toggle(pa).textContent === '노력치 확인' &&
    !shown(pa.querySelector('.mi-hex-ev')) && getComputedStyle(pa.querySelector('.mi-hex-fill')).fill === fillNormal;
  // 노력치 보기로 둔 채 다른 포켓몬을 열면 원래 보기
  toggle(pa).click();

  // B
  const pb = await open(b);
  result.bJudge = judges(pb);
  checks.bJudge = JSON.stringify(result.bJudge) === JSON.stringify({ hp: '최고', atk: '훌륭함', def: '꽤 좋음', spe: '별로', spd: '그럭저럭', spa: '괜찮음' });
  checks.bJudgeTone = pb.querySelector('.mi-hex-judge[data-stat="hp"]').classList.contains('is-best') &&
    pb.querySelector('.mi-hex-judge[data-stat="spe"]').classList.contains('is-bad');
  checks.bBadge1 = pb.querySelector('.mi-v-badge')?.textContent === '1V' && !pb.querySelector('.mi-v-badge').classList.contains('is-six');
  checks.reopenDefault = !pb.querySelector('.mi-hex-box').classList.contains('is-ev');
  checks.bNoEv = !pb.querySelector('.mi-hex-ev') && !pb.querySelector('.mi-hex-sparkle');
  checks.bNoneHiddenFirst = !shown(pb.querySelector('.mi-hex-ev-none'));
  toggle(pb).click();
  await wait(80);
  checks.bNoneMessage = shown(pb.querySelector('.mi-hex-ev-none')) && pb.querySelector('.mi-hex-ev-none').textContent === '아직 노력치가 없습니다';

  // C
  const pc = await open(c);
  checks.cNoBadge = !pc.querySelector('.mi-v-badge');
  checks.cAllLow = Object.values(judges(pc)).every((label) => label === '그럭저럭');

  // 끝 상태
  const show = { A: a, B: b, C: c }[opts.show ?? 'A'];
  const last = await open(show);
  if (opts.ev !== false) toggle(last).click();
  await wait(400);
  return done();
})();
