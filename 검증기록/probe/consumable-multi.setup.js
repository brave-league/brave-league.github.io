// 가방 튼튼밀크·푹신한털 사용 창 (박스 포켓몬은 목록에서 뺀다): 줄마다 [−] 개수 [+] · [사용] · [최대치까지 사용], 쓴 뒤에도 창 유지·스크롤 유지 (2026-10-27)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/consumable-multi.png 1280 720 검증기록/probe/consumable-multi.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    c.flags = { ...c.flags, tutorialDone: true, exploredOnce: true };
    c.player = { ...c.player, day: 3, period: '낮', money: 50000 };
    const base = c.owned[0];
    // 12마리: 마지막 마리가 피로 50 (밀크 3개면 0), 친밀도 200 (털 3개면 255)
    c.owned = Array.from({ length: 12 }, (_, i) => ({ ...base, id: `${base.id}-${i}`, fatigue: i === 11 ? 50 : 0, friendship: i === 11 ? 200 : 255 }));
    // 13번째는 박스에 (목록에 안 나와야 한다)
    c.owned.push({ ...base, id: `${base.id}-boxed`, fatigue: 60, friendship: 0 });
    c.party = c.owned.slice(0, 12).map((m) => m.id);
    c.boxes = [[`${base.id}-boxed`]];
    c.inventory = { milk: 10, pluffyfur: 10 };
    c.inventoryOrder = ['milk', 'pluffyfur'];
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(c);
    document.querySelector('[data-action="guest"]')?.click();
    const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    await wait(1200);
    for (let i = 0; i < 6; i++) { document.querySelector('.sky-dialog [data-answer="ok"]')?.click(); await wait(150); }
    const menu = farm.querySelector('.home-menu');
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
    await wait(80);
    menu.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-panel:not([hidden]) .home-menu-row[data-item="가방"]').click();
    await until(() => document.querySelector('.bag-panel'));
    await wait(200);
    document.querySelector('.bag-use[data-use="milk"]').click();
    await until(() => document.querySelector('.consumable-target.is-multi'));
    const last = () => [...document.querySelectorAll('.consumable-target.is-multi')].pop();
    const body = () => document.querySelector('.consumable-body');
    checks.rows = document.querySelectorAll('.consumable-target.is-multi').length === 12;
    checks.boxedHidden = !document.querySelector(`.consumable-target[data-mon="${base.id}-boxed"]`);
    checks.buttons = [...last().querySelectorAll('button')].map((b) => b.textContent).join() === '−,+,사용,최대치까지 사용';
    checks.offRowDisabled = document.querySelector('.consumable-target.is-multi .consumable-use-one').disabled === true;
    body().scrollTop = 99999;
    await wait(100);
    const scrolled = body().scrollTop;
    info.scrolled = scrolled;
    // + 두 번 → 2 (최대 3)
    last().querySelector('[data-step="plus"]').click();
    last().querySelector('[data-step="plus"]').click();
    last().querySelector('[data-step="plus"]').click();
    checks.countClamped = last().querySelector('.consumable-count').textContent === '3' && last().querySelector('[data-step="plus"]').disabled;
    last().querySelector('[data-step="minus"]').click();
    checks.scrollAfterStep = body().scrollTop === scrolled;
    last().querySelector('[data-action="consumable-use"]').click();
    await until(() => !document.querySelector('.consumable-use-one:disabled[data-action]') || /피로도/.test(document.querySelector(".consumable-notice")?.textContent ?? ''), 5000);
    await wait(400);
    let s = await store.load(0);
    info.after2 = { fatigue: s.owned[11].fatigue, milk: s.inventory.milk };
    checks.used2 = s.owned[11].fatigue === 10 && s.inventory.milk === 8;
    checks.stillOpen = Boolean(document.querySelector('.consumable-target.is-multi'));
    checks.scrollKept = body().scrollTop === scrolled;
    info.notice = document.querySelector('.consumable-panel')?.textContent.match(/[^.]*피로도[^.]*\./)?.[0];
    checks.ownedLine = /가진 개수 8개/.test(document.querySelector('.consumable-owned')?.textContent ?? '');
    last().querySelector('[data-action="consumable-use-max"]').click();
    await wait(800);
    s = await store.load(0);
    checks.maxUsed1 = s.owned[11].fatigue === 0 && s.inventory.milk === 7;
    checks.maxNowDisabled = last().querySelector('[data-action="consumable-use-max"]').disabled;
    // 털: 최대치 = 3개 (200 → 255)
    document.querySelector('[data-action="consumable-close"], .consumable-close')?.click();
    await wait(300);
    checks.bagQty = /×7/.test(document.querySelector('.bag-item[data-item="milk"]')?.textContent ?? '');
    document.querySelector('.bag-use[data-use="pluffyfur"]').click();
    await until(() => document.querySelector('.consumable-target.is-multi'));
    last().querySelector('[data-action="consumable-use-max"]').click();
    await wait(1000);
    s = await store.load(0);
    info.fur = { friendship: s.owned[11].friendship, fur: s.inventory.pluffyfur };
    checks.furMax = s.owned[11].friendship === 255 && s.inventory.pluffyfur === 7;
    body().scrollTop = 99999;
    await wait(100);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
