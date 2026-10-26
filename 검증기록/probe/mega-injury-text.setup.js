// 메가스톤 설명 '메가진화 모습이 없다' 오표시 · 부상 팝업 옛 문구 (2026-10-26)
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 400 && !window.__pbl; i++) await wait(50);
  const checks = {};
  const info = {};
  try {
    const { itemDescription, itemStatus, megaFormKey } = await import('/src/game/items.ts');
    const { DATA } = await import('/src/game/data.ts');
    const stones = Object.keys(DATA.items).filter((id) => DATA.items[id].kind === 'megaStone');
    const missing = stones.filter((id) => megaFormKey(id) === null);
    info.stones = stones.length;
    info.missing = missing;
    checks.mostStonesHaveForm = stones.length - missing.length === 89;
    checks.charizardX = /배틀 중 왼쪽의 메가진화 아이콘/.test(itemDescription('charizarditex') ?? '') && itemStatus('charizarditex').state === 'implemented';
    checks.noFalseMissing = stones.filter((id) => megaFormKey(id)).every((id) => !/모습\(스프라이트\)이 없어서/.test(itemDescription(id) ?? ''));
    checks.onlySpriteless = JSON.stringify(missing.sort()) === JSON.stringify(['magearnite', 'meowsticite', 'tatsugirinite']);
    // 부상 팝업 문구
    const { InjuryPopup } = await import('/src/ui/injuryPopup.ts');
    const roster = window.__pbl.roster;
    const entry = roster.find((e) => e.key === '0004');
    const { createStarterOwned } = await import('/src/app/career.ts');
    const mon = { ...createStarterOwned(entry), injuries: ['leg'] };
    const popup = new InjuryPopup({ mon, entry, onClose: () => {} });
    popup.show();
    await wait(200);
    info.note = document.querySelector('.injury-note')?.textContent;
    checks.injuryNoteUpdated = /입원/.test(info.note ?? '') && !/아직 없습니다/.test(info.note ?? '');
    popup.close();
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
