// 폼 체인지 도구 아이콘 (2026-10-28): 자료/item/폼체인지/<한글 이름>.webp(80~160px) 를 다른 도구 아이콘처럼
// 40×40 PNG 로 줄여 자료/item/item_images/<도구 id>.png 에 둔다. 그다음 copy-assets 가 public/assets/item 으로 옮긴다.
// 도트 그림이라 가장 가까운 점으로 줄인다. node 에는 webp 를 읽을 도구가 없어 Electron(크로미움) 캔버스를 쓴다.
// 사용법: npx electron scripts/form-item-icons.cjs   (그림을 바꿨을 때만)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.resolve(ROOT, '..', '자료', 'item', '폼체인지');
const OUT = path.resolve(ROOT, '..', '자료', 'item', 'item_images');
const PUBLIC_OUT = path.join(ROOT, 'public', 'assets', 'item');
const SIZE = 40;
const ICONS = {
  '아쿠아카세트.webp': 'dousedrive',
  '번개카세트.webp': 'shockdrive',
  '블레이즈카세트.webp': 'burndrive',
  '프리즈카세트.webp': 'chilldrive',
  '로토무카탈로그.webp': 'rotomcatalog',
  // 폼 체인지 3단계 · 원시회귀 (2026-10-28). 그림을 폴더에 넣으면 이 스크립트를 다시 돌린다 (없는 그림은 건너뛴다)
  '그라시데아꽃.webp': 'gracidea',
  // 실제 넣어 둔 파일 이름 (글자 순서가 다르다)
  '그라데시아꽃.webp': 'gracidea',
  '운석.webp': 'meteorite',
  '굴레의항아리.webp': 'prisonbottle',
  '비추는거울.webp': 'revealglass',
  '꿀.webp': 'oricorionectar',
  '악의족자.webp': 'scrollofdarkness',
  '물의족자.webp': 'scrollofwaters',
  '주홍구슬.webp': 'redorb',
  '쪽빛구슬.webp': 'blueorb',
  // 합체 도구 (2026-10-29): 유대의고삐(버드렉스) · 유전자쐐기(큐레무)
  '유대의고삐.webp': 'reinsofunity',
  '유전자쐐기.webp': 'dnasplicers',
  // 통신교환 진화 도구 (2026-10-29)
  '심해의이빨.webp': 'deepseatooth',
  '심해의비늘.webp': 'deepseascale',
  '향기주머니.webp': 'sachet',
  '휘핑팝.webp': 'whippeddream',
  // 지역의 돌 · 피트블록 (2026-10-29)
  '알로라의돌.png': 'alolastone',
  '가라르의돌.png': 'galarstone',
  '히스이의돌.webp': 'hisuistone',
  '피트블록.webp': 'peatblock',
  '대장의징표.webp': 'leaderscrest',
};

app.disableHardwareAcceleration();

function shrink(win, file) {
  const mime = file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/webp';
  const src = `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  return win.webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = ${SIZE};
        canvas.height = ${SIZE};
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        // 정사각형이 아니면 가운데에 비율대로 넣는다
        const k = Math.min(${SIZE} / img.naturalWidth, ${SIZE} / img.naturalHeight);
        const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
        ctx.drawImage(img, Math.round((${SIZE} - w) / 2), Math.round((${SIZE} - h) / 2), w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('그림을 못 읽음'));
      img.src = ${JSON.stringify(src)};
    })
  `);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('about:blank');
  for (const [file, id] of Object.entries(ICONS)) {
    const from = path.join(SRC, file);
    if (!fs.existsSync(from)) {
      console.log(`${file}: 없음`);
      continue;
    }
    const url = await shrink(win, from);
    const buffer = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, `${id}.png`), buffer);
    fs.mkdirSync(PUBLIC_OUT, { recursive: true });
    fs.writeFileSync(path.join(PUBLIC_OUT, `${id}.png`), buffer);
    console.log(`${file} → ${id}.png ${buffer.length} bytes`);
  }
  app.quit();
});
