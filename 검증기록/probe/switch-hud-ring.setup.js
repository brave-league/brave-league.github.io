// 교체 쿨타임 링형 최종 확인 (2026-10-25).
// 왼쪽은 4.6초 쿨타임, 오른쪽은 교체 가능 상태로 한 화면에 보여 준다.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 25000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  await wait(300);
  document.querySelector('[data-dev-toggle]')?.click();
  await wait(150);
  document.querySelector('[data-dev="battle"]')?.click();
  await until(() => document.querySelector('.btn-start'), 15000);
  document.querySelectorAll('.team-add').forEach((button) => button.click());
  await wait(250);
  document.querySelector('.btn-start')?.click();
  const game = await until(() => (window.__pbl?.game?.fighters ? window.__pbl.game : null), 25000);
  if (!game) return { started: false };
  await wait(500);

  // 왼쪽은 쿨타임, 오른쪽은 준비 상태로 고정한다.
  const hold = setInterval(() => {
    game.switchCooldown[0] = 276; // 4.6초
    game.switchCooldown[1] = 0;
  }, 50);
  hold;
  await wait(300);

  const box = (node) => {
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const sides = ['#team-left', '#team-right'].map((selector) => {
    const strip = document.querySelector(selector);
    const cd = strip?.querySelector('.strip-cooldown');
    const text = cd?.querySelector('.strip-cd-text');
    const ring = cd?.querySelector('.strip-cd-bar');
    const label = cd?.querySelector('.strip-cd-label');
    const stripBox = box(strip);
    const ringBox = box(ring);
    const textBox = box(text);
    return {
      strip: stripBox,
      cooldown: box(cd),
      ring: ringBox,
      text: textBox,
      label: box(label),
      labelHidden: label ? getComputedStyle(label).display === 'none' : null,
      textContent: text?.textContent,
      fontText: text ? getComputedStyle(text).fontSize : null,
      colorText: text ? getComputedStyle(text).color : null,
      ready: cd?.classList.contains('ready'),
      ringAboveBottom: Boolean(ringBox && stripBox) && ringBox.bottom <= stripBox.bottom + 1 && ringBox.right <= stripBox.right + 1,
      textAboveRing: Boolean(textBox && ringBox) && textBox.bottom <= ringBox.top + 1,
    };
  });
  return { started: true, sides };
})();

