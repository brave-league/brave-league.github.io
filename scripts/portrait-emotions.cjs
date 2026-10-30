// 표정 초상화 (2026-10-30, 온라인 리그 프로필 그림): 자료/portrait/<폴더>/<표정>.png (PMD 40px) 를
// 포켓몬마다 가로 한 줄로 붙여 public/assets/portrait-emotion/<key>.webp 로 두고,
// 목록 public/assets/data/portrait_emotions.json { key: ['Normal', 'Happy', ...] } 를 만든다 (줄 그림의 칸 순서).
// 얼굴 폴더는 copy-assets 의 기본 초상화와 같은 규칙: <spritePath> → (리전폼 region 폴더면) <번호>/<폼> → <번호>.
// copy-assets 는 쓰지 않는다 (손으로 고친 public 파일을 덮어쓰므로). 이 스크립트는 위 두 곳만 쓴다.
// node 에는 그림 도구가 없어 Electron(크로미움) 캔버스를 쓴다 (dex-icon.cjs 와 같은 방식). 도트라 무손실 webp.
// 사용법: npx electron scripts/portrait-emotions.cjs   (자료 초상화가 바뀌었을 때만)
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.resolve(ROOT, '..', '자료', 'portrait');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'portrait-emotion');
const INDEX = path.join(ROOT, 'public', 'assets', 'data', 'portrait_emotions.json');
const ROSTER = path.join(ROOT, 'public', 'assets', 'roster.json');
const SIZE = 40;
/** 칸 순서 (PMD 표정 순서). 목록에 없는 표정은 뒤에 이름 순으로 */
const ORDER = [
  'Normal', 'Happy', 'Joyous', 'Inspired', 'Determined', 'Surprised', 'Angry', 'Sad', 'Teary-Eyed', 'Crying',
  'Worried', 'Pain', 'Dizzy', 'Stunned', 'Shouting', 'Sigh', 'Special0', 'Special1', 'Special2', 'Special3',
];

function faceFolder(entry) {
  const has = (rel) => rel && fs.existsSync(path.join(SRC, rel, 'Normal.png'));
  const form = entry.key.includes('-') ? entry.key.split('-')[1] : null;
  if (has(entry.spritePath)) return entry.spritePath;
  if (form && entry.spritePath && entry.spritePath.endsWith('/region') && has(`${entry.no}/${form}`)) return `${entry.no}/${form}`;
  if (has(entry.no)) return entry.no;
  return null;
}

function emotionsIn(folder) {
  const names = fs
    .readdirSync(path.join(SRC, folder))
    .filter((file) => file.endsWith('.png') && !file.includes('^'))
    .map((file) => file.slice(0, -4))
    .filter((name) => /^[A-Za-z0-9-]{1,24}$/.test(name));
  const known = ORDER.filter((name) => names.includes(name));
  const rest = names.filter((name) => !ORDER.includes(name)).sort();
  return [...known, ...rest];
}

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank');
  const roster = JSON.parse(fs.readFileSync(ROSTER, 'utf8'));
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const index = {};
  let done = 0;
  let skipped = 0;
  for (const entry of roster) {
    if (!entry.available || !entry.portrait) {
      skipped++;
      continue;
    }
    const folder = faceFolder(entry);
    if (!folder) {
      skipped++;
      continue;
    }
    const emotions = emotionsIn(folder);
    if (emotions.length === 0) {
      skipped++;
      continue;
    }
    const sources = emotions.map((name) => `data:image/png;base64,${fs.readFileSync(path.join(SRC, folder, `${name}.png`)).toString('base64')}`);
    const dataUrl = await win.webContents.executeJavaScript(`
      Promise.all(${JSON.stringify(sources)}.map((src) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('그림을 읽지 못했습니다'));
        img.src = src;
      }))).then((images) => {
        const canvas = document.createElement('canvas');
        canvas.width = ${SIZE} * images.length;
        canvas.height = ${SIZE};
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        images.forEach((img, i) => ctx.drawImage(img, i * ${SIZE}, 0, ${SIZE}, ${SIZE}));
        return canvas.toDataURL('image/webp', 1);
      })
    `);
    fs.writeFileSync(path.join(OUT_DIR, `${entry.key}.webp`), Buffer.from(dataUrl.split(',')[1], 'base64'));
    index[entry.key] = emotions;
    done++;
    if (done % 100 === 0) console.log(`${done}…`);
  }
  fs.writeFileSync(INDEX, `${JSON.stringify(index)}\n`);
  console.log(`표정 초상화 ${done}마리 (건너뜀 ${skipped}) → ${path.relative(ROOT, OUT_DIR)}, ${path.relative(ROOT, INDEX)}`);
  app.quit();
});
