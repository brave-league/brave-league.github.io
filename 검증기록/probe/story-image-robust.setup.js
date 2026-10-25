// 스토리 트레이너 그림 재발 방지 (2026-10-26): 캐릭터 목록 받기 실패 → 재시도, 목록에 없어도 폴더 규칙 그림,
// 선택지 카드 그림 미리 받기 · 깨진 그림 숨김.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-image-robust.png 1280 720 검증기록/probe/story-image-robust.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const checks = {};
  const info = {};
  try {
    for (let i = 0; i < 400 && !window.__pbl; i++) await wait(50);
    const data = await import('/src/app/story/storyData.ts');
    const { StoryStage, storyImage } = await import('/src/ui/story/storyStage.ts');
    // ① 캐릭터 목록이 두 번 실패해도 받아진다
    const realFetch = window.fetch;
    let fails = 0;
    window.fetch = (input, init) => {
      if (String(input).includes('story_characters.json') && fails < 2) {
        fails += 1;
        return Promise.reject(new TypeError('simulated network error'));
      }
      return realFetch(input, init);
    };
    data.forgetStoryCache();
    const list = await data.loadStoryCharacters();
    window.fetch = realFetch;
    info.fails = fails;
    checks.retryLoadsCharacters = fails === 2 && list.characters.length >= 4;
    // ② 끝내 실패해도 빈 목록을 기억하지 않는다
    window.fetch = (input, init) => (String(input).includes('story_characters.json') ? Promise.reject(new TypeError('down')) : realFetch(input, init));
    data.forgetStoryCache();
    const empty = await data.loadStoryCharacters();
    window.fetch = realFetch;
    const again = await data.loadStoryCharacters();
    checks.failureNotCached = empty.characters.length === 0 && again.characters.length >= 4;
    // ③ 목록에 없어도 폴더 규칙 주소
    checks.fallbackUrl = /characters\/%EC%B9%B4%EC%9D%BC\/%EA%B8%B0%EB%B3%B8\.webp$/.test(data.characterImageUrl([], '카일') ?? '');
    // ④ 선택지: 겹은 바로 붙고(숨김) 그림을 받은 뒤 보인다
    const stage = new StoryStage();
    const options = ['오로라', '카일', '유리'].map((id) => ({ value: id, label: id, image: data.characterImageUrl(again.characters, id) }));
    const picked = stage.choice({ title: '누구와 배틀할까?', style: 'cards', options });
    const overlay = document.querySelector('.story-choice-overlay');
    checks.overlayAttachedAtOnce = Boolean(overlay);
    for (let i = 0; i < 60 && overlay?.style.visibility === 'hidden'; i++) await wait(50);
    const imgs = [...document.querySelectorAll('.story-choice-character')];
    info.imgs = imgs.map((img) => ({ nat: img.naturalWidth, h: Math.round(img.getBoundingClientRect().height) }));
    checks.revealedWithImages = overlay?.style.visibility === '' && imgs.length === 3 && imgs.every((img) => img.complete && img.naturalWidth > 0);
    document.querySelector('.story-choice-card')?.click();
    checks.choiceResolves = (await picked) === '오로라';
    // ⑤ 없는 그림은 재시도 후 숨긴다 (깨진 그림 아이콘 없음)
    const bad = storyImage('/assets/ui/story/characters/none/none.webp', 'probe-bad');
    document.body.append(bad);
    for (let i = 0; i < 60 && bad.style.visibility !== 'hidden'; i++) await wait(50);
    checks.brokenHidden = bad.style.visibility === 'hidden';
    bad.remove();
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => key) };
})();
