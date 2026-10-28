// 캐릭터 배틀 테마곡 (2026-10-28 사용자: public/assets/audio/bgm/TEMA/ 에 오로라·유리·카일 테마) — 스토리 생성기에서 한 곡씩 고르기
// ① 소리 목록 bgm:TEMA = 폴더의 곡들 (개발 서버 폴더 맞추기: 실행 전에 넣어 둔 probe-sync.mp3 도 자동으로 올라옴)
// ② 배경음 선택칸에 '캐릭터 테마곡 · 오로라테마' 등 곡마다 한 줄 (값 'TEMA/<파일>') · 배틀 스텝 '배틀 배경음'에서 골라짐
// ③ 생성기 검사: 고른 테마곡은 오류 없음, 없는 곡은 '없는 배경음' · 사용자가 고친 stories.json 오류 수
// ④ 재생: 고른 곡 그대로(랜덤 아님) · 곡을 바꾸면 바뀜 · 미리보기 bgm 스텝도 경고 없이 재생 · filesFor
// ⑤ 개발자 설정 업로드 API 가 대문자 칸 TEMA 를 받음 (없는 파일 지우기 요청 = 아무것도 안 바뀜)
// 실행: (probe-sync.mp3 를 TEMA 에 잠깐 넣고) PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-tema-bgm.png 1280 720 검증기록/probe/story-tema-bgm.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  const THEMES = ['오로라테마.mp3', '유리테마.mp3', '카일테마.mp3'];
  try {
    await until(() => window.__pbl?.roster);
    const roster = window.__pbl.roster;
    const { sound } = await import('/src/app/sound.ts');
    const forms = await import('/src/ui/story/storyForms.ts');
    const { checkAll } = await import('/src/ui/story/storyCheck.ts');
    const { StoryPreview } = await import('/src/ui/story/storyPreview.ts');
    const { DATA } = await import('/src/game/data.ts');
    await import('/src/ui/story/storyEditor.css');

    // ① 생성기를 열 때처럼 목록을 새로 받는다
    const manifest = await sound.refreshManifest();
    info.tema = manifest.categories['bgm:TEMA']?.files;
    checks.manifestHasThemes = THEMES.every((f) => info.tema?.includes(f));
    checks.folderSyncAdds = Boolean(info.tema?.includes('probe-sync.mp3'));

    // ② 선택칸
    const options = forms.bgmOptions();
    info.themeOptions = options.filter((o) => o.value.startsWith('TEMA/')).map((o) => `${o.value} = ${o.label}`);
    checks.optionsPerSong = THEMES.every((f) => options.some((o) => o.value === `TEMA/${f}` && o.label === `캐릭터 테마곡 · ${f.replace('.mp3', '')}`));
    checks.noRandomTemaOption = !options.some((o) => o.value === 'TEMA');
    const file = await (await fetch('/assets/data/stories.json', { cache: 'no-store' })).json();
    // 생성기와 같은 곳에서 캐릭터 목록을 받는다
    const characters = (await (await import('/src/app/story/storyData.ts')).loadStoryCharacters(true)).characters;
    const byKey = new Map(roster.map((e) => [e.key, e]));
    const ctx = { onChange: () => undefined, rerender: () => undefined, stories: () => file.stories, characters: () => characters, byKey, roster, maps: () => [] };
    const battle = forms.defaultStep('battle', characters);
    const form = forms.stepForm(battle, ctx);
    const bgmRow = [...form.querySelectorAll('.se-field')].find((r) => r.querySelector('.se-field-label')?.textContent.trim() === '배틀 배경음');
    const bgmSelect = bgmRow?.querySelector('select');
    checks.battleRowHasThemes = Boolean(bgmSelect) && THEMES.every((f) => [...bgmSelect.options].some((o) => o.value === `TEMA/${f}`));
    if (bgmSelect) {
      bgmSelect.value = 'TEMA/카일테마.mp3';
      bgmSelect.dispatchEvent(new Event('change', { bubbles: true }));
      bgmSelect.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await wait(50);
    checks.pickSetsStep = battle.bgm === 'TEMA/카일테마.mp3';

    // ③ 검사
    const checkCtx = (stories) => ({ stories, characters, bgm: new Set(forms.bgmIds()), sfx: new Set(), maps: new Set(), species: new Set(roster.map((e) => e.key)), items: new Set(Object.keys(DATA.items)) });
    const story = (bgm) => ({ id: 'probe-tema', title: '테마곡 검사', enabled: true, priority: 0, repeat: 'once', trigger: { timing: 'manual' }, steps: [{ ...battle, bgm }, { id: 'b2', kind: 'bgm', bgm }] });
    const bgmErrors = (issues) => issues.filter((i) => i.level === 'error' && /배경음/.test(i.message));
    checks.themeNoError = bgmErrors(checkAll(checkCtx([story('TEMA/카일테마.mp3')]))).length === 0;
    info.missingErrors = bgmErrors(checkAll(checkCtx([story('TEMA/없는곡.mp3')]))).map((i) => i.message);
    checks.missingThemeError = info.missingErrors.length === 2;
    // 사용자가 생성기에서 고친 stories.json (참고: 오류 목록)
    const realCtx = { ...checkCtx(file.stories), sfx: new Set((await import('/src/app/sound.ts')).SOUND_CATEGORIES.filter((e) => e.kind === 'sfx').map((e) => e.id)) }; // 맵 목록은 probe 에서 못 받아 맵 오류는 뺀다
    const userIssues = checkAll(realCtx).filter((i) => i.level === 'error' && !/맵/.test(i.message));
    info.userStoryErrors = userIssues.map((i) => `${i.storyId}#${i.step}: ${i.message}`).slice(0, 20);
    checks.userStoriesNoErrors = userIssues.length === 0;

    // ④ 재생
    checks.filesForPicked = JSON.stringify(await sound.filesFor('bgm', 'TEMA/유리테마.mp3')) === JSON.stringify(['유리테마.mp3']) && (await sound.filesFor('bgm', 'TEMA/없는곡.mp3')).length === 0;
    const src = () => decodeURIComponent(sound['bgm']?.src ?? '');
    await sound.playBgm('TEMA/유리테마.mp3');
    await wait(1500);
    info.play1 = { src: src(), paused: sound['bgm']?.paused, time: sound['bgm']?.currentTime, volume: sound['bgm']?.volume };
    checks.playsPicked = /\/bgm\/TEMA\/유리테마\.mp3$/.test(info.play1.src) && !info.play1.paused && info.play1.time > 0.5;
    await sound.playBgm('TEMA/오로라테마.mp3');
    await wait(800);
    checks.switchesSong = /\/bgm\/TEMA\/오로라테마\.mp3$/.test(src()) && !sound['bgm']?.paused;
    sound.stopBgm();
    let endLog = null;
    const preview = new StoryPreview({ story: { id: 'probe-tema-preview', title: '테마곡 미리보기', enabled: true, steps: [{ id: 'p1', kind: 'bgm', bgm: 'TEMA/카일테마.mp3' }, { id: 'p2', kind: 'wait', ms: 2000 }] }, characters, roster, startIndex: 0, playerName: '하나', starterKey: '0004', rank: '주니어', onEnd: (log) => { endLog = log; } });
    void preview.start();
    await wait(1500);
    info.previewSrc = src();
    checks.previewPlaysTheme = /\/bgm\/TEMA\/카일테마\.mp3$/.test(info.previewSrc) && !sound['bgm']?.paused;
    await until(() => endLog, 5000);
    info.previewLog = endLog;
    checks.previewNoWarning = Array.isArray(endLog) && !endLog.some((l) => l.startsWith('⚠'));

    // ⑤ 업로드 API: 대문자 칸
    const res = await fetch('/__dev/audio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'bgm', category: 'TEMA', name: '없는파일-probe.mp3', remove: true }) });
    info.uploadStatus = res.status;
    checks.uploadAcceptsTema = res.ok;

    // 캡처: 배틀 스텝 폼 + 배경음 목록을 펼쳐 보인다
    const panel = document.createElement('div');
    panel.className = 'story-editor';
    panel.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;gap:24px;padding:24px;background:#10141d;color:#e6ebf5;font:14px sans-serif;overflow:hidden';
    const left = document.createElement('div');
    left.style.cssText = 'width:560px;overflow:hidden';
    left.append(forms.stepForm(battle, ctx));
    const list = forms.select(forms.bgmOptions([{ value: '', label: '(리그 배틀)' }]), battle.bgm, () => undefined);
    list.size = 24;
    list.style.cssText = 'width:420px;height:660px;font-size:15px;background:#0b1020;color:#e6ebf5';
    const right = document.createElement('div');
    const title = document.createElement('div');
    title.textContent = '배틀 배경음 목록 (펼친 모습)';
    title.style.cssText = 'margin-bottom:8px;font-weight:bold';
    right.append(title, list);
    panel.append(left, right);
    document.body.append(panel);
    list.querySelector(`option[value="TEMA/카일테마.mp3"]`)?.scrollIntoView({ block: 'center' });
    await wait(400);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
