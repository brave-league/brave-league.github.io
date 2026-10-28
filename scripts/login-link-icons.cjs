// 로그인 화면 오른쪽 아래 링크 아이콘을 화면 크기에 맞게 줄여 굽는다 (2026-10-28).
// 원본: 자료/ui/discord_crown.webp (1254px, 디스코드 초대) · 자료/ui/luckytitle.png (1419×1108 1.8MB, 운빨더전 갤러리 글).
// 화면에는 64~84px 높이로만 쓰므로 2배 해상도로 줄인다. 투명한 바깥 여백은 잘라 낸다.
// node 에는 webp 를 읽고 줄일 도구가 없어 Electron(크로미움) 캔버스로 줄인다 (scripts/sponsor-logos.cjs 와 같다).
// 사용법: npx electron scripts/login-link-icons.cjs   원본 그림을 바꿨을 때만 다시 돌린다.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.resolve(ROOT, '..', '자료', 'ui');
const OUT = path.join(ROOT, 'public', 'assets', 'ui', 'links');
const JOBS = [
  // 도트 그림이라 계단이 뭉개지지 않게 가장 가까운 점으로 줄인다
  { src: 'discord_crown.webp', mime: 'image/webp', out: 'discord.webp', height: 160, pixel: true },
  { src: 'luckytitle.png', mime: 'image/png', out: 'luckytitle.webp', height: 168, pixel: false },
];

app.disableHardwareAcceleration();

function shrink(win, job) {
  const bytes = fs.readFileSync(path.join(SRC, job.src));
  const src = `data:${job.mime};base64,${bytes.toString('base64')}`;
  return win.webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        // 투명하지 않은 영역만 남긴다
        const full = document.createElement('canvas');
        full.width = img.naturalWidth;
        full.height = img.naturalHeight;
        const fctx = full.getContext('2d');
        fctx.drawImage(img, 0, 0);
        const data = fctx.getImageData(0, 0, full.width, full.height).data;
        let x0 = full.width, y0 = full.height, x1 = -1, y1 = -1;
        for (let y = 0; y < full.height; y++) for (let x = 0; x < full.width; x++) {
          if (data[(y * full.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) { x0 = 0; y0 = 0; x1 = full.width - 1; y1 = full.height - 1; }
        const w = x1 - x0 + 1, h = y1 - y0 + 1;
        const outH = ${job.height};
        const outW = Math.round(w * outH / h);
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = ${job.pixel ? 'false' : 'true'};
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(full, x0, y0, w, h, 0, 0, outW, outH);
        resolve({ url: canvas.toDataURL('image/webp', 0.9), size: outW + 'x' + outH });
      };
      img.onerror = () => reject(new Error('그림을 못 읽음'));
      img.src = ${JSON.stringify(src)};
    })
  `);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('about:blank');
  fs.mkdirSync(OUT, { recursive: true });
  for (const job of JOBS) {
    const { url, size } = await shrink(win, job);
    const buffer = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, job.out), buffer);
    console.log(`${job.out} ${size} ${buffer.length} bytes`);
  }
  app.quit();
});
