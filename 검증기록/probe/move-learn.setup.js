// 레벨업 기술 습득 검증:
//  - 전구 말풍선 클릭 → 'ㅇㅇ가 새로운 기술을 배웠다! 어떻게 할까?' + 기술 정보
//  - 4칸 미만: 배운다 → 기술 추가·PP 최대·대기열 제거·말풍선 제거
//  - 4칸: 기존 기술 하나를 눌러 교체 → 다음 대기 기술 표시
//  - 그만두기 → 대기열 제거 / Esc(나중에) → 대기열 유지·말풍선은 내려감(오른쪽 전구 아이콘에 남음)
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/move-learn.png 1280 760 검증기록/probe/move-learn.setup.js 1000
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  const checks = {};
  const result = {};
  const done = () => {
    result.checks = checks;
    result.failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
    return result;
  };
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  const DATA = window.__pbl.data;
  const ppOf = (id) => DATA.moves[id]?.pp ?? 0;
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});

  const career = createStarterCareer('게스트', byKey.get('0004'));
  const a = career.owned[0];
  const b = createStarterOwned(byKey.get('0001'));
  const c = createStarterOwned(byKey.get('0007'));
  career.owned.push(b, c);
  career.party = [a.id, b.id, c.id];
  // A: 2칸 + 화염방사 하나
  a.moves = ['scratch', 'growl'];
  a.pp = a.moves.map(ppOf);
  a.pendingMoves = ['flamethrower'];
  // B: 4칸 + 지진·에너지볼 두 개
  b.moves = ['tackle', 'growl', 'vinewhip', 'razorleaf'];
  b.pp = b.moves.map(ppOf);
  b.pendingMoves = ['earthquake', 'energyball'];
  // C: Esc 로 닫아도 대기열이 남는지
  c.moves = ['tackle', 'tailwhip'];
  c.pp = c.moves.map(ppOf);
  c.pendingMoves = ['icebeam'];
  await store.save(career);

  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  if (!farm) return done();
  const bubbles = await until(() => {
    const list = [...document.querySelectorAll('.home-learn-bubble')];
    return list.length === 3 ? list : null;
  });
  checks.threeBubbles = Boolean(bubbles);
  result.bubbleCount = document.querySelectorAll('.home-learn-bubble').length;

  // 1) A: 4칸 미만 → 배운다
  farm.querySelector('.dev-home-mon[data-key="0004"] .home-learn-bubble').click();
  const panelA = await until(() => document.querySelector('.sky-scene.is-learn'));
  checks.panelA = Boolean(panelA);
  result.messageA = panelA?.querySelector('.sky-scene-title')?.textContent;
  checks.messageA = result.messageA === '파이리가 새로운 기술을 배웠다!';
  checks.moveA = panelA?.querySelector('.sky-move-name')?.textContent === '화염방사';
  checks.noReplaceA = !panelA?.querySelector('.sky-move-pick');
  panelA.querySelector('[data-action="learn"]').click();
  await until(() => !document.querySelector('.sky-scene.is-learn'));
  const saveA = await store.load(0);
  const monA = saveA?.owned.find((mon) => mon.id === a.id);
  result.monA = monA && { moves: monA.moves, pp: monA.pp, pending: monA.pendingMoves };
  checks.learnedA = monA?.moves.includes('flamethrower') && monA.moves.length === 3;
  checks.ppA = monA?.pp[monA.moves.indexOf('flamethrower')] === ppOf('flamethrower');
  checks.pendingA = monA?.pendingMoves.length === 0;
  checks.bubbleAGone = !farm.querySelector('.dev-home-mon[data-key="0004"] .home-learn-bubble');

  // 2) B: 4칸 → 교체 → 다음 기술 → 그만두기
  farm.querySelector('.dev-home-mon[data-key="0001"] .home-learn-bubble').click();
  const panelB = await until(() => document.querySelector('.sky-scene.is-learn .sky-move-pick'));
  checks.replaceCount = document.querySelectorAll('.sky-move-replace .sky-move-pick').length === 4;
  result.pendingB = document.querySelectorAll('.sky-scene.is-learn .sky-scene-sub')[0]?.textContent;
  checks.pendingB = result.pendingB === '남은 기술 2개';
  const oldFirst = b.moves[0];
  document.querySelector('.sky-move-replace .sky-move-pick').click();
  await wait(200);
  const saveB1 = await store.load(0);
  const monB1 = saveB1?.owned.find((mon) => mon.id === b.id);
  checks.replacedB = monB1?.moves[0] === 'earthquake' && monB1.pp[0] === ppOf('earthquake') && !monB1.moves.includes(oldFirst);
  checks.nextB = document.querySelector('.sky-scene.is-learn .sky-move-name')?.textContent === '에너지볼';
  checks.pendingB1 = monB1?.pendingMoves.length === 1;
  document.querySelector('.sky-scene.is-learn [data-action="discard"]').click();
  await until(() => !document.querySelector('.sky-scene.is-learn'));
  const saveB2 = await store.load(0);
  const monB2 = saveB2?.owned.find((mon) => mon.id === b.id);
  checks.discardB = monB2?.pendingMoves.length === 0 && monB2.moves[0] === 'earthquake';
  checks.bubbleBGone = !farm.querySelector('.dev-home-mon[data-key="0001"] .home-learn-bubble');

  // 3) C: Esc = 나중에 (대기열 유지)
  farm.querySelector('.dev-home-mon[data-key="0007"] .home-learn-bubble').click();
  await until(() => document.querySelector('.sky-scene.is-learn'));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
  await until(() => !document.querySelector('.sky-scene.is-learn'));
  const saveC = await store.load(0);
  const monC = saveC?.owned.find((mon) => mon.id === c.id);
  checks.escKeeps = monC?.pendingMoves.length === 1 && monC.pendingMoves[0] === 'icebeam';
  // 2026-10-20: Esc = 나중에 → 말풍선은 내려가고(snoozed) 오른쪽 전구 아이콘 목록에만 남는다.
  checks.bubbleCSnoozed = !farm.querySelector('.dev-home-mon[data-key="0007"] .home-learn-bubble');
  checks.bubbleCountFinal = document.querySelectorAll('.home-learn-bubble').length === 0;
  // '나중에' 저장은 창이 닫힌 뒤 비동기로 끝난다.
  let snoozed = false;
  for (let t = 0; t < 40 && !snoozed; t++) {
    snoozed = (await store.load(0))?.owned.find((mon) => mon.id === c.id)?.notices?.learn?.snoozed === true;
    if (!snoozed) await wait(50);
  }
  checks.snoozeSaved = snoozed;
  const dockLearn = farm.querySelector('.home-alert-button[data-alert="learn"]');
  checks.dockKeepsC = Boolean(dockLearn && !dockLearn.hidden && dockLearn.textContent.includes('1'));

  return done();
})();
