// 메가스톤: 설명에 '친밀도 200이상…' 안내, 지니게 할 수는 있고 친밀도 200 이상이어야 메가진화 (2026-10-26)
// 실행: PBL_SHOW_LOGIN=1 npx electron scripts/shot-main.cjs 검증기록/probe/mega-friendship.png 1280 720 검증기록/probe/mega-friendship.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl);
    const { DATA } = await import('/src/game/data.ts');
    const { itemDescription } = await import('/src/game/items.ts');
    const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
    const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
    const { addInventory, equipInventoryItem } = await import('/src/app/inventory.ts');
    const note = '친밀도 200이상인 포켓몬만 사용할 수 있습니다.';
    const stones = Object.entries(DATA.items).filter(([, i]) => i.kind === 'megaStone');
    info.stoneCount = stones.length;
    info.sample = DATA.items.charizarditex?.koDesc;
    checks.allStonesHaveNote = stones.length > 0 && stones.every(([, i]) => i.koDesc.endsWith(note) && i.koDesc.split(note).length === 2);
    checks.otherItemsUntouched = !DATA.items.leftovers.koDesc.includes(note);
    checks.battleTextHasNote = itemDescription('charizarditex').includes(note);

    const byKey = new Map(window.__pbl.roster.map((e) => [e.key, e]));
    const c = createStarterCareer('하나', byKey.get('0004'));
    const zard = createStarterOwned(byKey.get('0006'));
    zard.friendship = 199;
    c.owned.push(zard);
    c.party.push(zard.id);
    c.flags = { ...c.flags, tutorialDone: true };
    c.player = { ...c.player, season: 1, day: 3, period: '낮' };
    c.story = { active: null, done: Object.fromEntries(['tutorial-exam', 'tutorial-village', 'tutorial-training', 'tutorial-explore', 'story-5', 'story-6', 'story-7', 'story-8'].map((id) => [id, { at: 0, count: 1 }])) };
    c.news = { items: [], lastWeekKey: '1:1', lastSeenKey: '1:1', champion: '레드' };
    // 친밀도 199여도 지니게 할 수는 있다
    const equipped = equipInventoryItem(addInventory(c, 'charizarditex'), 'charizarditex', zard.id);
    checks.canEquipBelow200 = Boolean(equipped) && equipped.owned.find((m) => m.id === zard.id).item === 'charizarditex';
    const store = new LocalCareerStore(guestDbName());
    await store.delete(0).catch(() => {});
    await store.save(equipped);
    document.querySelector('[data-action="guest"]').click();
    await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'), 30000);
    const mon = equipped.owned.find((m) => m.id === zard.id);
    const at = async (friendship) => window.__pbl.megaOfOwned({ ...mon, friendship });
    info.mega199 = (await at(199))?.entry?.key ?? null;
    info.mega200 = (await at(200))?.entry?.key ?? null;
    info.megaOldSave = (await at(undefined))?.entry?.key ?? null;
    checks.noMegaAt199 = info.mega199 === null;
    checks.megaAt200 = Boolean(info.mega200);
    checks.oldSaveWithoutFriendshipBlocked = info.megaOldSave === null;
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
