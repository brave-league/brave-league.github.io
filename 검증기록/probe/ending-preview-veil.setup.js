// 스토리 생성기에서 엔딩 크레딧을 미리보기로 본 뒤 다른 스토리 미리보기가 전부 검게 나오던 문제 (2026-10-28, 사용자 제보)
// 원인: ending-credits 는 검은 화면으로 chain ending-after 를 하는데, 미리보기는 chain 을 몰라 넘겨준 검은 막(.story-veil)을 아무도 걷지 않았다.
// ① ending-credits 미리보기(빨리 보려고 액자·글자·THE END 를 비운 사본) → chain 으로 ending-after 까지 이어서 → 마을 + 챔피언 팝업 [확인] → 끝
//    끝난 뒤 .story-veil · .story-credits 가 남지 않는다
// ② 이어서 다른 스토리(대사 한 줄) 미리보기 → 대사창이 맨 위에 보인다 (검은 막이 덮지 않음) · 캡처
// ③ 크레딧 도중 [■ 멈추기] → 크레딧 화면이 바로 걷히고 막도 없다
// ④ 목록을 안 넘긴 미리보기(stories 없음)도 chain 에서 막을 걷고 ⚠ 로 알린다
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-preview-veil.png 1280 720 검증기록/probe/ending-preview-veil.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  const leftovers = () => ({ veils: document.querySelectorAll('.story-veil').length, credits: document.querySelectorAll('.story-credits').length });
  try {
    await until(() => window.__pbl?.roster);
    const { StoryPreview } = await import('/src/ui/story/storyPreview.ts');
    const file = await (await fetch('/assets/data/stories.json', { cache: 'no-store' })).json();
    const characters = file.characters ?? [];
    const roster = window.__pbl.roster;
    const quick = JSON.parse(JSON.stringify(file.stories.find((s) => s.id === 'ending-credits')));
    for (const step of quick.steps) if (step.kind === 'credits') Object.assign(step, { scenes: [], sections: [], endText: '', walkers: 'none', fadeOutMs: 300 });
    const run = (story, extra = {}) => {
      let log = null;
      const preview = new StoryPreview({ story, characters, roster, startIndex: 0, playerName: '하나', starterKey: '0004', rank: '브레이브', onEnd: (l) => { log = l; }, ...extra });
      void preview.start();
      return { preview, log: () => log };
    };

    // ① 크레딧 → chain → ending-after
    // ending-after 는 사용자가 엔딩 뒤 이야기(대사·선택지·배틀)를 채우는 곳이라, 막 확인에 필요한 앞(마을·밝아짐·승급 팝업)과
    // 맨 끝 스텝만 남긴 사본으로 잇는다 (대사마다 클릭을 기다리느라 끝나지 않는 것을 막는다)
    const after = JSON.parse(JSON.stringify(file.stories.find((s) => s.id === 'ending-after')));
    const promoAt = after.steps.findIndex((s) => s.kind === 'promotion');
    after.steps = [...after.steps.slice(0, promoAt + 1), ...after.steps.slice(promoAt + 1).filter((s) => s.kind === 'fade' || s.kind === 'scene' || s.kind === 'bgm').filter((s) => !(s.kind === 'scene' && s.scene === 'image'))];
    info.afterKinds = after.steps.map((s) => s.kind);
    const a = run(quick, { stories: () => file.stories.map((s) => (s.id === 'ending-after' ? after : s)) });
    const popup = await until(() => document.querySelector('.promotion-popup-overlay'), 20000);
    checks.chainedToAfter = Boolean(popup) && /ending-after|엔딩/.test(document.querySelector('.story-preview-title')?.textContent ?? '');
    info.titleAtPopup = document.querySelector('.story-preview-title')?.textContent;
    info.atPopup = leftovers();
    // 팝업이 보이는 순간 막은 걷혀 있어야 한다 (마을 위 팝업)
    checks.popupNotUnderVeil = info.atPopup.veils === 0 || [...document.querySelectorAll('.story-veil')].every((v) => getComputedStyle(v).opacity === '0');
    popup?.querySelector('.promotion-popup-done')?.click();
    await until(() => a.log(), 20000);
    info.logA = a.log();
    info.afterA = leftovers();
    checks.noVeilAfterEnding = info.afterA.veils === 0 && info.afterA.credits === 0;

    // ② 다른 스토리 미리보기 — 대사창이 맨 위
    const say = { id: 'probe-say', title: '다른 스토리', enabled: true, steps: [{ id: 'q1', kind: 'say', speaker: '', name: '시험관', text: '검은 화면이 아니라 이 대사가 보여야 합니다.' }] };
    const b = run(say, { stories: () => file.stories });
    const dialog = await until(() => document.querySelector('.story-dialog-overlay .tutorial-dialog-window'), 5000);
    await wait(800);
    const r = dialog?.getBoundingClientRect();
    const top = r && document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2));
    info.topAtDialog = top ? `${top.tagName}.${top.className}` : null;
    checks.dialogVisible = Boolean(top && top.closest('.story-dialog-overlay')) && leftovers().veils === 0;
    // 캡처는 이 화면에서 (다음 단계 전에 잠깐 둔다)
    await wait(300);
    b.preview.stop();
    await wait(200);

    // ③ 크레딧 도중 멈추기 (원래 길이 그대로)
    const full = JSON.parse(JSON.stringify(file.stories.find((s) => s.id === 'ending-credits')));
    const c = run(full, { stories: () => file.stories });
    const credits = await until(() => document.querySelector('.story-credits'), 10000);
    await wait(2500);
    checks.creditsShown = Boolean(credits);
    c.preview.stop();
    await wait(100);
    info.afterStop = leftovers();
    checks.stopClearsCredits = info.afterStop.credits === 0 && info.afterStop.veils === 0;

    // ④ stories 없이 chain → 막을 걷고 ⚠
    const d = run(quick);
    await until(() => d.log(), 20000);
    info.logD = d.log();
    info.afterD = leftovers();
    checks.noListStillClears = info.afterD.veils === 0 && info.afterD.credits === 0 && (info.logD ?? []).some((l) => l.startsWith('⚠ 이어 갈 스토리'));

    // 캡처용: 다시 대사 미리보기를 띄워 둔다
    run(say, { stories: () => file.stories });
    await until(() => document.querySelector('.story-dialog-overlay .tutorial-dialog-window'), 5000);
    await wait(900);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
