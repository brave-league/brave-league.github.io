// 로그인이 풀린 기기 (2026-11-05 Supabase 장애 뒤: 토큰 갱신 실패로 세션을 잃은 기기가 20초마다 로그인 없이
// career_saves 를 읽어 42501 오류를 쌓았다). src/app/cloudSave.ts SignedOutError · SyncedCareerStore.onSignedOut.
//  1) 세션이 없으면 SupabaseCareerStore 가 서버에 요청하지 않고 SignedOutError (fetch 0번)
//  2) 풀린 동안 계속 플레이 → 로컬에는 저장, 서버는 그대로, onSignedOut 은 불린다
//  3) 다시 로그인(새 페이지의 sync) → 이 기기의 더 최근 진행이 서버에 올라간다 (진행 유지)
//  4) 풀린 동안 다른 기기가 서버에 저장했으면 → 서버 쪽을 따르고 이 기기 진행은 백업 칸(9)에 남는다
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/cloud-signed-out.png 1280 720 검증기록/probe/cloud-signed-out.setup.js 200
(async () => {
  const { SyncedCareerStore, SupabaseCareerStore, SignedOutError, LOCAL_BACKUP_SLOT } = await import('/src/app/cloudSave.ts');
  const { LocalCareerStore } = await import('/src/app/save.ts');
  const { createCareer } = await import('/src/app/career.ts');
  const { supabase } = await import('/src/app/supabase.ts');
  const checks = {};
  const info = {};
  const done = () => ({ checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) });
  try {
    // 1) 실제 Supabase 저장소: 세션 없음 → 요청 없이 SignedOutError
    if (supabase) {
      const realGetSession = supabase.auth.getSession.bind(supabase.auth);
      const realFetch = window.fetch;
      let restCalls = 0;
      window.fetch = (input, init) => {
        if (String(input?.url ?? input).includes('career_saves')) restCalls++;
        return realFetch(input, init);
      };
      supabase.auth.getSession = async () => ({ data: { session: null }, error: null });
      const store = new SupabaseCareerStore();
      const errs = [];
      for (const call of [() => store.head(0), () => store.load(0), () => store.list(), () => store.save(createCareer({ playerName: '하나', now: new Date() }), 0, 0)]) {
        errs.push(await call().then(() => 'ok', (e) => (e instanceof SignedOutError ? 'signedOut' : String(e))));
      }
      supabase.auth.getSession = realGetSession;
      window.fetch = realFetch;
      info.real = { errs, restCalls };
      checks.realNoRequest = restCalls === 0 && errs.every((e) => e === 'signedOut');
    } else {
      info.real = 'supabase 설정 없음 — 건너뜀';
    }

    class FakeRemote {
      constructor() { this.rows = new Map(); this.out = false; this.calls = 0; }
      gate() { this.calls++; if (this.out) throw new SignedOutError(); }
      async list() { this.gate(); return []; }
      async load(slot = 0) { this.gate(); return this.rows.get(slot) ?? null; }
      async head(slot = 0) {
        this.gate();
        const r = this.rows.get(slot);
        return r ? { revision: r.revision, saveId: r.career.saveId, careerUpdatedAt: r.career.updatedAt } : null;
      }
      async save(career, slot = 0) {
        this.gate();
        const cur = this.rows.get(slot) ?? null;
        const row = { career, revision: cur ? cur.revision + 1 : 0, updatedAt: career.updatedAt };
        this.rows.set(slot, row);
        return row;
      }
      async delete(slot = 0) { this.gate(); this.rows.delete(slot); }
    }
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const run = async (tag, otherDeviceSaves) => {
      const key = `pbl-signed-out-${tag}-${Date.now()}`;
      const remote = new FakeRemote();
      const local = new LocalCareerStore(key);
      const start = createCareer({ playerName: '하나', now: new Date() });
      remote.rows.set(0, { career: start, revision: 0, updatedAt: start.updatedAt });
      const a = new SyncedCareerStore(local, remote, key, 0);
      let signedOut = 0;
      a.onSignedOut = () => signedOut++;
      let cur = await a.sync(0);
      cur = { ...cur, player: { ...cur.player, money: 1000 } };
      await a.save(cur, 0);
      const revBefore = remote.rows.get(0).revision;
      // 로그인 풀림 → 계속 플레이
      remote.out = true;
      for (let i = 1; i <= 3; i++) {
        await wait(5);
        cur = { ...cur, player: { ...cur.player, money: 1000 + i * 111 } };
        await a.save(cur, 0);
      }
      const localMoney = (await local.load(0))?.player.money;
      const r = { signedOut, revBefore, serverRev: remote.rows.get(0).revision, localMoney };
      if (otherDeviceSaves) {
        await wait(5);
        const other = { ...remote.rows.get(0).career, player: { ...remote.rows.get(0).career.player, money: 7, name: '다른기기' }, updatedAt: new Date(Date.now() + 5000).toISOString() };
        remote.rows.set(0, { career: other, revision: remote.rows.get(0).revision + 1, updatedAt: other.updatedAt });
      }
      // 다시 로그인: 새 페이지(새 저장소 객체, 같은 계정 캐시)에서 sync
      remote.out = false;
      const b = new SyncedCareerStore(new LocalCareerStore(key), remote, key, 0);
      const after = await b.sync(0);
      r.afterMoney = after?.player.money;
      r.serverMoney = remote.rows.get(0).career.player.money;
      r.serverName = remote.rows.get(0).career.player.name;
      r.backupMoney = (await local.load(LOCAL_BACKUP_SLOT))?.player.money ?? null;
      return r;
    };
    const s = await run('a', false);
    info.signedOut = s;
    checks.notifiedWhileOut = s.signedOut >= 1;
    checks.serverUntouchedWhileOut = s.serverRev === s.revBefore;
    checks.localKeptWhileOut = s.localMoney === 1333;
    checks.reloginUploads = s.serverMoney === 1333 && s.afterMoney === 1333;

    const o = await run('b', true);
    info.otherDevice = o;
    checks.otherDeviceKept = o.serverName === '다른기기' && o.afterMoney === 7;
    checks.myProgressBackedUp = o.backupMoney === 1333;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return done();
})();
