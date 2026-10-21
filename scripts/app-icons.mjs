// 홈 화면 앱 아이콘 (2026-10-21, PWA: public/manifest.webmanifest). 전용 아이콘 그림이 없어 타이틀 로고를 짙은 남색 정사각형 가운데에 얹는다.
// 사용법: node scripts/app-icons.mjs   (원본 public/assets/ui/title-logo.png → public/icons/icon-192.png · icon-512.png · apple-touch-icon.png(180))
// 전용 아이콘이 생기면 자료/ui/app-icon.png(정사각형)를 두면 그 그림을 쓴다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'icons');
const CUSTOM = path.resolve(ROOT, '..', '자료', 'ui', 'app-icon.png');
const LOGO = path.join(ROOT, 'public', 'assets', 'ui', 'title-logo.png');
const BG = [11, 21, 48]; // #0b1530 (body 배경)

/** 넓이 평균으로 줄인 픽셀 (알파 고려) */
function sample(src, x0, y0, x1, y1) {
  let r = 0, g = 0, b = 0, a = 0, n = 0;
  for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
    for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
      if (x < 0 || y < 0 || x >= src.width || y >= src.height) continue;
      const i = (y * src.width + x) * 4;
      const al = src.data[i + 3] / 255;
      r += src.data[i] * al; g += src.data[i + 1] * al; b += src.data[i + 2] * al; a += al; n++;
    }
  }
  return n === 0 || a === 0 ? [0, 0, 0, 0] : [r / a, g / a, b / a, (a / n) * 255];
}

function icon(src, size, fill, square) {
  const out = new PNG({ width: size, height: size });
  // 정사각형 원본은 꽉 채우고, 로고는 가로 fill 비율만큼 가운데에
  const w = square ? size : size * fill;
  const h = (w * src.height) / src.width;
  const ox = (size - w) / 2;
  const oy = (size - h) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let [r, g, b, a] = [0, 0, 0, 0];
      if (x >= ox && x < ox + w && y >= oy && y < oy + h) {
        const sx = ((x - ox) / w) * src.width;
        const sy = ((y - oy) / h) * src.height;
        const step = src.width / w;
        [r, g, b, a] = sample(src, sx, sy, sx + step, sy + step);
      }
      const al = a / 255;
      out.data[i] = Math.round(r * al + BG[0] * (1 - al));
      out.data[i + 1] = Math.round(g * al + BG[1] * (1 - al));
      out.data[i + 2] = Math.round(b * al + BG[2] * (1 - al));
      out.data[i + 3] = 255;
    }
  }
  return out;
}

const square = fs.existsSync(CUSTOM);
const src = PNG.sync.read(fs.readFileSync(square ? CUSTOM : LOGO));
fs.mkdirSync(OUT, { recursive: true });
// 마스크(원형 등)로 잘려도 로고가 남게 가로 78% 만 쓴다
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  fs.writeFileSync(path.join(OUT, name), PNG.sync.write(icon(src, size, 0.78, square)));
}
console.log(`앱 아이콘을 ${path.relative(ROOT, OUT)} 에 만들었습니다 (${square ? '자료/ui/app-icon.png' : '타이틀 로고'})`);
