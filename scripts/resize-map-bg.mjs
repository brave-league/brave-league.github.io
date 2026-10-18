// 로그인/홈 UI 지도 배경을 1920px 폭으로 줄인 PNG 를 만든다.
// 원본(3358×1874, 7.6MB)은 그대로 두고 public/assets/ui/map-screen-1920.png 만 다시 쓴다.
// 큰 배경 텍스처가 리페인트 때 빠지며 화면이 번쩍이는 문제를 줄이기 위한 것이다.
// 사용법: node scripts/resize-map-bg.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'public', 'assets', 'ui', 'map-screen.png');
const OUT = path.join(ROOT, 'public', 'assets', 'ui', 'map-screen-1920.png');
const TARGET_WIDTH = 1920;

const src = PNG.sync.read(fs.readFileSync(SRC));
const width = TARGET_WIDTH;
const height = Math.round((src.height * width) / src.width);
const dst = new PNG({ width, height });

// 영역 평균(박스 필터)으로 줄여 픽셀 아트의 계단을 조금 부드럽게 한다.
for (let y = 0; y < height; y++) {
  const sy0 = Math.floor((y * src.height) / height);
  const sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * src.height) / height));
  for (let x = 0; x < width; x++) {
    const sx0 = Math.floor((x * src.width) / width);
    const sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * src.width) / width));
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    let count = 0;
    for (let yy = sy0; yy < sy1; yy++) {
      for (let xx = sx0; xx < sx1; xx++) {
        const i = (yy * src.width + xx) * 4;
        r += src.data[i];
        g += src.data[i + 1];
        b += src.data[i + 2];
        a += src.data[i + 3];
        count++;
      }
    }
    const o = (y * width + x) * 4;
    dst.data[o] = Math.round(r / count);
    dst.data[o + 1] = Math.round(g / count);
    dst.data[o + 2] = Math.round(b / count);
    dst.data[o + 3] = Math.round(a / count);
  }
}

fs.writeFileSync(OUT, PNG.sync.write(dst));
console.log(`[map-bg] ${width}x${height} → ${path.relative(ROOT, OUT)} (${fs.statSync(OUT).size} bytes)`);
