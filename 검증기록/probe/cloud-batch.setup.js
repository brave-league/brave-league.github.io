// 2026-11-03 클라우드 저장 몰아서 올리기 (Supabase Disk IO 경고, src/app/cloudSave.ts SyncedCareerStore).
// 메모리 가짜 서버로 확인한다 (간격은 시험용으로 짧게 300ms):
//  - 몰아 둔 동안 저장 10번 → 로컬은 매번 바로 바뀌고, 서버에는 간격이 지나면 마지막 하나만 한 번 올라간다
//  - 계속 저장해도 첫 저장에서 간격이 지나면 올라간다 (저장할 때마다 미루지 않는다)
//  - flush() 는 기다리지 않고 바로 올린다 / 창을 내리면(visibilitychange hidden) 바로 올린다
//  - 올리기 전에 꺼진 진행은 다음 sync 가 더 최근인 로컬을 올린다 / delete 는 몰아 둔 것을 올리지 않는다
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/cloud-batch.png 1280 720 검증기록/probe/cloud-batch.setup.js 200
(async () => {
  const { SyncedCareerStore, PUSH_DELAY_MS } = await import('/src/app/cloudSave.ts');
  const { LocalCareerStore } = await import('/src/app/save.ts');
  const { createCareer } = await import('/src/app/career.ts');
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const info = {};
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  try {
    class FakeRemote {
      constructor() {
        this.rows = new Map();
        this.saves = 0;
      }
      async list() { return []; }
      async load(slot = 0) { return this.rows.get(slot) ?? null; }
      async head(slot = 0) {
        const r = this.rows.get(slot);
        return r ? { revision: r.revision, saveId: r.career.saveId, careerUpdatedAt: r.career.updatedAt } : null;
      }
      async save(career, slot = 0) {
        this.saves++;
        const current = this.rows.get(slot) ?? null;
        const row = { career, revision: current ? current.revision + 1 : 0, updatedAt: career.updatedAt };
        this.rows.set(slot, row);
        return row;
      }
      async delete(slot = 0) { this.rows.delete(slot); }
    }
    const name = (s) => `pbl-cloud-batch-${s}-${Date.now()}`;
    const DELAY = 300;
    checks.defaultDelay20s = PUSH_DELAY_MS === 20000;
    const setup = async (key) => {
      const remote = new FakeRemote();
      const local = new LocalCareerStore(name(key));
      const career = createCareer({ playerName: '하나', now: new Date() });
      remote.rows.set(0, { career, revision: 0, updatedAt: career.updatedAt });
      const synced = new SyncedCareerStore(local, remote, null, DELAY);
      const current = await synced.sync(0);
      return { remote, local, synced, current };
    };
    const bump = (c, n) => ({ ...c, player: { ...c.player, money: c.player.money + n } });

    // 1) 저장 10번을 몰아서 → 서버에는 한 번, 마지막 것만
    {
      const { remote, local, synced } = await setup('a');
      let { current } = { current: await local.load(0) };
      for (let i = 0; i < 10; i++) {
        current = bump(current, 100);
        await synced.save(current, 0);
      }
      const localNow = await local.load(0);
      checks.localImmediate = localNow.player.money === current.player.money;
      checks.notYetUploaded = remote.saves === 0;
      await wait(DELAY + 200);
      info.batch = { saves: remote.saves, money: remote.rows.get(0).career.player.money, want: current.player.money };
      checks.uploadedOnce = remote.saves === 1;
      checks.uploadedLatest = remote.rows.get(0).career.player.money === current.player.money;
    }
    // 2) 계속 저장해도 간격마다 올라간다
    {
      const { remote, synced, current: start } = await setup('b');
      let current = start;
      const end = performance.now() + DELAY * 2.5;
      while (performance.now() < end) {
        current = bump(current, 1);
        await synced.save(current, 0);
        await wait(40);
      }
      info.continuous = remote.saves;
      checks.notStarvedByDebounce = remote.saves >= 2;
      await synced.flush();
      checks.flushUploadsRest = remote.rows.get(0).career.player.money === current.player.money;
    }
    // 3) flush 는 바로 / 창을 내리면 바로
    {
      const { remote, synced, current } = await setup('c');
      const one = bump(current, 7);
      await synced.save(one, 0);
      await synced.flush();
      checks.flushImmediate = remote.saves === 1 && remote.rows.get(0).career.player.money === one.player.money;
      const two = bump(one, 7);
      await synced.save(two, 0);
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      await wait(100);
      delete document.visibilityState;
      checks.hiddenFlush = remote.saves === 2 && remote.rows.get(0).career.player.money === two.player.money;
      await wait(DELAY + 100);
      checks.noDoubleUpload = remote.saves === 2;
    }
    // 4) 올리기 전에 꺼짐 → 같은 로컬 캐시로 다시 열면 sync 가 더 최근인 로컬을 올린다
    {
      const remote = new FakeRemote();
      const dbName = name('d');
      const career = createCareer({ playerName: '하나', now: new Date() });
      remote.rows.set(0, { career, revision: 0, updatedAt: career.updatedAt });
      const first = new SyncedCareerStore(new LocalCareerStore(dbName), remote, null, 60_000);
      const cur = await first.sync(0);
      const progressed = bump(cur, 555);
      await first.save(progressed, 0);
      checks.closedBeforeUpload = remote.saves === 0;
      // 창이 꺼진 것으로 치고 새 저장소로 다시 연다
      const second = new SyncedCareerStore(new LocalCareerStore(dbName), remote, null, 60_000);
      const synced = await second.sync(0);
      info.reopen = { saves: remote.saves, money: remote.rows.get(0).career.player.money, want: progressed.player.money };
      checks.reopenUploads = remote.saves === 1 && remote.rows.get(0).career.player.money === progressed.player.money && synced.player.money === progressed.player.money;
      // 첫 저장소의 타이머는 sync 를 거치지 않았으니 지워 둔다 (가짜 꺼짐)
      first.flush = async () => {};
    }
    // 5) delete 는 몰아 둔 것을 올리지 않는다
    {
      const { remote, synced, current } = await setup('e');
      await synced.save(bump(current, 9), 0);
      await synced.delete(0);
      await wait(DELAY + 200);
      checks.deleteDropsQueued = !remote.rows.has(0) && remote.saves === 0;
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
