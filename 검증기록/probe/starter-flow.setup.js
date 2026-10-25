// 첫 시작 흐름 검증: 게스트로 플레이 → '어떤 파트너를 고를까?' → (스타터 확인창 NO) → 운명의 포켓몬 YES
// → 받기 연출 → '다음으로' → 전투 튜토리얼 인트로 (2026-10-25: 목장이 아니라 시험관 대화부터). 시작 전에 게스트 세이브를 지운다.
// 끝 상태(캡처): 플레이어 목장. 중간 화면을 찍으려면 맨 앞에 window.__starterStop = 'list' | 'dialog' | 'reveal' 을 붙인다.
// 실행: $env:PBL_SHOW_LOGIN='1'; npx electron scripts/shot-main.cjs 검증기록/probe/starter-flow.png 1280 760 검증기록/probe/starter-flow.setup.js 800
// 이어서 (세이브가 남은 채) starter-return.setup.js 로 '다음부터는 바로 목장'과 '세이브 초기화 후 타이틀로'를 본다.
(async () => {
  const STOP = window.__starterStop ?? 'farm';
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (fn, ms = 8000) => {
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
    result.failed = Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([name]) => name);
    return result;
  };
  const { LocalCareerStore, guestDbName } = await import('/src/app/save.ts');
  const { MYSTERY_MESSAGE } = await import('/src/ui/starterScreen.ts');
  await new LocalCareerStore(guestDbName()).delete(0).catch(() => {});

  // 자료: 스타팅 27마리·무작위 후보 (진화형·전설·환상·UB 없음)
  const data = await (await fetch('/assets/data/starters.json')).json();
  const roster = window.__pbl.roster;
  const byKey = new Map(roster.map((e) => [e.key, e]));
  result.poolSize = data.randomPool.length;
  checks.starters27 = data.starters.length === 9 && data.starters.every((row) => row.length === 3);
  const banned = [144, 150, 151, 251, 386, 493, 772, 789, 793, 803, 888, 1007, 1025];
  checks.poolExcludesLegends = banned.every((no) => !data.randomPool.some((k) => Number(byKey.get(k)?.no) === no));
  // 2026-10-20: 운명의 포켓몬 후보에 패러독스 없음
  checks.poolExcludesParadox = [984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995, 1005, 1006, 1009, 1010, 1020, 1021, 1022, 1023].every((no) => !data.randomPool.some((k) => Number(byKey.get(k)?.no) === no));
  checks.poolHasUnevolved = ['0001', '0004', '0172', '0133', '0010'].every((k) => data.randomPool.includes(k));
  checks.poolNoEvolved = ['0002', '0003', '0005', '0025', '0134'].every((k) => !data.randomPool.includes(k));

  // 1) 게스트로 플레이 → 캐릭터·이름 → 파트너 화면 (2026-10-23 캐릭터 선택 추가 반영)
  document.querySelector('[data-action="guest"]').click();
  await until(() => document.querySelector('.character-select'), 10000);
  document.querySelector('.character-choice.is-male')?.click();
  await wait(150);
  document.querySelector('.character-answer.is-yes')?.click();
  await wait(150);
  const nameInput = await until(() => document.querySelector('.character-name-input'), 10000);
  if (nameInput) {
    nameInput.value = '테스터';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
  }
  document.querySelector('.character-name-next')?.click();
  await wait(150);
  document.querySelector('.character-answer.is-yes')?.click();
  const screen = await until(() => document.querySelector('.starter-screen'), 10000);
  checks.starterShown = Boolean(screen);
  if (!screen) return done();
  checks.title = screen.querySelector('.starter-title')?.textContent === '어떤 파트너를 고를까?';
  checks.monochromeBg = getComputedStyle(screen).backgroundImage.includes('/ui/brave/login.png');
  const cards = [...screen.querySelectorAll('.starter-card[data-key]')];
  result.order = cards.map((c) => c.dataset.key).join(' ');
  checks.order = result.order === data.starters.flat().join(' ');
  // 한 줄에 3마리: 같은 세대 세 칸의 top 이 같고, 다음 세대는 아래
  const tops = cards.map((c) => Math.round(c.getBoundingClientRect().top));
  checks.threePerRow = cards.every((c, i) => tops[i] === tops[i - (i % 3)]) && tops[3] > tops[0];
  checks.namesShown = cards.every((c) => c.querySelector('.starter-name').textContent === byKey.get(c.dataset.key).ko);
  const loaded = () => cards.every((c) => c.querySelector('img').complete && c.querySelector('img').naturalWidth === 40);
  checks.portraitsLoaded = Boolean(await until(loaded, 6000));
  result.notLoaded = cards.filter((c) => !(c.querySelector('img').naturalWidth === 40)).map((c) => c.dataset.key);
  // 목록 초상화 크기 (받기 연출의 2배 비교용)
  const smallWidth = cards[0].querySelector('img').getBoundingClientRect().width;
  const list = screen.querySelector('.starter-list');
  checks.scrolls = list.scrollHeight > list.clientHeight + 100 && getComputedStyle(list).overflowY === 'auto';
  const mystery = screen.querySelector('.starter-card--mystery');
  checks.mysteryLast =
    mystery === screen.querySelector('.starter-grid').lastElementChild &&
    mystery.textContent.includes('운명의 포켓몬') &&
    mystery.querySelector('.starter-portrait--mystery').textContent === '?';
  // 모든 카드의 이름이 카드 안에 들어간다 ('운명의 포켓몬'은 두 줄)
  const overflowing = [...screen.querySelectorAll('.starter-card')].filter((card) => {
    const name = card.querySelector('.starter-name');
    const c = card.getBoundingClientRect();
    const n = name.getBoundingClientRect();
    return name.scrollWidth > name.clientWidth + 0.5 || n.right > c.right - 2 || n.bottom > c.bottom - 2 || n.top < c.top + 2;
  });
  result.overflowingNames = overflowing.map((card) => card.textContent);
  checks.namesInsideCards = overflowing.length === 0;
  checks.mysteryTwoLines = mystery.querySelector('.starter-name').getBoundingClientRect().height > 40;
  if (STOP === 'list') {
    mystery.scrollIntoView({ block: 'center' });
    await wait(300);
    return done();
  }

  // 2) 스타터(파이리) → 확인창 (조사 '를') → NO 면 그대로
  cards.find((c) => c.dataset.key === '0004').click();
  let dialog = await until(() => document.querySelector('.sky-dialog'));
  checks.starterConfirm = dialog?.querySelector('.sky-dialog-message').textContent === '파이리를 파트너로 고를까요?';
  // 스카이 그림: 미리 자른 9조각을 겹쳐 깐다 (skyArt.css)
  checks.dialogSkyArt = getComputedStyle(dialog).backgroundImage.includes('/ui/home/sky/button-c.png');
  dialog.querySelector('[data-answer="no"]').click();
  await wait(50);
  checks.noCloses = !document.querySelector('.sky-dialog') && !screen.querySelector('.starter-pick').hidden;
  // 받침 있는 이름은 '을' (주리비얀)
  cards.find((c) => c.dataset.key === '0495').click();
  dialog = await until(() => document.querySelector('.sky-dialog'));
  result.josaSample = dialog.querySelector('.sky-dialog-message').textContent;
  checks.josaFinal = result.josaSample === `${byKey.get('0495').ko}을 파트너로 고를까요?`;
  dialog.querySelector('[data-answer="no"]').click();
  await wait(50);

  // 3) 운명의 포켓몬 → 경고창 문구 → YES
  mystery.click();
  dialog = await until(() => document.querySelector('.sky-dialog'));
  checks.mysteryMessage = dialog?.querySelector('.sky-dialog-message').textContent === MYSTERY_MESSAGE;
  result.mysteryMessage = dialog?.querySelector('.sky-dialog-message').textContent;
  if (STOP === 'dialog') return done();
  dialog.querySelector('[data-answer="yes"]').click();
  const reveal = await until(() => (screen.querySelector('.starter-reveal:not([hidden])') ? screen.querySelector('.starter-reveal') : null));
  checks.revealShown = Boolean(reveal) && screen.querySelector('.starter-pick').hidden;
  const key = reveal?.dataset.key;
  result.received = key ? `${key} ${byKey.get(key)?.ko}` : null;
  checks.receivedFromPool = data.randomPool.includes(key);
  await wait(500);
  const big = reveal.querySelector('.starter-reveal-portrait').getBoundingClientRect();
  result.portraitSizes = [Math.round(smallWidth), Math.round(big.width)];
  checks.portraitDouble = smallWidth > 0 && Math.abs(big.width - smallWidth * 2) < 2;
  checks.portraitCentered = Math.abs(big.left + big.width / 2 - (screen.getBoundingClientRect().left + screen.getBoundingClientRect().width / 2)) < 3;
  checks.halo = Boolean(reveal.querySelector('.starter-halo-rays')) && getComputedStyle(reveal.querySelector('.starter-halo-rays')).animationName === 'starter-spin';
  const name = byKey.get(key).ko;
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  const particle = code >= 0 && code <= 11171 && code % 28 !== 0 ? '을' : '를';
  result.message = reveal.querySelector('.starter-reveal-message').textContent;
  checks.receivedMessage = result.message === `${name}${particle} 받았다!`;
  const go = reveal.querySelector('.starter-go');
  const goRect = go.getBoundingClientRect();
  const sr = screen.getBoundingClientRect();
  checks.goBottomRight = go.textContent === '다음으로' && goRect.right > sr.right - 60 && goRect.bottom > sr.bottom - 60;
  if (STOP === 'reveal') return done();

  // 4) 다음으로 → 전투 튜토리얼 인트로 (목장이 아니라 시험관 대화부터, 2026-10-25)
  go.click();
  const overlay = await until(() => document.querySelector('.tutorial-dialog-overlay'), 15000);
  checks.tutorialShown = Boolean(overlay);
  if (!overlay) return done();
  await wait(400);
  checks.starterClosed = !document.querySelector('.starter-screen') && !document.querySelector('.login-screen');
  checks.tutorialTag = overlay.querySelector('.tutorial-dialog-tag')?.textContent === '시험관';
  checks.tutorialBackdrop = Boolean(document.querySelector('.tutorial-backdrop'));
  checks.noFarmYet = !document.querySelector('#dev-home-screen');
  const save = await new LocalCareerStore(guestDbName()).load(0);
  result.save = save && { flags: save.flags, owned: save.owned.map((m) => [m.speciesKey, m.level, m.moves.length, m.hp]), party: save.party.length };
  // 대여 포켓몬은 세이브에 쓰지 않는다 (2026-10-25 버그 수정) — 튜토리얼 도중이어도 스타터 1마리만 저장
  checks.saved = Boolean(save?.flags.starterChosen) && save.owned.length === 1 && save.owned[0].speciesKey === key && save.party.length === 1;
  return done();
})();
