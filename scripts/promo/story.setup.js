// 홍보 영상: 스토리 대화 (튜토리얼 마을 — 오로라·유리·카일). 미리보기로 틀고 일정 간격마다 다음 대사로 넘긴다.
// window.__promoStop = 'cards' 면 친구 선택 카드에서 멈춘다 (정지 사진용).
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let t = 0; t < 200 && !window.__pbl?.roster; t++) await wait(50);
  const style = document.createElement('style');
  style.textContent = '.story-preview-bar{display:none!important}';
  document.head.append(style);
  await import('/src/ui/story/storyEditor.css');
  const { StoryPreview } = await import('/src/ui/story/storyPreview.ts');
  const file = await (await fetch('/assets/data/stories.json', { cache: 'no-store' })).json();
  const characters = (await (await import('/src/app/story/storyData.ts')).loadStoryCharacters(true)).characters;
  const story = file.stories.find((s) => s.id === 'tutorial-village');
  const cards = window.__promoStop === 'cards';
  const preview = new StoryPreview({ story, characters, roster: window.__pbl.roster, startIndex: cards ? 10 : 5, playerName: '하나', starterKey: '0004', rank: '슈퍼', onEnd: () => undefined });
  void preview.start();
  const dialog = () => [...document.querySelectorAll('.story-dialog-overlay')].find((n) => !n.hidden && getComputedStyle(n).display !== 'none');
  for (let t = 0; t < 200 && !dialog(); t++) await wait(50);
  if (cards) {
    // 마지막 대사를 넘겨 카드가 뜨게 한다
    await wait(1200);
    dialog()?.click();
    await wait(100);
    dialog()?.click();
    for (let t = 0; t < 200 && !document.querySelector('.story-choice-card'); t++) await wait(50);
    await wait(1500);
    return { ok: Boolean(document.querySelector('.story-choice-card')) };
  }
  // 찍는 동안 1.7초마다 다음 대사 (글자가 다 찍힌 뒤)
  let lines = 0;
  const timer = setInterval(() => {
    const node = dialog();
    if (!node || lines >= 4) return;
    node.click();
    setTimeout(() => node.click(), 60);
    lines += 1;
  }, 1700);
  window.__promoTimer = timer;
  await wait(200);
  return { ok: Boolean(dialog()) };
})();
