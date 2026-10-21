// 목장 울타리 PNG 다듬기: 좌우 옆 울타리에서 기둥 안쪽(목장 안)으로만 튀어나온 장식을 지운다.
// 자료(자료/ui/home ui/fence_asset_pack)의 옆 띠(바깥 32px)는 세로 기둥 한 줄이 본체이고, 기둥머리·받침은 기둥 좌우로
// 대칭으로 넓어진다. 그런데 철망의 팔, 철제의 점, 벽돌·콘크리트의 받침, 밧줄의 팔, 돌담의 혹은 기둥에서 안쪽으로만 뻗어
// 목장 안을 침범해 보인다. 그래서 각 줄마다 "기둥 중심에서 바깥쪽으로 나온 만큼(+1px)"까지만 안쪽에도 남기고 나머지를 지운다.
// - 모서리(위·아래 32px)와 위·아래 띠는 건드리지 않는다 (32px 안쪽으로 나온 것이 없다).
// - 깔끔한 재질(목재·통나무·대나무·흰 금속·연구소 금속)은 한 픽셀도 바뀌지 않는다.
//
// 같은 울타리로 '바닥 마스크'(mask_<px>.png)도 만든다: 바닥 PNG 는 정사각형을 꽉 채우지만 울타리 그림은 띠 바깥 몇 px 이
// 비어 있어서, 그대로 깔면 바닥이 울타리 밖으로 삐져나와 보인다. 마스크는 울타리 그림이 시작되는 바깥 윤곽부터 안쪽만 불투명이라
// 게임이 바닥에 mask-image 로 씌우면 바닥 끝이 늘 울타리 픽셀 아래에 숨는다 (src/ui/homeFacilities.ts).
// copy-assets.mjs 가 이 함수들로 다듬어 public 에 쓴다. 단독 실행하면 울타리 36장 + 마스크 36장만 다시 만든다:
//   node scripts/fence-trim.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

/** 팩의 격자 1칸 = 울타리 띠 두께 (그림 px) */
const BAND = 32;
/** 알파가 이보다 크면 그려진 픽셀로 본다 */
const ALPHA_MIN = 16;
/** 옆 띠에서 이 비율 이상 덮인 열을 기둥 본체로 본다 */
const POST_COVERAGE = 0.5;

/**
 * 옆 띠 안쪽 돌출을 지운다 (png 를 그 자리에서 고친다).
 * @param {import('pngjs').PNG} png 정사각 울타리 그림 (192/320/512)
 * @returns {number} 지운 픽셀 수
 */
export function trimFenceSides(png) {
  const size = png.width;
  const top = BAND;
  const bottom = png.height - BAND;
  const alpha = (x, y) => png.data[(y * size + x) * 4 + 3];
  let removed = 0;
  for (const side of ['left', 'right']) {
    // i = 바깥 끝에서 안쪽으로 몇 번째 열인가
    const colX = (i) => (side === 'left' ? i : size - 1 - i);
    const posts = [];
    for (let i = 0; i < BAND; i++) {
      let covered = 0;
      for (let y = top; y < bottom; y++) if (alpha(colX(i), y) > ALPHA_MIN) covered++;
      if (covered / (bottom - top) >= POST_COVERAGE) posts.push(i);
    }
    if (posts.length === 0) continue;
    const center = (posts[0] + posts[posts.length - 1]) / 2;
    for (let y = top; y < bottom; y++) {
      let outer = -1;
      for (let i = 0; i < BAND; i++) {
        if (alpha(colX(i), y) > ALPHA_MIN) {
          outer = i;
          break;
        }
      }
      if (outer < 0) continue;
      // 바깥쪽으로 나온 만큼만 안쪽에도 허용 (대칭인 기둥머리는 남는다)
      const allowed = center + (center - outer) + 1;
      for (let i = Math.floor(allowed) + 1; i < BAND; i++) {
        const offset = (y * size + colX(i)) * 4;
        if (png.data[offset + 3] > ALPHA_MIN) removed++;
        png.data[offset + 3] = 0;
      }
    }
  }
  return removed;
}

/**
 * 바닥 마스크: 바닥이 보여도 되는 곳 = 울타리 바깥 윤곽의 안쪽.
 * 줄마다 왼쪽·오른쪽 띠의 가장 바깥 불투명 픽셀, 열마다 위·아래 띠의 가장 바깥 불투명 픽셀을 윤곽으로 삼는다.
 * 어떤 줄/열의 띠가 통째로 비어 있으면 가장 가까운 줄/열의 값을 쓴다.
 * @param {import('pngjs').PNG} fence 다듬은 울타리 그림
 * @returns {import('pngjs').PNG} 같은 크기의 마스크 (안쪽 흰색 불투명, 바깥 투명)
 */
export function fenceFloorMask(fence) {
  const size = fence.width;
  const opaque = (x, y) => fence.data[(y * size + x) * 4 + 3] > ALPHA_MIN;
  /** 각 줄(또는 열)에서 바깥 끝부터 처음 불투명한 거리. 없으면 이웃 값으로 채운다. */
  const outline = (at) => {
    const values = [];
    for (let line = 0; line < size; line++) {
      let found = -1;
      for (let i = 0; i < BAND; i++) {
        if (at(line, i)) {
          found = i;
          break;
        }
      }
      values.push(found);
    }
    return values.map((value, line) => {
      if (value >= 0) return value;
      for (let d = 1; d < size; d++) {
        if (values[line - d] >= 0) return values[line - d];
        if (values[line + d] >= 0) return values[line + d];
      }
      return 0;
    });
  };
  const left = outline((y, i) => opaque(i, y));
  const right = outline((y, i) => opaque(size - 1 - i, y));
  const top = outline((x, i) => opaque(x, i));
  const bottom = outline((x, i) => opaque(x, size - 1 - i));
  const mask = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inside = x >= left[y] && x <= size - 1 - right[y] && y >= top[x] && y <= size - 1 - bottom[x];
      const o = (y * size + x) * 4;
      mask.data[o] = mask.data[o + 1] = mask.data[o + 2] = 255;
      mask.data[o + 3] = inside ? 255 : 0;
    }
  }
  return mask;
}

/**
 * 32px 칸 격자 그림에서 고른 칸들만 이어 붙여 더 작은 정사각 그림을 만든다 (2026-10-20 새 소형 3×3칸 = 96px).
 * 소형 192px(6칸)에서 [0, 1, 5] 칸 = 왼쪽(위) 모서리 · 띠 한 칸 · 오른쪽(아래) 모서리를 가져온다. 바닥도 같은 칸을 쓴다.
 * @param {import('pngjs').PNG} png
 * @param {number[]} cells 가져올 칸 번호 (가로·세로 같게)
 */
export function composeCells(png, cells) {
  const size = cells.length * BAND;
  const out = new PNG({ width: size, height: size });
  cells.forEach((cy, j) => {
    cells.forEach((cx, i) => {
      PNG.bitblt(png, out, cx * BAND, cy * BAND, BAND, BAND, i * BAND, j * BAND);
    });
  });
  return out;
}

/** 소형(3칸) 칸 고르기: 원본 192px(6칸)의 모서리·띠 한 칸·모서리 */
export const SMALL_FROM_192 = [0, 1, 5];
/** 대형(8칸, 2026-10-20 새 지도 땅 세로 8칸에 맞춤) 칸 고르기: 원본 320px(10칸)의 양쪽 4칸씩 (가운데 4·5 칸을 뺀다) */
export const LARGE_FROM_320 = [0, 1, 2, 3, 6, 7, 8, 9];

/** 원본 울타리를 다듬은 뒤 고른 칸만 이어 붙여 저장하고 마스크도 만든다. */
export function writeComposedFence(source, cells, target, maskTarget) {
  const png = PNG.sync.read(fs.readFileSync(source));
  trimFenceSides(png);
  const out = composeCells(png, cells);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, PNG.sync.write(out));
  if (maskTarget) fs.writeFileSync(maskTarget, PNG.sync.write(fenceFloorMask(out)));
}

/** 원본 바닥에서 고른 칸만 이어 붙여 저장한다. */
export function writeComposedFloor(source, cells, target) {
  const out = composeCells(PNG.sync.read(fs.readFileSync(source)), cells);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, PNG.sync.write(out));
}

/** 원본 울타리 그림 한 장을 다듬어 저장하고, 그 모양의 바닥 마스크도 저장한다. */
export function writeTrimmedFence(source, target, maskTarget) {
  const png = PNG.sync.read(fs.readFileSync(source));
  const removed = trimFenceSides(png);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, PNG.sync.write(png));
  if (maskTarget) fs.writeFileSync(maskTarget, PNG.sync.write(fenceFloorMask(png)));
  return removed;
}

// 단독 실행: 자료의 울타리 36장을 다듬어 public 에 쓴다.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const SRC = path.join(ROOT, '..', '자료', 'ui', 'home ui', 'fence_asset_pack', 'fence_asset_pack');
  const OUT = path.join(ROOT, 'public', 'assets', 'ui', 'home', 'fence');
  for (const material of fs.readdirSync(SRC)) {
    if (!fs.statSync(path.join(SRC, material)).isDirectory()) continue;
    const counts = [192, 320, 512].map((px) =>
      writeTrimmedFence(
        path.join(SRC, material, `fence_${px}.png`),
        path.join(OUT, material, `fence_${px}.png`),
        path.join(OUT, material, `mask_${px}.png`),
      ),
    );
    console.log(`${material.padEnd(13)} 지운 픽셀 ${counts.join(' / ')}  (192 / 320 / 512)`);
  }
}
