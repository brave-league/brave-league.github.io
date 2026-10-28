// ending-flow.setup.js 를 [확인] 뒤 목장까지 이어 본다 (STOP_AT_POPUP=false, 캡처는 목장). 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-after.png 1280 720 검증기록/probe/ending-after.setup.js 300
// 엔딩 흐름 (2026-10-28): 엔딩 크레딧 글자 장면 → 배경음 줄여 끄기 → 검은 화면 그대로 '엔딩 뒤' 스토리(chain)
// → 마을 맵 위 챔피언 승급 팝업 (캡처). STOP_AT_POPUP=false 면(ending-after.setup.js) [확인] 뒤 목장까지.
// 빨리 보려고 이 probe 에서만 크레딧 스텝의 액자·걷는 포켓몬을 비운다 (불러온 스토리 목록을 고친다 — 파일은 그대로).
// 함께 확인: creditsTimeline · 글자 장면 입력칸 풀기 · [건너뛰기] · 생성기 검사(두 스토리 오류 없음).
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-flow.png 1280 720 검증기록/probe/ending-flow.setup.js 300
(async () => {
  const STOP_AT_POPUP = false;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { sound, SOUND_CATEGORIES } = await import('/src/app/sound.ts');
    const credits = await import('/src/ui/story/storyCredits.ts');
    const forms = await import('/src/ui/story/storyForms.ts');
    const storyData = await import('/src/app/story/storyData.ts');
    const { checkStory } = await import('/src/ui/story/storyCheck.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));

    // ---- 계산·입력칸 ----
    // 액자 시간 = 장수 × (올라옴 1.6 + 틈 0.5 + 머묾) - 틈 + 빠짐 1.0
    const imagesMs = (n, hold = 3500) => n * (1600 + 500 + hold) - 500 + 1000;
    const t7 = credits.creditsTimeline(7, 3500, 0);
    const tSlow = credits.creditsTimeline(19, 3500, 6);
    const tFew = credits.creditsTimeline(19, 3500, 1);
    const tMany = credits.creditsTimeline(7, 3500, 40);
    const tCap = credits.creditsTimeline(7, 3500, 400);
    info.timeline = { t7, tSlow, tFew, tMany, tCap };
    checks.timelinePlain = t7.holdMs === 3500 && t7.pictureMs === imagesMs(7);
    // 장면이 많으면 행렬이 액자 시간 내내 걷도록 느려진다 (간격 190px 그대로)
    checks.timelineSlower = tSlow.speed < 64 && tSlow.speed >= 22 && Math.abs(tSlow.walkMs - imagesMs(19)) < 50 && tSlow.pictureMs === imagesMs(19) && Math.abs(tSlow.intervalMs - (190 / tSlow.speed) * 1000) < 2;
    checks.timelineMinSpeed = tFew.speed === 22 && tFew.pictureMs === imagesMs(19);
    // 너무 많으면 가장 빠르게(64) 걷고 액자가 그만큼 오래 머문다 · 배경음 길이 상한
    checks.timelineStretch = tMany.speed === 64 && tMany.pictureMs === tMany.walkMs && tMany.holdMs > 3500;
    checks.timelineCapped = tCap.intervalMs < Math.round((190 / 64) * 1000) && tCap.pictureMs <= 229000;
    const parsed = forms.parseCreditSections('제작\n무너33\n\n\n테스터\nReska\n 본게 \n\nSpecial Thanks\n무근깨');
    checks.parseSections = JSON.stringify(parsed) === JSON.stringify([{ title: '제작', names: ['무너33'] }, { title: '테스터', names: ['Reska', '본게'] }, { title: 'Special Thanks', names: ['무근깨'] }]);

    // ---- 생성기 검사: 두 스토리에 오류 없음 ----
    const { stories } = await storyData.loadStories();
    const { characters } = await storyData.loadStoryCharacters();
    const context = {
      stories,
      characters,
      bgm: new Set(SOUND_CATEGORIES.filter((c) => c.kind === 'bgm').map((c) => c.id)),
      sfx: new Set(SOUND_CATEGORIES.filter((c) => c.kind !== 'bgm').map((c) => c.id)),
      maps: new Set(window.__pbl.maps.map((m) => m.key)),
      species: new Set(window.__pbl.roster.map((e) => e.key)),
      items: new Set(Object.keys(window.__pbl.data.items)),
    };
    const issues = ['ending-credits', 'ending-after'].flatMap((id) => checkStory(stories.find((s) => s.id === id), context));
    info.issues = issues.map((i) => `${i.level} ${i.storyId}#${i.step} ${i.message}`);
    checks.noCheckErrors = Boolean(stories.find((s) => s.id === 'ending-after')) && issues.every((i) => i.level !== 'error');
    // 새로 넣는 '엔딩 크레딧' 스텝 기본값도 오류 없음
    const fresh = forms.defaultStep('credits', characters);
    const freshIssues = checkStory({ id: 'probe', title: 'probe', enabled: false, priority: 0, repeat: 'once', trigger: { timing: 'manual' }, steps: [fresh] }, { ...context, stories: [...stories, { id: 'probe' }] });
    info.freshIssues = freshIssues.map((i) => `${i.level} ${i.message}`);
    checks.defaultStepClean = fresh.scenes.length === 19 && fresh.endText === 'THE END' && freshIssues.every((i) => i.level !== 'error');

    // ---- [건너뛰기] ----
    const skipRun = credits.playCredits({ scenes: [{ bg: null, portrait: null, name: '', lines: ['건너뛰기 시험'] }], frame: 'wood', holdMs: 3500, walkers: [], sections: [{ title: 'x', names: ['y'] }], textMs: 1500 });
    await wait(600);
    const t0 = performance.now();
    document.querySelector('.story-credits-skip')?.click();
    const skipResult = await Promise.race([skipRun, wait(1000).then(() => null)]);
    info.skip = { result: skipResult, ms: Math.round(performance.now() - t0) };
    checks.skipEnds = skipResult?.skipped === true && !document.querySelector('.story-credits');

    // ---- 실제 흐름: 챔피언 세이브 ----
    let c = createStarterCareer('하나', byKey.get('0006'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
    c.player = { ...c.player, season: 2, day: 14, period: '황혼', rank: '챔피언' };
    c.story = { active: null, done: Object.fromEntries(stories.filter((s) => !s.id.startsWith('ending-')).map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '2:2', lastSeenKey: '2:2', champion: '하나' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1500);
    for (let i = 0; i < 4; i++) { document.querySelector('.sky-dialog [data-answer="ok"], .news-popup [data-action="close"], [data-action="news-close"]')?.click(); await wait(200); }

    // 크레딧을 글자 장면만 남긴다 (불러온 목록만 고침)
    const endingStory = stories.find((s) => s.id === 'ending-credits');
    const step = endingStory.steps.find((s) => s.kind === 'credits');
    // 저장된 스토리: 액자 19장 (시험 → 마을 → 목장 봄·여름·가을·겨울·봄 → 엔딩샷), 목장 장면은 계절 목장 지도
    info.storyScenes = step.scenes.map((sc) => `${sc.bgValue}/${sc.speaker || '-'}`);
    checks.storyScenes = step.scenes.length === 19 && step.scenes.filter((sc) => sc.bgValue.startsWith('ui/home/')).length === 12 && step.scenes.slice(-3).every((sc) => sc.bgValue.startsWith('ui/ending/') && !sc.text);
    step.scenes = [];
    step.walkers = 'none';

    const pages = [];
    let popups = 0;
    const seen = new Set();
    const bodyObserver = new MutationObserver(() => {
      const page = document.querySelector('.story-credits-page');
      if (page && !seen.has(page)) {
        seen.add(page);
        pages.push({ t: Math.round(performance.now()), text: [...page.children].map((n) => n.textContent).join('|') });
      }
      // 맨 끝 큰 글자 THE END
      const end = document.querySelector('.story-credits-end');
      if (end && !seen.has(end)) {
        seen.add(end);
        pages.push({ t: Math.round(performance.now()), text: `END:${end.textContent}`, size: parseFloat(getComputedStyle(end).fontSize) });
      }
      for (const node of document.querySelectorAll('.promotion-popup-overlay')) {
        if (!seen.has(node)) { seen.add(node); popups++; }
      }
    });
    bodyObserver.observe(document.body, { childList: true, subtree: true });
    let homeFlash = false;
    const flashWatch = window.setInterval(() => {
      // 크레딧이 끝나고 마을이 깔릴 때까지 목장이 맨눈에 비치면 안 된다 (검은 막·크레딧·배경 중 하나는 덮고 있어야)
      const covered = document.querySelector('.story-credits') || [...document.querySelectorAll('.story-veil, body > div')].some((n) => (n.classList.contains('story-veil') && n.classList.contains('is-on')) || n.style?.cssText?.includes('z-index: 1650')) || document.querySelector('.story-backdrop');
      if (!covered && !popups) homeFlash = true;
    }, 30);

    void window.__pbl.playEnding();
    const overlay = await until(() => document.querySelector('.story-credits'), 10000);
    checks.creditsOpened = Boolean(overlay);
    await until(() => !document.querySelector('.story-credits'), 30000);
    info.pages = pages;
    checks.textScenes = JSON.stringify(pages.map((p) => p.text)) === JSON.stringify(['제작|무너33', '테스터|Reska|본게|이민경|망치', 'Special Thanks|무근깨|행복개|왕재덕', 'END:THE END']);
    const gaps = pages.slice(1).map((p, i) => p.t - pages[i].t);
    info.pageGaps = gaps;
    checks.textTiming = gaps.length === 3 && gaps.slice(0, 2).every((g) => g > 2000 && g < 2600) && gaps[2] > 2600 && gaps[2] < 3400;
    // THE END: 크게 (120px), 저장된 스토리에도 들어 있다
    checks.theEndBig = (pages[3]?.size ?? 0) >= 100;
    checks.theEndInStory = step.endText === 'THE END' && step.endMs === 3500 && step.scenes !== undefined;
    info.endShown = pages[3] && { last: Math.round(performance.now() - pages[3].t) };
    // 배경음 줄이기 (2.5초): 끝난 직후 아직 엔딩 곡이 줄어드는 중
    info.bgmAfterCredits = { category: sound.bgmCategory, volume: sound.bgm?.volume };
    const popup = await until(() => document.querySelector('.promotion-popup-overlay'), 15000);
    window.clearInterval(flashWatch);
    checks.promotionPopup = Boolean(popup);
    info.popupText = popup?.textContent?.replace(/\s+/g, ' ').slice(0, 120);
    checks.champion = /챔피언/.test(info.popupText ?? '');
    const backdrop = document.querySelector('.story-backdrop');
    info.backdrop = decodeURIComponent(backdrop?.style.backgroundImage ?? '');
    checks.villageBehindPopup = info.backdrop.includes('마을');
    checks.notVeiled = !document.querySelector('.story-veil.is-on');
    checks.noHomeFlash = !homeFlash;
    await wait(400);
    info.bgmAtPopup = sound.bgmCategory;
    checks.villageBgm = sound.bgmCategory === 'story-village';
    info.storyActive = window.__pbl.career?.story?.active;
    checks.afterStoryRunning = window.__pbl.story.running && info.storyActive?.id === 'ending-after';

    if (!STOP_AT_POPUP) {
      popup.querySelector('.promotion-popup-done')?.click();
      await until(() => !window.__pbl.story.running, 20000);
      await wait(2500);
      const saved = await store.load(0);
      info.done = Object.keys(saved.story?.done ?? {}).filter((id) => id.startsWith('ending-'));
      checks.bothDone = info.done.includes('ending-credits') && info.done.includes('ending-after') && !saved.story.active;
      checks.onePopupOnly = popups === 1 && !document.querySelector('.promotion-popup-overlay');
      checks.backHome = Boolean(document.querySelector('#dev-home-screen.is-player:not([hidden])')) && !document.querySelector('.story-backdrop, .story-veil');
      info.bgmHome = sound.bgmCategory;
      checks.homeBgm = sound.bgmCategory === 'home';
      checks.stillChampion = saved.player.rank === '챔피언';
    }
    info.popups = popups;
    bodyObserver.disconnect();
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
