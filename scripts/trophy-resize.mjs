// 리그 트로피 그림 줄이기 (2026-10-27, 자료/가구/트로피2 887×1774 PNG → 192×384).
// 게임에서는 목장 1×2칸(96×192 세계 px)으로 그린다 (src/ui/homeDecor.ts). 확대해도 깨지지 않게 2배로 굽는다.
// 칸 평균(알파 곱한 색)으로 줄여 부드럽게 한다. copy-assets.mjs 가 부른다.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

export function writeResizedPng(from, to, width, height) {
  const src = PNG.sync.read(fs.readFileSync(from));
  const out = new PNG({ width, height });
  const sx = src.width / width;
  const sy = src.height / height;
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * src.width + xx) * 4;
          const alpha = src.data[i + 3];
          r += src.data[i] * alpha;
          g += src.data[i + 1] * alpha;
          b += src.data[i + 2] * alpha;
          a += alpha;
          n++;
        }
      }
      const o = (y * width + x) * 4;
      out.data[o] = a ? Math.round(r / a) : 0;
      out.data[o + 1] = a ? Math.round(g / a) : 0;
      out.data[o + 2] = a ? Math.round(b / a) : 0;
      out.data[o + 3] = Math.round(a / n);
    }
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, PNG.sync.write(out));
}

/** 트로피2 의 다섯 장 → public/assets/ui/furniture/trophies/trophy_<리그>.png */
export const TROPHY_SOURCES = {
  junior: '01_poke_ball.png',
  super: '02_great_ball.png',
  hyper: '03_ultra_ball.png',
  master: '04_master_ball.png',
  brave: '05_crown.png',
};
