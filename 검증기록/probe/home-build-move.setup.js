(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 12000) => {
    for (let t = 0; t < ms / 20; t++) {
      const v = await fn();
      if (v) return v;
      await wait(20);
    }
    return null;
  };
  await until(() => document.querySelector('[data-dev-toggle]'));
  document.querySelector('[data-dev-toggle]')?.click();
  document.querySelector('[data-dev="home"]')?.click();
  await until(() => document.querySelector('#dev-home-screen:not([hidden])'));
  document.querySelector('[data-dev-home="open-build"]')?.click();
  await wait(200);
  const modes = [...document.querySelectorAll('[data-build-mode]')].map((el) => el.textContent);
  const checks = {
    panel: document.querySelector('.home-build')?.hidden === false,
    modes: modes.join() === '설치,이동,바닥 변경,철거',
    moveHint: Boolean(document.querySelector('[data-build-mode="move"]')),
  };
  return { checks, failed: Object.entries(checks).filter(([, v]) => !v).map(([k]) => k), modes };
})();
