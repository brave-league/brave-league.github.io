// 박스에서 놓아주기 + 엔딩에 안 나오는지 (2026-10-29). PBL_SHOW_LOGIN=1.
// 세이브: 스타팅 리자몽(파이리에서 진화, 박스) · 목장 피카츄·이브이 · 박스 뮤(먹다남은음식)·세레비, 브레이브 등급(엔딩 아직).
// (챔피언이면 접속하자마자 '엔딩 놓친 챔피언' 재생이 돌아 박스를 못 누른다 — 엔딩은 ④에서 개발 훅으로 튼다)
// ① 박스 > 리자몽 [놓아주기] → '스타팅 포켓몬은 놓아줄 수 없습니다!'  ② 피카츄(목장) → '박스에 있는 포켓몬만…'
// ③ 뮤 → '뮤를 정말로 놓아주시겠습니까? …(지니고 있던 먹다남은음식은 가방으로…)' → [놓아준다] → 저장: 뮤 없음·도구 가방·칸 비움
// ④ 박스를 닫고 엔딩(window.__pbl.playEnding) → 크레딧이 처음 받는 걷는 그림 주소에 뮤(0151)가 없고 세레비(0251)는 있다.
// window.__releaseStop = 'confirm' 이면 ③의 확인 창에서 멈춰 찍는다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/release-box.png 1280 720 검증기록/probe/release-box.setup.js 300
(async () => {
  const STOP = window.__releaseStop ?? '';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { errors: [] };
  const origErr = console.error;
  console.error = (...a) => { info.errors.push(a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 300)); origErr(...a); };
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    const c = createStarterCareer('하나', byKey.get('0004'), new Date(), 'female');
    const starter = { ...c.owned[0], speciesKey: '0006', level: 40 };
    const mk = (key, level) => createWildOwned(byKey.get(key), level);
    const pikachu = mk('0025', 30);
    const eevee = mk('0133', 30);
    const mew = { ...mk('0151', 40), item: 'leftovers' };
    const celebi = mk('0251', 40);
    c.owned = [starter, pikachu, eevee, mew, celebi];
    c.party = [pikachu.id, eevee.id];
    c.boxes = [[starter.id, mew.id, celebi.id, ...Array(27).fill('')]];
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true, starterId: starter.id };
    c.story = { active: null, done: Object.fromEntries(stories.filter((s) => !s.id.startsWith('ending-')).map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '3:1', lastSeenKey: '3:1', champion: '하나' };
    c.player = { ...c.player, rank: '브레이브', season: 3, day: 1, period: '낮' };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(3)), decided: true };
    c.inventory = { leftovers: 1 };
    c.inventoryOrder = ['leftovers'];
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    // 박스 열기
    window.__pbl.farm.onMenuSelect('pokemon', '박스');
    const box = await until(() => document.querySelector('.box-screen'), 8000);
    await wait(600);
    const releaseBtn = () => document.querySelector('.box-screen [data-action="release"]');
    checks.disabledWithoutPick = releaseBtn()?.disabled === true;
    // 칸 고르기: 박스 화면의 select (box.setup.js 와 같은 길)
    const pick = async (id) => {
      window.__pbl.box.select(id);
      await wait(250);
    };
    const dialogText = async () => (await until(() => document.querySelector('.sky-dialog-message'), 4000))?.textContent ?? '';
    // ① 스타팅
    await pick(starter.id);
    releaseBtn().click();
    info.starterMsg = await dialogText();
    checks.starterBlocked = info.starterMsg === '스타팅 포켓몬은 놓아줄 수 없습니다!';
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(300);
    // ② 목장 포켓몬
    await pick(pikachu.id);
    releaseBtn().click();
    info.ranchMsg = await dialogText();
    checks.ranchBlocked = /박스에 있는 포켓몬만/.test(info.ranchMsg);
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(300);
    // ③ 뮤
    await pick(mew.id);
    releaseBtn().click();
    info.confirmMsg = await dialogText();
    checks.confirmText = /^뮤를 정말로 놓아주시겠습니까\?/.test(info.confirmMsg) && /먹다남은음식은 가방으로/.test(info.confirmMsg);
    if (STOP === 'confirm') return { checks, info };
    document.querySelector('.sky-dialog [data-answer="yes"]').click();
    await until(() => !document.querySelector('.sky-dialog-message'), 4000);
    await wait(500);
    info.toast = document.querySelector('.box-toast')?.textContent;
    let saved = await store.load(0);
    checks.saved = !saved.owned.some((m) => m.id === mew.id) && saved.inventory.leftovers === 2 && saved.boxes[0][1] === '' && saved.owned.length === 4;
    checks.slotGone = !document.querySelector(`.box-slot[data-id="${mew.id}"]`);
    // ④ 엔딩
    document.querySelector('.box-screen [data-action="close"]').click();
    await wait(500);
    const seen = [];
    const observer = new PerformanceObserver((list) => list.getEntries().forEach((e) => seen.push(e.name)));
    observer.observe({ type: 'resource', buffered: false });
    void window.__pbl.playEnding();
    await until(() => document.querySelector('.story-credits'), 15000);
    await wait(4000);
    observer.disconnect();
    const sprites = seen.filter((url) => /\/sprite(-shiny)?\//.test(url)).map((url) => url.replace(/^.*\/assets\//, ''));
    info.creditSprites = [...new Set(sprites)].slice(0, 12);
    checks.creditsNoMew = !sprites.some((url) => /sprite(-shiny)?\/0151\//.test(url));
    checks.creditsHasCelebi = sprites.some((url) => /sprite(-shiny)?\/0251\//.test(url));
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
