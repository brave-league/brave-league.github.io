// 엔딩 크레딧 재생 (2026-10-28): 챔피언 세이브(목장 3 + 박스 3, 잡은 순서 ≠ 저장 순서) → 브레이브 1위 시상식을 닫은 직후처럼
// window.__pbl.playEnding() → 스토리 ending-credits 의 'credits' 스텝.
// 확인: 크레딧 겹(암전 막 위) · 건너뛰기 오른쪽 위 · THE END 배경음 · 폴라로이드 액자(스토리 장면) 좌우 번갈아 아래에서 올라와 머묾 · 순서(시험관 → 오로라 …)
//       · 포켓몬이 잡은 순서대로(박스 포함) 왼쪽에서 오른쪽으로 · 오른쪽을 보는 줄 · 액자 19장 내내 걷도록 느려진 속도·간격. 캡처는 크레딧 도중.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-credits.png 1280 720 검증기록/probe/ending-credits.setup.js 200
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { sound } = await import('/src/app/sound.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    let c = createStarterCareer('하나', byKey.get('0006'));
    const starter = c.owned[0];
    // 저장 순서와 잡은 순서를 일부러 다르게 (스타터가 가장 먼저 잡힘)
    const extra = [
      ['0025', 5, true],
      ['0133', 2, false],
      ['0001', 4, true],
      ['0007', 1, false],
      ['0004', 3, false],
    ].map(([key, order, party], i) => ({
      ...starter,
      id: `probe-${key}`,
      speciesKey: key,
      acquiredAt: new Date(Date.parse(starter.acquiredAt) + order * 60000).toISOString(),
      party,
      i,
    }));
    c.owned = [starter, ...extra.map(({ party, i, ...mon }) => mon)];
    c.party = [starter.id, ...extra.filter((m) => m.party).map((m) => m.id)];
    const expectedOrder = ['0006', ...extra.slice().sort((a, b) => Date.parse(a.acquiredAt) - Date.parse(b.acquiredAt)).map((m) => m.speciesKey)];
    info.expectedOrder = expectedOrder;
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.player = { ...c.player, season: 2, day: 14, period: '황혼', rank: '챔피언' };
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    c.story = { active: null, done: Object.fromEntries(stories.filter((s) => !s.id.startsWith('ending-')).map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '2:2', lastSeenKey: '2:2', champion: '하나' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 4; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .news-popup [data-action="close"], [data-action="news-close"]')?.click(); await wait(200); }

    // 걷는 포켓몬이 나오는 순서를 적는다
    const spawned = [];
    const keyOf = (node) => {
      const sheet = node.querySelector('.story-front-sheet');
      const url = decodeURIComponent(sheet?.style.backgroundImage ?? '');
      return { url, row: sheet?.style.getPropertyValue('--row-y'), h: sheet?.style.height };
    };
    const observer = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof HTMLElement && node.classList.contains('story-credits-walker')) spawned.push({ t: performance.now(), node, x0: node.getBoundingClientRect().left, ...keyOf(node) });
      }
    });

    const t0 = performance.now();
    void window.__pbl.playEnding();
    const overlay = await until(() => document.querySelector('.story-credits'), 10000);
    checks.overlay = Boolean(overlay);
    observer.observe(overlay.querySelector('.story-credits-walk'), { childList: true });
    info.overlayAt = Math.round(performance.now() - t0);
    checks.aboveVeil = Number(getComputedStyle(overlay).zIndex) > 1650;
    const skip = overlay.querySelector('.story-credits-skip');
    const sr = skip?.getBoundingClientRect();
    info.skip = sr && { text: skip.textContent, left: Math.round(sr.left), top: Math.round(sr.top), right: Math.round(sr.right) };
    checks.skipTopRight = Boolean(sr) && sr.top < 80 && sr.right > window.innerWidth - 120;

    // 첫 그림: 아래에서 올라온다
    const photo = await until(() => overlay.querySelector('.story-credits-photo'), 6000);
    const ty = (node) => new DOMMatrix(getComputedStyle(node).transform).m42;
    await wait(250);
    const earlyY = ty(photo);
    await wait(1700);
    const settledY = ty(photo);
    info.rise = { earlyY: Math.round(earlyY), settledY: Math.round(settledY) };
    checks.risesFromBelow = earlyY > 100 && Math.abs(settledY) < 3;
    // 액자 = 그 장면의 게임 화면 (맵 배경 + 대사창 인물 + 대사)
    const img = photo.querySelector('.tutorial-dialog-image');
    info.firstImage = decodeURIComponent(img?.src ?? '');
    checks.firstIsExaminer = info.firstImage.includes('시험관');
    info.firstScene = {
      frame: photo.querySelector('.story-credits-frame')?.className,
      bg: decodeURIComponent(photo.querySelector('.story-credits-screen')?.style.backgroundImage ?? ''),
      tag: photo.querySelector('.tutorial-dialog-tag')?.textContent,
      text: photo.querySelector('.tutorial-dialog-lines')?.textContent,
    };
    checks.framedScene = /is-polaroid/.test(info.firstScene.frame ?? '') && info.firstScene.bg.includes('map/기본') && info.firstScene.tag === '시험관' && /합격/.test(info.firstScene.text ?? '');
    // 크기: 1/2(0.3) 의 1.3배 = 0.39 → 액자 속 화면 약 499×281
    const shotEl = photo.querySelector('.story-credits-shot');
    info.shot = [shotEl.offsetWidth, shotEl.offsetHeight];
    checks.frameSize = Math.abs(shotEl.offsetWidth - 1280 * 0.39) < 1 && Math.abs(shotEl.offsetHeight - 720 * 0.39) < 1;
    const firstCenter = (() => { const r = photo.querySelector('.story-credits-frame').getBoundingClientRect(); return r.left + r.width / 2; })();
    info.firstCenter = Math.round(firstCenter);
    checks.firstLeft = photo.classList.contains('is-left') && firstCenter < 560;
    info.filter = getComputedStyle(photo.querySelector('.story-credits-shot')).filter;
    checks.sepia = /sepia/.test(info.filter);
    await wait(300);
    info.bgm = sound.bgmCategory;
    checks.bgmEnding = sound.bgmCategory === 'ending';

    // 둘째 액자 = 마을의 오로라 (한 장 = 올라옴 1.6초 + 머묾 3.5초 + 틈 0.5초)
    await until(() => [...overlay.querySelectorAll('.story-credits-photo img')].some((n) => decodeURIComponent(n.src).includes('오로라')), 9000);
    info.images = [...overlay.querySelectorAll('.story-credits-photo img')].map((n) => decodeURIComponent(n.src).split('/assets/')[1]);
    const second = [...overlay.querySelectorAll('.story-credits-photo')].find((n) => decodeURIComponent(n.querySelector('img')?.src ?? '').includes('오로라'));
    info.secondText = second?.querySelector('.tutorial-dialog-lines')?.textContent;
    checks.secondIsAurora = info.images.some((p) => p.includes('오로라')) && (info.secondText ?? '').startsWith('하나, 축하해');
    await wait(1800);
    const secondCenter = (() => { const r = second.querySelector('.story-credits-frame').getBoundingClientRect(); return r.left + r.width / 2; })();
    info.secondCenter = Math.round(secondCenter);
    info.tilt = [photo, second].map((p) => p.querySelector('.story-credits-frame').style.rotate);
    checks.secondRight = second.classList.contains('is-right') && secondCenter > 720;
    checks.tiltAlternates = parseFloat(info.tilt[0]) < 0 && parseFloat(info.tilt[1]) > 0;

    // 포켓몬: 왼쪽에서 오른쪽으로. 액자 19장(약 107초) 내내 걷도록 느려진다 (2026-10-28 장면 늘림)
    const { creditsTimeline } = await import('/src/ui/story/storyCredits.ts');
    const tl = creditsTimeline(19, 3500, expectedOrder.length);
    info.timeline = tl;
    checks.slowerToFit = tl.speed < 64 && tl.speed >= 22 && Math.abs(tl.walkMs - tl.pictureMs) < 50;
    const first = await until(() => spawned[0], 8000);
    const x = (node) => node.getBoundingClientRect().left;
    const x1 = x(first.node);
    await wait(2000);
    const x2 = x(first.node);
    info.walk = { x1: Math.round(x1), x2: Math.round(x2), pxPerSec: Math.round((x2 - x1) / 2) };
    checks.walksRight = x2 - x1 > 20 && Math.abs((x2 - x1) / 2 - tl.speed) < tl.speed * 0.25;
    // 걷는 모션도 느려진 만큼 천천히 (64/속도 배, 최대 2.5배)
    const sheetMs = parseFloat(first.node.querySelector('.story-front-sheet')?.style.animationDuration ?? '0');
    info.sheetMs = sheetMs;
    checks.slowAnim = sheetMs > 0;
    // 나오는 순간 왼쪽 밖(몸 너비만큼)에서 시작
    info.spawnX = spawned.map((s) => Math.round(s.x0));
    checks.startsLeft = first.x0 <= 0;
    checks.faceRight = /-/.test(first.row ?? '') && Math.abs(parseFloat(first.row) + 2 * parseFloat(first.h)) < 0.5;
    info.firstRow = { row: first.row, h: first.h };
    // 모두 나올 때까지 (1.5초 + 5 × 간격)
    await until(() => spawned.length >= expectedOrder.length, 1500 + expectedOrder.length * tl.intervalMs + 5000);
    const keys = spawned.map((s) => (s.url.match(/\/(\d{4})(?:[^/]*)\//) ?? [])[1] ?? s.url);
    info.spawnedKeys = keys;
    checks.allIncludingBox = spawned.length === expectedOrder.length;
    checks.caughtOrder = JSON.stringify(keys) === JSON.stringify(expectedOrder);
    const gaps = spawned.slice(1).map((s, i) => Math.round(s.t - spawned[i].t));
    info.gaps = gaps;
    checks.spaced = gaps.every((g) => Math.abs(g - tl.intervalMs) < 300);
    // 두 마리 사이 화면 거리
    const live = [...overlay.querySelectorAll('.story-credits-walker')].map((n) => n.getBoundingClientRect().left).sort((a, b) => a - b);
    info.livePositions = live.map(Math.round);
    checks.distance = live.length < 2 || live.slice(1).every((v, i) => v - live[i] > 120);
    info.elapsed = Math.round(performance.now() - t0);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
