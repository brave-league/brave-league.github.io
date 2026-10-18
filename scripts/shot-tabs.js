// 능력치·도구 탭 확인용 캡처 설정: 왼쪽은 능력치, 오른쪽은 도구를 열고 이로치까지 켜 둔다.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const left = document.querySelector('.side');
  const right = document.querySelector('.side-right');
  await wait(400);

  const fill = async (side, picks) => {
    side.querySelector('.cell:not(:disabled)')?.click();
    for (let step = 1; step < picks; step++) {
      side.querySelector('.team-add')?.click();
      await wait(80);
      const cells = [...side.querySelectorAll('.cell:not(:disabled)')];
      cells[(step * 7) % cells.length]?.click();
      await wait(80);
    }
  };
  await fill(left, 2);
  await fill(right, 2);
  // 이로치 표시를 켜서 금빛 테두리(킷 금색)를 확인한다.
  left.querySelector('.shiny-toggle')?.click();
  right.querySelector('.shiny-toggle')?.click();
  await wait(120);
  // 왼쪽은 능력치, 오른쪽은 도구 탭.
  left.querySelectorAll('.tab')[1]?.click();
  right.querySelectorAll('.tab')[3]?.click();
  await wait(200);

  const rectOf = (node) => {
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  };
  const fontOf = (node) => {
    if (!node) return null;
    const s = getComputedStyle(node);
    return `${s.fontFamily.split(',')[0]} ${s.fontSize}`;
  };
  const statRow = document.querySelector('.stat-row');
  const statOut = document.querySelector('.stat-out');
  const bar = document.querySelector('.stat-bar');
  const itemRow = document.querySelector('.item-row');
  const shiny = document.querySelector('.shiny-toggle');
  return JSON.stringify({
    statRow: rectOf(statRow),
    statLabelFont: fontOf(statRow?.querySelector('.stat-label') ?? null),
    statOut: rectOf(statOut),
    statOutFrame: statOut ? `${getComputedStyle(statOut).borderWidth} / radius ${getComputedStyle(statOut).borderRadius}` : null,
    statOutFont: fontOf(statOut),
    statBarRect: rectOf(bar),
    statBarRadius: bar ? getComputedStyle(bar).borderRadius : null,
    totalFont: fontOf(document.querySelector('.stat-total')),
    itemRow: rectOf(itemRow),
    itemRowRadius: itemRow ? getComputedStyle(itemRow).borderRadius : null,
    itemNameFont: fontOf(itemRow?.querySelector('.item-name') ?? null),
    itemSearch: rectOf(document.querySelector('.side-right .search')),
    shinyRect: rectOf(shiny),
    shinyBorder: shiny ? getComputedStyle(shiny).borderColor : null,
    shinyShadow: shiny ? getComputedStyle(shiny).boxShadow : null,
    galmuri: document.fonts.check('12px Galmuri11B'),
  });
})();
