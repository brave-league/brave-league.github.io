// 합체 규칙 (2026-10-29, src/app/fusion.ts) — 유대의고삐(버드렉스) · 유전자쐐기(큐레무)를 세이브 계산만으로 확인한다.
// ① 버드렉스(4기술) + 박스의 블리자포스: 전용기 칸이 없으면 needsReplace → 고른 칸에 블리자드랜스 · 특성 혼연일체 · 상대는 owned·박스에서 빠지고 fusedWith 로
// ② 분리: 목장이 꽉 차 있으면 박스로 · 기술 되돌림(블리자드랜스 잊음) · 특성 긴장감 · 상대 레벨·기술·도구·id 그대로
// ③ 큐레무(겁나는얼굴·얼어붙은세계) + 제크로무 → 블랙큐레무(크로스썬더·프리즈볼트, 테라볼티지) → 분리하면 되돌림
// ④ 막기: 리그 로스터 등록(합체하는 쪽·상대, 프리시즌 미리 등록 포함, 분리도) · 탐험중 · 입원중 · 첫 파트너 · 도구 없음
// ⑤ 세이브 저장·불러오기 뒤에도 fusedWith 가 그대로 · 가방 사용 경로(useConsumable)로 합체/분리, 도구는 그대로 남음
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/fusion-logic.png 1280 720 검증기록/probe/fusion-logic.setup.js 100
(async () => {
  const checks = {};
  const info = {};
  try {
    for (let t = 0; t < 400 && !window.__pbl?.roster; t++) await new Promise((r) => setTimeout(r, 50));
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { fuse, unfuse, fusionPartners, fusionRole } = await import('/src/app/fusion.ts');
    const { useConsumable, FUSION_SPLIT } = await import('/src/app/consumables.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const { LocalCareerStore } = await import('/src/app/save.ts');
    const base = createStarterCareer('합체', byKey.get('0001'));
    const mk = (key, level, moves) => ({ ...createWildOwned(byKey.get(key), level), moves, pp: moves.map(() => 5), item: null });
    const calyrex = mk('0898', 60, ['confusion', 'gigadrain', 'psychic', 'energyball']);
    const glastrier = { ...mk('0896', 55, ['iciclecrash', 'highhorsepower', 'avalanche', 'stomp']), item: 'choiceband', nickname: '백설' };
    const spectrier = mk('0897', 50, ['shadowball', 'hex', 'nastyplot', 'stomp']);
    const kyurem = mk('0646', 80, ['scaryface', 'glaciate', 'dragonpulse', 'icebeam']);
    const zekrom = mk('0644', 70, ['boltstrike', 'dragonclaw', 'crunch', 'outrage']);
    let c = { ...base, owned: [...base.owned, calyrex, glastrier, spectrier, kyurem, zekrom] };
    // 목장: 스타터·버드렉스·레이스포스·큐레무·제크로무 / 박스: 블리자포스
    c.party = [base.party[0], calyrex.id, spectrier.id, kyurem.id, zekrom.id];
    c.boxes = [[glastrier.id, ...Array(29).fill('')]];
    c.flags = { ...c.flags, starterId: base.party[0] };
    c.player = { ...c.player, rank: '브레이브', season: 2, day: 3 };
    c.inventory = { reinsofunity: 1, dnasplicers: 1 };

    // ① 합체
    checks.roleFuse = fusionRole('reinsofunity', calyrex) === 'fuse' && fusionRole('dnasplicers', calyrex) === null;
    const partners = fusionPartners(c, 'reinsofunity', calyrex);
    info.partners = partners.map((p) => `${p.mon.speciesKey}:${p.place}:${p.block ?? 'ok'}`);
    checks.partnersBoth = partners.length === 2 && partners.some((p) => p.place === 'box');
    checks.needsReplace = 'needsReplace' in fuse(c, 'reinsofunity', byKey, calyrex.id, glastrier.id);
    const r1 = fuse(c, 'reinsofunity', byKey, calyrex.id, glastrier.id, 0);
    const f1 = r1.career.owned.find((m) => m.id === calyrex.id);
    info.fused = { key: f1.speciesKey, ability: f1.ability, moves: f1.moves, pp: f1.pp, level: f1.level };
    checks.fusedForm = f1.speciesKey === '0898-0001' && f1.ability === 'asoneglastrier' && f1.level === 60;
    checks.fusedMoves = f1.moves[0] === 'glaciallance' && f1.moves.slice(1).join() === 'gigadrain,psychic,energyball';
    checks.partnerGone = !r1.career.owned.some((m) => m.id === glastrier.id) && !r1.career.boxes.flat().includes(glastrier.id) && !r1.career.party.includes(glastrier.id);
    checks.partnerKept = f1.fusedWith?.id === glastrier.id && f1.fusedWith.item === 'choiceband' && f1.fusedWith.nickname === '백설' && f1.fusedWith.level === 55;
    checks.roleUnfuse = fusionRole('reinsofunity', f1) === 'unfuse';
    checks.noSecondFuse = 'error' in fuse(r1.career, 'reinsofunity', byKey, calyrex.id, spectrier.id);

    // ② 분리 — 목장을 꽉 채운 상태(브레이브 18칸)에서
    let full = { ...r1.career };
    const fillers = Array.from({ length: 13 }, () => createWildOwned(byKey.get('0025'), 10));
    full = { ...full, owned: [...full.owned, ...fillers], party: [...full.party, ...fillers.map((m) => m.id)] };
    info.partyBefore = full.party.length;
    const r2 = unfuse(full, 'reinsofunity', byKey, calyrex.id);
    const u2 = r2.career.owned.find((m) => m.id === calyrex.id);
    const back = r2.career.owned.find((m) => m.id === glastrier.id);
    checks.unfusePlaceBox = r2.place === 'box' && r2.career.boxes.flat().includes(glastrier.id) && !r2.career.party.includes(glastrier.id);
    checks.unfusedBase = u2.speciesKey === '0898' && u2.ability === 'unnerve' && !u2.fusedWith && !u2.moves.includes('glaciallance');
    checks.partnerBackSame = back && back.level === 55 && back.item === 'choiceband' && back.nickname === '백설' && back.moves.join() === glastrier.moves.join();
    // 자리가 있으면 목장으로
    const r2b = unfuse(r1.career, 'reinsofunity', byKey, calyrex.id);
    checks.unfusePlaceRanch = r2b.place === 'ranch' && r2b.career.party.includes(glastrier.id);
    // 기술이 하나도 안 남으면 염동력
    const lone = { ...r1.career, owned: r1.career.owned.map((m) => (m.id === calyrex.id ? { ...m, moves: ['glaciallance'], pp: [5] } : m)) };
    checks.fallbackConfusion = unfuse(lone, 'reinsofunity', byKey, calyrex.id).career.owned.find((m) => m.id === calyrex.id).moves.join() === 'confusion';

    // ③ 큐레무
    const r3 = fuse(c, 'dnasplicers', byKey, kyurem.id, zekrom.id);
    const k3 = r3.career.owned.find((m) => m.id === kyurem.id);
    info.kyurem = { key: k3.speciesKey, ability: k3.ability, moves: k3.moves };
    checks.blackKyurem = k3.speciesKey === '0646-0001' && k3.ability === 'teravolt' && k3.moves.join() === 'fusionbolt,freezeshock,dragonpulse,icebeam';
    const k4 = unfuse(r3.career, 'dnasplicers', byKey, kyurem.id).career.owned.find((m) => m.id === kyurem.id);
    checks.kyuremBack = k4.speciesKey === '0646' && k4.ability === 'pressure' && k4.moves.join() === 'scaryface,glaciate,dragonpulse,icebeam';

    // ④ 막기
    const reg = (career, ids, season) => ({ ...career, leagueEntry: { season, joined: true, roster: ids, bench: [] } });
    // 정규시즌(여름 2) 로스터에 버드렉스
    checks.blockTargetRoster = /로스터/.test(fuse(reg(c, [calyrex.id], 2), 'reinsofunity', byKey, calyrex.id, glastrier.id, 0).error ?? '');
    // 프리시즌(봄 1)에 다가올 시즌(2)로 미리 등록한 상대
    const pre = { ...reg(c, [spectrier.id], 2), player: { ...c.player, season: 1, day: 14 } };
    checks.blockPartnerPreseason = /로스터/.test(fuse(pre, 'reinsofunity', byKey, calyrex.id, spectrier.id, 0).error ?? '');
    checks.blockUnfuseRoster = /로스터/.test(unfuse(reg(r1.career, [calyrex.id], 2), 'reinsofunity', byKey, calyrex.id).error ?? '');
    const busy = { ...c, owned: c.owned.map((m) => (m.id === glastrier.id ? { ...m, exploring: true } : m.id === spectrier.id ? { ...m, hospitalTurns: 2 } : m)) };
    checks.blockExploring = /탐험/.test(fuse(busy, 'reinsofunity', byKey, calyrex.id, glastrier.id, 0).error ?? '');
    checks.blockHospital = /입원/.test(fuse(busy, 'reinsofunity', byKey, calyrex.id, spectrier.id, 0).error ?? '');
    const starterCase = { ...c, flags: { ...c.flags, starterId: spectrier.id } };
    checks.blockStarter = /첫 파트너/.test(fuse(starterCase, 'reinsofunity', byKey, calyrex.id, spectrier.id, 0).error ?? '');
    checks.noItemNoUse = useConsumable({ ...c, inventory: {} }, 'reinsofunity', byKey, calyrex.id, spectrier.id, 0) === null;

    // ⑤ 가방 경로 + 저장·불러오기
    const viaBag = useConsumable(c, 'reinsofunity', byKey, calyrex.id, spectrier.id, 3);
    const fb = viaBag.owned.find((m) => m.id === calyrex.id);
    checks.bagFuse = fb.speciesKey === '0898-0002' && fb.ability === 'asonespectrier' && fb.moves[3] === 'astralbarrage' && viaBag.inventory.reinsofunity === 1;
    let blockedMsg = '';
    try { useConsumable(reg(c, [calyrex.id], 2), 'reinsofunity', byKey, calyrex.id, spectrier.id, 3); } catch (e) { blockedMsg = e.message; }
    checks.bagBlockMessage = /로스터/.test(blockedMsg);
    const store = new LocalCareerStore('pbl-probe-fusion');
    await store.delete(0).catch(() => {});
    await store.save(viaBag);
    const loaded = await store.load(0);
    const lf = loaded.owned.find((m) => m.id === calyrex.id);
    checks.saveRoundTrip = lf.fusedWith?.id === spectrier.id && lf.fusedWith.moves.join() === spectrier.moves.join() && !loaded.owned.some((m) => m.id === spectrier.id);
    const split = useConsumable(loaded, 'reinsofunity', byKey, calyrex.id, FUSION_SPLIT);
    checks.bagSplit = split.owned.find((m) => m.id === calyrex.id).speciesKey === '0898' && split.owned.some((m) => m.id === spectrier.id) && split.inventory.reinsofunity === 1;
    await store.delete(0).catch(() => {});
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
