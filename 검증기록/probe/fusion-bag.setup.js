// 합체 가방 흐름 (2026-10-29): 게스트 세이브(버드렉스 4기술 · 목장 레이스포스 · 박스 블리자포스 · 유대의고삐) →
// 가방 > 유대의고삐 [사용] → 대상(버드렉스) → 함께할 포켓몬 목록(캡처 1) → 블리자포스 → 잊을 기술 → 결과 문구 →
// 목장에 백마 탄 버드렉스가 걷는지 → 다시 고삐 > 버드렉스 > [분리하기] → 문구 · 블리자포스가 목장으로.
// window.__fusionStop = 'partners' 면 상대 목록에서, 'ranch' 면 합체 뒤 목장에서 멈춰 찍는다.
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/fusion-bag.png 1280 720 검증기록/probe/fusion-bag.setup.js 300
(async () => {
  const STOP = window.__fusionStop ?? '';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = { errors: [] };
  const origErr = console.error;
  console.error = (...a) => { info.errors.push(a.map((x) => x?.stack ?? String(x)).join(' ').slice(0, 300)); origErr(...a); };
  try {
    await until(() => window.__pbl?.roster && document.querySelector('[data-action="guest"]'));
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
    const stories = (await (await fetch('/assets/data/stories.json')).json()).stories;
    const c = createStarterCareer('하나', byKey.get('0006'), new Date(), 'female');
    const mk = (key, level, moves) => ({ ...createWildOwned(byKey.get(key), level), moves, pp: moves.map(() => 5) });
    const calyrex = mk('0898', 60, ['confusion', 'gigadrain', 'psychic', 'energyball']);
    const glastrier = mk('0896', 55, ['iciclecrash', 'highhorsepower', 'avalanche', 'stomp']);
    const spectrier = mk('0897', 50, ['shadowball', 'hex', 'nastyplot', 'stomp']);
    c.owned = [...c.owned, calyrex, glastrier, spectrier];
    c.party = [c.party[0], calyrex.id, spectrier.id];
    c.boxes = [[glastrier.id, ...Array(29).fill('')]];
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true, 'leagueAutoLossFix:v1': true, starterId: c.party[0] };
    c.story = { active: null, done: Object.fromEntries(stories.map((s) => [s.id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '하나' };
    c.player = { ...c.player, rank: '브레이브', season: 1, day: 3, period: '낮' };
    const { newSponsorState, bundleOf } = await import('/src/app/sponsor.ts');
    c.sponsor = { ...newSponsorState(bundleOf(1)), decided: true };
    c.inventory = { reinsofunity: 1 };
    c.inventoryOrder = ['reinsofunity'];
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]').click();
    const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    const openBagUse = async () => {
      const menu = farmEl.querySelector('.home-menu');
      menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
      await wait(80);
      menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="가방"]').click();
      await until(() => document.querySelector('.bag-panel'));
      await wait(200);
      document.querySelector('.bag-use[data-use="reinsofunity"]').click();
      return until(() => document.querySelector('.consumable-target'));
    };
    await openBagUse();
    info.kicker = document.querySelector('.consumable-kicker')?.textContent;
    info.targets = [...document.querySelectorAll('.consumable-target')].map((n) => `${n.querySelector('strong')?.textContent}|${n.querySelector('.consumable-target-text span:last-child')?.textContent}|${n.disabled ? 'off' : 'on'}`);
    checks.onlyCalyrexOn = [...document.querySelectorAll('.consumable-target')].filter((n) => !n.disabled).map((n) => n.dataset.mon).join() === calyrex.id;
    document.querySelector(`.consumable-target[data-mon="${calyrex.id}"]`).click();
    await until(() => document.querySelector('[data-partner]'));
    await wait(400);
    info.partners = [...document.querySelectorAll('[data-partner]')].map((n) => n.textContent.trim());
    checks.twoPartners = document.querySelectorAll('[data-partner]').length === 2;
    if (STOP === 'partners') return { checks, info };
    document.querySelector(`[data-partner="${glastrier.id}"]`).click();
    await until(() => document.querySelector('.consumable-current'));
    info.replaceNotice = document.querySelector('.consumable-notice')?.textContent;
    document.querySelector('.consumable-current[data-index="0"]').click();
    await until(() => !document.querySelector('.consumable-overlay'), 8000);
    await wait(500);
    info.fuseMsg = document.querySelector('.bag-message, .bag-notice, .sky-dialog-message')?.textContent ?? '';
    let saved = await store.load(0);
    const f = saved.owned.find((m) => m.id === calyrex.id);
    checks.saved = f.speciesKey === '0898-0001' && f.fusedWith?.id === glastrier.id && f.moves[0] === 'glaciallance' && !saved.boxes.flat().includes(glastrier.id);
    // 가방 닫고 목장
    document.querySelector('.bag-close, [data-action="bag-close"]')?.click();
    await wait(300);
    document.querySelector('.sky-dialog [data-answer="ok"]')?.click();
    await wait(1500);
    const farm = window.__pbl.farm;
    info.farmMons = (farm?.mons ?? farm?.partners ?? []).map?.((m) => m.entry?.key ?? m.key).filter(Boolean);
    if (STOP === 'ranch') return { checks, info };
    // 분리
    await openBagUse();
    document.querySelector(`.consumable-target[data-mon="${calyrex.id}"]`).click();
    await until(() => document.querySelector('[data-split]'));
    info.splitText = document.querySelector('[data-split]')?.textContent;
    document.querySelector('[data-split]').click();
    await until(() => !document.querySelector('.consumable-overlay'), 8000);
    await wait(400);
    info.splitMsg = document.querySelector('.bag-message, .bag-notice, .sky-dialog-message')?.textContent ?? '';
    saved = await store.load(0);
    checks.split = saved.owned.find((m) => m.id === calyrex.id).speciesKey === '0898' && saved.party.includes(glastrier.id) && saved.inventory.reinsofunity === 1;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
