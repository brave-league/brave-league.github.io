// 2026-11-05 Supabase egress 초과: 로그인 sync 가 이 기기 캐시와 서버 세이브가 같으면(같은 saveId·updatedAt) 세이브 전체를 받지 않는다.
// 메모리 가짜 서버로 load(전체) · head(숫자만) 횟수를 센다.
//  - 같다 → head 1번, load 0번, 그대로 로컬 / 이어서 저장하면 정상으로 올라간다 (revision 맞춤)
//  - 다른 기기가 저장(서버가 더 최근) → load 해서 서버 쪽을 받는다
//  - 로컬이 더 최근(못 올린 진행) → load 하고 로컬을 올린다
//  - 서버가 다른 세이브(saveId) → load 해서 서버 쪽을 따른다
//  - 로컬 캐시 없음 → load (head 를 부르지 않는다)
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/cloud-login-skip.png 1280 720 검증기록/probe/cloud-login-skip.setup.js 200
(async () => {
  const { SyncedCareerStore } = await import('/src/app/cloudSave.ts');
  const { LocalCareerStore } = await import('/src/app/save.ts');
  const { createCareer, withUpdatedAt } = await import('/src/app/career.ts');
  const checks = {};
  const info = {};
  try {
    class FakeRemote {
      constructor() { this.rows = new Map(); this.loads = 0; this.heads = 0; this.saves = 0; }
      async list() { return []; }
      async load(slot = 0) { this.loads++; return this.rows.get(slot) ?? null; }
      async head(slot = 0) {
        this.heads++;
        const r = this.rows.get(slot);
        return r ? { revision: r.revision, saveId: r.career.saveId, careerUpdatedAt: r.career.updatedAt } : null;
      }
      async save(career, slot = 0, expected) {
        this.saves++;
        const current = this.rows.get(slot) ?? null;
        if (expected !== undefined && (current?.revision ?? null) !== expected) throw new Error(`revision ${expected} != ${current?.revision}`);
        const row = { career, revision: current ? current.revision + 1 : 0, updatedAt: career.updatedAt };
        this.rows.set(slot, row);
        return row;
      }
      async delete(slot = 0) { this.rows.delete(slot); }
    }
    const later = (c, ms, money = 0) => ({ ...c, updatedAt: new Date(Date.parse(c.updatedAt) + ms).toISOString(), player: { ...c.player, money: c.player.money + money } });
    const fresh = async (key) => {
      const remote = new FakeRemote();
      const local = new LocalCareerStore(`pbl-login-skip-${key}-${Date.now()}`);
      const career = createCareer({ playerName: '하나', now: new Date() });
      remote.rows.set(0, { career, revision: 3, updatedAt: career.updatedAt });
      return { remote, local, career };
    };
    // 1) 같다
    {
      const { remote, local, career } = await fresh('same');
      await local.save(career, 0);
      const synced = new SyncedCareerStore(local, remote, null, 0);
      const got = await synced.sync(0);
      info.same = { loads: remote.loads, heads: remote.heads };
      checks.sameSkipsLoad = remote.loads === 0 && remote.heads === 1 && got?.saveId === career.saveId;
      await synced.save(later(career, 1000, 50), 0);
      checks.sameThenSaveUploads = remote.saves === 1 && remote.rows.get(0).revision === 4 && remote.rows.get(0).career.player.money === career.player.money + 50;
    }
    // 2) 서버가 더 최근 (다른 기기가 저장)
    {
      const { remote, local, career } = await fresh('remote-newer');
      await local.save(career, 0);
      const newer = later(career, 5000, 300);
      remote.rows.set(0, { career: newer, revision: 4, updatedAt: newer.updatedAt });
      const got = await new SyncedCareerStore(local, remote, null, 0).sync(0);
      checks.remoteNewerLoads = remote.loads === 1 && got?.player.money === newer.player.money;
    }
    // 3) 로컬이 더 최근
    {
      const { remote, local, career } = await fresh('local-newer');
      const newer = later(career, 5000, 700);
      await local.save(newer, 0);
      const got = await new SyncedCareerStore(local, remote, null, 0).sync(0);
      checks.localNewerUploads = remote.loads === 1 && remote.saves === 1 && remote.rows.get(0).career.player.money === newer.player.money && got?.player.money === newer.player.money;
    }
    // 4) 서버가 다른 세이브
    {
      const { remote, local, career } = await fresh('other-save');
      await local.save(career, 0);
      const other = createCareer({ playerName: '둘', now: new Date() });
      remote.rows.set(0, { career: other, revision: 9, updatedAt: other.updatedAt });
      const got = await new SyncedCareerStore(local, remote, null, 0).sync(0);
      checks.otherSaveFollowsServer = remote.loads === 1 && got?.saveId === other.saveId;
    }
    // 5) 로컬 캐시 없음
    {
      const { remote, local, career } = await fresh('no-local');
      const got = await new SyncedCareerStore(local, remote, null, 0).sync(0);
      checks.noLocalLoads = remote.loads === 1 && remote.heads === 0 && got?.saveId === career.saveId;
    }
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
