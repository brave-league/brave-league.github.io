// 저장 전 확인을 가벼운 조회(head)로 (2026-11-02, Supabase egress 초과 · src/app/cloudSave.ts pushNow).
// 메모리 가짜 서버로: 평소 저장은 head 만 부르고 세이브 전체(load)는 받지 않는다 / 다른 기기가 저장했거나 다른 세이브로 바뀌었을 때만 load 해서
// 이 기기를 멈추고 서버 쪽을 내려 둔다 (예전과 같은 결과) / head 가 없는 서버는 예전처럼 load 로 확인한다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/cloud-head.png 1280 720 검증기록/probe/cloud-head.setup.js 200
(async () => {
  const { SyncedCareerStore } = await import('/src/app/cloudSave.ts');
  const { LocalCareerStore } = await import('/src/app/save.ts');
  const { createCareer } = await import('/src/app/career.ts');
  const checks = {};
  const info = {};
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  try {
    class FakeRemote {
      constructor(withHead) {
        this.rows = new Map();
        this.loads = 0;
        this.heads = 0;
        if (!withHead) this.head = undefined;
      }
      async list() { return []; }
      async load(slot = 0) {
        this.loads++;
        return this.rows.get(slot) ?? null;
      }
      async head(slot = 0) {
        this.heads++;
        const r = this.rows.get(slot);
        return r ? { revision: r.revision, saveId: r.career.saveId, careerUpdatedAt: r.career.updatedAt } : null;
      }
      async save(career, slot = 0) {
        const current = this.rows.get(slot) ?? null;
        const row = { career, revision: current ? current.revision + 1 : 0, updatedAt: career.updatedAt };
        this.rows.set(slot, row);
        return row;
      }
      async delete(slot = 0) { this.rows.delete(slot); }
    }
    const name = (s) => `pbl-cloud-head-${s}-${Date.now()}`;

    // 1) head 있는 서버: sync 뒤 저장 5번
    const remote = new FakeRemote(true);
    const local = new LocalCareerStore(name('a'));
    const career = createCareer({ playerName: '하나', now: new Date() });
    remote.rows.set(0, { career, revision: 0, updatedAt: career.updatedAt });
    const synced = new SyncedCareerStore(local, remote, null, 0);
    let current = await synced.sync(0);
    const loadsAfterSync = remote.loads;
    for (let i = 0; i < 5; i++) {
      current = { ...current, player: { ...current.player, money: current.player.money + 100 } };
      await synced.save(current, 0);
    }
    info.normal = { loadsAfterSync, loads: remote.loads, heads: remote.heads, revision: remote.rows.get(0).revision };
    checks.headUsed = remote.heads === 5;
    checks.noFullDownload = remote.loads === loadsAfterSync;
    checks.uploaded = remote.rows.get(0).revision === 5 && remote.rows.get(0).career.player.money === current.player.money;

    // 2) 다른 기기가 저장했다 → 올리지 않고, 그때만 load 해서 서버 쪽을 내려 둔다
    const other = { ...remote.rows.get(0).career, player: { ...remote.rows.get(0).career.player, name: '다른기기' }, updatedAt: new Date(Date.now() + 1000).toISOString() };
    remote.rows.set(0, { career: other, revision: 6, updatedAt: other.updatedAt });
    const loadsBefore = remote.loads;
    await synced.save({ ...current, player: { ...current.player, money: 1 } }, 0);
    info.elsewhere = { loads: remote.loads - loadsBefore, server: remote.rows.get(0).career.player.name, local: (await local.load(0))?.player.name };
    checks.elsewhereNotOverwritten = remote.rows.get(0).career.player.name === '다른기기' && remote.rows.get(0).revision === 6;
    checks.elsewhereLoadedOnce = remote.loads - loadsBefore === 1;
    checks.elsewhereLocalReplaced = (await local.load(0))?.player.name === '다른기기';

    // 2) 에서 저장이 멈췄다 — 같은 페이지에서 3·4 를 돌리려고 끊김 상태를 푼다 (개발 서버 전용)
    const session = await import('/src/app/playSession.ts');
    session.resetPlaySessionForTests();
    info.resumable = !session.isSavingStopped();

    // 3) 서버가 다른 세이브로 바뀌었다 (다른 기기에서 게스트 세이브 이전)
    const remote3 = new FakeRemote(true);
    const local3 = new LocalCareerStore(name('c'));
    const mine = createCareer({ playerName: '내세이브', now: new Date() });
    remote3.rows.set(0, { career: mine, revision: 0, updatedAt: mine.updatedAt });
    const synced3 = new SyncedCareerStore(local3, remote3, null, 0);
    let cur3 = await synced3.sync(0);
    const moved = createCareer({ playerName: '옮긴세이브', now: new Date(Date.now() + 2000) });
    remote3.rows.set(0, { career: moved, revision: 1, updatedAt: moved.updatedAt });
    cur3 = { ...cur3, player: { ...cur3.player, money: 5 } };
    await synced3.save(cur3, 0);
    info.replaced = { server: remote3.rows.get(0).career.player.name, local: (await local3.load(0))?.player.name, heads: remote3.heads };
    checks.replacedNotOverwritten = info.resumable && remote3.rows.get(0).career.player.name === '옮긴세이브' && remote3.rows.get(0).revision === 1;
    session.resetPlaySessionForTests();

    // 4) head 가 없는 서버는 예전처럼 load 로 확인하고 올린다
    const remote4 = new FakeRemote(false);
    const local4 = new LocalCareerStore(name('d'));
    const c4 = createCareer({ playerName: '옛서버', now: new Date() });
    remote4.rows.set(0, { career: c4, revision: 0, updatedAt: c4.updatedAt });
    const synced4 = new SyncedCareerStore(local4, remote4, null, 0);
    let cur4 = await synced4.sync(0);
    const l4 = remote4.loads;
    cur4 = { ...cur4, player: { ...cur4.player, money: 7 } };
    await synced4.save(cur4, 0);
    info.fallback = { loads: remote4.loads - l4, revision: remote4.rows.get(0).revision };
    checks.fallbackLoad = remote4.loads - l4 === 1 && remote4.rows.get(0).career.player.money === 7;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
