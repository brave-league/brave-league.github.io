// 게스트 세이브 → 구글 계정 이전 + 세이브 덮어쓰기 방지 (2026-10-29). 브라우저(개발 서버 http://127.0.0.1:5173) 콘솔에서 돌린다.
// Electron 프로브(shot-main)에선 isElectronApp() 이라 설정 버튼이 숨으므로 내장 브라우저로 확인했다.
// 실제 구글 로그인·Supabase 대신 메모리 가짜 RemoteCareerStore 로 돌리고, 확인창은 정해진 답으로 누른다.
// 게스트 세이브(슬롯 0)가 없으면 만든다. 끝나면 게스트 세이브를 원래대로 돌려 둔다.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 8000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  await until(() => window.__pbl?.roster, 30000);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { SyncedCareerStore, SaveConflictError, markSaveReset, clearSaveReset } = await import('/src/app/cloudSave.ts');
  const { runGuestTransfer } = await import('/src/ui/guestTransferFlow.ts');
  const { GuestCareerStore, markMoved } = await import('/src/app/guestTransfer.ts');
  // 끊김(저장 멈춤)은 페이지 전체에 걸리므로 검사마다 푼다 (개발 서버 전용)
  const { resetPlaySessionForTests: resetPlay } = await import('/src/app/playSession.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const guestStore = new LocalCareerStore(guestDbName());
  let base = await guestStore.load(0);
  const original = base;
  if (!base) base = createStarterCareer('하나', byKey.get('0006'), new Date(), 'female');
  const strip = (c) => { const f = { ...c.flags }; delete f.movedToAccount; return { ...c, flags: f }; };
  const checks = {};
  const info = {};

  /** 메모리 가짜 서버. hooks.beforeSave 로 '그 사이 다른 기기 저장'을 흉내 낸다 */
  function fakeRemote(init, opts = {}) {
    const rows = new Map();
    const resetIds = [...(opts.resetIds ?? [])];
    if (init) rows.set(0, { career: init, revision: 0, updatedAt: init.updatedAt });
    return { rows, resetIdsList: resetIds, async list() { return []; },
      async load(s) { if (opts.fail) throw new Error('offline'); return rows.get(s) ?? null; },
      async save(career, s = 0, expected) {
        if (opts.fail || opts.saveFail) throw new Error('offline');
        const cur = rows.get(s);
        if ((cur?.revision ?? null) !== (expected ?? null)) throw new SaveConflictError(cur ?? null);
        const r = { career, revision: (cur?.revision ?? -1) + 1, updatedAt: new Date().toISOString() };
        rows.set(s, r);
        return r;
      },
      async delete(s) { rows.delete(s); },
      async resetSaveIds() { return [...resetIds]; },
      async addResetSaveIds(ids) { resetIds.push(...ids); } };
  }
  const profile = { id: 'x', email: 'a@b.c', displayName: '테스터' };
  let dbn = 0;
  const acctDb = () => `pbl-test-acct-${Date.now()}-${dbn++}`;

  async function run(name, remote, answers, { guest = base, local = null, onDialog = null } = {}) {
    await guestStore.save(strip(guest));
    const localStore = new LocalCareerStore(acctDb());
    if (local) await localStore.save(local);
    const synced = new SyncedCareerStore(localStore, remote);
    const lines = [];
    const p = runGuestTransfer({ pending: { saveId: guest.saveId, at: Date.now() }, profile, synced, remote });
    for (const a of answers) {
      const d = await until(() => document.querySelector('.sky-dialog'));
      if (!d) break;
      lines.push(d.querySelector('.sky-dialog-message').textContent.split('\n')[0]);
      await onDialog?.(lines.length, remote);
      d.querySelector(`[data-answer="${a}"]`).click();
      await wait(150);
    }
    const result = await p;
    const slot0 = remote.rows.get(0)?.career;
    return { name, result, lines, slot0: slot0?.player.name ?? null, slot0SameId: slot0 ? slot0.saveId === guest.saveId : null,
      backup: remote.rows.get(9)?.career.player.name ?? null, resetIds: remote.resetIdsList.length,
      guestMoved: Boolean((await guestStore.load(0)).flags.movedToAccount), localAcct: (await synced.load(0))?.player.name ?? null };
  }
  const acct = () => createStarterCareer('계정주', byKey.get('0025'), new Date(Date.now() - 60000), 'male');
  const r = {};
  r.A = await run('A-빈계정', fakeRemote(null), ['yes', 'ok']);
  checks.A = r.A.result === 'account' && r.A.slot0 === '하나' && r.A.guestMoved && r.A.localAcct === '하나';
  const acctB = acct();
  r.B = await run('B-덮어쓰기', fakeRemote(acctB), ['yes', 'yes', 'ok']);
  checks.B = r.B.result === 'account' && r.B.slot0 === '하나' && r.B.backup === '계정주' && r.B.resetIds === 1 && r.B.guestMoved;
  r.B2 = await run('B2-덮어쓰기취소', fakeRemote(acct()), ['yes', 'no']);
  checks.B2 = r.B2.result === 'cancel' && r.B2.slot0 === '계정주' && !r.B2.backup && !r.B2.guestMoved;
  r.C = await run('C-계정유지', fakeRemote(acct()), ['no', 'yes']);
  checks.C = r.C.result === 'account' && r.C.slot0 === '계정주' && !r.C.guestMoved && r.C.resetIds === 0;
  r.D = await run('D-게스트로', fakeRemote(acct()), ['no', 'no']);
  checks.D = r.D.result === 'cancel' && r.D.slot0 === '계정주' && !r.D.guestMoved;
  r.E = await run('E-오프라인', fakeRemote(null, { fail: true }), ['ok']);
  checks.E = r.E.result === 'cancel' && !r.E.guestMoved && r.E.localAcct === null;
  r.E2 = await run('E2-올리기실패', fakeRemote(null, { saveFail: true }), ['yes', 'ok']);
  checks.E2 = r.E2.result === 'cancel' && !r.E2.guestMoved && r.E2.localAcct === null && r.E2.slot0 === null;
  r.F = await run('F-초기화id', fakeRemote(null, { resetIds: [base.saveId] }), ['yes', 'ok']);
  checks.F = r.F.result === 'account' && r.F.slot0SameId === false;
  // G: 비교 창을 보는 사이 다른 기기가 저장 → 덮어쓰지 않고 바뀐 세이브로 다시 비교 → 그걸 백업하고 덮어씀
  r.G = await run('G-그사이저장', fakeRemote(acct()), ['yes', 'yes', 'ok', 'yes', 'yes', 'ok'], {
    onDialog: async (n, remote) => {
      if (n !== 2) return;
      const row = remote.rows.get(0);
      remote.rows.set(0, { career: { ...row.career, player: { ...row.career.player, name: '폰진행' } }, revision: row.revision + 1, updatedAt: new Date().toISOString() });
    },
  });
  checks.G = r.G.result === 'account' && r.G.lines.some((l) => /그 사이/.test(l)) && r.G.backup === '폰진행' && r.G.slot0 === '하나';
  // H: 이 기기 계정 캐시에 서버에 못 올린 진행 → 멈춤
  const acctH = acct();
  const remoteH = fakeRemote(acctH);
  r.H = await run('H-못올린진행', { ...remoteH, rows: remoteH.rows, resetIdsList: remoteH.resetIdsList,
    async save(career, s, expected) { if (s === 0 && career.player.name === '계정주+') throw new Error('offline'); return remoteH.save(career, s, expected); } },
    ['ok'], { local: { ...acctH, player: { ...acctH.player, name: '계정주+' }, updatedAt: new Date().toISOString() } });
  checks.H = r.H.result === 'cancel' && r.H.slot0 === '계정주' && !r.H.guestMoved && r.H.localAcct === '계정주+';
  // I: 게스트가 계정 세이브와 같은 세이브(내보낸 파일을 불러옴) → 덮어쓸 때 새 id
  const acctI = { ...base, player: { ...base.player, name: '계정주' } };
  r.I = await run('I-같은세이브', fakeRemote(acctI), ['yes', 'yes', 'ok']);
  checks.I = r.I.result === 'account' && r.I.slot0SameId === false && r.I.resetIds === 1;
  info.transfer = r;

  // 올리기(push): 서버가 다른 세이브면 덮어쓰지 않고 onReplaced
  {
    const mine = acct();
    const other = { ...acct(), player: { ...acct().player, name: '옮긴세이브' } };
    const remote = fakeRemote(other);
    const synced = new SyncedCareerStore(new LocalCareerStore(acctDb()), remote);
    let replaced = 0;
    synced.onReplaced = () => replaced++;
    resetPlay();
    await synced.save(mine);
    checks.pushRefuse = replaced === 1 && remote.rows.get(0).career.player.name === '옮긴세이브';
    // 같은 세이브면 그대로 올린다
    const same = fakeRemote(mine);
    const s2 = new SyncedCareerStore(new LocalCareerStore(acctDb()), same);
    let rep2 = 0;
    s2.onReplaced = () => rep2++;
    resetPlay();
    await s2.save({ ...mine, player: { ...mine.player, money: 999 } });
    checks.pushSame = rep2 === 0 && same.rows.get(0).career.player.money === 999;
    // 서버가 비었는데 초기화한 세이브 → 다시 올리지 않는다
    const empty = fakeRemote(null, { resetIds: [mine.saveId] });
    const s3 = new SyncedCareerStore(new LocalCareerStore(acctDb()), empty);
    let rep3 = 0;
    s3.onReplaced = () => rep3++;
    resetPlay();
    await s3.save(mine);
    checks.pushResetGone = rep3 === 1 && !empty.rows.get(0);
    // 서버 세이브가 초기화한 세이브면 새 세이브로 덮어써도 된다
    const old = fakeRemote(other, { resetIds: [other.saveId] });
    const s4 = new SyncedCareerStore(new LocalCareerStore(acctDb()), old);
    let rep4 = 0;
    s4.onReplaced = () => rep4++;
    resetPlay();
    await s4.save(mine);
    checks.pushOverReset = rep4 === 0 && old.rows.get(0).career.saveId === mine.saveId;
  }

  // 동기화(sync): 서로 다른 세이브면 서버를 따르고 로컬은 백업 칸 9
  {
    const mine = { ...acct(), updatedAt: new Date().toISOString() };
    const other = { ...acct(), player: { ...acct().player, name: '서버쪽' }, updatedAt: new Date(Date.now() - 3600000).toISOString() };
    const remote = fakeRemote(other);
    const local = new LocalCareerStore(acctDb());
    await local.save(mine);
    const synced = new SyncedCareerStore(local, remote);
    const got = await synced.sync();
    checks.syncLineage = got?.player.name === '서버쪽' && (await local.load(0)).player.name === '서버쪽' && (await local.load(9))?.saveId === mine.saveId && remote.rows.get(0).career.player.name === '서버쪽';
  }

  // 초기화 표시: 지운 saveId 만 버린다 / 예전 값 '1' 은 옛 규칙
  {
    const other = acct();
    markSaveReset(['some-old-id']);
    const remote = fakeRemote(other);
    const got = await new SyncedCareerStore(new LocalCareerStore(acctDb()), remote).sync();
    checks.resetMarkKeepsOther = got?.saveId === other.saveId && Boolean(remote.rows.get(0));
    markSaveReset([other.saveId]);
    const remote2 = fakeRemote(other);
    const got2 = await new SyncedCareerStore(new LocalCareerStore(acctDb()), remote2).sync();
    checks.resetMarkDropsSame = got2 === null && !remote2.rows.get(0);
    localStorage.setItem('pbl.save-reset-pending', '1');
    const remote3 = fakeRemote(other);
    const got3 = await new SyncedCareerStore(new LocalCareerStore(acctDb()), remote3).sync();
    checks.resetLegacy = got3 === null && !remote3.rows.get(0);
    clearSaveReset();
  }

  // 게스트 저장소: '옮겨짐' 세이브를 표시 없이 덮어쓰지 않는다
  {
    const gs = new GuestCareerStore(`pbl-test-guest-${Date.now()}`);
    resetPlay();
    await gs.save(markMoved(base));
    let moved = 0;
    gs.onMovedElsewhere = () => moved++;
    await gs.save(strip({ ...base, player: { ...base.player, money: 12345 } }));
    const after = await gs.load(0);
    checks.guestGuard = moved === 1 && Boolean(after.flags.movedToAccount) && after.player.money !== 12345;
    const fresh = createStarterCareer('새게스트', byKey.get('0004'), new Date(), 'female');
    resetPlay();
    await gs.save(fresh);
    checks.guestOtherSave = (await gs.load(0)).saveId === fresh.saveId;
  }

  if (original) await guestStore.save(strip(original));
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), info };
})();
