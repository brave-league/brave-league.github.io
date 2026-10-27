// 스폰서 로고·HUD 아이콘을 화면 크기에 맞게 줄여 굽는다 (2026-10-27).
// 원본(자료/ui/스폰서회사/*.webp, 1254×1254 ≈ 300KB)을 그대로 쓰면 강제 계약 팝업이 열릴 때
// 8장(합 2.7MB)이 늦게 떠서 목록이 빈 것처럼 보였다. 화면에는 58~64px 로만 쓰므로 256px 로 줄인다.
// node 에는 webp 를 읽고 줄일 도구가 없어 Electron(크로미움) 캔버스로 줄인다 (scripts/safari-thumbs.cjs 와 같다).
// 사용법: npx electron scripts/sponsor-logos.cjs   (npm run sponsor-logos). 원본 그림을 바꿨을 때만 다시 돌린다.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.resolve(ROOT, '..', '자료', 'ui', '스폰서회사');
const OUT = path.join(ROOT, 'public', 'assets', 'ui', 'sponsor');
const HUD_SRC = path.resolve(ROOT, '..', '자료', 'ui', '스폰서.webp');
const HUD_OUT = path.join(ROOT, 'public', 'assets', 'ui', 'home', 'sponsor.webp');
const LOGO_SIZE = 256;
const HUD_SIZE = 128;

app.disableHardwareAcceleration();

function toDataUrl(win, file, width, height) {
  const bytes = fs.readFileSync(file);
  const src = `data:image/webp;base64,${bytes.toString('base64')}`;
  return win.webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = ${width};
        canvas.height = ${height};
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, ${width}, ${height});
        resolve(canvas.toDataURL('image/webp', 0.9));
      };
      img.onerror = () => reject(new Error('그림을 읽지 못했습니다: ' + ${JSON.stringify(file)}));
      img.src = ${JSON.stringify(src)};
    })
  `);
}

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
    await win.loadURL('about:blank');
    fs.mkdirSync(OUT, { recursive: true });
    if (!fs.existsSync(SRC)) throw new Error(`스폰서 원본 폴더가 없습니다: ${SRC}`);
    for (const file of fs.readdirSync(SRC)) {
      const match = file.match(/^(\d{2})_.*\.webp$/);
      if (!match) continue;
      const dataUrl = await toDataUrl(win, path.join(SRC, file), LOGO_SIZE, LOGO_SIZE);
      const data = Buffer.from(dataUrl.split(',')[1], 'base64');
      fs.writeFileSync(path.join(OUT, `${match[1]}.webp`), data);
      console.log(`${match[1]}.webp: ${(data.length / 1024).toFixed(1)}KB`);
    }
    if (fs.existsSync(HUD_SRC)) {
      const dataUrl = await toDataUrl(win, HUD_SRC, HUD_SIZE, HUD_SIZE);
      const data = Buffer.from(dataUrl.split(',')[1], 'base64');
      fs.writeFileSync(HUD_OUT, data);
      console.log(`home/sponsor.webp: ${(data.length / 1024).toFixed(1)}KB`);
    }
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
