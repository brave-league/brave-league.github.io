// 작전 '출전 시 자동 메가진화' (2026-11-08 사용자). src/game/tactics.ts autoMega · game.ts 메가진화 판단 · 작전 팝업.
//  1) 버튼으로 조작하는 쪽(mega 'select')이라도 autoMega 면 나오자마자 메가진화
//  2) autoMega 가 꺼져 있으면 버튼을 누를 때까지 하지 않는다 (예전 그대로)
//  3) 작전 팝업에 [메가진화] 버튼으로/출전 시 자동, 저장하면 autoMega:true, 요약에 '자동 메가'
//  4) 세이브 값 다듬기: 없는 값은 false, true 는 true
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/auto-mega.png 1280 720 검증기록/probe/auto-mega.setup.js 400
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const info = {};
  try {
    for (let tries = 0; tries < 100 && !window.__pbl?.roster; tries++) await wait(100);
    const pbl = window.__pbl;
    const tactics = await import('/src/game/tactics.ts');
    checks.normalize = tactics.normalizeTactics({}).autoMega === false && tactics.normalizeTactics({ autoMega: true }).autoMega === true
      && tactics.normalizeTactics({ autoMega: 'yes' }).autoMega === false;
    checks.label = tactics.tacticsLabel({ ...tactics.DEFAULT_TACTICS, autoMega: true }) === '자동 메가';

    const entry = pbl.roster.find((e) => e.dataId === 'ampharos');
    const foe = pbl.roster.find((e) => e.dataId === 'snorlax') ?? entry;
    const run = async (autoMega) => {
      const base = pbl.defaultBuild(entry);
      const me = { entry, build: { ...base, item: 'ampharosite', tactics: { ...base.tactics, autoMega } }, shiny: false, gender: 'male' };
      const them = { entry: foe, build: { ...pbl.defaultBuild(foe), item: null }, shiny: false, gender: 'male' };
      await pbl.startBattle(
        { members: [me], control: 'manual', autoSend: true, mega: 'select' },
        { members: [them], control: 'manual', autoSend: true, mega: 'select' },
      );
      for (let t = 0; t < 80 && !pbl.game?.fighters[0]; t++) await wait(100);
      const game = pbl.game;
      for (let t = 0; t < 40 && !game.megaUsed[0]; t++) await wait(100);
      for (let t = 0; t < 40 && game.megaFx[0]; t++) await wait(100);
      return { megaUsed: game.megaUsed[0], megaed: game.fighters[0].megaed, name: game.fighters[0].name, foeMega: game.megaUsed[1] };
    };
    info.on = await run(true);
    checks.autoOn = info.on.megaUsed && info.on.megaed && info.on.name === '메가전룡';
    info.off = await run(false);
    checks.autoOffWaits = !info.off.megaUsed && !info.off.megaed;

    // 3) 작전 팝업
    const { openTacticsDialog } = await import('/src/ui/tacticsDialog.ts');
    let saved = null;
    openTacticsDialog({ name: '전룡', value: { range: 'close' }, moves: [], onSave: (t) => { saved = t; } });
    await wait(100);
    const offBtn = document.querySelector('[data-tactic="autoMega:false"]');
    const onBtn = document.querySelector('[data-tactic="autoMega:true"]');
    checks.dialogButtons = offBtn?.getAttribute('aria-pressed') === 'true' && onBtn?.textContent === '출전 시 자동';
    onBtn.click();
    await wait(50);
    info.dialogHint = onBtn.closest('section')?.querySelector('.tactics-dialog-hint')?.textContent;
    document.querySelector('.tactics-dialog-panel')?.scrollTo?.(0, 9999);
    await wait(300);
    document.querySelector('.tactics-dialog-save').click();
    await wait(100);
    info.saved = saved;
    checks.dialogSaves = saved?.autoMega === true && saved?.range === 'close';
    openTacticsDialog({ name: '전룡', value: saved, moves: [], onSave: () => {} });
    await wait(200);
    checks.dialogReopens = document.querySelector('[data-tactic="autoMega:true"]')?.getAttribute('aria-pressed') === 'true';
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
