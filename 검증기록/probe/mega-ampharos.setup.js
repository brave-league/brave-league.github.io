// 메가전룡 그래픽 보정(2026-10-19) 검증 — scripts/copy-assets.mjs 의 MEGA_SHEET_FIXES['0181']:
//  - 걸음 시트(칸 48×84)의 칸 가장자리에 몸과 떨어져 붙어 있던 세로 조각(옆 칸 그림)이 하나도 없는지 (32칸 모두)
//  - 화면 배율 2/3 → 세계 크기 96×168 = 예전(이로치 옛 그림 32×56 ×3) 크기와 같은지
//  - 전투에서 전룡나이트로 메가진화한 메가전룡이 그 배율로 그려지는지 (옆에 기본 전룡)
// 끝 상태: 왼쪽 메가전룡·오른쪽 전룡을 나란히 세운 화면 (캡처용)
// 실행: npx electron scripts/shot-main.cjs 검증기록/probe/mega-ampharos.png 1280 760 검증기록/probe/mega-ampharos.setup.js 800
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const checks = {};
  const result = {};
  for (let tries = 0; tries < 60 && !window.__pbl; tries++) await wait(100);
  const pbl = window.__pbl;
  const { loadMegaForms } = await import('/src/assets/roster.ts');
  const { loadSpriteSet } = await import('/src/assets/spriteSet.ts');
  const { SPRITE_SCALE } = await import('/src/config.ts');
  const megaForms = await loadMegaForms();
  const form = Object.values(megaForms).map((m) => m.form).find((f) => f.key === '0181-0001');
  checks.formFound = Boolean(form);

  // 1) 시트: 칸마다 덩어리를 세어, 가장 큰 덩어리가 아닌 작은(40px 이하) 덩어리가 칸 좌우 가장자리 6px 안에 있으면 조각
  const sprites = await loadSpriteSet(form, false, false);
  const idle = sprites.anims.Idle;
  const { frameWidth: fw, frameHeight: fh, scale } = idle.meta;
  const image = idle.image;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const alpha = ctx.getImageData(0, 0, image.width, image.height).data;
  const W = image.width;
  const strays = [];
  let cells = 0;
  for (let cy = 0; cy + fh <= image.height; cy += fh) {
    for (let cx = 0; cx + fw <= W; cx += fw) {
      cells++;
      const seen = new Uint8Array(fw * fh);
      const blobs = [];
      for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
          if (seen[y * fw + x] || !alpha[((cy + y) * W + cx + x) * 4 + 3]) continue;
          const blob = { n: 0, x0: x, x1: x };
          const stack = [[x, y]];
          seen[y * fw + x] = 1;
          while (stack.length) {
            const [px, py] = stack.pop();
            blob.n++;
            blob.x0 = Math.min(blob.x0, px);
            blob.x1 = Math.max(blob.x1, px);
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const nx = px + dx;
                const ny = py + dy;
                if (nx < 0 || ny < 0 || nx >= fw || ny >= fh || seen[ny * fw + nx]) continue;
                if (!alpha[((cy + ny) * W + cx + nx) * 4 + 3]) continue;
                seen[ny * fw + nx] = 1;
                stack.push([nx, ny]);
              }
            }
          }
          blobs.push(blob);
        }
      }
      const biggest = Math.max(...blobs.map((b) => b.n));
      for (const b of blobs) {
        if (b.n !== biggest && b.n <= 40 && (b.x0 < 6 || fw - 1 - b.x1 < 6)) {
          strays.push({ row: cy / fh, col: cx / fw, n: b.n, x: [b.x0, b.x1] });
        }
      }
    }
  }
  result.sheet = { frame: `${fw}x${fh}`, cells, strays };
  checks.sheetGrid = fw === 48 && fh === 84 && cells === 32;
  checks.noStrayBits = strays.length === 0;

  // 2) 크기: 배율 2/3 → 그림 1px = 2 world px, 세계 크기 96×168 = 이로치(옛 그림 32×56, 배율 1) 세계 크기
  const shiny = (await loadSpriteSet(form, true, false)).anims.Idle.meta;
  result.scale = scale;
  result.world = [fw * SPRITE_SCALE * scale, fh * SPRITE_SCALE * scale];
  result.shinyWorld = [shiny.frameWidth * SPRITE_SCALE * shiny.scale, shiny.frameHeight * SPRITE_SCALE * shiny.scale];
  checks.scaleTwoThirds = Math.abs(scale - 2 / 3) < 1e-4;
  checks.integerPixel = Math.abs(SPRITE_SCALE * scale - 2) < 1e-3;
  checks.oldWorldSize = Math.abs(result.world[0] - 96) < 0.01 && Math.abs(result.world[1] - 168) < 0.01;
  checks.sameAsShiny =
    Math.abs(result.world[0] - result.shinyWorld[0]) < 0.01 && Math.abs(result.world[1] - result.shinyWorld[1]) < 0.01;

  // 3) 전투: 왼쪽 전룡(전룡나이트) → 메가전룡, 오른쪽 기본 전룡
  const entry = pbl.roster.find((e) => e.dataId === 'ampharos');
  checks.ampharosInRoster = Boolean(entry);
  if (entry) {
    const pick = (item) => ({ entry, build: { ...pbl.defaultBuild(entry), item }, shiny: false, gender: 'male' });
    await pbl.startBattle(
      { members: [pick('ampharosite')], control: 'manual', autoSend: true, mega: 'auto' },
      { members: [pick(null)], control: 'manual', autoSend: true, mega: 'select' },
    );
    for (let tries = 0; tries < 80 && !(pbl.game && pbl.game.fighters[0]); tries++) await wait(100);
    const game = pbl.game;
    for (let tries = 0; tries < 80 && !game.fighters[0].megaed; tries++) await wait(100);
    for (let tries = 0; tries < 60 && game.megaFx[0]; tries++) await wait(100);
    const mega = game.fighters[0];
    const base = game.fighters[1];
    const meta = mega.sprites.anims.Idle.meta;
    result.battle = { name: mega.name, megaed: mega.megaed, frame: `${meta.frameWidth}x${meta.frameHeight}`, scale: meta.scale };
    checks.battleMega = mega.megaed && mega.name === '메가전룡' && Math.abs(meta.scale - 2 / 3) < 1e-4;
    // 화면 확인용: 나란히 세우고 기술을 잠시 쓰지 않게 한다. 메가전룡은 조각이 있던 방향(2행)을 본다.
    for (const fighter of [mega, base]) {
      fighter.x = fighter === mega ? 580 : 700;
      fighter.y = 650;
      fighter.state = 'idle';
      fighter.cooldown = 999999;
      fighter.animName = 'Idle';
      fighter.anim = fighter.sprites.anims.Idle;
      fighter.setAnimTick(0);
    }
    pbl.fx.reset();
    pbl.camera.autoZoomOut = false;
    // 캡처용으로 게임 진행만 멈춘다 (그리기는 계속된다). 둘이 움직이지 않아 같은 자리에서 찍힌다.
    game.step = () => {};
    await wait(600);
  }

  result.checks = checks;
  result.failed = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return result;
})();
