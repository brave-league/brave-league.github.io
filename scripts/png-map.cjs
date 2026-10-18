// 킷 png 의 픽셀을 문자 지도로 찍어 보는 임시 도구 (9-slice 의 slice 값을 정할 때 쓴다).
// 사용법: node scripts/png-map.cjs <png> [x y w h]
const fs = require('node:fs');
const { PNG } = require('pngjs');

const [, , file, xs, ys, ws, hs] = process.argv;
const png = PNG.sync.read(fs.readFileSync(file));
const X = xs === undefined ? 0 : Number(xs);
const Y = ys === undefined ? 0 : Number(ys);
const W = ws === undefined ? png.width - X : Number(ws);
const H = hs === undefined ? png.height - Y : Number(hs);

const keyOf = (x, y) => {
  const i = (png.width * y + x) << 2;
  return `${png.data[i]},${png.data[i + 1]},${png.data[i + 2]},${png.data[i + 3]}`;
};
const count = new Map();
for (let y = Y; y < Y + H; y++) {
  for (let x = X; x < X + W; x++) {
    const key = keyOf(x, y);
    count.set(key, (count.get(key) ?? 0) + 1);
  }
}
const palette = [...count.entries()].sort((a, b) => b[1] - a[1]);
const letters = 'abcdefghijklmnopqrstuvwxyz';
const label = new Map(palette.map(([key], i) => [key, key === '0,0,0,0' ? '.' : letters[i % letters.length]]));

console.log(`${file} ${png.width}x${png.height} 영역 ${X},${Y} ${W}x${H}`);
for (const [key, n] of palette.slice(0, 12)) {
  const [r, g, b, a] = key.split(',').map(Number);
  const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  console.log(`  ${label.get(key)} ${hex} a=${a} ×${n}`);
}
for (let y = Y; y < Y + H; y++) {
  let line = '';
  for (let x = X; x < X + W; x++) line += label.get(keyOf(x, y));
  console.log(`${String(y).padStart(3)} ${line}`);
}
