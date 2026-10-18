// 작전 탭 확인용 캡처 설정: 왼쪽은 작전, 오른쪽은 능력치를 열어 둔다.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const left = document.querySelector('.side');
  const right = document.querySelector('.side-right');
  await wait(400);

  left.querySelector('.cell:not(:disabled)')?.click();
  await wait(120);
  right.querySelector('.cell:not(:disabled)')?.click();
  await wait(120);
  left.querySelectorAll('.tab')[4]?.click();
  right.querySelectorAll('.tab')[1]?.click();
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
  const options = [...document.querySelectorAll('.side .tactic-option')];
  const first = options[0];
  const picked = options.find((node) => node.classList.contains('selected') || node.getAttribute('aria-pressed') === 'true') ?? null;
  return JSON.stringify({
    options: options.length,
    firstRect: rectOf(first),
    firstRadius: first ? getComputedStyle(first).borderRadius : null,
    firstBorder: first ? getComputedStyle(first).borderWidth : null,
    firstFont: fontOf(first),
    pickedRect: rectOf(picked),
    pickedBorder: picked ? getComputedStyle(picked).borderColor : null,
    bodyFont: fontOf(document.querySelector('.side .tactic-body')),
    megaRow: rectOf(document.querySelector('.side .mega-select')),
    galmuri: document.fonts.check('12px Galmuri11B'),
  });
})();
