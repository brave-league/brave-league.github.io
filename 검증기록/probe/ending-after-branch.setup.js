// 엔딩 뒤 스토리(ending-after) '누구와 배틀할까?' 선택 → 고른 친구와만 배틀하는지 (2026-10-28 사용자 '고쳐졌는지 다시 점검')
// 고치기 전: 선택지는 변수 friend 에 적는데 분기는 choice 를 읽어 늘 오로라전으로 흘렀고, '유리전' 표지 바로 뒤에 '배틀끝' 이동이 있어
// 유리를 고르면 배틀 없이 끝으로 갔다. → 분기 변수 friend · 표지/이동 순서를 고침 + 생성기 검사에 두 경고를 더함.
// ① 미리보기를 선택지 스텝부터 틀고 오로라·카일·유리를 각각 골라 자동으로 끝까지 넘긴다 → 그 친구와 한 번만 배틀 · 보상 2개 · 끝
// ② 생성기 검사: 지금 stories.json 에 새 경고 없음 · 일부러 틀린 사본(변수 다름 / 표지·이동 순서 바뀜)은 경고
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/ending-after-branch.png 1280 720 검증기록/probe/ending-after-branch.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  const visible = (node) => Boolean(node) && !node.hidden && node.isConnected && getComputedStyle(node).display !== 'none';
  try {
    await until(() => window.__pbl?.roster);
    const roster = window.__pbl.roster;
    const { sound, SOUND_CATEGORIES } = await import('/src/app/sound.ts');
    const forms = await import('/src/ui/story/storyForms.ts');
    const { checkAll, checkStory } = await import('/src/ui/story/storyCheck.ts');
    const { StoryPreview } = await import('/src/ui/story/storyPreview.ts');
    const { DATA } = await import('/src/game/data.ts');
    await import('/src/ui/story/storyEditor.css');
    await sound.refreshManifest();
    const file = await (await fetch('/assets/data/stories.json', { cache: 'no-store' })).json();
    const characters = (await (await import('/src/app/story/storyData.ts')).loadStoryCharacters(true)).characters;
    const story = file.stories.find((s) => s.id === 'ending-after');
    const choiceAt = story.steps.findIndex((s) => s.kind === 'choice');

    // ① 선택마다 끝까지
    const play = async (pick) => {
      let log = null;
      const battles = [];
      let rewards = 0;
      const preview = new StoryPreview({ story: JSON.parse(JSON.stringify(story)), characters, roster, startIndex: choiceAt, playerName: '하나', starterKey: '0004', rank: '챔피언', stories: () => file.stories, onEnd: (l) => { log = l; } });
      void preview.start();
      // 자동 진행: 선택지 · 확인창 · 배틀 결과 고르기 · 보상 팝업 · 대사
      for (let t = 0; t < 1200 && !log; t++) {
        await wait(60);
        const panel = [...document.querySelectorAll('.story-choice-overlay')].find(visible);
        const sky = [...document.querySelectorAll('.sky-dialog')].find(visible);
        if (sky) {
          [...sky.querySelectorAll('button')].find((b) => b.textContent.trim() === '예')?.click();
          continue;
        }
        if (panel) {
          const title = panel.querySelector('.story-choice-title')?.textContent ?? '';
          if (title.startsWith('배틀 미리보기')) {
            battles.push(title.replace('배틀 미리보기 — ', '').split(':')[0]);
            [...panel.querySelectorAll('button')].find((b) => b.textContent.includes('승리'))?.click();
          } else {
            [...panel.querySelectorAll('button')].find((b) => b.querySelector('.story-choice-label')?.textContent.trim() === pick)?.click();
          }
          await wait(150);
          continue;
        }
        const ok = [...document.querySelectorAll('.story-item-ok')].find(visible);
        if (ok) {
          rewards += 1;
          ok.click();
          await wait(150);
          continue;
        }
        const dialog = [...document.querySelectorAll('.story-dialog-overlay')].find(visible);
        if (dialog) dialog.click();
      }
      if (!log) preview.stop();
      return { battles, rewards, ended: Boolean(log), warnings: (log ?? []).filter((l) => l.startsWith('⚠')) };
    };
    for (const pick of ['오로라', '카일', '유리']) {
      const result = await play(pick);
      info[pick] = result;
      checks[`pick${pick}`] = result.ended && JSON.stringify(result.battles) === JSON.stringify([pick]) && result.rewards === 2 && result.warnings.length === 0;
      await wait(300);
    }

    // ② 검사
    const ctx = (stories) => ({ stories, characters, bgm: new Set(forms.bgmIds()), sfx: new Set(SOUND_CATEGORIES.filter((e) => e.kind === 'sfx').map((e) => e.id)), maps: new Set(), species: new Set(roster.map((e) => e.key)), items: new Set(Object.keys(DATA.items)) });
    const NEW = /실행되지 않습니다|분기가 읽는 변수/;
    info.newWarnsNow = checkAll(ctx(file.stories)).filter((i) => NEW.test(i.message)).map((i) => `${i.storyId}#${i.step + 1}: ${i.message}`);
    checks.noNewWarnsNow = info.newWarnsNow.length === 0;
    const broken = JSON.parse(JSON.stringify(story));
    broken.steps.find((s) => s.kind === 'branch').variable = 'choice';
    const at = broken.steps.findIndex((s) => s.kind === 'label' && s.name === '유리전');
    [broken.steps[at], broken.steps[at - 1]] = [broken.steps[at - 1], broken.steps[at]];
    info.brokenWarns = checkStory(broken, ctx(file.stories)).filter((i) => NEW.test(i.message)).map((i) => `#${i.step + 1}: ${i.message}`);
    checks.warnsVariableMismatch = info.brokenWarns.some((m) => m.includes("분기가 읽는 변수 'choice'") && m.includes('friend'));
    checks.warnsUnreachable = info.brokenWarns.some((m) => m.includes("표지로 이동 '배틀끝'") && m.includes('실행되지 않습니다'));

    // 캡처: 선택지 화면 (고르지 않고 둔다)
    const shot = new StoryPreview({ story: JSON.parse(JSON.stringify(story)), characters, roster, startIndex: choiceAt, playerName: '하나', starterKey: '0004', rank: '챔피언', stories: () => file.stories, onEnd: () => undefined });
    void shot.start();
    await until(() => [...document.querySelectorAll('.story-choice-overlay')].find(visible), 8000);
    // 캐릭터 그림(1024px webp)이 다 그려진 뒤에 찍는다
    await until(() => { const imgs = [...document.querySelectorAll('.story-choice-character')]; return imgs.length === 3 && imgs.every((img) => img.complete && img.naturalWidth > 0); }, 8000);
    await wait(1500);
    // 그림이 '있는 것'만이 아니라 '보이는 것': 그림칸 폭이 카드만큼이고, 그림칸 가운데 맨 위 요소가 캐릭터 그림
    // (2026-10-28: 카드가 <button> 이라 그림칸이 폭 0 으로 줄어 그림이 통째로 잘리던 것 — 예전 검사는 그림 상자 크기만 봐서 못 잡았다)
    info.shotCards = [...document.querySelectorAll('.story-choice-card')].map((card) => {
      const art = card.querySelector('.story-choice-art').getBoundingClientRect();
      const top = document.elementFromPoint(art.x + art.width / 2, art.y + art.height * 0.15); // 얼굴 높이 (아래쪽은 큰 포켓몬 도트가 겹칠 수 있다)
      return { label: card.querySelector('.story-choice-label')?.textContent, cardW: Math.round(card.getBoundingClientRect().width), artW: Math.round(art.width), top: top ? top.className : null };
    });
    checks.cardArtVisible = info.shotCards.length === 3 && info.shotCards.every((c) => c.artW > c.cardW - 10 && c.top === 'story-choice-character');
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
