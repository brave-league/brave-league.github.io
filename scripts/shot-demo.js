// 기술시연 창(.demo) 확인용 캡처 설정: 양쪽에서 하나씩 고르고 왼쪽 기술 탭에서 첫 기술시연을 연다.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const left = document.querySelector('.side');
  const right = document.querySelector('.side-right');
  await wait(400);

  left.querySelector('.cell:not(:disabled)')?.click();
  await wait(120);
  right.querySelector('.cell:not(:disabled)')?.click();
  await wait(200);

  // 왼쪽은 기술 탭을 열고 첫 기술의 기술시연을 띄운다.
  left.querySelectorAll('.tab')[2]?.click();
  await wait(200);
  const demo = left.querySelector('.move-row .btn-demo');
  if (!demo) return JSON.stringify({ error: '기술시연 단추를 찾지 못함', rows: left.querySelectorAll('.move-row').length });
  demo.click();
  await wait(2600);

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
  const root = document.querySelector('.demo');
  const box = document.querySelector('.demo-box');
  const canvas = document.querySelector('.demo-canvas');
  return JSON.stringify({
    hidden: root ? root.hidden : null,
    unit: root ? getComputedStyle(root).getPropertyValue('--u').trim() : null,
    boxRect: rectOf(box),
    boxFrame: frameOf(box),
    boxBg: box ? getComputedStyle(box).backgroundColor : null,
    boxAccent: box ? getComputedStyle(box).getPropertyValue('--accent').trim() : null,
    headerRect: rectOf(document.querySelector('.demo-header')),
    nameRect: rectOf(document.querySelector('.demo-name')),
    nameFont: fontOf(document.querySelector('.demo-name')),
    nameShadow: document.querySelector('.demo-name') ? getComputedStyle(document.querySelector('.demo-name')).textShadow.slice(-24) : null,
    badgeRect: rectOf(document.querySelector('.demo-title .type-badge')),
    badgeRadius: document.querySelector('.demo-title .type-badge') ? getComputedStyle(document.querySelector('.demo-title .type-badge')).borderRadius : null,
    closeRect: rectOf(document.querySelector('.demo-header .btn-small')),
    closeFrame: document.querySelector('.demo-header .btn-small') ? getComputedStyle(document.querySelector('.demo-header .btn-small')).borderWidth : null,
    canvasRect: rectOf(canvas),
    canvasBuffer: canvas ? [canvas.width, canvas.height] : null,
    statusFont: fontOf(document.querySelector('.demo-status')),
    descFont: fontOf(document.querySelector('.demo-desc')),
    statusText: document.querySelector('.demo-status')?.textContent ?? null,
    galmuri: document.fonts.check('12px Galmuri11B'),
  });
})();
