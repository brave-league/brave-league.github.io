// 동시 훈련 2/3마리 레이아웃 후보를 1280×720 으로 캡처하는 임시 도구.
// 사용법: npx electron scripts/multi-training-layout-shot.cjs <2|3> [저장할 png]
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const COUNT = process.argv[2] === '3' ? '3' : '2';
const OUT = process.argv[3] ?? path.join(__dirname, '..', '검증기록', 'probe', `multi-training-${COUNT}.png`);
const HTML = path.join(__dirname, '..', '검증기록', '킷', 'multi-training-layout.html');

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 720,
    useContentSize: true,
    frame: false,
    webPreferences: { offscreen: true, backgroundThrottling: false },
  });
  const page = win.webContents;
  page.on('console-message', (_event, _level, message) => console.log('[page]', message));
  await win.loadFile(HTML, { query: { n: COUNT } });
  await new Promise((resolve) => setTimeout(resolve, 700));
  const image = await page.capturePage();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, image.toPNG());
  console.log('[shot]', OUT);
  app.exit(0);
});
