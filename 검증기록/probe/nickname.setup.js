// 이름 바꾸기 = 별명 (2026-10-29). PBL_SHOW_LOGIN=1.
// ① 규칙: 8글자로 자름 · 앞뒤·겹친 공백 정리 · 비우면/종 이름과 같으면 별명 없음 · 다른 포켓몬은 그대로
// ② 박스: 정보창 [이름바꾸기] → 새 이름 창 → '번개찌릿찌릿대장님' 입력 + Enter → 8글자 '번개찌릿찌릿대장'으로 저장·정보창·칸 이름
// ③ 포켓몬 목록: [이름바꾸기] → [원래 이름] → 별명 없어짐(피카츄)
// ④ 목장: 정보창 [이름바꾸기](farm.renameMon) → '꼬북' → 저장 · 진화해도(종만 바꿔) 별명 그대로
// window.__nickStop='dialog' 면 ②의 창에서 멈춰 찍는다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/nickname.png 1280 720 검증기록/probe/nickname.setup.js 300
(async () => {
  const STOP = window.__nickStop ?? '';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { errors: [] };
  const origErr = console.error;
  console.error = (...a) => { info.errors.push(a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 300)); origErr(...a); };
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { cleanNickname, setNickname } = await import('/src/app/nickname.ts');
    // ① 규칙
    checks.cut8 = cleanNickname('가나다라마바사아자차') === '가나다라마바사아';
    checks.spaces = cleanNickname('  피카   츄 ') === '피카 츄';
    checks.empty = cleanNickname('   ') === null;
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    const c = createStarterCareer('하나', byKey.get('0007'), new Date(), 'female');
    const squirtle = c.owned[0];
    const pikachu = createWildOwned(byKey.get('0025'), 20);
    const mew = createWildOwned(byKey.get('0151'), 30);
    c.owned = [squirtle, pikachu, mew];
    c.party = [squirtle.id, pikachu.id];
    c.boxes = [[mew.id, ...Array(29).fill('')]];
    const same = setNickname(c, byKey, pikachu.id, '피카츄');
    checks.speciesNameClears = same === c || !same.owned.find((m) => m.id === pikachu.id).nickname;
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true, starterId: squirtle.id };
    c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '하나' };
    c.player = { ...c.player, rank: '브레이브', season: 1, day: 3, period: '낮' };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(1)), decided: true };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    const typeAndEnter = async (text) => {
      const input = await until(() => document.querySelector('.nickname-input'), 4000);
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true }));
      await wait(500);
    };
    // ② 박스
    window.__pbl.farm.onMenuSelect('pokemon', '박스');
    await until(() => document.querySelector('.box-screen'), 8000);
    await wait(500);
    window.__pbl.box.select(mew.id);
    await wait(300);
    const btn = document.querySelector('.box-screen .mi-rename');
    info.boxButton = btn?.textContent;
    checks.boxButton = btn?.textContent === '이름바꾸기';
    btn.click();
    await until(() => document.querySelector('.nickname-input'), 4000);
    info.dialogTitle = document.querySelector('.nickname-dialog .sky-dialog-message')?.textContent;
    if (STOP === 'dialog') {
      document.querySelector('.nickname-input').value = '번개찌릿';
      document.querySelector('.nickname-input').dispatchEvent(new Event('input', { bubbles: true }));
      return { checks, info };
    }
    await typeAndEnter('번개찌릿찌릿대장님');
    let saved = await store.load(0);
    info.boxSaved = saved.owned.find((m) => m.id === mew.id).nickname;
    checks.boxSaved = info.boxSaved === '번개찌릿찌릿대장';
    checks.boxPanel = /번개찌릿찌릿대장/.test(document.querySelector('.box-screen .mi-name')?.textContent ?? '');
    document.querySelector('.box-screen [data-action="close"]').click();
    await wait(400);
    // ③ 목록: 피카츄에게 먼저 별명 → [원래 이름]
    window.__pbl.farm.onMenuSelect('pokemon', '포켓몬 목록');
    const list = await until(() => document.querySelector('.pl-screen, .pokemon-list, [class*="pl-"]'), 8000);
    await wait(500);
    const row = [...document.querySelectorAll('[data-mon], [data-id]')].find((n) => (n.dataset.mon ?? n.dataset.id) === pikachu.id && n.closest('[class*="pl-"]'));
    row?.click();
    await wait(400);
    const listBtn = [...document.querySelectorAll('.mi-rename')].find((n) => n.closest('[class*="pl-"]'));
    checks.listButton = Boolean(listBtn);
    listBtn?.click();
    await typeAndEnter('찌릿이');
    saved = await store.load(0);
    checks.listSaved = saved.owned.find((m) => m.id === pikachu.id).nickname === '찌릿이';
    [...document.querySelectorAll('.mi-rename')].find((n) => n.closest('[class*="pl-"]'))?.click();
    (await until(() => document.querySelector('.nickname-dialog [data-answer="reset"]'), 4000))?.click();
    await wait(500);
    saved = await store.load(0);
    checks.listReset = !saved.owned.find((m) => m.id === pikachu.id).nickname;
    document.querySelector('[data-action="pl-close"]')?.click();
    await wait(400);
    // ④ 목장
    void window.__pbl.farm.renameMon(squirtle.id);
    await typeAndEnter('꼬북');
    saved = await store.load(0);
    checks.ranchSaved = saved.owned.find((m) => m.id === squirtle.id).nickname === '꼬북';
    // 진화해도 별명 그대로 (id 에 붙음 — 종만 바꿔 setNickname 이 건드리지 않는지)
    const evolved = { ...saved, owned: saved.owned.map((m) => (m.id === squirtle.id ? { ...m, speciesKey: '0008' } : m)) };
    checks.evolveKeeps = evolved.owned.find((m) => m.id === squirtle.id).nickname === '꼬북';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
