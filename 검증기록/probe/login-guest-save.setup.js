// 로그인 화면 '게스트 세이브 내보내기 · 불러오기' (2026-10-28 사용자)
// ① 게스트 세이브가 없으면 내보내기 → 오류 글 ② 세이브 A(이름 '내보낸이')를 두고 내보내기 → JSON 파일(pbl-save, career 그대로, 파일 이름)
// ③ 세이브를 B('지금이')로 바꾼 뒤 A 파일 불러오기 → 덮어쓰기 확인창(지금 B · 불러올 A 설명) → [취소]면 그대로 B
// ④ 다시 불러오기 → [불러오기] → 세이브가 A 로 바뀜 · 상태 글 ⑤ 엉뚱한 JSON 은 오류 글로 막힘 ⑥ [게스트로 플레이] → 목장의 이름이 A
// 캡처는 ③의 확인창. 내려받기는 실제 파일을 쓰지 않고 a[download] 클릭을 가로채 내용만 본다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/login-guest-save.png 1280 720 검증기록/probe/login-guest-save.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  const status = () => document.querySelector('.login-status')?.textContent ?? '';
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest-export"]'));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const store = new LocalCareerStore(guestDbName());
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    const make = (name, rank) => {
      const c = createStarterCareer(name, byKey.get('0004'));
      c.player = { ...c.player, rank };
      c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true };
      c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
      c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '하나' };
      return c;
    };
    // 내려받기 가로채기
    const downloads = [];
    const realClick = HTMLAnchorElement.prototype.click;
    const realCreate = URL.createObjectURL;
    const blobs = new Map();
    URL.createObjectURL = (blob) => { const url = realCreate.call(URL, blob); blobs.set(url, blob); return url; };
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) { downloads.push({ name: this.download, blob: blobs.get(this.href) }); return; }
      return realClick.call(this);
    };

    // ①
    await store.delete(0).catch(() => {});
    document.querySelector('[data-action="guest-export"]').click();
    await until(() => status().includes('없습니다'), 5000);
    info.noSave = status();
    checks.exportWithoutSave = info.noSave === '내보낼 게스트 세이브가 없습니다.' && downloads.length === 0;

    // ②
    const a = make('내보낸이', '하이퍼');
    await store.save(a);
    document.querySelector('[data-action="guest-export"]').click();
    await until(() => downloads.length === 1, 5000);
    const fileA = downloads[0];
    const json = fileA ? JSON.parse(await fileA.blob.text()) : null;
    info.exportName = fileA?.name;
    info.exportStatus = status();
    checks.exportFile = Boolean(json) && json.kind === 'pbl-save' && json.formatVersion === 1 && json.career.saveId === a.saveId && json.career.player.name === '내보낸이';
    checks.exportFileName = /^브레이브리그-게스트-내보낸이-\d{4}-\d{2}-\d{2}\.json$/.test(fileA?.name ?? '');

    // ③ B 로 바꾸고 A 불러오기 → 취소
    const b = make('지금이', '주니어');
    await store.save(b);
    const input = document.querySelector('[data-guest-file]');
    const pick = (file) => { const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); };
    const asFile = new File([await fileA.blob.text()], fileA.name, { type: 'application/json' });
    pick(asFile);
    const dialog = await until(() => document.querySelector('.sky-dialog'), 5000);
    info.confirm = dialog?.querySelector('.sky-dialog-message')?.textContent;
    checks.confirmShowsBoth = Boolean(info.confirm) && info.confirm.includes('지금: 지금이') && info.confirm.includes('불러올 파일: 내보낸이') && info.confirm.includes('하이퍼');
    info.buttons = [...(dialog?.querySelectorAll('button') ?? [])].map((x) => x.textContent.trim());
    // 캡처용으로 잠깐 둔 뒤 취소
    await wait(600);
    [...dialog.querySelectorAll('button')].find((x) => x.textContent.trim() === '취소')?.click();
    await wait(300);
    checks.cancelKeeps = (await store.load(0))?.saveId === b.saveId && status() === '불러오기를 취소했습니다.';

    // ④ 다시 → 불러오기
    pick(asFile);
    const dialog2 = await until(() => document.querySelector('.sky-dialog'), 5000);
    [...dialog2.querySelectorAll('button')].find((x) => x.textContent.trim() === '불러오기')?.click();
    await until(() => status().startsWith('게스트 세이브를 불러왔습니다'), 5000);
    info.importStatus = status();
    const loaded = await store.load(0);
    checks.importReplaces = loaded?.saveId === a.saveId && loaded?.player.name === '내보낸이' && loaded?.player.rank === '하이퍼';

    // ⑤ 엉뚱한 파일
    pick(new File([JSON.stringify({ hello: 1 })], 'x.json', { type: 'application/json' }));
    await until(() => document.querySelector('.login-status.is-error'), 5000);
    info.badStatus = status();
    checks.badFileRejected = info.badStatus === 'POKEMON BRAVE LEAGUE 세이브 파일이 아닙니다.' && (await store.load(0))?.saveId === a.saveId;
    pick(new File(['{not json'], 'y.json', { type: 'application/json' }));
    await until(() => status() === 'JSON을 읽지 못했습니다.', 5000);
    checks.brokenJsonRejected = status() === 'JSON을 읽지 못했습니다.';

    // 캡처: 확인창을 다시 띄워 둔다 (③ 화면) — 세이브는 바뀌지 않게 끝에 취소하지 않고 그대로 찍는다
    HTMLAnchorElement.prototype.click = realClick;
    URL.createObjectURL = realCreate;
    // ⑥ 게스트로 플레이 → 목장
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(800);
    info.liveName = window.__pbl.career?.player?.name;
    checks.playsImported = info.liveName === '내보낸이';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
