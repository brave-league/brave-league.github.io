// 2026-11-05 스토리가 끝나 목장으로 돌아왔는데 목장 배경음 대신 스토리 마지막 곡이 계속 나오던 버그.
// 시험용 짧은 스토리(대사에 배경음 story-village → 대사 → 끝)를 stories.json 에 끼워 이어하기로 재생하고,
// 끝난 뒤 마지막으로 튼 배경음이 bgm/home/ 인지 본다. (Audio 생성자를 감싸 배경음(loop) 파일 경로를 적는다)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-end-home-bgm.png 1280 720 검증기록/probe/story-end-home-bgm.setup.js 600
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 30000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { bgm: [] };
  try {
    // 배경음 기록: playBgm 은 new Audio(file) 뒤 loop = true 를 준다
    const RealAudio = window.Audio;
    window.Audio = function (src) {
      const audio = new RealAudio(src);
      let loop = false;
      Object.defineProperty(audio, 'loop', {
        get: () => loop,
        set: (v) => { loop = v; if (v) info.bgm.push(decodeURIComponent(String(src)).replace(/^.*\/audio\//, '')); },
      });
      return audio;
    };
    window.Audio.prototype = RealAudio.prototype;
    // 시험 스토리를 끼운다
    const realFetch = window.fetch.bind(window);
    const probeStory = {
      id: 'probe-bgm',
      steps: [
        { id: 'pb-1', kind: 'say', speaker: '시험관', text: '배경음 시험 1', bgm: 'story-village' },
        { id: 'pb-2', kind: 'say', speaker: '시험관', text: '배경음 시험 2' },
        { id: 'pb-3', kind: 'end' },
      ],
    };
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.url;
      const response = await realFetch(input, init);
      if (!/\/assets\/data\/stories\.json/.test(url)) return response;
      const file = await response.clone().json();
      file.stories.push(probeStory);
      return new Response(JSON.stringify(file), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const stories = (await (await realFetch('/assets/data/stories.json')).json()).stories;
    const done = Object.fromEntries(stories.map((story) => [story.id, { at: 0, count: 1 }]));
    const { createStarterCareer, withUpdatedAt } = await import('/src/app/career.ts');
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const c = createStarterCareer('하나', window.__pbl.roster.find((e) => e.key === '0004'), new Date(), 'female');
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(withUpdatedAt({
      ...c,
      player: { ...c.player, day: 2 },
      flags: { ...c.flags, tutorialStarted: true, tutorialDone: true },
      story: { active: { id: 'probe-bgm', checkpoint: '', vars: {}, doneSteps: [] }, done },
    }));
    document.querySelector('[data-action="guest"]').click();
    const line = () => (document.querySelector('.story-dialog-overlay .tutorial-dialog-lines')?.textContent ?? '').trim();
    await until(() => /배경음 시험/.test(line()), 30000);
    await wait(800);
    info.duringStory = info.bgm[info.bgm.length - 1];
    checks.storyBgmPlayed = /bgm\/story-village\//.test(info.duringStory ?? '');
    for (let i = 0; i < 8 && window.__pbl.story.running; i++) {
      document.elementFromPoint(640, 600)?.click();
      await wait(900);
    }
    await until(() => !window.__pbl.story.running && document.querySelector('#dev-home-screen:not([hidden])'), 15000);
    await wait(1500);
    info.afterStory = info.bgm[info.bgm.length - 1];
    checks.storyEnded = !window.__pbl.story.running;
    checks.homeBgmAfterStory = /bgm\/home\//.test(info.afterStory ?? '');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k) };
})();
