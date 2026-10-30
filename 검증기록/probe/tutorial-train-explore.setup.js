// 훈련·탐험 튜토리얼 (2026-10-26, 자료/계획/훈련탐험튜토.txt · stories.json 'tutorial-training' · 'tutorial-explore')
// window.__ttCase: 'training' (봄 1일 뉴스 → 훈련 튜토리얼 전체) · 'explore' (봄 2일 → 탐험 보내기)
//                  · 'explored' (이미 보내 봤음 → 설명만) · 'noMon' (보낼 포켓몬 없음 → 카일 대사로 넘어감)
// 실행: 파일 맨 앞에 window.__ttCase = '...'; 를 붙인 사본으로
//   PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/tutorial-train-explore.png 1280 720 <사본> 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => {
    for (let t = 0; t < ms / 50; t++) {
      const v = await fn();
      if (v) return v;
      await wait(50);
    }
    return null;
  };
  const CASE = window.__ttCase ?? 'training';
  const checks = {};
  const info = { case: CASE, lines: [] };
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  const dialog = () => document.querySelector('.story-dialog-overlay:not([hidden])');
  const hintText = () => document.querySelector('.story-guide-hint:not([hidden]) .story-guide-text')?.textContent ?? '';
  /** 대사를 넘기며 pred 가 될 때까지 (대사 기록) */
  const advanceUntil = async (pred, max = 120) => {
    for (let i = 0; i < max; i++) {
      const hit = await pred();
      if (hit) return hit;
      // 스토리 보상 팝업 '아이템 ○○을 획득했다!' 는 [확인]으로 닫는다 (2026-10-30)
      // 선택지(유리 기술머신 퀴즈 등)는 첫 칸을 고른다
      const option = document.querySelector('.story-choice-overlay .story-choice-row, .story-choice-overlay .story-choice-card');
      if (option) {
        info.lines.push(`선택: ${option.textContent}`);
        option.click();
        await wait(220);
        continue;
      }
      const reward = document.querySelector('.story-item-overlay button');
      if (reward) {
        reward.click();
        await wait(220);
        continue;
      }
      const overlay = dialog();
      if (overlay) {
        overlay.click();
        await wait(60);
        const text = overlay.querySelector('.tutorial-dialog-lines')?.textContent ?? '';
        const who = overlay.querySelector('.story-dialog-tag')?.textContent ?? '';
        const line = `${who}: ${text}`;
        if (info.lines[info.lines.length - 1] !== line) info.lines.push(line);
        overlay.click();
      }
      await wait(220);
    }
    return pred();
  };
  const career = () => window.__pbl.career;
  const storyDone = (id) => Boolean(career()?.story?.done?.[id]);
  try {
    await until(() => window.__pbl);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'), new Date(), 'female');
    const second = createStarterOwned(byKey.get('0007'));
    c.owned.push(second);
    c.party.push(second.id);
    const doneMap = { 'tutorial-exam': { at: 0, count: 1 }, 'tutorial-village': { at: 1, count: 1 } };
    c.flags = { ...c.flags, tutorialStarted: true, tutorialDone: true };
    if (CASE === 'training') {
      // 2026-10-26 생성기: 유리 훈련 튜토리얼은 봄 3일 목장 (뉴스 없음)
      c.player = { ...c.player, season: 1, day: 3, period: '낮' };
      c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    } else {
      // 2026-10-30: 카일 탐험 튜토리얼은 훈련 튜토리얼(3일)을 기다리지 않는다 (마을 튜토리얼 뒤 · 봄 2일)
      // 2일 · 이번 주 뉴스는 이미 봤다
      c.player = { ...c.player, season: 1, day: 2, period: '낮' };
      c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
      if (CASE === 'explored') c.flags.exploredOnce = true;
      if (CASE === 'noMon') c.owned.forEach((mon) => { mon.hospitalTurns = 3; });
    }
    c.story = { active: null, done: doneMap };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);

    if (CASE === 'training') {
      // 봄 3일 목장에 들어오면 유리가 나온다
      const first = await until(() => dialog(), 15000);
      checks.yuriStarts = Boolean(first) && /유리/.test(first?.querySelector('.story-dialog-tag')?.textContent ?? '');
      // 훈련 탭 → 트레이닝
      await advanceUntil(() => /훈련 탭을 클릭/.test(hintText()));
      document.querySelector('.home-menu-item[data-menu="training"] > .home-menu-button')?.click();
      await until(() => /트레이닝을 누르세요/.test(hintText()), 5000);
      await wait(200);
      document.querySelector('.home-menu-row[data-item="트레이닝"]')?.click();
      const screen = await advanceUntil(() => document.querySelector('.sky-scene.is-training') && /훈련 시작/.test(hintText()));
      checks.trainingOpened = Boolean(screen);
      // 그만두기는 막혀 있다
      document.querySelector('.sky-scene.is-training [data-action="quit"]')?.click();
      await wait(300);
      checks.quitBlocked = Boolean(document.querySelector('.sky-scene.is-training'));
      // 2026-10-30: 처음엔 아무도 안 골라져 있다 — 카드를 고른 뒤 [다음]
      document.querySelector('.sky-scene.is-training .sky-mon-card[data-id]')?.click();
      await wait(150);
      document.querySelector('.sky-scene.is-training [data-action="choose"]')?.click();
      const start = await until(() => { const b = document.querySelector('.sky-scene.is-training [data-action="start"]'); return b && !b.disabled ? b : null; }, 10000);
      start?.click();
      const result = await until(() => document.querySelector('.sky-scene.is-training[data-phase="result"]'), 30000);
      checks.trainingResult = Boolean(result);
      // 결과에서 시스템 안내(노력치)
      // 글자가 다 찍힐 때까지 기다린다
      checks.evExplained = Boolean(await until(() => /노력치/.test(dialog()?.textContent ?? ''), 6000));
      await advanceUntil(() => !dialog() && /노력치를 원하는/.test(hintText()));
      document.querySelector('.sky-scene.is-training [data-action="next"]')?.click();
      await until(() => document.querySelector('.sky-scene.is-training[data-phase="allocate"]'), 5000);
      for (let i = 0; i < 40; i++) {
        const finish = document.querySelector('.sky-scene.is-training [data-action="finish"]');
        if (finish && !finish.disabled) break;
        const step = [...document.querySelectorAll('.sky-scene.is-training .training-step')].find((b) => !b.disabled);
        if (!step) break;
        step.click();
        await wait(60);
      }
      const evBefore = JSON.stringify(career().owned[0].evs);
      document.querySelector('.sky-scene.is-training [data-action="finish"]')?.click();
      const doneBtn = await until(() => document.querySelector('.sky-scene.is-training[data-phase="done"] [data-action="close"]'), 8000);
      doneBtn?.click();
      await advanceUntil(() => storyDone('tutorial-training') || null, 60);
      await wait(400);
      checks.evsGained = JSON.stringify(career().owned[0].evs) !== evBefore || JSON.stringify(career().owned[1].evs) !== JSON.stringify(c.owned[1].evs);
      checks.yuriOutro = info.lines.some((line) => /토요일에 주니어 리그 친선전/.test(line)) && info.lines.some((line) => /잘 해봐/.test(line));
      checks.trainingStoryDone = storyDone('tutorial-training');
      checks.turnUsed = career().player.period !== '낮';
      return done();
    }

    // ── 탐험 튜토리얼 (2일) ──
    const first = await until(() => dialog(), 20000);
    checks.kyleStarts = /카일/.test(first?.querySelector('.story-dialog-tag')?.textContent ?? '');
    if (CASE === 'explore') {
      await advanceUntil(() => /외출 탭을 눌러 탐험/.test(hintText()));
      document.querySelector('.home-menu-item[data-menu="outing"] > .home-menu-button')?.click();
      await until(() => /탐험을 누르세요/.test(hintText()), 5000);
      await wait(200);
      document.querySelector('.home-menu-row[data-item="탐험"]')?.click();
      await until(() => /간단한 탐험/.test(hintText()), 8000);
      // 다른 탐험 카드는 막혀 있다
      document.querySelector('.explore-card[data-explore="hard"]')?.click();
      await wait(300);
      checks.otherCardBlocked = !document.querySelector('.explore-team');
      document.querySelector('.explore-card[data-explore="simple"]')?.click();
      await until(() => /체크하고 \[보내기\]/.test(hintText()), 5000);
      info.hintText = hintText();
      await wait(200);
      // 2026-10-30: 체크한 뒤 [보내기] (탐험 선택 방식 바뀜)
      document.querySelector('.explore-member:not(.is-disabled)')?.click();
      await wait(200);
      info.hintAfterCheck = hintText();
      info.sendEnabled = document.querySelector('[data-action="explore-send"]')?.disabled === false;
      document.querySelector('[data-action="explore-send"]')?.click();
      await advanceUntil(() => storyDone('tutorial-explore') || null, 60);
      checks.sent = (career().explorations?.[0] ?? career().exploration)?.kind === 'simple';
      checks.exploredFlag = career().flags.exploredOnce === true;
      checks.toldNoMon = !info.lines.some((line) => /갈 수 있는 포켓몬이 없나봐/.test(line));
    } else {
      await advanceUntil(() => storyDone('tutorial-explore') || null, 60);
      checks.noGuide = !info.lines.some((line) => /오로라가 안 가르쳐/.test(line)) === (CASE === 'explored');
      checks.noMonLine = info.lines.some((line) => /갈 수 있는 포켓몬이 없나봐/.test(line)) === (CASE === 'noMon');
      checks.notSent = !career().exploration;
    }
    checks.kyleOutro = info.lines.some((line) => /경험사탕/.test(line)) && info.lines.some((line) => /응원해 줘/.test(line));
    checks.exploreStoryDone = storyDone('tutorial-explore');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
