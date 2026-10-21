// 화면을 눈으로 확인하기 위한 임시 캡처 도구.
// vite 개발 서버를 이 프로세스에서 띄우고, 그 주소를 일렉트론으로 열어 화면을 찍는다.
// 사용법: npx electron scripts/shot-main.cjs <저장할 png> <가로> <세로> [setup.js] [대기ms]
//   setup.js 는 페이지에서 실행할 코드 (없으면 선택 화면 그대로 찍는다).
//   <저장할 png> 를 빼면 검증기록/스크린샷/app-shot.png 로 간다 (진단값도 그 옆에 남는다).
//   기본은 ?skipLogin=1 로 열어 로그인 화면을 건너뛴다. 로그인 화면을 찍으려면
//   PBL_SHOW_LOGIN=1 을 환경 변수로 준다.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const OUT = process.argv[2] ?? path.join(__dirname, '..', '검증기록', '스크린샷', 'app-shot.png');
const WIDTH = Number(process.argv[3] ?? 1280);
const HEIGHT = Number(process.argv[4] ?? 760);
const SETUP = process.argv[5] ? fs.readFileSync(process.argv[5], 'utf8') : '';
const WAIT = Number(process.argv[6] ?? 1500);
const SHOW_LOGIN = process.env.PBL_SHOW_LOGIN === '1';
// 파워셸에서 stdout 이 안 잡히는 경우가 있어 진단값은 파일로도 남긴다.
const PROBE = OUT.replace(/\.png$/i, '') + '.probe.json';
const LOG = OUT.replace(/\.png$/i, '') + '.log.txt';
const pageLog = [];
// 출력 폴더(검증기록/…)가 없으면 직접 만든다.
fs.mkdirSync(path.dirname(OUT), { recursive: true });

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');

(async () => {
  // vite 개발 서버를 이 프로세스에서 띄우고, 그 주소를 일렉트론으로 열어 화면을 찍는다.
  const { createServer } = await import('vite');
  // 개발 창(npm run dev, 5173 고정)이 떠 있어도 캡처할 수 있게 다른 포트를 쓰고, 막혀 있으면 다음 포트로 넘어간다.
  const server = await createServer({
    logLevel: 'warn',
    server: { port: Number(process.env.PBL_SHOT_PORT ?? 5174), strictPort: false },
  });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  console.log('[server]', url);

  await app.whenReady();
  const win = new BrowserWindow({
    show: false,
    width: WIDTH,
    height: HEIGHT,
    webPreferences: { offscreen: true, backgroundThrottling: false },
  });
  const page = win.webContents;
  page.on('console-message', (...args) => {
    // 일렉트론 판마다 인자 모양이 달라서 둘 다 받는다.
    const first = args[0];
    const message = typeof first === 'object' && first !== null ? first.message : args[2];
    pageLog.push(String(message));
    console.log('[page]', message);
  });
  await win.loadURL(SHOW_LOGIN ? url : `${url}?skipLogin=1`);
  // 게임이 다 뜰 때까지 (개발 훅 window.__pbl)
  for (let tries = 0; tries < 80; tries++) {
    if (await page.executeJavaScript('!!window.__pbl')) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (SETUP) {
    const value = await page.executeJavaScript(SETUP, true);
    const text = typeof value === 'string' ? value : JSON.stringify(value ?? null, null, 2);
    console.log('[setup]', text);
    fs.writeFileSync(PROBE, text);
  }
  await new Promise((resolve) => setTimeout(resolve, WAIT));
  const image = await page.capturePage();
  fs.writeFileSync(OUT, image.toPNG());
  fs.writeFileSync(LOG, pageLog.join('\n'));
  console.log('[shot]', OUT);
  await server.close();
  app.exit(0);
})().catch((error) => {
  console.error(error);
  fs.writeFileSync(LOG, `${pageLog.join('\n')}\n[error] ${error?.stack ?? error}`);
  app.exit(1);
});
