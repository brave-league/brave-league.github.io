// 동시 실행 방지 — 저장 번호 확인 (2026-10-29). 브라우저(개발 서버 http://127.0.0.1:5173) 콘솔에서 fetch→eval 로 돌린다.
// 가짜 서버 하나를 기기 A·B(각자 계정 로컬 캐시)가 같이 쓰게 해 '같은 세이브를 두 곳에서' 흉내 낸다.
// 탭 두 개·실제 Supabase Realtime 확인은 검증기록/README.md 에 적은 대로 내장 브라우저 탭으로 따로 했다.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let t = 0; t < 600 && !window.__pbl?.roster; t++) await wait(50);
  const { LocalCareerStore } = await import('/src/app/save.ts');
  const { SyncedCareerStore, SaveConflictError } = await import('/src/app/cloudSave.ts');
  const { resetPlaySessionForTests: resetPlay, isSavingStopped } = await import('/src/app/playSession.ts');
  const { GuestCareerStore } = await import('/src/app/guestTransfer.ts');
  const { createStarterCareer } = await import('/src/app/career.ts');
  const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
  const checks = {};
  const info = {};
  let n = 0;
  const db = () => `pbl-test-cc-${Date.now()}-${n++}`;
  const named = (c, name, money) => ({ ...c, player: { ...c.player, name, money: money ?? c.player.money } });

  /** 메모리 가짜 서버. lostReply: 다음 저장은 서버엔 들어가지만 응답이 끊긴다 */
  function fakeRemote(init) {
    const rows = new Map();
    if (init) rows.set(0, { career: init, revision: 0, updatedAt: init.updatedAt });
    const r = { rows, lostReply: false, failNext: false, async list() { return []; },
      async load(s) { return rows.get(s) ?? null; },
      async save(career, s = 0, expected) {
        if (r.failNext) { r.failNext = false; throw new Error('offline'); }
        const cur = rows.get(s);
        if ((cur?.revision ?? null) !== (expected ?? null)) throw new SaveConflictError(cur ?? null);
        const row = { career, revision: (cur?.revision ?? -1) + 1, updatedAt: new Date().toISOString() };
        rows.set(s, row);
        if (r.lostReply) { r.lostReply = false; throw new Error('응답 끊김'); }
        return row;
      },
      async delete(s) { rows.delete(s); }, async resetSaveIds() { return []; }, async addResetSaveIds() {} };
    return r;
  }
  function device(remote, key) {
    const local = new LocalCareerStore(db());
    const store = new SyncedCareerStore(local, remote, key ?? null);
    store.stale = 0;
    store.onReplaced = () => store.stale++;
    return { local, store };
  }
  const base = createStarterCareer('하나', byKey.get('0004'), new Date(Date.now() - 60000), 'female');

  // 1) 기기 A·B 가 같은 세이브: A 저장 → B 저장은 덮어쓰지 않고 멈춤, B 의 진행은 B 의 백업 칸, B 캐시는 A 세이브
  {
    resetPlay();
    const remote = fakeRemote(base);
    const A = device(remote);
    const B = device(remote);
    await A.store.sync();
    await B.store.sync();
    await A.store.save(named(base, '하나', 111));
    await B.store.save(named(base, '하나', 222));
    info.two = { remoteMoney: remote.rows.get(0).career.player.money, bStale: B.store.stale, stopped: isSavingStopped(),
      bCache: (await B.local.load(0))?.player.money, bBackup: (await B.local.load(9))?.player.money };
    checks.twoDevicesSecondStops = remote.rows.get(0).career.player.money === 111 && B.store.stale === 1 && isSavingStopped()
      && info.two.bCache === 111 && info.two.bBackup === 222;
    // 멈춘 뒤 저장은 서버·캐시에 안 쓰고 백업 칸에만
    await B.store.save(named(base, '하나', 333));
    checks.afterStopBackupOnly = remote.rows.get(0).career.player.money === 111 && (await B.local.load(0)).player.money === 111
      && (await B.local.load(9)).player.money === 333;
  }

  // 2) 혼자 하는데 응답만 끊김 → 다음 저장을 남의 저장으로 보지 않는다
  {
    resetPlay();
    const remote = fakeRemote(base);
    const A = device(remote);
    await A.store.sync();
    remote.lostReply = true;
    await A.store.save(named(base, '하나', 10));
    await A.store.save(named(base, '하나', 20));
    checks.lostReplyNotStale = A.store.stale === 0 && !isSavingStopped() && remote.rows.get(0).career.player.money === 20;
  }

  // 3) 저장을 겹쳐 불러도(기다리지 않음) 한 줄로 올려 남의 저장으로 오판하지 않는다
  {
    resetPlay();
    const remote = fakeRemote(base);
    const A = device(remote);
    await A.store.sync();
    await Promise.all([1, 2, 3, 4, 5].map((m) => A.store.save(named(base, '하나', m))));
    checks.concurrentSavesNotStale = A.store.stale === 0 && !isSavingStopped() && remote.rows.get(0).career.player.money === 5
      && remote.rows.get(0).revision === 5;
  }

  // 4) 오프라인 진행(못 올림) + 그 사이 다른 기기 저장 → 다음 동기화는 서버를 따르고 이 기기 진행은 백업 칸
  {
    resetPlay();
    const remote = fakeRemote(base);
    const key = `test-cc-${Date.now()}`;
    const A = device(remote, key);
    await A.store.sync();
    remote.failNext = true;
    await A.store.save(named(base, '하나', 77)); // 못 올림 → 캐시만 77
    // 다른 기기가 저장
    const row = remote.rows.get(0);
    remote.rows.set(0, { career: { ...named(base, '하나', 555), updatedAt: new Date(Date.now() - 1000).toISOString() }, revision: row.revision + 1, updatedAt: new Date(Date.now() - 1000).toISOString() });
    // 새로고침 뒤처럼 새 저장소(같은 syncKey · 같은 로컬 캐시)
    const A2 = new SyncedCareerStore(A.local, remote, key);
    const got = await A2.sync();
    checks.offlineVsOtherRemoteWins = got?.player.money === 555 && (await A.local.load(0)).player.money === 555
      && (await A.local.load(9))?.player.money === 77 && remote.rows.get(0).career.player.money === 555;
    localStorage.removeItem(`pbl.sync-mark.${key}.0`);
  }

  // 5) 오프라인 진행 + 다른 기기 없음 → 다음 동기화가 이 기기 진행을 올린다
  {
    resetPlay();
    const remote = fakeRemote(base);
    const key = `test-cc-${Date.now()}-b`;
    const A = device(remote, key);
    await A.store.sync();
    remote.failNext = true;
    await A.store.save(named(base, '하나', 88));
    const A2 = new SyncedCareerStore(A.local, remote, key);
    const got = await A2.sync();
    checks.offlineAloneUploads = got?.player.money === 88 && remote.rows.get(0).career.player.money === 88;
    localStorage.removeItem(`pbl.sync-mark.${key}.0`);
  }

  // 6) 읽고 올리는 사이 다른 곳이 저장(충돌) → 예외 대신 멈춤
  {
    resetPlay();
    const remote = fakeRemote(base);
    const A = device(remote);
    await A.store.sync();
    const realSave = remote.save;
    remote.save = async (career, s, expected) => {
      remote.save = realSave;
      const row = remote.rows.get(0);
      remote.rows.set(0, { ...row, career: named(row.career, '하나', 999), revision: row.revision + 1 });
      return realSave(career, s, expected);
    };
    let threw = false;
    try { await A.store.save(named(base, '하나', 1)); } catch { threw = true; }
    checks.raceStopsNotThrows = !threw && A.store.stale === 1 && remote.rows.get(0).career.player.money === 999;
  }

  // 7) 같은 브라우저: 다른 탭이 주인이 된 뒤 이 탭이 저장하면 끊기고 백업 칸에만
  {
    resetPlay();
    const { claimPlay } = await import('/src/app/playSession.ts');
    const key = `test-tab-${Date.now()}`;
    await claimPlay(key, null, async () => true);
    const gs = new GuestCareerStore(db());
    await gs.save(named(base, '하나', 1));
    localStorage.setItem(`pbl.play-owner.${key}`, 'other-page');
    await gs.save(named(base, '하나', 2));
    checks.tabOwnerChangedStops = isSavingStopped() && (await gs.load(0)).player.money === 1 && (await gs.load(9))?.player.money === 2;
    localStorage.removeItem(`pbl.play-owner.${key}`);
  }

  resetPlay();
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), info };
})();
