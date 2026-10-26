// 스토리 생성기 상대 포켓몬 복사·붙여넣기 (2026-10-26): 다른 스토리의 배틀에 새 칸으로·기존 칸에 붙여넣기. 저장하지 않는다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-mon-copy.png 1280 720 검증기록/probe/story-mon-copy.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    try { localStorage.removeItem('pbl.story.monClipboard'); } catch {}
    document.querySelector('[data-dev-toggle]')?.click();
    await wait(200);
    document.querySelector('[data-dev="story"]')?.click();
    const openBattle = async (storyId) => {
      const story = await until(() => [...document.querySelectorAll('.se-story')].find((node) => node.textContent.includes(storyId)), 15000);
      story?.click();
      await wait(400);
      const step = [...document.querySelectorAll('.se-step')].find((node) => /배틀/.test(node.querySelector('.se-step-kind')?.textContent ?? ''));
      step?.click();
      await wait(500);
      return Boolean(step);
    };
    const mons = () => [...document.querySelectorAll('.se-mon')];
    const speciesOf = (box) => box.querySelector('.se-mon-head input')?.value ?? '';
    const levelOf = (box) => box.querySelector('input[type="number"]')?.value ?? '';
    const dirty = () => /저장하지 않은 편집/.test(document.body.textContent);

    checks.examOpened = await openBattle('tutorial-exam');
    checks.pasteDisabledFirst = mons()[0]?.querySelector('[data-mon-paste]')?.disabled === true && document.querySelector('[data-mon-paste-new]')?.disabled === true;
    // 첫 칸을 레벨 13 으로 바꾸고 복사
    const first = mons()[0];
    const level = first.querySelector('input[type="number"]');
    level.value = '13';
    level.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(200);
    info.copied = { species: speciesOf(mons()[0]), level: levelOf(mons()[0]) };
    const dirtyBefore = dirty();
    mons()[0].querySelector('[data-mon-copy]')?.click();
    await wait(300);
    checks.copyEnablesPaste = mons().every((box) => box.querySelector('[data-mon-paste]')?.disabled === false) && document.querySelector('[data-mon-paste-new]')?.disabled === false;
    checks.pasteNewLabel = /Lv\.13/.test(document.querySelector('[data-mon-paste-new]')?.textContent ?? '');
    info.dirty = { before: dirtyBefore, after: dirty() };

    // 다른 스토리(마을)의 배틀에 새 칸으로
    checks.villageOpened = await openBattle('tutorial-village');
    const countBefore = mons().length;
    document.querySelector('[data-mon-paste-new]')?.click();
    await wait(400);
    const added = mons()[mons().length - 1];
    info.added = { species: speciesOf(added), level: levelOf(added), count: [countBefore, mons().length] };
    checks.pastedAsNew = mons().length === countBefore + 1 && speciesOf(added) === info.copied.species && levelOf(added) === '13';
    // 기존 첫 칸에 붙여넣기 (덮어쓰기)
    mons()[0].querySelector('[data-mon-paste]')?.click();
    await wait(400);
    checks.pastedOver = speciesOf(mons()[0]) === info.copied.species && levelOf(mons()[0]) === '13';
    // 붙여넣은 두 칸은 서로 다른 사본 (하나를 바꿔도 다른 것은 그대로)
    const lastLevel = mons()[mons().length - 1].querySelector('input[type="number"]');
    lastLevel.value = '20';
    lastLevel.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(200);
    checks.independentCopies = levelOf(mons()[0]) === '13';
    checks.persistsInStorage = /"level":13/.test(localStorage.getItem('pbl.story.monClipboard') ?? '');
    mons()[0].scrollIntoView({ block: 'start' });
    await wait(200);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
