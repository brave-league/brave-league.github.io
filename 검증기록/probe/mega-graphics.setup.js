// 메가진화 그래픽 교체(2026-10-18) 검증:
//  - 21종의 새 그림이 실제로 로드되고, 칸 크기와 새 그림 크기가 그대로 쓰이는지 (일부러 키운 크기)
//    단 메가전룡은 너무 커 보여 화면 배율 2/3 으로 예전 크기(56×3)로 그린다 (2026-10-19, scripts/copy-assets.mjs MEGA_SHEET_FIXES)
//  - 예전보다 커진 종이 몇 종인지, 전투에서 메가진화한 캥카가 기본 캥카보다 큰지
// 실행:
//   npx electron scripts/shot-main.cjs 검증기록/probe/mega-graphics.png 1280 760 검증기록/probe/mega-graphics.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const record = (name, pass, detail) => {
    checks[name] = { pass: Boolean(pass), detail };
  };

  for (let tries = 0; tries < 60 && !window.__pbl; tries++) await wait(100);
  const pbl = window.__pbl;
  if (!pbl) return { boot: { pass: false, detail: 'window.__pbl 없음' } };

  const { loadMegaForms } = await import('/src/assets/roster.ts');
  const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
  const { SPRITE_SCALE } = await import('/src/config.ts');
  const megaForms = await loadMegaForms();

  // 2026-10-18 에 새 그림으로 바꾼 21종. oldHeight 는 교체 전 팩의 걸음 칸 높이(px)다.
  const expected = {
    '0460-0001': { ko: '메가눈설왕', oldHeight: 48 },
    '0306-0001': { ko: '메가보스로라', oldHeight: 48 },
    '0181-0001': { ko: '메가전룡', oldHeight: 56, scale: 2 / 3 },
    '0257-0001': { ko: '메가번치코', oldHeight: 56 },
    '0036-0001': { ko: '메가픽시', oldHeight: 48 },
    '0655-0001': { ko: '메가마폭시', oldHeight: 48 },
    '0160-0001': { ko: '메가장크로다일', oldHeight: 48 },
    '0485-0001': { ko: '메가히드런', oldHeight: 40 },
    '0214-0001': { ko: '메가헤라크로스', oldHeight: 56 },
    '0115-0001': { ko: '메가캥카', oldHeight: 56 },
    '0687-0001': { ko: '메가칼라마네로', oldHeight: 56 },
    '0154-0001': { ko: '메가메가니움', oldHeight: 56 },
    '0018-0001': { ko: '메가피죤투', oldHeight: 40 },
    '0127-0001': { ko: '메가쁘사이저', oldHeight: 48 },
    '0150-0001': { ko: '메가뮤츠X', oldHeight: 56 },
    '0398-0001': { ko: '메가찌르호크', oldHeight: 48 },
    '0121-0001': { ko: '메가아쿠스타', oldHeight: 40 },
    '0260-0001': { ko: '메가대짱이', oldHeight: 48 },
    '0003-0001': { ko: '메가이상해꽃', oldHeight: 32 },
    '0870-0001': { ko: '메가대여르', oldHeight: 48 },
    '0080-0002': { ko: '메가야도란', oldHeight: 60 },
  };

  const formsByKey = {};
  for (const form of Object.values(megaForms)) formsByKey[form.form.key] = form.form;

  const gridOk = (anim) => {
    const { frameWidth: fw, frameHeight: fh, durations, scale } = anim.meta;
    return (
      fw > 0 &&
      fh > 0 &&
      scale > 0 &&
      anim.image.width === fw * durations.length &&
      anim.image.height === fh * 8
    );
  };

  const rows = [];
  let loaded = 0;
  let nativeOk = 0;
  let gridOkCount = 0;
  let grown = 0;
  for (const [key, want] of Object.entries(expected)) {
    const entry = formsByKey[key];
    if (!entry) {
      rows.push({ key, ko: want.ko, missing: true });
      continue;
    }
    const sprites = await loadSpriteSet(entry, false, false);
    const idle = sprites.anims.Idle;
    const worldHeight = idle.meta.frameHeight * idle.meta.scale * SPRITE_SCALE;
    const oldWorldHeight = want.oldHeight * SPRITE_SCALE;
    const animsOnWalk = ['Walk', 'Idle', 'Attack', 'Hurt', 'Faint'].every(
      (name) => sprites.anims[name].meta.sheet === 'Walk',
    );
    const row = {
      key,
      ko: want.ko,
      frame: `${idle.meta.frameWidth}x${idle.meta.frameHeight}`,
      scale: Number(idle.meta.scale.toFixed(6)),
      worldHeight,
      oldWorldHeight,
      ratio: Number((idle.meta.frameHeight / want.oldHeight).toFixed(3)),
      sheet: idle.meta.sheet,
      gridOk: gridOk(idle),
      animsOnWalk,
    };
    if (row.gridOk) gridOkCount++;
    // 배율: 보정한 종(메가전룡 2/3)은 그 배율, 나머지는 1 (칸 크기 그대로)
    const wantScale = want.scale ?? 1;
    row.wantScale = Number(wantScale.toFixed(6));
    if (Math.abs(idle.meta.scale - wantScale) < 1e-4 && Math.abs(worldHeight - idle.meta.frameHeight * SPRITE_SCALE * wantScale) < 0.01) nativeOk++;
    if (idle.meta.frameHeight > want.oldHeight) grown++;
    if (row.gridOk && animsOnWalk) loaded++;
    rows.push(row);
  }

  record('mega.count', rows.length === 21 && rows.every((row) => !row.missing), {
    count: rows.length,
    missing: rows.filter((row) => row.missing).map((row) => row.ko),
  });
  record('mega.loaded', loaded === 21, { loaded, rows });
  record('mega.grid', gridOkCount === 21, { gridOkCount });
  record('mega.native-size', nativeOk === 21, {
    nativeOk,
    scaledRows: rows.filter((row) => row.scale !== 1),
    wrongScale: rows.filter((row) => Math.abs(row.scale - row.wantScale) > 1e-4),
  });
  // 새 그림은 일부러 키운 것이라 예전보다 큰 종이 18종이다 (대여르·야도란은 그대로, 뮤츠X는 새 그림이 작음).
  record('mega.grown', grown === 18, {
    grown,
    sizes: rows.map((row) => [row.ko, `${row.frame} ×${row.ratio}`]),
  });

  // 이로치도 같은 방식으로 지었는지 한 종(눈설왕)만 확인한다. 이로치는 옛 그림이라 칸 높이가 48 그대로다.
  const aboma = formsByKey['0460-0001'];
  if (aboma) {
    const shiny = await loadSpriteSet(aboma, true, false);
    const idle = shiny.anims.Idle;
    record(
      'mega.shiny',
      gridOk(idle) && idle.meta.scale === 1 && idle.meta.frameHeight === 48,
      {
        frame: `${idle.meta.frameWidth}x${idle.meta.frameHeight}`,
        scale: idle.meta.scale,
        worldHeight: idle.meta.frameHeight * idle.meta.scale * SPRITE_SCALE,
      },
    );
  }

  // ---- 전투 화면: 왼쪽은 메가캥카(캥카나이트), 오른쪽은 기본 캥카 ----
  const find = (dataId) => pbl.roster.find((entry) => entry.dataId === dataId);
  const kangaskhan = find('kangaskhan');
  if (kangaskhan) {
    const megaPick = {
      entry: kangaskhan,
      build: { ...pbl.defaultBuild(kangaskhan), item: 'kangaskhanite' },
      shiny: false,
      gender: 'none',
    };
    const basePick = {
      entry: kangaskhan,
      build: { ...pbl.defaultBuild(kangaskhan), item: null },
      shiny: false,
      gender: 'none',
    };
    await pbl.startBattle(
      { members: [megaPick], control: 'manual', autoSend: true, mega: 'auto' },
      { members: [basePick], control: 'manual', autoSend: true, mega: 'select' },
    );
    for (let tries = 0; tries < 80 && !(pbl.game && pbl.game.fighters[0]); tries++) await wait(100);
    const game = pbl.game;
    for (let tries = 0; tries < 80 && !game.fighters[0].megaed; tries++) await wait(100);
    // 메가진화 연출(2.88초)이 끝난 뒤의 모습을 남긴다.
    for (let tries = 0; tries < 60 && game.megaFx[0]; tries++) await wait(100);
    const mega = game.fighters[0];
    const base = game.fighters[1];
    // 화면 확인용: 두 캥카를 가까이 세우고 기술을 잠시 쓰지 않게 해서 크기를 나란히 본다.
    for (const fighter of [mega, base]) {
      fighter.x = fighter === mega ? 560 : 720;
      fighter.y = 650;
      fighter.state = 'idle';
      fighter.cooldown = 999999;
      fighter.animName = 'Idle';
      fighter.anim = fighter.sprites.anims.Idle;
      fighter.setAnimTick(0);
    }
    pbl.fx.reset();
    pbl.camera.autoZoomOut = false;
    const megaIdle = mega.sprites.anims.Idle.meta;
    const baseIdle = base.sprites.anims.Idle.meta;
    record(
      'battle.mega-size',
      mega.megaed &&
        mega.name === '메가캥카' &&
        megaIdle.scale === 1 &&
        megaIdle.frameHeight === 64 &&
        megaIdle.frameHeight > baseIdle.frameHeight,
      {
        name: mega.name,
        megaed: mega.megaed,
        frame: `${megaIdle.frameWidth}x${megaIdle.frameHeight}`,
        scale: megaIdle.scale,
        worldHeight: megaIdle.frameHeight * megaIdle.scale * SPRITE_SCALE,
        baseWorldHeight: baseIdle.frameHeight * baseIdle.scale * SPRITE_SCALE,
      },
    );
    record(
      'battle.base-scale',
      !base.megaed && baseIdle.scale === 1,
      {
        name: base.name,
        frame: `${baseIdle.frameWidth}x${baseIdle.frameHeight}`,
        scale: baseIdle.scale,
      },
    );
    // 화면에서 두 캥카가 모두 보이도록 조금 기다린다 (카메라가 제자리를 잡는다).
    await wait(600);
  }

  return checks;
})();
