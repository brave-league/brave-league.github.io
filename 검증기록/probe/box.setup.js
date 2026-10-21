// 포켓몬 박스 화면 검증 (2026-10-20, 포켓몬 > 박스)
//  1) 규칙(src/app/boxStorage.ts): 30칸 맞추기·빈칸 '', 다 차면 새 박스, 목장 수용량 초과 금지·목장 최소 1마리, 바꾸기, 찾기
//  2) 화면: 목장 줄(목장 3/6, 칸 6) · ◀ 박스1 30/30 ▶ · 칸 아이콘(assets/box, 이로치는 shiny) · 커서 '이름 Lv.n'
//     · 누르면 오른쪽 정보창(박스 색) · 박스 → 목장 빈칸 끌기(저장) · 목장 안 바꾸기 · ◀▶ 누르기 · 끌고 ▶ 위에 머물면 박스 넘김
//     · [검색] · [리스트] 준비중 · Esc 로 닫으면 목장이 새 목록으로 선다
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/box.png 1280 760 검증기록/probe/box.setup.js 400
// 캡처용: 파일 앞에 window.__boxProbe = { stop: 'open' | 'drag' }; 를 붙인 사본.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 10000) => {
    for (let t = 0; t < ms / 40; t++) {
      const value = await fn();
      if (value) return value;
      await wait(40);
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
  const opts = window.__boxProbe ?? {};
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createStarterOwned } = await import('/src/app/career.ts');
  const B = await import('/src/app/boxStorage.ts');
  await until(() => window.__pbl);
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((entry) => [entry.key, entry]));
  const base = roster.filter((entry) => entry.key === entry.no);

  // 세이브: 목장 3마리, 박스1 꽉(30), 박스2 에 1마리(5번 칸). 박스1 첫 칸은 이로치.
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const add = (key) => {
    const mon = createStarterOwned(byKey.get(key));
    career.owned.push(mon);
    return mon;
  };
  const r1 = add('0001');
  const r2 = add('0007');
  career.party.push(r1.id, r2.id);
  const box1 = base.slice(9, 39).map((entry) => add(entry.key).id);
  career.owned.find((m) => m.id === box1[0]).shiny = true;
  const pika = add('0133'); // 이브이 (박스1 의 도감 10~39 와 겹치지 않게)
  const box2 = Array.from({ length: 30 }, (_, i) => (i === 5 ? pika.id : ''));
  career.boxes = [box1, box2];

  // ── 1) 규칙 ──
  const boxes = B.normalizeBoxes(career);
  checks.normalize30 = boxes.length === 2 && boxes.every((b) => b.length === 30) && boxes[1][5] === pika.id;
  const legacy = B.normalizeBoxes({ ...career, boxes: [[pika.id]] });
  checks.legacyPadded = legacy[0].length === 30 && legacy[0][0] === pika.id;
  const fullCareer = { ...career, boxes: [box1] };
  checks.growWhenFull = B.normalizeBoxes(fullCareer).length === 2 && B.normalizeBoxes(fullCareer)[1].every((id) => id === '');
  const toRanch = B.moveMon(career, { area: 'box', box: 0, index: 0 }, { area: 'ranch', index: 3 });
  checks.boxToRanch = toRanch.career.party.length === 4 && toRanch.career.party[3] === box1[0] && toRanch.career.boxes[0][0] === '';
  const full = { ...career, party: [...career.party, box1[1], box1[2], box1[3]] };
  const over = B.moveMon(full, { area: 'box', box: 1, index: 5 }, { area: 'ranch', index: 6 });
  checks.ranchFull = over.error === '목장이 가득 찼습니다 (6마리)';
  const solo = { ...career, party: [career.party[0]] };
  const lastOut = B.moveMon(solo, { area: 'ranch', index: 0 }, { area: 'box', box: 1, index: 0 });
  checks.keepOne = lastOut.error === '목장에는 한 마리 이상 있어야 합니다';
  const swap = B.moveMon(career, { area: 'ranch', index: 0 }, { area: 'box', box: 1, index: 5 });
  checks.swap = swap.career.party[0] === pika.id && swap.career.boxes[1][5] === career.party[0];
  checks.findSpot = JSON.stringify(B.findSpot(career, boxes, pika.id)) === JSON.stringify({ area: 'box', box: 1, index: 5 });

  // ── 2) 화면 ──
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farmEl = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  if (!farmEl) return done();
  await wait(300);
  farmEl.querySelector('.home-menu-item[data-menu="pokemon"] .home-menu-button').click();
  (await until(() => farmEl.querySelector('.home-menu-panel:not([hidden]) .home-menu-row[data-item="박스"]'))).click();
  const screen = await until(() => document.querySelector('.box-screen'));
  checks.opened = Boolean(screen);
  if (!screen) return done();
  await until(() => screen.querySelector('.box-slot .box-icon')?.src.includes('/box/'), 4000);
  await wait(300);
  const q = (sel) => screen.querySelector(sel);
  const qa = (sel) => [...screen.querySelectorAll(sel)];
  checks.ranchTitle = q('.box-ranch-title').textContent === '목장 3/6' && qa('.box-ranch-grid .box-slot').length === 6 &&
    qa('.box-ranch-grid .box-slot.has-mon').length === 3;
  checks.boxHead = q('.box-name').textContent === '박스1' && q('.box-name').dataset.count === '30/30' && qa('.box-grid .box-slot').length === 30;
  const icons = qa('.box-grid .box-icon');
  await until(() => icons.every((img) => img.complete), 4000);
  result.firstIcon = icons[0]?.src.replace(/^.*assets\//, '');
  checks.icons = icons.every((img) => img.naturalWidth === 68 && img.naturalHeight === 56) && icons[1].src.includes('/box/regular/');
  // 칸에 비해 작아 보이지 않게 키운다 (사용자 요청 2026-10-20)
  checks.iconEnlarged = icons[1].getBoundingClientRect().width / (screen.getBoundingClientRect().width / 1280) > 68 * 1.45;
  // 아이콘이 칸 밖으로 나가지 않는다 (목장 칸 포함)
  checks.iconInsideSlot = qa('.box-slot.has-mon').every((cell) => {
    const s = cell.getBoundingClientRect();
    const i = cell.querySelector('.box-icon').getBoundingClientRect();
    return i.left >= s.left - 0.5 && i.right <= s.right + 0.5 && i.top >= s.top - 0.5 && i.bottom <= s.bottom + 0.5;
  });
  // 칸은 정사각형 (박스·목장 모두)
  checks.squareSlots = qa('.box-slot').every((cell) => Math.abs(cell.offsetWidth - cell.offsetHeight) <= 1);
  // 검색 줄을 열어도 화면(720) 안
  q('[data-action="search"]').click();
  checks.searchFitsScreen = q('.box-search').getBoundingClientRect().bottom <= screen.getBoundingClientRect().bottom;
  q('[data-action="search"]').click();
  checks.ranchNoHScroll = q('.box-ranch-grid').scrollWidth <= q('.box-ranch-grid').clientWidth + 1;
  checks.shinyIcon = icons[0].src.includes('/box/shiny/') && Boolean(q('.box-grid .box-slot .box-shiny'));
  checks.listSoon = q('.box-foot-button.is-soon')?.textContent.includes('준비중');
  // 박스 6번째 줄이 오른쪽 정보 판에 가리지 않는다
  const lastCol = q('.box-grid .box-slot:nth-child(6)').getBoundingClientRect();
  checks.gridNotCovered = lastCol.right <= q('.box-info').getBoundingClientRect().left;
  if (opts.stop === 'open') {
    const first = q('.box-grid .box-slot.has-mon');
    first.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    window.__pbl.box.select(first.dataset.id);
    await wait(300);
    q('.box-grid .box-slot.has-mon:nth-child(8)')?.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    return done();
  }

  const pe = (type, target, x, y) =>
    target.dispatchEvent(new PointerEvent(type, { pointerId: 3, button: 0, buttons: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const center = (node) => {
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  // 커서
  const slot2 = q(`.box-slot[data-id="${box1[1]}"]`);
  slot2.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
  const name2 = byKey.get(career.owned.find((m) => m.id === box1[1]).speciesKey).ko;
  checks.cursor = !q('.box-cursor').hidden && q('.box-cursor').textContent === `${name2} Lv.5`;
  // 누르기 → 정보
  let c = center(slot2);
  pe('pointerdown', slot2, c.x, c.y);
  pe('pointerup', window, c.x, c.y);
  await wait(150);
  checks.clickInfo = !q('.box-info .mi-panel').hidden && q('.box-info .mi-name').textContent.includes(name2) &&
    q(`.box-slot[data-id="${box1[1]}"]`).classList.contains('is-selected');
  checks.infoLight = getComputedStyle(q('.box-info .mi-panel')).position === 'static';
  // 2026-10-21: 박스 정보창에도 아이콘 밑 타입
  {
    const row = q('.box-info .mi-type-row');
    const kk = row.getBoundingClientRect().width / row.offsetWidth || 1;
    result.boxNatureOffset = (row.querySelector('.mi-sub').getBoundingClientRect().left - row.getBoundingClientRect().left) / kk;
    checks.boxNatureFixed = Math.abs(result.boxNatureOffset - 140) < 0.6;
  }
  checks.boxInfoTypes = q('.box-info .mi-type-row .mi-type') !== null && q('.box-info .mi-panel').scrollHeight <= q('.box-info .mi-panel').clientHeight + 1;

  // 박스 → 목장 빈칸으로 끌기
  const fromSlot = q(`.box-slot[data-id="${box1[1]}"]`);
  const emptyRanch = qa('.box-ranch-grid .box-slot:not(.has-mon)')[0];
  c = center(fromSlot);
  const t = center(emptyRanch);
  pe('pointerdown', fromSlot, c.x, c.y);
  pe('pointermove', window, c.x + 20, c.y);
  pe('pointermove', window, t.x, t.y);
  checks.ghost = Boolean(q('.box-ghost')) && q(`.box-slot[data-id="${box1[1]}"]`).classList.contains('is-lifted');
  if (opts.stop === 'drag') {
    q('.box-ghost').style.left = `${(t.x - screen.getBoundingClientRect().left) / (screen.getBoundingClientRect().width / 1280)}px`;
    return done();
  }
  pe('pointerup', window, t.x, t.y);
  await until(() => q('.box-ranch-title').textContent === '목장 4/6', 3000);
  const saved1 = await store.load(0);
  checks.dragToRanch = q('.box-ranch-title').textContent === '목장 4/6' && saved1.party[3] === box1[1] && saved1.boxes[0][1] === '';
  checks.boxCount = q('.box-name').dataset.count === '29/30';

  // 목장 안 바꾸기 (0 ↔ 1)
  const ra = qa('.box-ranch-grid .box-slot.has-mon');
  const [id0, id1] = [ra[0].dataset.id, ra[1].dataset.id];
  c = center(ra[0]);
  const c1 = center(ra[1]);
  pe('pointerdown', ra[0], c.x, c.y);
  pe('pointermove', window, c.x + 20, c.y);
  pe('pointermove', window, c1.x, c1.y);
  pe('pointerup', window, c1.x, c1.y);
  await until(async () => (await store.load(0)).party[0] === id1, 3000);
  const saved2 = await store.load(0);
  checks.ranchSwap = saved2.party[0] === id1 && saved2.party[1] === id0;

  // ◀ ▶
  q('.box-arrow.is-next').click();
  await wait(100);
  checks.nextBox = q('.box-name').textContent === '박스2' && q(`.box-slot[data-id="${pika.id}"]`)?.dataset.index === '5';
  q('.box-arrow.is-prev').click();
  await wait(100);
  // 끌고 ▶ 위에 머물면 박스가 넘어가고, 거기 칸에 놓는다
  const mover = q(`.box-slot[data-id="${box1[2]}"]`);
  c = center(mover);
  const arrow = center(q('.box-arrow.is-next'));
  pe('pointerdown', mover, c.x, c.y);
  pe('pointermove', window, c.x + 20, c.y);
  pe('pointermove', window, arrow.x, arrow.y);
  await wait(800);
  checks.hoverFlip = window.__pbl.box.currentBox === 1;
  const dest = q('.box-grid .box-slot[data-index="0"]');
  const d = center(dest);
  pe('pointermove', window, d.x, d.y);
  pe('pointerup', window, d.x, d.y);
  await until(async () => (await store.load(0)).boxes[1][0] === box1[2], 3000);
  const saved3 = await store.load(0);
  checks.dropOtherBox = saved3.boxes[1][0] === box1[2] && saved3.boxes[0][2] === '';

  // 검색: 박스2 의 이브이
  q('.box-arrow.is-prev').click();
  q('[data-action="search"]').click();
  const input = q('.box-search input');
  checks.searchOpen = !q('.box-search').hidden;
  input.value = '이브';
  q('.box-search').requestSubmit();
  await wait(150);
  checks.searchFound = window.__pbl.box.currentBox === 1 && q(`.box-slot[data-id="${pika.id}"]`)?.classList.contains('is-selected') &&
    q('.box-info .mi-name').textContent.includes('이브이');
  input.value = '없는이름';
  q('.box-search').requestSubmit();
  await wait(100);
  checks.searchMiss = !q('.box-toast').hidden && q('.box-toast').textContent === '찾는 포켓몬이 없습니다';

  // Esc → 검색 닫기 → 한 번 더 Esc 로 화면 닫기 → 목장 4마리
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
  await wait(50);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
  await until(() => !document.querySelector('.box-screen'), 2000);
  await wait(300);
  checks.closed = !document.querySelector('.box-screen') && window.__pbl.farm.mons.length === 4;
  return done();
})();
