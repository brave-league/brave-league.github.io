// 클라우드 세이브 동기화 로직 검증 (실제 Supabase 대신 메모리 가짜 서버 사용).
// 로컬 IndexedDB + SyncedCareerStore의 다운로드/업로드/충돌/게스트 승격을 확인한다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/cloud-sync.png 1280 720 검증기록/probe/cloud-sync.setup.js 200
(async () => {
  const { SyncedCareerStore, SaveConflictError } = await import('/src/app/cloudSave.ts');
  const { LocalCareerStore } = await import('/src/app/save.ts');
  const { createCareer } = await import('/src/app/career.ts');
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };
  const iso = (day) => new Date(Date.UTC(2026, 0, day, 0, 0, 0)).toISOString();

  class FakeRemote {
    constructor() {
      this.rows = new Map();
      this.conflictNext = false;
    }
    async list() {
      return [];
    }
    async load(slot = 0) {
      return this.rows.get(slot) ?? null;
    }
    async save(career, slot = 0, expectedRevision = undefined) {
      if (this.conflictNext) {
        this.conflictNext = false;
        throw new SaveConflictError(this.rows.get(slot) ?? null);
      }
      const current = this.rows.get(slot) ?? null;
      const expected = expectedRevision === undefined ? (current ? current.revision : null) : expectedRevision;
      if (expected === null && current) throw new SaveConflictError(current);
      if (expected !== null && (!current || current.revision !== expected)) {
        throw new SaveConflictError(current);
      }
      const row = {
        career,
        revision: current ? current.revision + 1 : 0,
        updatedAt: career.updatedAt,
      };
      this.rows.set(slot, row);
      return row;
    }
    async delete(slot = 0) {
      this.rows.delete(slot);
    }
  }

  const localName = (suffix) => `pbl-cloud-probe-${suffix}-${Date.now()}`;
  const localA = new LocalCareerStore(localName('download'));
  const remoteA = new FakeRemote();
  const localCareer = createCareer({ playerName: '로컬', now: new Date(iso(1)) });
  const remoteCareer = createCareer({ playerName: '클라우드', now: new Date(iso(2)) });
  await localA.save(localCareer, 0);
  remoteA.rows.set(0, { career: remoteCareer, revision: 3, updatedAt: iso(2) });
  const syncedA = new SyncedCareerStore(localA, remoteA, null, 0);
  const downloaded = await syncedA.sync(0);
  record('download-newer-remote', downloaded?.player.name === '클라우드', {
    player: downloaded?.player.name,
  });
  record('download-written-local', (await localA.load(0))?.player.name === '클라우드', {});

  const localB = new LocalCareerStore(localName('upload'));
  const remoteB = new FakeRemote();
  const localNewer = createCareer({ playerName: '로컬최신', now: new Date(iso(3)) });
  const remoteOlder = createCareer({ playerName: '클라우드옛것', now: new Date(iso(2)) });
  await localB.save(localNewer, 0);
  remoteB.rows.set(0, { career: remoteOlder, revision: 1, updatedAt: iso(2) });
  const syncedB = new SyncedCareerStore(localB, remoteB, null, 0);
  await syncedB.sync(0);
  record('upload-newer-local', remoteB.rows.get(0)?.career.player.name === '로컬최신', {
    player: remoteB.rows.get(0)?.career.player.name,
    revision: remoteB.rows.get(0)?.revision,
  });

  const localC = new LocalCareerStore(localName('only-local'));
  const remoteC = new FakeRemote();
  const onlyLocal = createCareer({ playerName: '로컬만', now: new Date(iso(1)) });
  await localC.save(onlyLocal, 0);
  const syncedC = new SyncedCareerStore(localC, remoteC, null, 0);
  await syncedC.sync(0);
  record('upload-only-local', remoteC.rows.get(0)?.career.player.name === '로컬만', {
    player: remoteC.rows.get(0)?.career.player.name,
  });

  const localD = new LocalCareerStore(localName('only-remote'));
  const remoteD = new FakeRemote();
  const onlyRemote = createCareer({ playerName: '클라우드만', now: new Date(iso(1)) });
  remoteD.rows.set(0, { career: onlyRemote, revision: 0, updatedAt: iso(1) });
  const syncedD = new SyncedCareerStore(localD, remoteD, null, 0);
  await syncedD.sync(0);
  record('download-only-remote', (await localD.load(0))?.player.name === '클라우드만', {});

  const localE = new LocalCareerStore(localName('save'));
  const remoteE = new FakeRemote();
  const syncedE = new SyncedCareerStore(localE, remoteE, null, 0);
  const saveMe = createCareer({ playerName: '저장', now: new Date(iso(1)) });
  await syncedE.save(saveMe, 0);
  record('save-local-and-remote', remoteE.rows.get(0)?.career.player.name === '저장', {
    local: (await localE.load(0))?.player.name,
    remote: remoteE.rows.get(0)?.career.player.name,
  });

  // 2026-10-29 동시 실행 방지: 올리는 사이 다른 곳이 저장(충돌)하면 예외 대신 저장을 멈추고 onReplaced (끊김 화면)
  remoteE.conflictNext = true;
  let replacedSeen = 0;
  syncedE.onReplaced = () => replacedSeen++;
  const { isSavingStopped } = await import('/src/app/playSession.ts');
  await syncedE.save(createCareer({ playerName: '충돌', now: new Date(iso(2)) }), 0);
  record('save-conflict', replacedSeen === 1 && isSavingStopped() && remoteE.rows.get(0)?.career.player.name === '저장', {});

  const guest = new LocalCareerStore(localName('guest'));
  const guestCareer = createCareer({ playerName: '게스트', now: new Date(iso(1)) });
  await guest.save(guestCareer, 0);
  const targetLocal = new LocalCareerStore(localName('target'));
  const targetRemote = new FakeRemote();
  const target = new SyncedCareerStore(targetLocal, targetRemote, null, 0);
  const promoted = await target.promote(guestCareer, 0, false);
  record('promote-guest', targetRemote.rows.get(0)?.career.player.name === '게스트', {
    promoted: promoted.player.name,
  });

  let promoteConflict = false;
  try {
    await target.promote(createCareer({ playerName: '다른 게스트' }), 0, false);
  } catch (error) {
    promoteConflict = error instanceof SaveConflictError;
  }
  record('promote-conflict', promoteConflict, {});

  for (const db of [localA, localB, localC, localD, localE, guest, targetLocal]) {
    await db.delete(0);
  }

  return JSON.stringify({ checks }, null, 2);
})();
