// 백마·흑마 탄 버드렉스 걸음 그림 만들기 (2026-10-29 사용자).
// 사용자가 넣어 준 그림(자료/sprite/백마버드렉스·흑마버드렉스 의 PNG 한 장)은 8방향 × 4프레임 걸음 그림인데
//  - 게임 그림(PMD)보다 3~4배 크고, 칸이 딱 나뉘어 있지 않으며(887×1774, 1230×1278),
//  - 방향 줄 순서가 게임과 좌우가 반대다 (사용자 그림: 아래·왼아래·왼·왼위·위·오른위·오른·오른아래 /
//    게임: 아래·오른아래·오른·오른위·위·왼위·왼·왼아래 — 블리자포스 0896 Walk-Anim 로 확인).
// 그래서 칸마다 그림을 잘라 내고, 블리자포스·레이스포스(옆모습 몸통 폭)에 맞춰 줄인 뒤, 게임 줄 순서로 한 장에 다시 깐다.
// 같은 날 사용자가 게임 크기로 다시 그려 준 그림(Walk-Anim.png, 160×576 = 40×72 칸 4프레임 × 8줄, 블리자포스와 같은 격자)은
// 줄이지 않고 줄 순서만 게임 순서로 바꾼다 (방향은 여전히 좌우가 반대였다 — 백마 3번째 줄이 왼쪽을 봄).
// 결과: 자료/sprite/0898/0001/Walk-Anim.png (백마 = tracker Ice_Rider) · 0898/0002/Walk-Anim.png (흑마 = Shadow_Rider).
// 그다음 copy-assets 가 '걸음 그림 한 장' 방식으로 나머지 모션(서기·공격·맞기)과 그림자를 지어 출전시킨다.
// 사용법: npx electron scripts/rider-sprites.cjs          (DIAG=1 이면 자른 칸 정보만 출력)
// node 에는 PNG 를 다룰 도구가 없어 Electron(크로미움) 캔버스를 쓴다 (form-item-icons.cjs 와 같은 방식).
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SPRITE = path.resolve(ROOT, '..', '자료', 'sprite');
const DIAG = process.env.DIAG === '1';
// readyScale: 게임 크기 그림(Walk-Anim.png)을 이만큼 키운다 (가장 가까운 점, 발밑 59px 고정). 두 그림의 키를 맞추려고
//   백마(키 약 32px)를 흑마(약 43px)에 맞춰 1.31배 (2026-10-29 사용자가 후보 A 선택). 키우면 칸 폭이 모자라 48px 로.
const JOBS = [
  { src: path.join(SPRITE, '백마버드렉스'), steed: '0896', out: path.join(SPRITE, '0898', '0001', 'Walk-Anim.png'), readyScale: 1.31, readyFrameW: 48 },
  { src: path.join(SPRITE, '흑마버드렉스'), steed: '0897', out: path.join(SPRITE, '0898', '0002', 'Walk-Anim.png') },
];
/** 게임 크기 그림의 발밑 높이 (칸 위에서부터, 사용자 그림 두 장 모두 59) */
const READY_FOOT_Y = 59;
// 사용자 그림의 줄 → 게임 줄 (게임 줄 i 에 사용자 줄 ROW_FROM[i] 를 깐다)
const ROW_FROM = [0, 7, 6, 5, 4, 3, 2, 1];
// 사용자 그림에서 옆모습(왼쪽을 봄) 줄 — 몸통 폭을 재서 줄이는 비율을 정한다
const USER_SIDE_ROW = 2;
// 게임 그림에서 옆모습(오른쪽을 봄) 줄
const GAME_SIDE_ROW = 2;

app.disableHardwareAcceleration();

/** 페이지에서 돌리는 변환 (그림 주소 2개를 받아 결과 PNG 와 진단값을 돌려준다) */
function pageScript(userSrc, steedSrc, steedXml, rowFrom, userSideRow, gameSideRow, diag) {
  return `(async () => {
    const load = async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      return { img, w: img.width, h: img.height, d: g.getImageData(0, 0, img.width, img.height).data };
    };
    const A = 128;
    const alphaAt = (s, x, y) => s.d[(y * s.w + x) * 4 + 3];
    /** 한 축으로 투영해 그림이 있는 띠를 찾는다 (작은 티끌·짧은 틈은 무시) */
    const bands = (count, len, min, gap, size) => {
      const out = [];
      let start = -1, last = -1;
      for (let i = 0; i < len; i++) {
        if (count[i] >= min) { if (start < 0) start = i; last = i; }
        else if (start >= 0 && i - last > gap) { out.push([start, last]); start = -1; }
      }
      if (start >= 0) out.push([start, last]);
      return out.filter(([a, b]) => b - a + 1 >= size);
    };
    /** 사각형 안에서 그림이 있는 테두리 상자 */
    const bbox = (s, x0, y0, x1, y1) => {
      let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (alphaAt(s, x, y) >= A) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
      return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    };
    const user = await load(${JSON.stringify(userSrc)});
    const steed = await load(${JSON.stringify(steedSrc)});
    // 사용자 그림: 세로 띠(4칸) · 가로 띠(8줄)
    const colCount = new Array(user.w).fill(0), rowCount = new Array(user.h).fill(0);
    for (let y = 0; y < user.h; y++) for (let x = 0; x < user.w; x++) if (alphaAt(user, x, y) >= A) { colCount[x]++; rowCount[y]++; }
    const cols = bands(colCount, user.w, 3, 12, 40);
    let rows = bands(rowCount, user.h, 3, 6, 40);
    // 줄이 붙어 8개로 안 나뉘면, 그림이 있는 높이를 8등분한다
    if (rows.length !== 8) {
      const top = rowCount.findIndex((v) => v >= 3), bottom = user.h - 1 - [...rowCount].reverse().findIndex((v) => v >= 3);
      const step = (bottom - top + 1) / 8;
      rows = Array.from({ length: 8 }, (_, i) => [Math.round(top + i * step), Math.round(top + (i + 1) * step) - 1]);
    }
    const cells = rows.map(([y0, y1]) => cols.map(([x0, x1]) => bbox(user, x0, y0, x1, y1)));
    // 블리자포스·레이스포스 걸음 격자 (AnimData.xml 의 Walk)
    const walk = ${JSON.stringify(steedXml)}.match(/<Name>Walk<\\/Name>[\\s\\S]*?<FrameWidth>(\\d+)<\\/FrameWidth>\\s*<FrameHeight>(\\d+)<\\/FrameHeight>/);
    const sfw = Number(walk[1]), sfh = Number(walk[2]);
    const steedSide = bbox(steed, 0, ${gameSideRow} * sfh, sfw - 1, ${gameSideRow} * sfh + sfh - 1);
    const userSide = cells[${userSideRow}].filter(Boolean);
    const userSideW = userSide.reduce((s, b) => s + b.w, 0) / userSide.length;
    const scale = steedSide.w / userSideW;
    const info = { size: [user.w, user.h], cols, rows, steedFrame: [sfw, sfh], steedSideW: steedSide.w, userSideW: Math.round(userSideW), scale: Number(scale.toFixed(4)) };
    if (${diag}) { info.cells = cells.map((r) => r.map((b) => b && [b.x, b.y, b.w, b.h])); return JSON.stringify(info); }
    // 한 칸 크기: 줄인 그림 중 가장 큰 것 + 여백, 짝수로
    const all = cells.flat().filter(Boolean);
    const even = (v) => v + (v % 2);
    const fw = even(Math.ceil(Math.max(...all.map((b) => b.w)) * scale) + 10);
    const fh = even(Math.ceil(Math.max(...all.map((b) => b.h)) * scale) + 6);
    const frames = cols.length;
    const out = document.createElement('canvas'); out.width = fw * frames; out.height = fh * 8;
    const og = out.getContext('2d');
    og.imageSmoothingEnabled = true; og.imageSmoothingQuality = 'high';
    for (let gameRow = 0; gameRow < 8; gameRow++) {
      const row = cells[${JSON.stringify(rowFrom)}[gameRow]];
      const boxes = row.filter(Boolean);
      // 한 줄 안에서는 프레임끼리의 위치 차이(걸음의 흔들림)를 살린다: 칸 왼쪽 끝에서 잰 가운데의 줄 평균 ·
      // 가장 낮은 발끝을 기준으로 (칸마다 원본 위치가 달라서 칸 시작점을 빼고 견준다)
      const centerIn = (b, f) => b.x + b.w / 2 - cols[f][0];
      const placed = row.map((b, f) => (b ? centerIn(b, f) : null)).filter((v) => v !== null);
      const midX = placed.reduce((s, v) => s + v, 0) / placed.length;
      const bottom = Math.max(...boxes.map((b) => b.y + b.h));
      row.forEach((b, f) => {
        if (!b) return;
        const dw = b.w * scale, dh = b.h * scale;
        const cx = f * fw + fw / 2 + (centerIn(b, f) - midX) * scale;
        const by = gameRow * fh + fh - 3 - (bottom - (b.y + b.h)) * scale;
        og.drawImage(user.img, b.x, b.y, b.w, b.h, Math.round(cx - dw / 2), Math.round(by - dh), Math.round(dw), Math.round(dh));
      });
    }
    // 줄인 가장자리의 반투명 띠(원본의 푸른 번짐)를 걷어 도트처럼 또렷하게: 알파 반 넘으면 불투명, 아니면 투명
    const px = og.getImageData(0, 0, out.width, out.height);
    for (let i = 0; i < px.data.length; i += 4) {
      const a = px.data[i + 3];
      if (a < 110) { px.data[i] = px.data[i + 1] = px.data[i + 2] = px.data[i + 3] = 0; }
      else if (a < 255) {
        // 미리 곱해진 색이 아니라서 알파만 채운다
        px.data[i + 3] = 255;
      }
    }
    og.putImageData(px, 0, 0);
    info.frame = [fw, fh];
    info.png = out.toDataURL('image/png');
    return JSON.stringify(info);
  })()`;
}

(async () => {
  await app.whenReady();
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank');
  for (const job of JOBS) {
    // 게임 크기로 그려 둔 걸음 그림이 있으면 그것을 먼저 (줄 순서만 바꾼다).
    // 이로치(2026-10-29 사용자): <원본>/shiny/Walk-Anim.png 도 같은 변환으로 <결과 폴더>/shiny/Walk-Anim.png 에 —
    // copy-assets 가 '걸음 그림 한 장' 폴더의 shiny/ 를 이로치 그림으로 본다 (크기가 같아야 함).
    const sets = [
      { input: path.join(job.src, 'Walk-Anim.png'), output: job.out },
      { input: path.join(job.src, 'shiny', 'Walk-Anim.png'), output: path.join(path.dirname(job.out), 'shiny', 'Walk-Anim.png') },
    ].filter((set) => fs.existsSync(set.input));
    if (sets.length > 0) {
      for (const set of sets) await convertReady(win, job, set.input, set.output);
      continue;
    }
    const file = fs.readdirSync(job.src).find((name) => name.toLowerCase().endsWith('.png'));
    const userSrc = `data:image/png;base64,${fs.readFileSync(path.join(job.src, file)).toString('base64')}`;
    const steedSrc = `data:image/png;base64,${fs.readFileSync(path.join(SPRITE, job.steed, 'Walk-Anim.png')).toString('base64')}`;
    const steedXml = fs.readFileSync(path.join(SPRITE, job.steed, 'AnimData.xml'), 'utf8');
    const info = JSON.parse(await win.webContents.executeJavaScript(pageScript(userSrc, steedSrc, steedXml, ROW_FROM, USER_SIDE_ROW, GAME_SIDE_ROW, DIAG)));
    const png = info.png;
    delete info.png;
    console.log(path.basename(job.src), JSON.stringify(info));
    if (!DIAG && png) {
      fs.mkdirSync(path.dirname(job.out), { recursive: true });
      fs.writeFileSync(job.out, Buffer.from(png.split(',')[1], 'base64'));
      console.log('  →', path.relative(path.resolve(ROOT, '..'), job.out));
    }
  }
  app.quit();
})();

/** 게임 크기 걸음 그림 한 장: 줄 순서를 게임 순서로, readyScale 이 있으면 칸마다 가운데·발밑을 고정해 키운다 */
async function convertReady(win, job, input, output) {
  const src = `data:image/png;base64,${fs.readFileSync(input).toString('base64')}`;
  const out = await win.webContents.executeJavaScript(`(async () => {
    const img = new Image(); img.src = ${JSON.stringify(src)}; await img.decode();
    const fw = img.width / 4, fh = img.height / 8;
    const K = ${job.readyScale ?? 1}, FW = ${job.readyFrameW ?? 'fw'}, FOOT = ${READY_FOOT_Y};
    const c = document.createElement('canvas'); c.width = FW * 4; c.height = img.height;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    // 게임 줄 row 에 사용자 줄 from 을 (배율이 있으면 칸마다 가운데·발밑을 고정해 키운다)
    ${JSON.stringify(ROW_FROM)}.forEach((from, row) => {
      for (let f = 0; f < 4; f++) {
        const dw = Math.round(fw * K), dh = Math.round(fh * K);
        const dx = Math.round(f * FW + FW / 2 - (fw * K) / 2), dy = Math.round(row * fh + FOOT * (1 - K));
        g.drawImage(img, f * fw, from * fh, fw, fh, dx, dy, dw, dh);
      }
    });
    return JSON.stringify({ size: [c.width, c.height], png: c.toDataURL('image/png') });
  })()`);
  const { size, png } = JSON.parse(out);
  console.log(path.relative(SPRITE, input), '→', size.join('×'), job.readyScale ? `— 줄 순서 + ${job.readyScale}배` : '— 줄 순서만 바꿈');
  if (DIAG) return;
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, Buffer.from(png.split(',')[1], 'base64'));
  console.log('  →', path.relative(path.resolve(ROOT, '..'), output));
}
