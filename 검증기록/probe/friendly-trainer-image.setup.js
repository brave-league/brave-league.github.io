// 친선전 화면의 트레이너 초상화 표시 검증 (2026-10-22). 브레이브는 모든 트레이너에게 그림이 있다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/friendly-trainer-image.png 1280 720 검증기록/probe/friendly-trainer-image.setup.js 1000
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 15000) => {
    for (let t = 0; t < ms / 50; t++) {
      const value = fn();
      if (value) return value;
      await wait(50);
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
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { createStarterCareer, createWildOwned } = await import('/src/app/career.ts');
  await until(() => window.__pbl);
  const byKey = new Map(window.__pbl.roster.map((entry) => [entry.key, entry]));
  const store = new LocalCareerStore(guestDbName());
  await store.delete(0).catch(() => {});
  const career = createStarterCareer('게스트', byKey.get('0004'));
  const team = [['0006', 62], ['0009', 63], ['0003', 64], ['0025', 65], ['0094', 64], ['0149', 65]].map(([key, level]) =>
    createWildOwned(byKey.get(key), level),
  );
  career.owned = team;
  career.party = team.map((mon) => mon.id);
  career.player = { ...career.player, season: 1, day: 6, period: '낮', rank: '브레이브', money: 500 };
  career.flags = { ...career.flags, 'friendlySquad:1': team.map((mon) => mon.id).join(',') };
  await store.save(career);
  document.querySelector('[data-action="guest"]').click();
  const farm = await until(() => document.querySelector('#dev-home-screen.is-player:not([hidden])'));
  checks.farmShown = Boolean(farm);
  const match = await until(() => farm?.querySelector('.home-match:not([hidden])'));
  checks.matchButton = Boolean(match);
  if (!match) return done();
  match.click();
  const screen = await until(() => document.querySelector('.friendly-screen'));
  checks.screenOpened = Boolean(screen);
  if (!screen) return done();
  await until(() => screen.querySelectorAll('.friendly-card').length === 6);
  await wait(500);
  const face = screen.querySelector('.friendly-trainer.is-opponent .friendly-trainer-face img');
  checks.trainerFace = Boolean(face);
  if (face) {
    result.face = { src: face.getAttribute('src'), naturalWidth: face.naturalWidth, complete: face.complete };
    checks.src = (face.getAttribute('src') ?? '').includes('league/trainers/');
    checks.loaded = face.complete && face.naturalWidth > 0;
    checks.visible = face.getBoundingClientRect().width > 0;
  }
  checks.playerTrainerFace = Boolean(screen.querySelector('.friendly-trainer.is-player .friendly-trainer-face'));
  checks.trainerNames = screen.querySelectorAll('.friendly-trainer-name').length === 2;
  checks.vsTop = Boolean(screen.querySelector('.friendly-vs.is-top'));
  const levels = [...screen.querySelectorAll('.friendly-foe .friendly-lv')].map((node) => node.textContent);
  result.foeLevels = levels;
  checks.levelCap = levels.length === 6 && levels.every((text) => text === 'Lv.50');
  return done();
})();
