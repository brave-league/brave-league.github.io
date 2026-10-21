// 배틀 위 HUD hud07 (자료/ui/hud07_parallel_particles) 검증 (판 2/3배의 1.3배·필드 양끝·위 여백 12, 타이머·입자 2/3배).
// 3 대 2 배틀을 시작해 판·아이콘·이름·레벨·HP·볼·타입·입자·타이머를 확인하고, HP 를 강제로 바꿔 채움 clip·색을 본다.
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/hud07.png 1280 760 검증기록/probe/hud07.setup.js 600
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  const pbl = window.__pbl;
  const mk = (entry) => ({ entry, build: pbl.defaultBuild(entry), shiny: false, gender: 'male' });
  const find = (id) => pbl.roster.find((e) => e.dataId === id);
  await pbl.startBattle(
    { members: [mk(find('bulbasaur')), mk(find('pikachu')), mk(find('gengar'))], control: 'manual', autoSend: false, mega: 'auto' },
    { members: [mk(find('charmander')), mk(find('squirtle'))], control: 'ai', autoSend: true, mega: 'auto' },
  );
  await wait(1200);
  const game = pbl.game;
  const layer = document.querySelector('.hud7-layer');
  const left = layer.querySelector('.hud7--left');
  const right = layer.querySelector('.hud7--right');
  checks.shown = !left.hidden && !right.hidden && !layer.querySelector('.hud7-timer').hidden;
  checks.noKitHud = !document.querySelector('.hud-portrait, .hud-trainer, .hud--left');

  // 부품 그림이 다 받아졌는지
  const imgs = [...layer.querySelectorAll('img')];
  await wait(300);
  result.notLoaded = imgs.filter((img) => !(img.complete && img.naturalWidth > 0)).map((img) => img.src.split('/').pop());
  checks.imagesLoaded = result.notLoaded.length === 0;

  // 자리: 판 520×110 × 배율, 좌우 대칭, 타이머 가운데
  const field = document.getElementById('field').getBoundingClientRect();
  const k = field.height / 720; // 화면 배율 (u)
  const h7 = ((k * 2) / 3) * 1.3; // 2/3배의 1.3배 (사용자 결정)
  const lr = left.getBoundingClientRect();
  const rr = right.getBoundingClientRect();
  const tr = layer.querySelector('.hud7-timer').getBoundingClientRect();
  result.panel = [Math.round(lr.width / k), Math.round(lr.height / k)];
  checks.panelSize = Math.abs(lr.width - 520 * h7) < 1 && Math.abs(lr.height - 110 * h7) < 1;
  // 1.3배라 판은 필드 양끝에 바로 붙는다
  checks.symmetric = Math.abs(lr.left - field.left) < 1 && Math.abs(field.right - rr.right) < 1 && Math.abs(lr.top - rr.top) < 0.5;
  // 판과 타이머가 겹치지 않는다
  checks.noOverlapTimer = lr.right <= tr.left + 0.5 && tr.right <= rr.left + 0.5;
  checks.timerCentered = Math.abs(tr.left + tr.width / 2 - (field.left + field.width / 2)) < 1;

  // 글자: 이름·레벨·HP 숫자·타이머
  const [l0, r0] = game.fighters;
  const text = (root, sel) => root.querySelector(sel).textContent;
  result.leftName = text(left, '.hud7-name');
  checks.names = text(left, '.hud7-name').includes(l0.shownName) && text(right, '.hud7-name').includes(r0.shownName);
  checks.levels = text(left, '.hud7-level') === `Lv.${l0.shownLevel}` && text(right, '.hud7-level') === `Lv.${r0.shownLevel}`;
  checks.hpNumbers = Number(text(left, '.hud7-hp-num')) === l0.hp && Number(text(right, '.hud7-hp-num')) === r0.hp;
  const seconds = Math.max(0, Math.ceil((game.timeLimit - game.tick) / 60));
  result.timer = [text(layer, '.hud7-timer-num'), seconds];
  checks.timer = Math.abs(Number(text(layer, '.hud7-timer-num')) - seconds) <= 1;
  // 아이콘: 초상화, 테두리 요소 없음
  checks.iconPortrait = left.querySelector('.hud7-icon').src.includes('/portrait/') && !left.querySelector('.frame, .bg');
  // 볼 수 = 팀 수, 타입 배지 수 = 타입 수 (보이는 자리 하나에만)
  checks.balls = left.querySelectorAll('.hud7-ball').length === 3 && right.querySelectorAll('.hud7-ball').length === 2;
  const visibleTypes = (root) => [...root.querySelectorAll('.hud7-type')].filter((t) => t.offsetParent !== null).length;
  result.types = [visibleTypes(left), l0.shownTypes.length];
  checks.typeBadges = visibleTypes(left) === l0.shownTypes.length && visibleTypes(right) === r0.shownTypes.length;
  // 배지: 타입 색 둥근 판 + 흰 한글 (이상해씨 = 풀·독, 파이리 = 불꽃)
  const badges = [...left.querySelectorAll('.hud7-type'), ...right.querySelectorAll('.hud7-type')];
  result.badges = badges.map((b) => [b.textContent, getComputedStyle(b).backgroundColor]);
  checks.typeBadgeLook =
    badges.map((b) => b.textContent).join(' ') === '풀 독 불꽃' &&
    badges.every((b) => getComputedStyle(b).color === 'rgb(255, 255, 255)' && parseFloat(getComputedStyle(b).borderTopLeftRadius) > 0) &&
    new Set(result.badges.map(([, bg]) => bg)).size === 3;
  // 초상화 테두리 (팀 색)
  checks.iconBorder = [left, right].every((root) => parseFloat(getComputedStyle(root.querySelector('.hud7-icon')).borderTopWidth) > 0);
  // 볼 줄 자리는 타입 수와 상관없이 고정: 판 바깥 끝 (왼쪽 판은 오른쪽에서 44, 오른쪽 판은 왼쪽에서 44)
  const pl = left.querySelector('.hud7-party').getBoundingClientRect();
  const pr = right.querySelector('.hud7-party').getBoundingClientRect();
  result.partyEdges = [lr.right - pl.right, pr.left - rr.left];
  checks.partyFixed = result.partyEdges.every((d) => Math.abs(d - 44 * h7) < 1);
  // 입자: 판 뒤(먼저 붙음)에서 타이머 앞까지, 반짝임
  const pLeft = layer.querySelector('.hud7-particles--left');
  checks.particles =
    Boolean(pLeft) && getComputedStyle(pLeft).animationName === 'hud7-twinkle' &&
    Math.abs(pLeft.getBoundingClientRect().right - tr.left) < 1 &&
    [...layer.children].indexOf(pLeft) < [...layer.children].indexOf(left);
  // 타이머는 이전 크기 (192×96 × 2/3), HP 판은 위로 올림 (위 여백 12 × 판 배율)
  checks.timerSize = Math.abs(tr.width - 192 * (k * 2) / 3) < 1;
  checks.panelRaised = Math.abs(lr.top - field.top - 12 * h7) < 1;

  // 게임 진행을 멈춘다 (HP 를 직접 바꾸는 동안 기술에 맞지 않게, 캡처도 같은 화면으로)
  game.step = () => {};
  // HP 채움: 비율만큼 clip, 색 단계, 0 이면 숨김. 오른쪽은 오른쪽 기준
  const fillOf = (root) => root.querySelector('.hud7-fill');
  const hpSteps = [];
  for (const ratio of [0.6, 0.3, 0.1, 0]) {
    for (const p of [l0, r0]) p.hp = Math.round(p.maxHp * ratio);
    await wait(120);
    const lf = fillOf(left);
    const rf = fillOf(right);
    hpSteps.push({ ratio, left: lf.style.clipPath, right: rf.style.clipPath, color: lf.src.match(/_(green|yellow|red)\.png/)?.[1], empty: left.querySelector('.hud7-hp').classList.contains('is-empty') });
  }
  result.hpSteps = hpSteps;
  // 왼쪽은 오른쪽을 (1-비율)% 잘라 내고, 오른쪽은 왼쪽을 잘라 낸다
  const pct = (clip) => Number(clip.match(/([\d.]+)%/)?.[1] ?? NaN);
  checks.hpClipLeft = hpSteps.slice(0, 3).every((s) => /^inset\(0(px)? [\d.]+% 0(px)? 0(px)?\)$/.test(s.left) && Math.abs(pct(s.left) - (1 - s.ratio) * 100) < 1);
  checks.hpClipRight = hpSteps.slice(0, 3).every((s) => /^inset\(0(px)? 0(px)? 0(px)? [\d.]+%\)$/.test(s.right) && Math.abs(pct(s.right) - (1 - s.ratio) * 100) < 1);
  checks.hpColors = hpSteps[0].color === 'green' && hpSteps[1].color === 'yellow' && hpSteps[2].color === 'red';
  checks.hpZeroHidden = hpSteps[3].empty && getComputedStyle(fillOf(left)).visibility === 'hidden';
  // 되돌리고 캡처
  for (const p of [l0, r0]) p.hp = Math.round(p.maxHp * 0.72);
  await wait(1100);

  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
