// Google 계정 세이브 초기화가 다른 기기의 옛 로컬 캐시로 되살아나지 않는지 (2026-10-29).
// SyncedCareerStore 를 가짜 로컬·가짜 클라우드(계정 user_metadata 흉내)로 돌린다. 실제 Supabase 는 쓰지 않는다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/cloud-reset-sync.png 1280 720 검증기록/probe/cloud-reset-sync.setup.js 100
(async () => {
  const checks = {};
  const info = {};
  try {
    for (let t = 0; t < 400 && !window.__pbl?.roster; t++) await new Promise((r) => setTimeout(r, 50));
    const { SyncedCareerStore } = await import('/src/app/cloudSave.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const make = (name) => createStarterCareer(name, byKey.get('0001'));
    // 계정 하나 = 클라우드 행 + 초기화 기록 (기기들이 함께 본다)
    const account = { row: null, revision: 0, resetIds: [], uploads: 0 };
    const remote = {
      async list() { return []; },
      async load() { return account.row ? { career: account.row, revision: account.revision, updatedAt: account.row.updatedAt } : null; },
      async save(career) { account.row = career; account.revision += 1; account.uploads += 1; return { career, revision: account.revision, updatedAt: career.updatedAt }; },
      async delete() { account.row = null; },
      async resetSaveIds() { return [...account.resetIds]; },
      async addResetSaveIds(ids) { account.resetIds = [...account.resetIds.filter((id) => !ids.includes(id)), ...ids]; },
    };
    const device = () => {
      const box = { career: null };
      const local = {
        async list() { return []; },
        async load() { return box.career; },
        async save(career) { box.career = career; },
        async delete() { box.career = null; },
      };
      return { box, store: new SyncedCareerStore(local, remote, null, 0) };
    };
    const A = device();
    const B = device();
    // 둘 다 같은 옛 세이브를 가지고 있었다
    const old = make('옛날');
    await A.store.save(old);
    B.box.career = { ...account.row };
    info.oldId = old.saveId;
    // A 에서 초기화
    await A.store.delete(0);
    checks.aLocalGone = A.box.career === null;
    checks.cloudGone = account.row === null;
    checks.idRecorded = account.resetIds.includes(old.saveId);
    // B 접속: 옛 로컬 캐시를 올리지 않고 버린다
    const uploadsBefore = account.uploads;
    const bResult = await B.store.sync(0);
    checks.bGetsNothing = bResult === null;
    checks.bLocalDropped = B.box.career === null;
    checks.bNoUpload = account.uploads === uploadsBefore && account.row === null;
    // 이미 되살아난 클라우드 행(이 수정 전)도 버린다
    account.row = { ...old };
    const cResult = await device().store.sync(0);
    checks.resurrectedRowDropped = cResult === null && account.row === null;
    // A 가 초기화 뒤 새로 시작한 세이브는 그대로 올라가고, B 도 받는다
    localStorage.removeItem('pbl.save-reset-pending');
    const fresh = make('새로');
    await A.store.save(fresh);
    checks.newSaveUploaded = account.row?.saveId === fresh.saveId;
    const bNew = await B.store.sync(0);
    checks.bGetsNewSave = bNew?.saveId === fresh.saveId;
    // 다른 세이브(가져온 게스트 등)는 건드리지 않는다
    const D = device();
    const guest = make('게스트');
    D.box.career = guest;
    account.row = null;
    const dResult = await D.store.sync(0);
    checks.otherSaveKept = dResult?.saveId === guest.saveId && account.row?.saveId === guest.saveId;
    // 초기화 기록을 못 읽어도(오프라인 등) 예전처럼 동작
    const brokenRemote = { ...remote, resetSaveIds: async () => { throw new Error('offline'); } };
    const E = { career: guest };
    const eStore = new SyncedCareerStore({ async load() { return E.career; }, async save(c) { E.career = c; }, async delete() { E.career = null; }, async list() { return []; } }, brokenRemote, null, 0);
    checks.readFailFallsBack = (await eStore.sync(0))?.saveId === guest.saveId;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
