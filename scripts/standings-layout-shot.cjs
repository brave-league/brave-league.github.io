// 순위표 레이아웃 후보(검증기록/킷/standings-layout.html)를 1280×720 로 캡처하는 임시 도구.
// 사용법: npx electron scripts/standings-layout-shot.cjs <a|b|c> [저장할 png]
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const VARIANT = process.argv[2] ?? 'a';
const OUT = process.argv[3] ?? path.join(__dirname, '..', '검증기록', 'probe', `standings-layout-${VARIANT}.png`);
const HTML = path.join(__dirname, '..', '검증기록', '킷', 'standings-layout.html');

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
  await win.loadFile(HTML, { query: { v: VARIANT } });
  await new Promise((resolve) => setTimeout(resolve, 800));
  const image = await page.capturePage();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, image.toPNG());
  console.log('[shot]', OUT);
  app.exit(0);
});
