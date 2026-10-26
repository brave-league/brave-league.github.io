// 포켓몬 목록 > 기술 변경: 배웠던 기술이라도 기술머신으로만 배울 수 있는 기술(지금 레벨까지 레벨업으로 안 배움)은 다시 넣을 수 없다 (2026-10-26)
// 지금 기술 칸에 있는 기술은 그대로 둘 수 있다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/tm-relearn.png 1280 720 검증기록/probe/tm-relearn.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { DATA, levelUpMovesAt } = await import('/src/game/data.ts');
    const { isTmOnlyMove, setOwnedMoves } = await import('/src/app/moveEdit.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const entry = byKey.get('0004');
    const c = createStarterCareer('하나', entry);
    const mon = c.owned[0];
    mon.level = 20;
    const levelUp = levelUpMovesAt(entry.dataId, 20);
    // 기술머신 전용(배울 수 있는 기술이지만 Lv.20 까지 레벨업에는 없음) 하나 고르기
    const tmOnly = (DATA.learnsets[entry.dataId] ?? []).find((id) => DATA.moves[id]?.usable && !levelUp.includes(id) && ['dragonclaw', 'flamethrower', 'slash', 'firefang'].includes(id))
      ?? (DATA.learnsets[entry.dataId] ?? []).find((id) => DATA.moves[id]?.usable && !levelUp.includes(id));
    info.levelUp = levelUp;
    info.tmOnly = [tmOnly, DATA.moves[tmOnly]?.ko];
    const lvMove = levelUp.find((id) => DATA.moves[id]?.usable);
    mon.moves = levelUp.filter((id) => DATA.moves[id]?.usable).slice(-4);
    mon.pp = mon.moves.map((id) => DATA.moves[id].pp);
    // 예전에 기술머신으로 배웠다가 칸에서 뺀 기술 + 레벨업으로 배웠다가 뺀 기술
    const droppedLv = levelUp.find((id) => DATA.moves[id]?.usable && !mon.moves.includes(id)) ?? null;
    mon.learnedMoves = [...new Set([...mon.moves, tmOnly, ...(droppedLv ? [droppedLv] : [])])];
    info.mon = { moves: mon.moves, learned: mon.learnedMoves, droppedLv };
    checks.ruleTmOnly = isTmOnlyMove(entry, mon, tmOnly) === true;
    checks.ruleLevelUpOk = isTmOnlyMove(entry, mon, lvMove) === false;
    // 규칙 함수: 기술머신 전용은 다시 넣지 못하고, 레벨업 기술은 다시 넣을 수 있다
    const tryTm = setOwnedMoves(c, byKey, mon.id, [tmOnly, ...mon.moves.slice(1)], mon.pp);
    checks.saveRejectsTmOnly = !tryTm.owned[0].moves.includes(tmOnly);
    if (droppedLv) {
      const tryLv = setOwnedMoves(c, byKey, mon.id, [droppedLv, ...mon.moves.slice(1)], mon.pp);
      checks.saveAllowsLevelUp = tryLv.owned[0].moves[0] === droppedLv;
    }
    // 지금 칸에 기술머신 기술이 있으면 그대로 둘 수 있다
    const holding = { ...c, owned: [{ ...mon, moves: [tmOnly, ...mon.moves.slice(1)], learnedMoves: mon.learnedMoves }] };
    const keep = setOwnedMoves(holding, byKey, mon.id, [...mon.moves.slice(1), tmOnly], [0, 0, 0, 0]);
    checks.keepsCurrentTmMove = keep.owned[0].moves.includes(tmOnly);

    // 화면
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(800);
    window.__pbl.farm.onMenuSelect('pokemon', '포켓몬 목록');
    (await until(() => document.querySelector('.pl-moves-change'), 8000)).click();
    await until(() => document.querySelector('.pl-move-known'));
    await wait(200);
    const tmChip = document.querySelector(`.pl-move-chip[data-move="${tmOnly}"]`);
    info.tmChip = tmChip && { text: tmChip.textContent, disabled: tmChip.disabled, title: tmChip.title, after: getComputedStyle(tmChip, '::after').content };
    checks.chipDisabled = Boolean(tmChip?.disabled) && tmChip.classList.contains('is-tm-only');
    if (droppedLv) checks.levelUpChipEnabled = document.querySelector(`.pl-move-chip[data-move="${droppedLv}"]`)?.disabled === false;
    // 눌러도 칸에 안 들어간다
    const before = [...document.querySelectorAll('.pl-move-slot')].map((b) => b.textContent);
    tmChip?.click();
    await wait(150);
    const after = [...document.querySelectorAll('.pl-move-slot')].map((b) => b.textContent);
    checks.clickDoesNothing = JSON.stringify(before) === JSON.stringify(after);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
