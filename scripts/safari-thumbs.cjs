// 사파리존 맵 목록 미리보기를 굽는다: 자료/ui/safari zone/safari map/*.webp(4320×2640, 2.5MB 안팎)
// → public/assets/safari/thumb/<id>.webp (320×196). 목록 창이 원본 10장(≈25MB)을 받지 않게 한다.
// node 에는 webp 를 읽고 줄일 도구가 없어 Electron(크로미움) 캔버스로 줄인다.
// 사용법: npx electron scripts/safari-thumbs.cjs   (npm run safari-thumbs). 맵 그림을 바꿨을 때만 다시 돌린다.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SAFARI = path.resolve(ROOT, '..', '자료', 'ui', 'safari zone');
const OUT = path.join(ROOT, 'public', 'assets', 'safari', 'thumb');
const WIDTH = 320;
const HEIGHT = 196;

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(SAFARI, 'map info.json'), 'utf8')).safari_zone_maps;
    const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
    await win.loadURL('about:blank');
    fs.mkdirSync(OUT, { recursive: true });
    for (const map of info) {
      // about:blank 에서는 file:// 그림을 못 읽으므로 내용을 data URL 로 넘긴다.
      const bytes = fs.readFileSync(path.join(SAFARI, 'safari map', map.filename));
      const src = `data:image/webp;base64,${bytes.toString('base64')}`;
      const dataUrl = await win.webContents.executeJavaScript(`
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = ${WIDTH};
            canvas.height = ${HEIGHT};
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, ${WIDTH}, ${HEIGHT});
            resolve(canvas.toDataURL('image/webp', 0.86));
          };
          img.onerror = () => reject(new Error('그림을 읽지 못했습니다'));
          img.src = ${JSON.stringify(src)};
        })
      `);
      const data = Buffer.from(dataUrl.split(',')[1], 'base64');
      fs.writeFileSync(path.join(OUT, `${map.id}.webp`), data);
      console.log(`${map.id} ${map.name}: ${(data.length / 1024).toFixed(1)}KB`);
    }
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
