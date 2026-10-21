// 개발자 모드 '리그 설정' 검증 (2026-10-21, src/ui/leagueEditor.ts · src/app/league.ts · vite.config.ts /__dev/league-*)
//  - 데이터: CPU 트레이너 51명(리그 8·8·12·12·12 − 플레이어, 팀 = 트레이너, 마스터 추가·챔피언 리그 없음), 시작 리그 주니어 7·슈퍼 8·하이퍼 12·마스터 12·브레이브 12, 리그별 로스터 5칸, 빈 로스터는 아래 리그 것을 레벨만 올려 씀(rosterFor)
//  - 정규화: 51명으로 맞춤, 6마리 넘으면 자름·기술 4개·레벨 1~100
//  - 탭 → 리그 탭(시작 리그 정원 n/정원)·트레이너 목록, 트레이너 이름·색·시작 리그(팀 이름 칸 없음), 로스터 탭(리그별), 멤버 편집, 7마리째 막힘,
//    검색 고르기 칸(목록이 스크롤됨·글자로 거르기·↑↓ Enter·클릭, datalist 대신), 빈 로스터 안내, 검사 경고(배울 수 없는 기술·정원), 그림 업로드 → 미리보기·저장 시 파일·경로, 저장 → 두 파일 반영, 다시 읽어도 유지, 되돌리기
//  - 끝에 원래 파일로 되돌리고 테스트 그림을 지운다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/league-editor.png 1280 760 검증기록/probe/league-editor.setup.js 300
// 캡처용: 파일 앞에 window.__leagueProbe = { stop: 'filled' }; 를 붙이면 입력한 채(저장 전)로 끝낸다 (되돌리기는 함).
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
  const opts = window.__leagueProbe ?? {};
  const finish = () => ({ checks, failed: Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k), result });
  await until(() => window.__pbl?.roster);
  const L = await import('/src/app/league.ts');
  const original = await (await fetch('/assets/data/leagues.json', { cache: 'no-store' })).json();
  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  const TRAINER = 'trainer-8'; // 슈퍼 리그에서 시작하는 첫 트레이너 (주니어가 trainer-1~7)
  try {
    // ── 데이터 ──
    const empty = L.emptyLeagueSettings();
    checks.pool51 = L.CPU_TRAINER_COUNT === 51 && L.LEAGUE_IDS.join() === 'junior,super,hyper,master,brave' && empty.trainers.length === 51 &&
      JSON.stringify(L.LEAGUE_SIZES) === JSON.stringify({ junior: 8, super: 8, hyper: 12, master: 12, brave: 12 }) && L.LEAGUE_ROUNDS === 7 && empty.trainers[0].id === 'trainer-1' && !('trainer' in empty.trainers[0]);
    checks.startCounts = JSON.stringify(L.startCounts(empty)) === JSON.stringify({ junior: 7, super: 8, hyper: 12, master: 12, brave: 12 }) &&
      empty.trainers[15].startLeague === 'hyper' && empty.trainers[26].startLeague === 'hyper' && empty.trainers[27].startLeague === 'master' &&
      empty.trainers[38].startLeague === 'master' && empty.trainers[39].startLeague === 'brave' && empty.trainers[50].startLeague === 'brave';
    const n = L.normalizeLeagueSettings({ trainers: [{ name: 'A', startLeague: 'hyper', rosters: { junior: Array.from({ length: 8 }, () => ({ species: '0025', level: 500, moves: ['a', 'b', 'c', 'd', 'e'] })) } }] });
    checks.normalizeShape = n.trainers.length === 51 && n.trainers[0].startLeague === 'hyper' && n.trainers[0].rosters.junior.length === 6 &&
      n.trainers[0].rosters.junior[0].level === 100 && n.trainers[0].rosters.junior[0].moves.length === 4 && n.trainers[1].startLeague === 'junior';
    const t = L.emptyTrainer(0);
    t.rosters.super = [{ ...L.emptyMember('0025'), level: 40 }];
    const up = L.rosterFor(t, 'hyper');
    const down = L.rosterFor(t, 'junior');
    // 기준 레벨(성장 제한) 차이만큼: 슈퍼 30 → 하이퍼 40 (+10), 주니어 20 (−10)
    checks.rosterFallback = up.from === 'super' && up.members[0].level === 50 && down.from === 'super' && down.members[0].level === 30 &&
      L.rosterFor(t, 'super').members[0].level === 40 && L.rosterFor(L.emptyTrainer(1), 'super').from === null;

    // ── 탭 열기 ──
    await window.__pbl.toggleDevTools();
    const dev = await until(() => window.__pbl.devTools);
    const tab = [...document.querySelectorAll('.dev-tabs .segment')].find((b) => b.textContent === '리그 설정');
    checks.tabExists = Boolean(tab);
    tab.click();
    const editor = dev.leagueEditor;
    await editor.refresh();
    const root = editor.root;
    result.leagueTabs = [...root.querySelectorAll('[data-league]')].map((b) => b.textContent);
    checks.leagueTabs = result.leagueTabs.join('|') === '주니어 리그 7/7|슈퍼 리그 8/8|하이퍼 리그 12/12|마스터 리그 12/12|브레이브 리그 12/12';
    checks.juniorList = root.querySelectorAll('.dev-league-trainer').length === 7;
    root.querySelector('[data-league="hyper"]').click();
    checks.hyperList = root.querySelectorAll('.dev-league-trainer').length === 12;
    root.querySelector('[data-league="super"]').click();
    checks.superList = root.querySelectorAll('.dev-league-trainer').length === 8 && root.querySelector('.dev-league-trainer').dataset.trainer === TRAINER;

    // 슈퍼에서 시작하는 첫 트레이너(trainer-8) 편집
    // 2026-10-21: 리그 자료를 넣어 로스터가 차 있으므로, 빈 트레이너에서 시작하도록 메모리에서만 비운다 (끝에 원래 파일로 되돌린다)
    {
      const t = editor.data.trainers.find((x) => x.id === TRAINER);
      for (const id of L.LEAGUE_IDS) t.rosters[id] = [];
    }
    root.querySelector(`.dev-league-trainer[data-trainer="${TRAINER}"]`).click();
    const field = (name) => root.querySelector(`.dev-league-top [data-field="${name}"]`);
    const type = (input, value, ev = 'input') => {
      input.value = value;
      input.dispatchEvent(new Event(ev, { bubbles: true }));
    };
    checks.noTeamNameField = !field('trainer') && root.querySelector('.dev-league-top').textContent.includes('트레이너 이름') && !root.querySelector('.dev-league-top').textContent.includes('팀 이름');
    type(field('name'), '테스트 관장');
    type(field('color'), '#123456');
    checks.dirtyStatus = editor.dirty && root.querySelector('.dev-league-status').textContent.includes('저장하지 않은');
    checks.rosterTabs = root.querySelectorAll('[data-roster]').length === 5 && root.querySelector('[data-roster="super"]').getAttribute('aria-pressed') === 'true';
    checks.emptyNote = root.querySelector('.dev-league-roster-note').textContent.includes('하나도 없습니다');

    // 검색 고르기 칸: 칸을 누르면 목록이 열리고, 글자로 거르고, 항목을 누르면 고른다
    const pick = (card, field, query, value) => {
      const input = card.querySelector(`[data-field="${field}"]`);
      input.focus();
      input.click();
      type(input, query);
      const option = card.querySelector(`[data-list="${field}"] [data-value="${value}"]`);
      if (!option) return false;
      option.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      return true;
    };
    root.querySelector('[data-action="add-member"]').click();
    let card = root.querySelector('[data-member="0"]');
    const speciesInput = card.querySelector('[data-field="species"]');
    speciesInput.focus();
    speciesInput.click();
    const speciesList = card.querySelector('[data-list="species"]');
    result.speciesList = { items: speciesList.querySelectorAll('.dev-pick-item').length, sh: speciesList.scrollHeight, ch: speciesList.clientHeight };
    speciesList.scrollTop = 400;
    checks.listScrolls = !speciesList.hidden && getComputedStyle(speciesList).overflowY === 'auto' && speciesList.scrollHeight > speciesList.clientHeight && speciesList.scrollTop > 0;
    type(speciesInput, '피카');
    const filtered = [...speciesList.querySelectorAll('.dev-pick-item')].map((b) => b.dataset.value);
    result.filtered = filtered.slice(0, 6);
    checks.searchFilters = filtered.includes('0025') && filtered.length < 20;
    type(speciesInput, '25');
    checks.searchByNumber = [...speciesList.querySelectorAll('.dev-pick-item')].some((b) => b.dataset.value === '0025');
    // ↑↓ Enter 로 고르기: '피카츄' 만 남기고 Enter
    type(speciesInput, '피카츄');
    speciesInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    card = root.querySelector('[data-member="0"]');
    checks.enterPicks = card.querySelector('[data-field="species"]').value === '피카츄';
    type(card.querySelector('[data-field="level"]'), '40');
    checks.movePick = pick(card, 'move0', '10만', 'thunderbolt');
    card = root.querySelector('[data-member="0"]');
    // 배울 수 없는 기술은 목록에 없다 → 데이터로 직접 넣어 경고를 본다
    checks.unlearnableHidden = !pick(card, 'move1', '화염방사', 'flamethrower');
    card.querySelector('[data-field="move1"]').blur();
    editor.data.trainers.find((x) => x.id === TRAINER).rosters.super[0].moves.push('flamethrower');
    root.querySelector('[data-roster="super"]').click();
    card = root.querySelector('[data-member="0"]');
    checks.itemPick = pick(card, 'item', '생명', 'lifeorb');
    card = root.querySelector('[data-member="0"]');
    type(card.querySelector('[data-field="nature"]'), 'timid', 'change');
    const trainer = editor.data.trainers.find((x) => x.id === TRAINER);
    const member = trainer.rosters.super[0];
    result.member = member;
    checks.memberEdited = member.species === '0025' && member.level === 40 && member.item === 'lifeorb' && member.nature === 'timid' &&
      JSON.stringify(member.moves) === '["thunderbolt","flamethrower"]' && member.ability !== '' && trainer.rosters.junior.length === 0;
    result.warnings = [...root.querySelectorAll('.dev-league-warnings li')].map((li) => li.textContent);
    checks.warnUnlearnable = result.warnings.some((w) => w.startsWith('슈퍼 1번') && w.includes('화염방사') && w.includes('배울 수 없는'));
    // 하이퍼 로스터 탭: 비어 있으면 슈퍼 로스터를 레벨만 올려 쓴다는 안내
    root.querySelector('[data-roster="hyper"]').click();
    result.hyperNote = root.querySelector('.dev-league-roster-note').textContent;
    checks.fallbackNote = result.hyperNote.includes('슈퍼 리그') && result.hyperNote.includes('Lv.50');
    // 6마리까지만 (하이퍼 로스터)
    for (let i = 0; i < 7; i++) root.querySelector('[data-action="add-member"]')?.click();
    checks.max6 = trainer.rosters.hyper.length === 6 && root.querySelector('[data-action="add-member"]').disabled;
    for (let i = 0; i < 6; i++) root.querySelector('[data-action="remove-member"]')?.click();
    checks.removeWorks = trainer.rosters.hyper.length === 0;
    // 시작 리그를 바꾸면 정원 경고, 되돌리면 사라짐
    type(field('startLeague'), 'hyper', 'change');
    checks.startWarn = [...root.querySelectorAll('.dev-league-warnings li')].some((w) => w.textContent.includes('하이퍼 리그 13명')) &&
      root.querySelector('[data-league="hyper"]').classList.contains('is-off');
    type(root.querySelector('.dev-league-top [data-field="startLeague"]'), 'super', 'change');
    checks.startBack = ![...root.querySelectorAll('.dev-league-warnings li')].some((w) => w.textContent.includes('정원'));

    // 그림: 2×2 PNG
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    canvas.getContext('2d').fillRect(0, 0, 2, 2);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const input = root.querySelector('.dev-league-image input[type="file"]');
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'trainer.png', { type: 'image/png' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await until(() => root.querySelector('.dev-league-image img')?.src.startsWith('data:image/png'));
    checks.imagePreview = Boolean(root.querySelector('.dev-league-image img')?.src.startsWith('data:image/png')) &&
      Boolean(root.querySelector(`.dev-league-trainer[data-trainer="${TRAINER}"] img`));
    root.querySelector('[data-roster="super"]').click();
    if (opts.stop === 'filled') {
      await wait(300);
      return finish();
    }

    // 저장
    const ok = await editor.save();
    checks.saved = ok === true && !editor.dirty && root.querySelector('.dev-league-status').textContent === '저장됨';
    checks.imagePath = editor.data.trainers.find((x) => x.id === TRAINER).image === `league/trainers/${TRAINER}.png`;
    const imgRes = await fetch(`/assets/league/trainers/${TRAINER}.png`, { cache: 'no-store' });
    checks.imageFile = imgRes.ok && (await imgRes.blob()).size > 0;
    const disk = await (await fetch('/assets/data/leagues.json', { cache: 'no-store' })).json();
    const saved = disk.trainers.find((x) => x.id === TRAINER);
    checks.gameFile = saved.name === '테스트 관장' && !('trainer' in saved) && saved.color === '#123456' && saved.startLeague === 'super' &&
      saved.rosters.super[0].species === '0025' && saved.rosters.hyper.length === 0;
    const again = await L.loadLeagueSettings('/assets/');
    checks.reloadKeeps = again.trainers.find((x) => x.id === TRAINER).rosters.super[0].item === 'lifeorb';
    type(field('name'), '바뀐 이름');
    root.querySelector('[data-action="league-revert"]').click();
    checks.revert = editor.data.trainers.find((x) => x.id === TRAINER).name === '테스트 관장' && !editor.dirty;
  } finally {
    await post('/__dev/league-settings', original);
    await post('/__dev/league-image', { trainerId: TRAINER, remove: true });
    const back = await (await fetch('/assets/data/leagues.json', { cache: 'no-store' })).json();
    checks.restored = JSON.stringify(back) === JSON.stringify(L.normalizeLeagueSettings(original));
    const leftover = await fetch(`/assets/league/trainers/${TRAINER}.png`, { cache: 'no-store' });
    checks.imageRemoved = !leftover.ok || (leftover.headers.get('content-type') ?? '').includes('html');
  }
  return finish();
})();
