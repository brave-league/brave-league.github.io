// 로토무 카탈로그 (2026-10-28 사용자: 가방에서 쓰면 5가전·보통 중 골라 바뀌고 세이브에 남는다, 상점 판매 5,000G, 써도 없어지지 않음,
// 원작처럼 전용기를 배우고 다른 가전 전용기는 잊는다). 로스터 0479-0001 히트 ~ 0005 커트.
// ① 로스터 5모습 · 타입 ② 기술 4칸(전용기 없음) → 히트: 잊을 기술을 골라야 함, 고르면 그 칸에 오버히트 · 도구 그대로
// ③ 히트 → 워시: 오버히트 자리에 하이드로펌프 ④ 워시 → 보통: 하이드로펌프를 잊음 ⑤ 3칸이면 빈 칸에 ⑥ 로토무 아닌 포켓몬은 못 씀
// ⑦ 도구 데이터·가격·등급·아이콘(카세트 4 + 카탈로그) ⑧ 가방 사용 창: 로토무만 고를 수 있고 모습 6줄(지금 모습은 못 고름) — 캡처
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/rotom-catalog.png 1280 720 검증기록/probe/rotom-catalog.setup.js 300
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  const checks = {};
  const info = {};
  try {
    await until(() => window.__pbl?.roster);
    const roster = window.__pbl.roster;
    const byKey = new Map(roster.map((e) => [e.key, e]));
    const { useConsumable, rotomMovesFor } = await import('/src/app/consumables.ts');
    const { createStarterCareer } = await import('/src/app/career.ts');
    const { DATA } = await import('/src/game/data.ts');

    // ①
    const forms = ['0479-0001', '0479-0002', '0479-0003', '0479-0004', '0479-0005'].map((k) => byKey.get(k));
    info.forms = forms.map((e) => e && `${e.key} ${e.ko} ${e.types.join('/')} ${e.available}`);
    checks.rosterForms = forms.every((e) => e?.available) && forms.map((e) => e.types[1]).join() === 'Fire,Water,Ice,Flying,Grass';

    // 세이브: 로토무(기술 4칸, 전용기 없음) + 파이리
    const base = createStarterCareer('카탈로그', byKey.get('0004'));
    const rotom = { ...base.owned[0], id: 'probe-rotom', speciesKey: '0479', moves: ['thunderbolt', 'shadowball', 'voltswitch', 'willowisp'], pp: [15, 15, 20, 15] };
    let career = { ...base, owned: [...base.owned, rotom], party: [...base.party, rotom.id], inventory: { ...(base.inventory ?? {}), rotomcatalog: 1 } };
    const mon = () => career.owned.find((m) => m.id === 'probe-rotom');

    // ②
    checks.needsReplace = rotomMovesFor(mon(), '0479-0001')?.needsReplace === true && useConsumable(career, 'rotomcatalog', byKey, 'probe-rotom', '0479-0001', null) === null;
    career = useConsumable(career, 'rotomcatalog', byKey, 'probe-rotom', '0479-0001', 3);
    info.heat = { key: mon().speciesKey, moves: mon().moves, inv: career.inventory.rotomcatalog };
    checks.toHeat = mon().speciesKey === '0479-0001' && mon().moves.join() === 'thunderbolt,shadowball,voltswitch,overheat' && career.inventory.rotomcatalog === 1;
    // ③
    career = useConsumable(career, 'rotomcatalog', byKey, 'probe-rotom', '0479-0002', null);
    info.wash = mon().moves;
    checks.heatToWash = mon().speciesKey === '0479-0002' && mon().moves.join() === 'thunderbolt,shadowball,voltswitch,hydropump';
    // ④
    career = useConsumable(career, 'rotomcatalog', byKey, 'probe-rotom', '0479', null);
    info.normal = mon().moves;
    checks.toNormalForgets = mon().speciesKey === '0479' && mon().moves.join() === 'thunderbolt,shadowball,voltswitch';
    // ⑤ 3칸이면 빈 칸에
    career = useConsumable(career, 'rotomcatalog', byKey, 'probe-rotom', '0479-0005', null);
    checks.freeSlot = mon().speciesKey === '0479-0005' && mon().moves.join() === 'thunderbolt,shadowball,voltswitch,leafstorm';
    checks.sameFormRejected = useConsumable(career, 'rotomcatalog', byKey, 'probe-rotom', '0479-0005', null) === null;
    // ⑥
    checks.nonRotomRejected = useConsumable(career, 'rotomcatalog', byKey, base.owned[0].id, '0479-0001', null) === null;
    checks.stillOwned = career.inventory.rotomcatalog === 1;

    // ⑦ 도구 데이터 · 가격 · 등급 · 아이콘
    const prices = await (await fetch('/assets/data/item_prices.json', { cache: 'no-store' })).json();
    const grades = await (await fetch('/assets/data/item_grades.json', { cache: 'no-store' })).json();
    const ids = ['dousedrive', 'shockdrive', 'burndrive', 'chilldrive', 'rotomcatalog'];
    info.items = ids.map((id) => `${id} ${DATA.items[id]?.ko} ${DATA.items[id]?.kind} ${prices[id]} ${grades[id]}`);
    checks.itemData = ids.every((id) => DATA.items[id] && prices[id] === 5000 && grades[id] === 'rare') && DATA.items.rotomcatalog.kind === 'consumable' && DATA.items.dousedrive.kind === 'held';
    const icons = await Promise.all(ids.map((id) => new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img.naturalWidth); img.onerror = () => resolve(0); img.src = `/assets/item/${id}.png`; })));
    info.icons = icons;
    checks.icons = icons.every((w) => w === 40);

    // ⑧ 가방 사용 창
    const { ConsumablePanel } = await import('/src/ui/consumablePanel.ts');
    const panelCareer = { ...career, owned: career.owned.map((m) => (m.id === 'probe-rotom' ? { ...m, speciesKey: '0479-0001', moves: ['thunderbolt', 'shadowball', 'voltswitch', 'overheat'] } : m)) };
    let used = null;
    const panel = new ConsumablePanel({
      itemId: 'rotomcatalog',
      career: panelCareer,
      byKey,
      use: async (id, monId, moveId, replaceIndex) => {
        used = { id, monId, moveId, replaceIndex };
        const next = useConsumable(panelCareer, id, byKey, monId, moveId, replaceIndex);
        if (!next) throw new Error('지금은 사용할 수 없습니다.');
        return next;
      },
      onDone: (_c, message) => { info.doneMessage = message; },
      onClose: () => undefined,
    });
    document.body.append(panel.root);
    await wait(200);
    const rows = [...panel.root.querySelectorAll('.consumable-target')];
    info.targets = rows.map((r) => `${r.textContent.trim()} disabled=${r.disabled}`);
    checks.onlyRotomSelectable = rows.length === 2 && rows.filter((r) => !r.disabled).length === 1;
    rows.find((r) => !r.disabled)?.click();
    await wait(200);
    const formButtons = [...panel.root.querySelectorAll('.consumable-form')];
    info.formRows = formButtons.map((b) => `${b.textContent.trim()}${b.disabled ? ' (막힘)' : ''}`);
    checks.sixForms = formButtons.length === 6 && formButtons.filter((b) => b.disabled).length === 1 && formButtons.find((b) => b.disabled)?.dataset.form === '0479-0001';
    // 캡처용으로 둔 채, 워시로 바꿔 본 결과는 따로 (창을 하나 더 열지 않는다)
    const planWash = rotomMovesFor(panelCareer.owned.find((m) => m.id === 'probe-rotom'), '0479-0002');
    checks.panelPlanReplacesSignature = planWash?.needsReplace === false && planWash.moves.join() === 'thunderbolt,shadowball,voltswitch,hydropump';
    await wait(500);
  } catch (error) {
    info.error = String(error?.stack ?? error);
  }
  return { checks, info, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k) };
})();
