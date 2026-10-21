// 개발자 모드 '타이틀 매치' 탭 검증 (2026-10-21, src/ui/titleMatchEditor.ts · src/ui/memberEditor.ts · vite.config.ts /__dev/title-matches)
//  - 탭이 있다, 계절 탭(봄 35 …)·★ 거르기·목록, 매치 고르기 → 이름·설명·★·형식·출전 수·규정·상대 멤버 카드
//  - 고치기 → [저장] → 게임 파일(title_matches.json)에 반영, 새 편집기로 다시 읽어도 유지
//  - [+ 추가] → 경고(이름 없음·팀 수), [되돌리기] → 사라짐
//  - 끝에 원래 파일로 되돌린다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/title-editor.png 1280 760 검증기록/probe/title-editor.setup.js 300
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = await fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const finish = () => ({ checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k), result });
  await until(() => window.__pbl?.roster);
  const original = await (await fetch('/assets/data/title_matches.json', { cache: 'no-store' })).json();
  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  try {
    await window.__pbl.toggleDevTools();
    const dev = await until(() => window.__pbl.devTools);
    const tab = [...document.querySelectorAll('.dev-tabs .segment')].find((b) => b.textContent === '타이틀 매치');
    checks.tabExists = Boolean(tab);
    tab.click();
    const editor = dev.titleEditor;
    await editor.refresh();
    const root = editor.root;
    checks.shown = !root.hidden && dev.leagueEditor.root.hidden;
    result.seasons = [...root.querySelectorAll('[data-season]')].map((b) => b.textContent);
    checks.seasonTabs = result.seasons.join('|') === '봄 35|여름 35|가을 35|겨울 35';
    checks.list = root.querySelectorAll('.dev-title-row').length === 35;
    root.querySelector('[data-stars="1"]').click();
    result.star1 = root.querySelectorAll('.dev-title-row').length;
    checks.starFilter = result.star1 === original.matches.filter((m) => m.season === '봄' && m.stars === 1).length;
    root.querySelector('.dev-title-row[data-match="spring_03"]').click();
    const field = (name) => root.querySelector(`[data-field="${name}"]`);
    checks.formFields = field('name').value === '새싹 리그' && field('stars').value === '1' && field('kind').value === '정규전' &&
      field('playerCount').value === '3' && field('enemyCount').value === '3' && root.querySelectorAll('.dev-league-member').length === 3 &&
      root.querySelector('[data-field="allowTypes"] input[data-type="Grass"]').checked;
    checks.memberCards = [...root.querySelectorAll('.dev-league-member [data-field="species"]')].map((i) => i.value).join() === '이상해씨,치코리타,나무지기';
    checks.noWarnings = root.querySelector('.dev-league-warnings').hidden;

    // 고치기 → 저장
    field('name').value = '새싹 리그 테스트';
    field('name').dispatchEvent(new Event('input'));
    const maxLevel = field('maxLevel');
    maxLevel.value = '20';
    maxLevel.dispatchEvent(new Event('input'));
    checks.dirty = editor.dirty;
    const ok = await editor.save();
    checks.saved = ok && !editor.dirty;
    const after = await (await fetch('/assets/data/title_matches.json', { cache: 'no-store' })).json();
    const m = after.matches.find((x) => x.id === 'spring_03');
    checks.fileWritten = m?.name === '새싹 리그 테스트' && m.rules.maxLevel === 20 && m.rules.allowTypes?.join() === 'Grass' && after.matches.length === 140;
    // 다시 읽기 (새 데이터)
    const { loadTitleMatches } = await import('/src/app/titleMatchData.ts');
    const reread = await loadTitleMatches('./assets/');
    checks.reload = reread.matches.find((x) => x.id === 'spring_03')?.name === '새싹 리그 테스트';

    // 추가 → 경고 → 되돌리기
    root.querySelector('[data-action="title-add"]').click();
    result.warnings = [...root.querySelectorAll('.dev-league-warnings li')].map((li) => li.textContent);
    checks.addWarns = editor.data.matches.length === 141 && result.warnings.some((w) => w.includes('이름이 비었습니다')) && result.warnings.some((w) => w.includes('상대 팀이 0마리'));
    root.querySelector('[data-action="title-revert"]').click();
    checks.revert = editor.data.matches.length === 140 && !editor.dirty;
  } finally {
    const restored = await post('/__dev/title-matches', original);
    checks.restored = restored.ok === true && restored.settings.matches.find((x) => x.id === 'spring_03')?.name === '새싹 리그';
  }
  return finish();
})();
