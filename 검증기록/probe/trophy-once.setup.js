// 리그 트로피는 리그마다 한 번만 (2026-10-28 사용자: '트로피는 1번 받으면 재수령 안 되게')
// ① 처음 이기면 1개 + 받은 표시 ② 같은 리그를 또 이기면 그대로 1개 ③ 목장에 놓아(보관함 0) 두어도 다시 안 줌
// ④ 보관함·목장에서 없어져도(팔거나 치움) 표시가 있어 다시 안 줌 ⑤ 표시가 생기기 전 세이브도 가지고 있으면 안 줌
// ⑥ 다른 리그 트로피는 따로 받음 ⑦ 옛 세이브 보충(backfillTrophies)도 받은 표시를 남김
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/trophy-once.png 1280 720 검증기록/probe/trophy-once.setup.js 100
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const decor = await import('/src/app/decor.ts');
    const { TROPHY_ID } = await import('/src/app/furnitureCatalog.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const base = createStarterCareer('트로피', byKey.get('0004'));
    const id = TROPHY_ID.brave;
    const count = (c, key = id) => { const s = decor.decorOf(c); return { owned: s.owned[key] ?? 0, placed: s.placed.filter((p) => p.item === key).length }; };

    let c = decor.awardTrophy(base, 'brave');
    info.first = count(c);
    checks.firstGives = info.first.owned === 1 && decor.hasTrophy(c, 'brave') && c.flags['trophyGot:brave'] === true;
    c = decor.awardTrophy(c, 'brave');
    info.second = count(c);
    checks.secondNoMore = info.second.owned === 1;
    // 목장에 놓은 것처럼 (보관함 0, 놓인 것 1)
    const placedState = decor.decorOf(c);
    placedState.owned[id] = 0;
    placedState.placed = [...placedState.placed, { uid: 'probe-t', item: id, x: 0, y: 0 }];
    let placed = { ...c, decor: placedState };
    placed = decor.awardTrophy(placed, 'brave');
    info.placed = count(placed);
    checks.placedNoMore = info.placed.owned === 0 && info.placed.placed === 1;
    // 없어져도 (팔거나 치움) 표시가 있으면 안 줌
    const goneState = decor.decorOf(c);
    goneState.owned[id] = 0;
    let gone = { ...c, decor: goneState };
    gone = decor.awardTrophy(gone, 'brave');
    info.gone = count(gone);
    checks.goneStillNoMore = info.gone.owned === 0 && info.gone.placed === 0;
    // 표시 전 세이브: 보관함에 있으면 안 줌
    const oldState = decor.decorOf(base);
    oldState.owned[id] = 1;
    let old = decor.awardTrophy({ ...base, decor: oldState }, 'brave');
    info.old = count(old);
    checks.oldSaveOwnedNoMore = info.old.owned === 1;
    // 다른 리그는 따로
    const other = decor.awardTrophy(c, 'master');
    info.other = count(other, TROPHY_ID.master);
    checks.otherLeagueGives = info.other.owned === 1 && count(other).owned === 1;
    // 옛 세이브 보충도 표시를 남긴다
    const back = decor.backfillTrophies({ ...base, flags: { ...base.flags } }, '챔피언');
    info.backAdded = back.added;
    checks.backfillFlags = ['junior', 'super', 'hyper', 'master', 'brave'].every((l) => back.career.flags[`trophyGot:${l}`] === true) && decor.awardTrophy(back.career, 'brave') === back.career;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
