// 스토리 생성기 미리보기에서 엔딩 크레딧 배경음이 실제로 재생되는지 (2026-10-28)
// ① 창을 연 뒤에 곡을 넣은 경우(받아 둔 목록에 bgm:ending 이 없는 상태)를 흉내 내고 ending-credits 를 미리보기로 튼다 → 목록을 다시 받아 재생
// ② 크레딧 폼 맨 위가 '엔딩 배경음' 칸이고, 아래쪽 예전 '배경음' 칸은 없어졌는지
// ③ 곡이 없는 배경음이면 미리보기 막대에 ⚠ 경고가 뜨는지
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-preview-bgm.png 1280 720 검증기록/probe/ending-preview-bgm.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { sound } = await import('/src/app/sound.ts');
    const { StoryPreview } = await import('/src/ui/story/storyPreview.ts');
    const forms = await import('/src/ui/story/storyForms.ts');
    const file = await (await fetch('/assets/data/stories.json', { cache: 'no-store' })).json();
    const story = file.stories.find((s) => s.id === 'ending-credits');
    const characters = file.characters ?? [];
    // ① 받아 둔 목록에서 엔딩 곡을 지워 '창을 연 뒤에 곡을 넣음'을 흉내
    const cached = await sound.loadManifest();
    delete cached.categories['bgm:ending'];
    const preview = new StoryPreview({ story, characters, roster: window.__pbl.roster, startIndex: 0, playerName: '하나', starterKey: '0004', rank: '브레이브', onEnd: () => undefined });
    void preview.start();
    await wait(5000);
    const audio = sound['bgm'];
    info.bgm = audio && { src: decodeURIComponent(audio.src), paused: audio.paused, time: audio.currentTime, volume: audio.volume, error: audio.error?.code ?? null };
    checks.staleManifestStillPlays = Boolean(audio) && !audio.paused && audio.currentTime > 0.5 && /ending\/THE END\.mp3$/.test(decodeURIComponent(audio.src));
    preview.stop();
    await wait(300);
    // ② 폼: 첫 칸이 엔딩 배경음 (▶ 들어 보기 포함), 배경음 칸은 하나뿐
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const ctx = { onChange: () => undefined, rerender: () => undefined, stories: () => [], characters: () => characters, byKey, roster: window.__pbl.roster, maps: () => [] };
    const step = JSON.parse(JSON.stringify(story.steps.find((s) => s.kind === 'credits')));
    const form = forms.stepForm(step, ctx);
    const labels = [...form.querySelectorAll('.se-field-label')].map((n) => n.textContent.trim());
    info.firstLabels = labels.slice(0, 3);
    info.bgmLabels = labels.filter((l) => l.includes('배경음'));
    checks.bgmOnTop = labels[0] === '엔딩 배경음';
    checks.bgmOnce = info.bgmLabels.filter((l) => !l.includes('줄이기')).length === 1;
    const firstSelect = form.querySelector('.se-sound select');
    checks.bgmValue = firstSelect?.value === 'ending' && Boolean(form.querySelector('.se-sound .se-mini'));
    // ③ 곡이 없는 배경음 → 막대에 ⚠
    const bare = { id: 'probe-bgm', title: '없는 곡', enabled: true, steps: [{ id: 'p1', kind: 'bgm', bgm: 'probe-none' }, { id: 'p2', kind: 'wait', ms: 1500 }] };
    let endLog = null;
    const p2 = new StoryPreview({ story: bare, characters, roster: window.__pbl.roster, startIndex: 0, playerName: '하나', starterKey: '0004', rank: '주니어', onEnd: (log) => { endLog = log; } });
    void p2.start();
    await wait(1000);
    info.status = document.querySelector('.story-preview-status')?.textContent;
    checks.missingWarned = /⚠ 배경음 'probe-none'/.test(info.status ?? '');
    await until(() => endLog, 5000);
    info.log = endLog;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
