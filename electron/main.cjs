const { app, BrowserWindow, protocol, net } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// 창 제목·작업 표시줄·패키지 이름에 쓰는 게임 이름.
app.setName('POKEMON BRAVE LEAGUE');

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const DIST = path.join(__dirname, '..', 'dist');

// 빌드본은 file:// 대신 app:// 로 서빙한다. (fetch 로 XML 을 읽기 위해 필요)
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    // 가운데 1080×720 이 필드, 양옆 100px 씩이 팀 줄 (index.html 의 #stage)
    width: 1280,
    height: 720,
    useContentSize: true,
    backgroundColor: '#0b1530',
    autoHideMenuBar: true,
    title: 'POKEMON BRAVE LEAGUE',
  });
  win.setAspectRatio(16 / 9);
  win.loadURL(DEV_URL || 'app://game/');
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    let pathname = decodeURIComponent(new URL(request.url).pathname);
    if (pathname === '/' || pathname === '') pathname = '/index.html';
    const file = path.normalize(path.join(DIST, pathname));
    if (!file.startsWith(DIST)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
