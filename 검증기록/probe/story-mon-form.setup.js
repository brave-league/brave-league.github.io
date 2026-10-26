// 스토리 생성기 상대 포켓몬 칸 (2026-10-26): 세부 설정 기본 꺼짐 · 종을 바꾸면 특성 목록·기술이 그 종에 맞게 · 실행 때 옛 특성/기술 무시
// 저장하지 않는다 (stories.json 그대로). 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/story-mon-form.png 1280 720 검증기록/probe/story-mon-form.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    // 실행 쪽: 종을 바꾼 뒤 남은 옛 특성·기술은 쓰지 않는다
    const { storyMonOwned } = await import('/src/ui/story/storyRunner.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const pika = byKey.get('0025');
    const owned = storyMonOwned({ species: '0025', level: 10, nature: '', ability: 'blaze', moves: ['ember', 'thundershock'], item: null, iv: 31, gender: null, shiny: false }, pika);
    info.runtime = { ability: owned.ability, moves: owned.moves };
    checks.runtimeDropsStaleAbility = owned.ability !== 'blaze' && pika.abilities.some((a) => a.id === owned.ability);
    checks.runtimeDropsUnlearnable = !owned.moves.includes('ember') && owned.moves.includes('thundershock');

    // 생성기
    document.querySelector('[data-dev-toggle]')?.click();
    await wait(200);
    document.querySelector('[data-dev="story"]')?.click();
    const story = await until(() => [...document.querySelectorAll('.se-story')].find((node) => /tutorial-exam/.test(node.textContent)), 15000);
    story?.click();
    await wait(400);
    [...document.querySelectorAll('.se-step')].find((node) => /배틀/.test(node.querySelector('.se-step-kind')?.textContent ?? ''))?.click();
    await wait(500);
    const firstMon = () => document.querySelector('.se-mon');
    const detailBox = () => [...firstMon().querySelectorAll('label')].find((l) => /세부 설정/.test(l.textContent))?.querySelector('input[type="checkbox"]');
    const abilitySelect = () => [...firstMon().querySelectorAll('select')].find((box) => [...box.options].some((o) => /첫 특성/.test(o.textContent)));
    checks.detailOffByDefault = detailBox()?.checked === false && !abilitySelect();
    checks.monsCount = document.querySelectorAll('.se-mon').length === 3;
    // 세부 설정 켜기 → 파이리 특성
    detailBox().click();
    await wait(300);
    info.abilitiesBefore = [...(abilitySelect()?.options ?? [])].map((o) => o.value);
    checks.charmanderAbilities = info.abilitiesBefore.includes('blaze');
    // 기술 1 에 불꽃세례(ember)
    const moveInput = [...firstMon().querySelectorAll('input')].find((i) => /기술 1/.test(i.placeholder));
    moveInput.value = 'ember 불꽃세례';
    moveInput.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(200);
    // 종을 피카츄로
    const speciesInput = firstMon().querySelector('.se-mon-head input');
    speciesInput.value = '0025 피카츄';
    speciesInput.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(500);
    info.abilitiesAfter = [...(abilitySelect()?.options ?? [])].map((o) => o.value);
    checks.abilitiesFollowSpecies = info.abilitiesAfter.includes('static') && !info.abilitiesAfter.includes('blaze');
    const moveAfter = [...firstMon().querySelectorAll('input')].find((i) => /기술 1/.test(i.placeholder))?.value ?? '';
    info.moveAfter = moveAfter;
    checks.unlearnableMoveCleared = moveAfter === '';
    // 기술 후보는 피카츄가 배울 수 있는 것만
    const listId = [...firstMon().querySelectorAll('input')].find((i) => /기술 1/.test(i.placeholder))?.getAttribute('list');
    const choices = [...(document.getElementById(listId)?.options ?? [])].map((o) => o.value.split(' ')[0]);
    info.moveChoices = choices.length;
    checks.moveChoicesLearnable = choices.includes('thunderbolt') && !choices.includes('ember');
    // 세부 설정 끄면 자동으로 되돌림
    detailBox().click();
    await wait(300);
    checks.detailOffResets = detailBox()?.checked === false && !abilitySelect();
    firstMon().scrollIntoView({ block: 'start' });
    await wait(200);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
