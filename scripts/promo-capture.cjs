// 홍보 사이트용 움직이는 WebP 캡처 (2026-10-28).
// shot-main.cjs 처럼 vite 개발 서버를 띄워 게임을 일렉트론(화면 밖)으로 열고, setup.js 로 장면을 만든 뒤
// 일정 간격으로 화면을 여러 장 찍어 **움직이는 WebP** 한 개로 묶는다.
// - 프레임은 크로미움 캔버스로 줄이고 WebP(손실)로 굽는다 (node 에는 WebP 인코더가 없다).
// - 여러 장의 정지 WebP 를 RIFF 컨테이너(VP8X·ANIM·ANMF)로 직접 엮는다 — 외부 도구·패키지 없이.
// 사용법:
//   npx electron scripts/promo-capture.cjs <setup.js> <out.webp> [장수=40] [간격ms=90] [출력 가로=720] [품질=0.7] [시작 전 대기ms=300] [크롭 x,y,w,h]
//   로그인 화면이 필요하면 PBL_SHOW_LOGIN=1. 창 크기는 1280×720 고정.
//   setup.js 는 장면이 준비되면 끝나는 코드. 찍는 동안 바꿀 것이 있으면 window.__promoFrame(i) 를 정의해 두면 매 장 전에 부른다.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const [SETUP_FILE, OUT, FRAMES = '40', INTERVAL = '90', OUT_W = '720', QUALITY = '0.7', DELAY = '300', CROP = ''] = process.argv.slice(2);
const WIDTH = 1280;
const HEIGHT = 720;
const SHOW_LOGIN = process.env.PBL_SHOW_LOGIN === '1';
const crop = CROP ? CROP.split(',').map(Number) : [0, 0, WIDTH, HEIGHT];

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');

/** RIFF 청크 하나 */
function chunk(id, data) {
  const pad = data.length & 1;
  const out = Buffer.alloc(8 + data.length + pad);
  out.write(id, 0, 'ascii');
  out.writeUInt32LE(data.length, 4);
  data.copy(out, 8);
  return out;
}
const u24 = (n) => {
  const b = Buffer.alloc(3);
  b.writeUIntLE(n, 0, 3);
  return b;
};
/** 정지 WebP 의 청크들 */
function chunksOf(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') throw new Error('WebP 가 아님');
  const list = [];
  let off = 12;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    list.push({ id, data: buf.subarray(off + 8, off + 8 + size) });
    off += 8 + size + (size & 1);
  }
  return list;
}
/** 정지 WebP 여러 장 → 움직이는 WebP (무한 반복) */
function animate(frames, width, height) {
  let alpha = false;
  const anmf = frames.map(({ webp, duration }) => {
    const parts = chunksOf(webp).filter((c) => c.id === 'ALPH' || c.id === 'VP8 ' || c.id === 'VP8L');
    if (parts.some((c) => c.id === 'ALPH' || c.id === 'VP8L')) alpha = true;
    const head = Buffer.concat([u24(0), u24(0), u24(width - 1), u24(height - 1), u24(Math.max(1, Math.round(duration))), Buffer.from([0x02])]);
    return chunk('ANMF', Buffer.concat([head, ...parts.map((c) => chunk(c.id, c.data))]));
  });
  const vp8x = Buffer.concat([Buffer.from([0x02 | (alpha ? 0x10 : 0), 0, 0, 0]), u24(width - 1), u24(height - 1)]);
  const anim = Buffer.from([0, 0, 0, 0, 0, 0]); // 배경색 투명 · 반복 0(무한)
  const body = Buffer.concat([Buffer.from('WEBP', 'ascii'), chunk('VP8X', vp8x), chunk('ANIM', anim), ...anmf]);
  const riff = Buffer.alloc(8);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(body.length, 4);
  return Buffer.concat([riff, body]);
}

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ logLevel: 'warn', server: { port: Number(process.env.PBL_SHOT_PORT ?? 5175), strictPort: false } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  await app.whenReady();
  const win = new BrowserWindow({ show: false, width: WIDTH, height: HEIGHT, webPreferences: { offscreen: true, backgroundThrottling: false } });
  win.webContents.setFrameRate(60);
  const page = win.webContents;
  page.on('console-message', (...args) => {
    const first = args[0];
    const message = typeof first === 'object' && first !== null ? first.message : args[2];
    if (/error|오류/i.test(String(message))) console.log('[page]', message);
  });
  await win.loadURL(SHOW_LOGIN ? url : `${url}?skipLogin=1`);
  for (let tries = 0; tries < 80; tries++) {
    if (await page.executeJavaScript('!!window.__pbl')) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const setupValue = await page.executeJavaScript(fs.readFileSync(SETUP_FILE, 'utf8'), true);
  console.log('[setup]', JSON.stringify(setupValue ?? null));
  await new Promise((r) => setTimeout(r, Number(DELAY)));

  // 찍기: 화면 밖 그리기의 paint 이벤트로 오는 화면을 간격마다 한 장씩 (capturePage 는 한 장에 150ms 넘게 걸려 뚝뚝 끊겼다).
  // 실제로 흐른 시간을 그 장의 길이로 쓴다.
  const count = Number(FRAMES);
  const interval = Number(INTERVAL);
  const outW = Number(OUT_W);
  const outH = Math.round((crop[3] / crop[2]) * outW);
  const cropped = crop[0] !== 0 || crop[1] !== 0 || crop[2] !== WIDTH || crop[3] !== HEIGHT;
  const shots = [];
  let lastShot = 0;
  await new Promise((resolve) => {
    const onPaint = (_event, _dirty, image) => {
      const now = Date.now();
      if (now - lastShot < interval * 0.95) return;
      lastShot = now;
      const cut = cropped ? image.crop({ x: crop[0], y: crop[1], width: crop[2], height: crop[3] }) : image;
      shots.push({ png: cut.resize({ width: outW, height: outH, quality: 'best' }).toPNG(), at: now });
      if (shots.length >= count) {
        page.off('paint', onPaint);
        resolve();
      }
    };
    page.on('paint', onPaint);
    page.invalidate();
  });
  const durations = shots.map((shot, i) => (i + 1 < shots.length ? shots[i + 1].at - shot.at : interval));

  // WebP 로 굽기 (같은 창에서 캔버스로)
  const frames = [];
  for (let i = 0; i < shots.length; i++) {
    const dataUrl = await page.executeJavaScript(`new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = ${outW}; c.height = ${outH};
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, ${outW}, ${outH});
        resolve(c.toDataURL('image/webp', ${Number(QUALITY)}));
      };
      img.onerror = reject;
      img.src = 'data:image/png;base64,${shots[i].png.toString('base64')}';
    })`);
    frames.push({ webp: Buffer.from(dataUrl.split(',')[1], 'base64'), duration: Math.min(250, durations[i]) });
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const file = animate(frames, outW, outH);
  fs.writeFileSync(OUT, file);
  // 첫 장은 포스터(정지 그림)로도 남긴다
  fs.writeFileSync(OUT.replace(/\.webp$/i, '.poster.webp'), frames[Math.floor(frames.length / 2)].webp);
  // PROMO_PREVIEW=1 이면 가운데 장을 PNG 로도 (눈으로 확인용)
  if (process.env.PROMO_PREVIEW === '1') fs.writeFileSync(OUT.replace(/\.webp$/i, '.preview.png'), shots[Math.floor(shots.length / 2)].png);
  console.log(`[promo] ${OUT} ${outW}×${outH} ${frames.length}장 ${(file.length / 1024).toFixed(0)}KB 평균 ${(durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(0)}ms`);
  await server.close();
  app.exit(0);
})().catch((error) => {
  console.error(error);
  app.exit(1);
});
