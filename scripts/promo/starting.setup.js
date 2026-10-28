// 홍보 사진: 새 게임 '어떤 스타팅으로 시작할까?' 화면. PBL_SHOW_LOGIN=1 (게스트 새 세이브).
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 20000) => { for (let t = 0; t < ms / 50; t++) { const v = await fn(); if (v) return v; await wait(50); } return null; };
  await until(() => window.__pbl && document.querySelector('[data-action="guest"]'));
  const style = document.createElement('style');
  style.textContent = '.login-dev{display:none!important}';
  document.head.append(style);
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  await new LocalCareerStore(guestDbName()).delete(0).catch(() => {});
  document.querySelector('[data-action="guest"]').click();
  await until(() => document.querySelector('.character-select'));
  document.querySelector('.character-choice.is-female')?.click();
  await wait(200);
  document.querySelector('.character-answer.is-yes')?.click();
  const input = await until(() => document.querySelector('.character-name-input'));
  if (input) {
    input.value = '하나';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  document.querySelector('.character-name-next')?.click();
  await wait(200);
  document.querySelector('.character-answer.is-yes')?.click();
  await wait(2500);
  return { ok: true };
})();
