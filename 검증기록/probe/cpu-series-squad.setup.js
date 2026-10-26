// 다전제 CPU 스쿼드 조정 (2026-10-26): CPU 가 진 판 다음엔 내 출전 포켓몬에 상성 카운터 3마리, 이긴/비긴 판 다음엔 그대로.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/cpu-series-squad.png 1280 720 검증기록/probe/cpu-series-squad.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { cpuSeriesSquad } = await import('/src/app/cpuSeriesSquad.ts');
    const ko = (key) => byKey.get(key)?.ko;
    // CPU 6마리: 파이리 · 꼬부기 · 이상해씨 · 피카츄 · 꼬마돌 · 구구 (모두 Lv.20)
    const members = ['0004', '0007', '0001', '0025', '0074', '0016'].map((species) => ({ species, level: 20 }));
    const initial = members.slice(0, 3);
    const fire = ['0004', '0037', '0077']; // 내가 낸 불꽃 3마리 (파이리 · 식스테일 · 포니타)
    const names = (squad) => squad.map((m) => ko(m.species));

    // 1판: 기록 없음 → 1판 스쿼드 그대로
    const g1 = cpuSeriesSquad(members, initial, [], byKey);
    checks.firstGameInitial = JSON.stringify(g1) === JSON.stringify(initial);
    // CPU 가 이김(L) → 그대로
    const keep = cpuSeriesSquad(members, initial, [{ result: 'L', playerSpecies: fire }], byKey);
    checks.keepAfterCpuWin = JSON.stringify(keep) === JSON.stringify(initial);
    // 비김(D) → 그대로
    checks.keepAfterDraw = JSON.stringify(cpuSeriesSquad(members, initial, [{ result: 'D', playerSpecies: fire }], byKey)) === JSON.stringify(initial);
    // CPU 가 짐(W) → 불꽃 카운터: 꼬부기·꼬마돌 포함, 이상해씨 빠짐, 선봉은 파이리에게 강한 쪽
    const counter = cpuSeriesSquad(members, initial, [{ result: 'W', playerSpecies: fire }], byKey);
    info.counter = names(counter);
    checks.counterHasWaterRock = counter.some((m) => m.species === '0007') && counter.some((m) => m.species === '0074');
    checks.counterDropsGrass = !counter.some((m) => m.species === '0001');
    checks.counterSize3 = counter.length === 3 && new Set(counter.map((m) => m.species)).size === 3;
    checks.leadBeatsPlayerLead = ['0007', '0074'].includes(counter[0].species);
    // 그다음 판에 CPU 가 이기면 바꾼 스쿼드를 유지
    const kept = cpuSeriesSquad(members, initial, [{ result: 'W', playerSpecies: fire }, { result: 'L', playerSpecies: ['0007', '0008', '0009'] }], byKey);
    checks.keepCounterAfterWin = JSON.stringify(kept) === JSON.stringify(counter);
    // 내가 물 3마리로 또 이기면(W) → 풀·전기 쪽으로 다시 바꿈
    const water = ['0007', '0054', '0060'];
    const counter2 = cpuSeriesSquad(members, initial, [{ result: 'W', playerSpecies: fire }, { result: 'W', playerSpecies: water }], byKey);
    info.counter2 = names(counter2);
    checks.recounterVsWater = counter2.some((m) => m.species === '0001') && counter2.some((m) => m.species === '0025') && !counter2.some((m) => m.species === '0004');
    // 레벨이 너무 낮으면 상성이 좋아도 덜 고른다
    const lowRock = members.map((m) => (m.species === '0074' ? { ...m, level: 5 } : m));
    const counter3 = cpuSeriesSquad(lowRock, initial, [{ result: 'W', playerSpecies: fire }], byKey);
    info.counterLowRock = names(counter3);
    checks.levelMatters = !counter3.some((m) => m.species === '0074');
    // 기권(내 출전 기록 없음)이면 그대로
    checks.forfeitNoTeam = JSON.stringify(cpuSeriesSquad(members, initial, [{ result: 'W', playerSpecies: [] }], byKey)) === JSON.stringify(initial);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
