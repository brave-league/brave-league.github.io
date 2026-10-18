// 킷 자산을 눈으로 확인하기 위한 임시 캡처 도구.
// 사용법: npx electron scripts/kit-shot-main.cjs [저장할 png] [가로] [세로] [스크롤px]
//   (화면을 만드는 kit-shot.html 은 검증기록/킷/ 안에 있다)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const KIT_DIR = path.join(__dirname, '..', '검증기록', '킷');
const OUT = process.argv[2] ?? path.join(KIT_DIR, 'kit-shot.png');
const WIDTH = Number(process.argv[3] ?? 1100);
const HEIGHT = Number(process.argv[4] ?? 1250);
/** 이만큼 스크롤한 뒤에 찍는다 (긴 페이지를 나눠 보려고) */
const SCROLL = Number(process.argv[5] ?? 0);

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: WIDTH,
    height: HEIGHT,
    webPreferences: { offscreen: true, backgroundThrottling: false },
  });
  const page = win.webContents;
  page.on('console-message', (_e, _level, message) => console.log('[page]', message));
  await win.loadFile(path.join(KIT_DIR, 'kit-shot.html'));
  await new Promise((resolve) => setTimeout(resolve, 1200));
  if (SCROLL > 0) {
    await page.executeJavaScript(`window.scrollTo(0, ${SCROLL}); true`);
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  const image = await page.capturePage();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, image.toPNG());
  console.log('[shot]', OUT);
  app.exit(0);
});
