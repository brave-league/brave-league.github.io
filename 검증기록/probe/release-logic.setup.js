// 놓아주기 규칙 (2026-10-29, src/app/release.ts) — 세이브 계산만으로.
// ① 박스의 포켓몬(지닌 도구)을 놓아주면: owned·박스 칸·리그 등록·퇴원 대기에서 빠지고 도구는 가방으로, 다른 포켓몬은 그대로
// ② 막기: 스타팅(진화해도 · starterId 없는 옛 세이브는 첫 포켓몬) · 합체한 포켓몬 · 리그 로스터/벤치(정규시즌·프리시즌 미리 등록) ·
//    탐험중 · 입원중 · 목장에 있는 포켓몬
// ③ 놓아준 id 가 남아 있는 친선전·결승 스쿼드 기록을 읽어도 문제없음 (없는 포켓몬은 건너뜀)
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/release-logic.png 1280 720 검증기록/probe/release-logic.setup.js 100
(async () => {
  const checks = {};
  const info = {};
  try {
    for (let t = 0; t < 400 && !window.__pbl?.roster; t++) await new Promise((r) => setTimeout(r, 50));
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { releaseMon, releaseBlock, starterIdOf, STARTER_RELEASE_MESSAGE } = await import('/src/app/release.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const { friendlySquad } = await import('/src/app/friendly.ts');
    const { finalSquad } = await import('/src/app/leagueFinal.ts');
    const base = createStarterCareer('놓아주기', byKey.get('0004'));
    const starter = base.owned[0];
    const mk = (key, level) => createWildOwned(byKey.get(key), level);
    const pikachu = mk('0025', 20);
    const mew = { ...mk('0151', 30), item: 'leftovers' };
    const celebi = mk('0251', 30);
    const eevee = mk('0133', 20);
    let c = {
      ...base,
      owned: [...base.owned, pikachu, mew, celebi, eevee],
      party: [pikachu.id, eevee.id],
      boxes: [[starter.id, mew.id, celebi.id, ...Array(27).fill('')]],
      flags: { ...base.flags, starterId: starter.id, [`friendlySquad:${base.player.season}`]: `${mew.id},${pikachu.id}`, [`leagueFinalSquad:${base.player.season}`]: `${mew.id},${pikachu.id}` },
      inventory: { leftovers: 1 },
      pendingNormalDischarges: [mew.id],
      leagueEntry: { season: 99, joined: true, roster: [mew.id], bench: [] },
    };
    // ① 놓아주기
    const r = releaseMon(c, mew.id);
    checks.released = !('error' in r);
    const n = r.career;
    checks.ownedGone = !n.owned.some((m) => m.id === mew.id) && n.owned.length === c.owned.length - 1;
    checks.boxSlotEmpty = n.boxes[0][1] === '' && n.boxes[0][0] === starter.id && n.boxes[0][2] === celebi.id;
    checks.itemBack = r.item === 'leftovers' && n.inventory.leftovers === 2;
    checks.listsClean = !n.pendingNormalDischarges.includes(mew.id) && !n.leagueEntry.roster.includes(mew.id);
    checks.othersKept = n.owned.some((m) => m.id === celebi.id) && n.party.join() === c.party.join();
    // ③ 남은 스쿼드 기록
    const ranchMons = n.party.map((id) => n.owned.find((m) => m.id === id));
    info.friendly = friendlySquad(n, ranchMons).map((m) => m.id === pikachu.id ? 'pikachu' : m.id);
    info.final = finalSquad(n, ranchMons).map((id) => (id === pikachu.id ? 'pikachu' : id));
    checks.squadsSkipReleased = info.friendly.join() === 'pikachu' && info.final.join() === 'pikachu';
    // ② 막기
    checks.blockStarter = releaseBlock(c, starter.id) === STARTER_RELEASE_MESSAGE;
    // 진화해도 (같은 id, 종만 바뀜)
    const evolved = { ...c, owned: c.owned.map((m) => (m.id === starter.id ? { ...m, speciesKey: '0006' } : m)) };
    checks.blockEvolvedStarter = releaseBlock(evolved, starter.id) === STARTER_RELEASE_MESSAGE;
    // starterId 가 없는 옛 세이브: 첫 포켓몬
    const old = { ...c, flags: { ...c.flags } };
    delete old.flags.starterId;
    checks.oldSaveStarter = starterIdOf(old) === starter.id && releaseBlock(old, starter.id) === STARTER_RELEASE_MESSAGE;
    // 합체
    const fused = { ...c, owned: c.owned.map((m) => (m.id === celebi.id ? { ...m, fusedWith: mk('0896', 30) } : m)) };
    checks.blockFused = /분리한 뒤/.test(releaseBlock(fused, celebi.id) ?? '');
    // 리그 등록: 정규시즌(여름 2)·프리시즌(봄 1에 다가올 2를 미리 등록)
    const regular = { ...c, player: { ...c.player, season: 2 }, leagueEntry: { season: 2, joined: true, roster: [], bench: [celebi.id] } };
    checks.blockRosterRegular = /로스터/.test(releaseBlock(regular, celebi.id) ?? '');
    const pre = { ...c, player: { ...c.player, season: 1, day: 14 }, leagueEntry: { season: 2, joined: true, roster: [celebi.id], bench: [] } };
    checks.blockRosterPreseason = /로스터/.test(releaseBlock(pre, celebi.id) ?? '');
    const notJoined = { ...pre, leagueEntry: { ...pre.leagueEntry, joined: false } };
    checks.notJoinedFree = releaseBlock(notJoined, celebi.id) === null;
    // 탐험·입원
    const busy = { ...c, owned: c.owned.map((m) => (m.id === celebi.id ? { ...m, hospitalTurns: 2 } : m)), explorations: [{ kind: 'simple', monId: mew.id, season: 1, departDay: 1, returnDay: 3 }] };
    checks.blockHospital = /입원/.test(releaseBlock(busy, celebi.id) ?? '');
    checks.blockExploring = /탐험/.test(releaseBlock(busy, mew.id) ?? '');
    // 목장
    checks.blockRanch = /박스에 있는/.test(releaseBlock(c, pikachu.id) ?? '');
    checks.errorPath = 'error' in releaseMon(c, starter.id);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
