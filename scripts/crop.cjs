// 캡처한 png 의 한 부분을 잘라 정수배로 늘려 보는 임시 도구.
// 사용법: node scripts/crop.cjs <원본.png> <저장.png> <x> <y> <가로> <세로> [배율=3]
const fs = require('node:fs');
const { PNG } = require('pngjs');

const [, , source, target, xs, ys, ws, hs, ss] = process.argv;
const X = Number(xs);
const Y = Number(ys);
const W = Number(ws);
const H = Number(hs);
const S = Number(ss ?? 3);

const png = PNG.sync.read(fs.readFileSync(source));
const out = new PNG({ width: W * S, height: H * S });
for (let y = 0; y < H * S; y++) {
  for (let x = 0; x < W * S; x++) {
    const sx = Math.min(png.width - 1, Math.max(0, X + Math.floor(x / S)));
    const sy = Math.min(png.height - 1, Math.max(0, Y + Math.floor(y / S)));
    const src = (png.width * sy + sx) << 2;
    const dst = (out.width * y + x) << 2;
    out.data[dst] = png.data[src];
    out.data[dst + 1] = png.data[src + 1];
    out.data[dst + 2] = png.data[src + 2];
    out.data[dst + 3] = 255;
  }
}
fs.writeFileSync(target, PNG.sync.write(out));
console.log('[crop]', target, `${W * S}x${H * S}`);
