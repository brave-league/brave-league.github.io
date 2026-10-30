// 온라인 리그 시즌 보상 가구 (2026-10-30 사용자, 비매품): 자료/item/시즌보상 의 고해상도 그림을
// 리그 트로피와 같은 방식으로 줄여 public/assets/ui/furniture/trophies/ 에 PNG 로 둔다 (목장 1칸 = 96 세계 px, 그림은 칸당 192px).
//  - 온라인 1·2·3등 트로피 (887×1774) → 192×384 (1×2칸)
//  - 견고라스 동상 (1774×3548) → 384×768 (2×4칸)
// node 에는 webp 를 읽을 도구가 없어 Electron(크로미움) 캔버스를 쓴다 (dex-icon.cjs 와 같은 방식).
// 사용법: npx electron scripts/season-reward-furniture.cjs   (그림을 바꿨을 때만)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.resolve(ROOT, '..', '자료', 'item', '시즌보상');
const OUT = path.join(ROOT, 'public', 'assets', 'ui', 'furniture', 'trophies');
const JOBS = [
  ['온라인 1등 트로피 .webp', 'online_trophy_1.png', 192, 384],
  ['온라인 2등 트로피 .webp', 'online_trophy_2.png', 192, 384],
  ['온라인 3등 트로피 .webp', 'online_trophy_3.png', 192, 384],
  ['견고라스 동상.webp', 'online_statue.png', 384, 768],
];

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank');
  fs.mkdirSync(OUT, { recursive: true });
  for (const [from, to, width, height] of JOBS) {
    // 이름 끝에 빈칸이 붙은 파일도 있어 비슷한 이름도 찾는다
    const file = fs.readdirSync(SRC).find((name) => name.replace(/\s+/g, '') === from.replace(/\s+/g, ''));
    if (!file) {
      console.warn(`없음: ${from}`);
      continue;
    }
    const src = `data:image/webp;base64,${fs.readFileSync(path.join(SRC, file)).toString('base64')}`;
    const dataUrl = await win.webContents.executeJavaScript(`
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = ${width};
          canvas.height = ${height};
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          const k = Math.min(${width} / img.naturalWidth, ${height} / img.naturalHeight);
          const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
          // 바닥에 붙여 그린다 (가구는 아래 칸 기준으로 놓인다)
          ctx.drawImage(img, Math.round((${width} - w) / 2), ${height} - h, w, h);
          const corner = ctx.getImageData(0, 0, 1, 1).data[3];
          resolve({ url: canvas.toDataURL('image/png'), corner });
        };
        img.onerror = () => reject(new Error('그림을 읽지 못했습니다'));
        img.src = ${JSON.stringify(src)};
      })
    `);
    const buffer = Buffer.from(dataUrl.url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, to), buffer);
    console.log(`${file} → trophies/${to} ${width}×${height} ${buffer.length} bytes (왼쪽 위 알파 ${dataUrl.corner})`);
  }
  app.quit();
});
