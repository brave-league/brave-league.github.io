// 선택 화면 확인용 캡처 설정: 양쪽 팀을 채우고 탭(기술·도구)을 열어 둔 뒤 눈금을 재서 돌려준다.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const left = document.querySelector('.side');
  const right = document.querySelector('.side-right');
  await wait(400);

  // 팀 칸을 늘려 가며 서로 다른 포켓몬을 고른다 (칸을 고르면 목록이 다시 그려지므로 매번 다시 찾는다).
  const fill = async (side, picks) => {
    const first = side.querySelector('.cell:not(:disabled)');
    first?.click();
    for (let step = 1; step < picks; step++) {
      side.querySelector('.team-add')?.click();
      await wait(80);
      const cells = [...side.querySelectorAll('.cell:not(:disabled)')];
      cells[(step * 11) % cells.length]?.click();
      await wait(80);
    }
  };
  await fill(left, 3);
  await fill(right, 2);

  // 왼쪽은 포켓몬 목록 탭(기본), 오른쪽은 기술 탭을 열어 둔다.
  right.querySelectorAll('.tab')[2]?.click();
  await wait(200);

  const rectOf = (node) => {
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  };
  const frameOf = (node) => {
    if (!node) return null;
    const s = getComputedStyle(node);
    return `${s.borderWidth} / ${s.borderImageSource.slice(-34)} / radius ${s.borderRadius}`;
  };
  const fontOf = (node) => {
    if (!node) return null;
    const s = getComputedStyle(node);
    return `${s.fontFamily.split(',')[0]} ${s.fontSize}`;
  };
  const card = left.querySelector('.pick-card');
  const rows = [...right.querySelectorAll('.move-row')];
  const slots = [...right.querySelectorAll('.move-slot')];
  return JSON.stringify({
    view: [window.innerWidth, window.innerHeight],
    selectRect: rectOf(document.querySelector('.select')),
    titleFont: fontOf(document.querySelector('.select-title')),
    leftSide: rectOf(left),
    leftSideFrame: frameOf(left),
    leftSideBg: left ? getComputedStyle(left).backgroundColor : null,
    rightSideFrame: frameOf(right),
    labelFont: fontOf(left.querySelector('.side-label')),
    teamSlots: [...left.querySelectorAll('.team-slot')].map(rectOf),
    teamSlotFrame: frameOf(left.querySelector('.team-slot')),
    addRect: rectOf(left.querySelector('.team-add')),
    cardRect: rectOf(card),
    cardFrame: frameOf(card),
    cardFace: rectOf(card?.querySelector('.portrait') ?? null),
    cardFaceFrame: frameOf(card?.querySelector('.portrait') ?? null),
    nameFont: fontOf(card?.querySelector('.pick-name') ?? null),
    cellRect: rectOf(left.querySelector('.cell')),
    cellFaceRect: rectOf(left.querySelector('.cell .portrait')),
    cellFrame: frameOf(left.querySelector('.cell')),
    cellNameFont: fontOf(left.querySelector('.cell-name')),
    tabRect: rectOf(left.querySelector('.tabs')),
    tabFont: fontOf(left.querySelector('.tab')),
    tabsBottom: left.querySelector('.tabs') ? getComputedStyle(left.querySelector('.tabs')).borderBottomWidth : null,
    slots: slots.map(rectOf),
    slot0Frame: frameOf(slots[0]),
    slot0Shadow: slots[0] ? getComputedStyle(slots[0]).boxShadow : null,
    moveRows: rows.length,
    row0: rectOf(rows[0]),
    row0Frame: frameOf(rows[0]),
    rowFont: fontOf(rows[0]?.querySelector('.move-name') ?? null),
    numbersFont: fontOf(rows[0]?.querySelector('.move-numbers') ?? null),
    chip: rectOf(right.querySelector('.move-chip')),
    startRect: rectOf(document.querySelector('.btn-start')),
    startFont: fontOf(document.querySelector('.btn-start')),
    startBg: document.querySelector('.btn-start') ? getComputedStyle(document.querySelector('.btn-start')).backgroundColor : null,
    vsFont: fontOf(document.querySelector('.vs')),
    galmuri: document.fonts.check('12px Galmuri11B'),
  });
})();
