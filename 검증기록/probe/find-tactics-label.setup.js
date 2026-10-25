// 전투 화면에서 '붙어서'가 DOM 어디에 그려지는지 찾는다.
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 25000) => {
    for (let i = 0; i < ms / 50; i++) {
      const value = fn();
      if (value) return value;
      await wait(50);
    }
    return null;
  };
  await until(() => window.__pbl);
  document.querySelector('[data-dev-toggle]')?.click();
  await wait(150);
  document.querySelector('[data-dev="battle"]')?.click();
  await until(() => document.querySelector('.btn-start'), 15000);
  document.querySelectorAll('.team-add').forEach((button) => button.click());
  await wait(200);
  document.querySelector('.btn-start')?.click();
  const game = await until(() => (window.__pbl?.game?.fighters ? window.__pbl.game : null));
  await wait(800);
  game.fighters[0].tactics = { range: 'close', moves: 'big', stance: 'normal' };
  await wait(300);
  const surrender = document.querySelector('.battle-surrender');
  const surrenderBox = surrender?.getBoundingClientRect();
  const tails = [...document.querySelectorAll('.move-tail')].map((node) => node.textContent);
  const checks = {
    noTacticsInMoveTail: tails.every((text) => !text.includes('붙어서') && !text.includes('큰 기술')),
    noTacticsInBody: !document.body.innerText.includes('붙어서'),
    surrenderVisible: Boolean(surrender) && !surrender.hidden,
    surrenderMoved: Boolean(surrenderBox) && surrenderBox.top >= 120 && surrenderBox.top <= 220 && surrenderBox.right <= window.innerWidth - 2,
    surrenderBigger: Boolean(surrenderBox) && surrenderBox.width >= 100 && surrenderBox.height >= 44,
  };
  const hits = [...document.querySelectorAll('body *')]
    .filter((node) => node.children.length === 0 && /붙어서|맹화/.test(node.textContent ?? ''))
    .map((node) => {
      const r = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        cls: node.className,
        text: node.textContent,
        rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      };
    });
  return { started: Boolean(game), checks, tails, hits, bodyHas: document.body.innerText.includes('붙어서') };
})();



