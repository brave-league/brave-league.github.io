// 기술 UI 1.3배 검증: 칸이 커지고, 긴 기술명(7~8자)도 말줄임 없이 한 줄에 들어가는지, 메가진화 아이콘이 패널 가운데 위인지.
// 왼쪽에 긴 이름 기술 4개(라이트닝드라이브·플레어드라이브·아쿠아브레이크·블레이즈킥)를 넣고 배틀을 시작한다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/move-ui-scale.png 1280 760 검증기록/probe/move-ui-scale.setup.js 400
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const pbl = window.__pbl;
  const find = (id) => pbl.roster.find((e) => e.dataId === id);
  const blaziken = find('blaziken');
  const left = { entry: blaziken, build: { ...pbl.defaultBuild(blaziken), moves: ['electrodrift', 'flareblitz', 'liquidation', 'blazekick'], item: 'blazikenite' }, shiny: false, gender: 'male' };
  const right = { entry: find('charmander'), build: pbl.defaultBuild(find('charmander')), shiny: false, gender: 'male' };
  await pbl.startBattle(
    { members: [left], control: 'manual', autoSend: true, mega: 'select' },
    { members: [right], control: 'ai', autoSend: true, mega: 'auto' },
  );
  await wait(1200);
  pbl.game.step = () => {};
  await wait(200);
  const stage = document.getElementById('stage');
  const k = stage.getBoundingClientRect().height / 720;
  const box = document.querySelector('.move-panel--left .move-box');
  const r = box.getBoundingClientRect();
  result.boxSize = [Math.round((r.width / k) * 10) / 10, Math.round((r.height / k) * 10) / 10];
  // 칸: 가로 230·세로 42 (캔버스 px) × 1.3배
  checks.box13x = Math.abs(r.width / k - 230 * 0.703125 * 1.3) < 0.6 && Math.abs(r.height / k - 42 * 0.703125 * 1.3) < 0.6;
  // 그림 3조각: 원·PP 칸은 원본 비율 그대로, 가운데만 늘어난다
  const bg = getComputedStyle(box).backgroundImage;
  checks.threeSlice = ['-l.png', '-m.png', '-r.png'].every((piece) => bg.includes(piece));
  // 패널은 화면 끝 쪽으로 (여백 20 캔버스 px)
  const field = document.getElementById('field').getBoundingClientRect();
  const lp = document.querySelector('.move-panel--left').getBoundingClientRect();
  const rp = document.querySelector('.move-panel--right').getBoundingClientRect();
  result.margins = [Math.round((lp.left - field.left) / k), Math.round((field.right - rp.right) / k)];
  checks.nearEdges = result.margins.every((m) => Math.abs(m - 20 * 0.703125) < 1);
  const names = [...document.querySelectorAll('.move-panel--left .move-box-name')];
  result.names = names.map((n) => [n.textContent, Math.round(n.scrollWidth), Math.round(n.clientWidth), getComputedStyle(n).fontSize]);
  checks.noEllipsis = names.every((n) => n.scrollWidth <= n.clientWidth + 0.5);
  // 가장 긴 이름(8자)까지 12px 그대로
  const shortName = [...document.querySelectorAll('.move-panel--right .move-box-name')][0];
  checks.namesFull12 = [...names, shortName].every((n) => Math.abs(parseFloat(getComputedStyle(n).fontSize) - 12 * k) < 0.1);
  // 메가진화 아이콘: 왼쪽 패널 가운데 위
  const panel = document.querySelector('.move-panel--left').getBoundingClientRect();
  const mega = document.querySelector('.mega-evo');
  if (mega && !mega.hidden && mega.getBoundingClientRect().width > 0) {
    const m = mega.getBoundingClientRect();
    result.mega = [Math.round(m.left + m.width / 2 - (panel.left + panel.width / 2)), Math.round(panel.top - m.bottom)];
    checks.megaCentered = Math.abs(m.left + m.width / 2 - (panel.left + panel.width / 2)) < 2 && m.bottom <= panel.top + 1 && panel.top - m.bottom < 20 * k;
  }
  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
