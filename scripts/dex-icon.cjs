// 도감 아이콘 (2026-10-29): 자료/ui/도감.webp(1254px, 약 520KB) 를 192px webp 로 줄여 public/assets/ui/home/dex.webp 에 둔다.
// 홈 가방 밑에서 48px 로 그리므로 큰 원본은 필요 없다. 도트가 아닌 그림이라 부드럽게 줄인다.
// node 에는 webp 를 읽을 도구가 없어 Electron(크로미움) 캔버스를 쓴다 (form-item-icons.cjs 와 같은 방식).
// 사용법: npx electron scripts/dex-icon.cjs   (그림을 바꿨을 때만)
// 다른 홈 아이콘도 같은 방식 (2026-10-30 온라인 리그): npx electron scripts/dex-icon.cjs <자료/ui 기준 원본> <public/assets/ui/home 기준 결과>
//   예: npx electron scripts/dex-icon.cjs online_league_icon.webp online_league.webp
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
// electron 뒤 인자: [원본, 결과] (없으면 도감)
const args = process.argv.slice(2).filter((a) => !a.startsWith('-') && !a.endsWith('dex-icon.cjs'));
const SRC = path.resolve(ROOT, '..', '자료', 'ui', args[0] ?? '도감.webp');
const OUT = path.join(ROOT, 'public', 'assets', 'ui', 'home', args[1] ?? 'dex.webp');
const SIZE = 192;

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank');
  const src = `data:image/webp;base64,${fs.readFileSync(SRC).toString('base64')}`;
  const dataUrl = await win.webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = ${SIZE};
        canvas.height = ${SIZE};
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        const k = Math.min(${SIZE} / img.naturalWidth, ${SIZE} / img.naturalHeight);
        const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
        ctx.drawImage(img, Math.round((${SIZE} - w) / 2), Math.round((${SIZE} - h) / 2), w, h);
        resolve(canvas.toDataURL('image/webp', 0.9));
      };
      img.onerror = () => reject(new Error('그림을 읽지 못했습니다'));
      img.src = ${JSON.stringify(src)};
    })
  `);
  const buffer = Buffer.from(dataUrl.split(',')[1], 'base64');
  fs.writeFileSync(OUT, buffer);
  console.log(`${path.basename(SRC)} → ${path.relative(ROOT, OUT)} ${buffer.length} bytes`);
  app.quit();
});
