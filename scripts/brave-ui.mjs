// 로그인 배경·배틀 UI 리스킨용 에셋(자료/ui/brave_ui_assets/brave_ui_pack)과 기술 버튼·스카이 메뉴 그림을 게임 자리로 옮긴다.
// - backgrounds/08_monochrome.png → public/assets/ui/brave/login.png (로그인 배경)
// - backgrounds/02_charcoal_gold.png → public/assets/ui/casino/arena-bg.png (카지노 지하 투기장 배경)
// - 자료/ui/타이틀매치/02_charcoal_blue.png → public/assets/ui/title/title-bg.png (08_monochrome.png → title-bg-light.png, 밝은 테마), medal.png(512²) → ui/title/medal.png(96²)
// - ui/*.png (투명 부품 16개)       → public/assets/ui/brave/ui/
// - types/*.png (타입 아이콘 18종)   → public/assets/ui/brave/types/ (전기만 648px 라 다른 것과 같은 153px 로 줄인다)
// - 자료/ui/brave_ui_v2_1920x1080/brave_ui_v2/<테마>/*.png (v2 배틀 UI 8테마×16부품) → public/assets/ui/brave2/<테마>/
// copy-assets.mjs 가 부른다. 단독 실행: node scripts/brave-ui.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

/** 타입 아이콘 한 변 (전기 외 17종의 크기) */
const TYPE_ICON = 153;
/** 스카이 메뉴 펼친 그림(360×348)에서 칸 N+1 이 시작하는 y (N칸만 남길 때 자르는 자리). [N] = N칸 다음 자리, [5] = 아래 테두리 시작 */
const SKY_ROW_TOP = [33, 89, 149, 208, 268, 323];
/** 펼친 그림 맨 아래 테두리 높이 */
const SKY_BOTTOM_EDGE = 25;
/** 스카이 버튼 그림(button.png 360×72)의 9-slice 테두리 [위, 오른쪽, 아래, 왼쪽] (CSS 와 같은 값) */
const SKY_BUTTON_SLICE = [22, 36, 22, 28];
/** 펼친 메뉴 그림(expanded_<N>.png)의 가로 3-slice [왼쪽, 오른쪽] (▶ 포함 62 · 탭 54) */
const SKY_PANEL_SLICE = [62, 54];

/** 기술박스 v3 그림(212×44)의 가로 3-slice [왼쪽, 오른쪽]: 왼쪽 원(0~44)과 PP 칸(130~212)은 그대로, 가운데 단색만 늘린다 */
const MOVE_BOX_SLICE = [44, 82];

/** png 의 (x, y, w, h) 부분을 잘라 file 로 쓴다. */
function writeCrop(png, x, y, w, h, file) {
  const piece = new PNG({ width: w, height: h });
  PNG.bitblt(png, piece, x, y, w, h, 0, 0);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(piece));
}

/**
 * 9-slice 그림을 조각 9장(<이름>-tl/t/tr/l/c/r/bl/b/br.png)으로 자른다.
 * CSS border-image 는 조각을 따로 그려서, 소수 배율(0.825배·창 배율)에서 조각 사이가 비친다(격자 모양 틈).
 * 조각을 미리 잘라 두면 CSS 가 가운데·변 조각을 상자 전체 길이로 깔고 모서리를 위에 얹어 틈 없이 그린다
 * (src/ui/skyArt.ts, skyDialog.css .sky-button).
 * @returns 쓴 파일 수
 */
function writeNineSlice(png, [top, right, bottom, left], base) {
  const midW = png.width - left - right;
  const midH = png.height - top - bottom;
  const cols = [[0, left], [left, midW], [png.width - right, right]];
  const rows = [[0, top], [top, midH], [png.height - bottom, bottom]];
  const names = [['tl', 't', 'tr'], ['l', 'c', 'r'], ['bl', 'b', 'br']];
  rows.forEach(([y, h], r) => cols.forEach(([x, w], c) => writeCrop(png, x, y, w, h, `${base}-${names[r][c]}.png`)));
  return 9;
}

/** 가로 3-slice 그림을 조각 3장(<이름>-l/m/r.png)으로 자른다 (위와 같은 까닭). */
function writeThreeSlice(png, [left, right], base) {
  writeCrop(png, 0, 0, left, png.height, `${base}-l.png`);
  writeCrop(png, left, 0, png.width - left - right, png.height, `${base}-m.png`);
  writeCrop(png, png.width - right, 0, right, png.height, `${base}-r.png`);
  return 3;
}

/** 영역 평균(박스 필터)으로 정사각 PNG 를 줄인다. */
function downscale(src, size) {
  const dst = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++) {
    const sy0 = Math.floor((y * src.height) / size);
    const sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * src.height) / size));
    for (let x = 0; x < size; x++) {
      const sx0 = Math.floor((x * src.width) / size);
      const sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * src.width) / size));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          const i = (sy * src.width + sx) * 4;
          const alpha = src.data[i + 3];
          // 색은 알파로 가중해 가장자리에 검은 테가 생기지 않게 한다.
          r += src.data[i] * alpha;
          g += src.data[i + 1] * alpha;
          b += src.data[i + 2] * alpha;
          a += alpha;
          n++;
        }
      }
      const o = (y * size + x) * 4;
      dst.data[o] = a ? Math.round(r / a) : 0;
      dst.data[o + 1] = a ? Math.round(g / a) : 0;
      dst.data[o + 2] = a ? Math.round(b / a) : 0;
      dst.data[o + 3] = Math.round(a / n);
    }
  }
  return dst;
}

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

/**
 * @param {string} src 자료 폴더 (…/자료)
 * @param {string} out public/assets
 * @returns {number} 옮긴 파일 수
 */
export function copyBraveUi(src, out) {
  const pack = path.join(src, 'ui', 'brave_ui_assets', 'brave_ui_pack');
  const dest = path.join(out, 'ui', 'brave');
  let count = 0;
  copyFile(path.join(pack, 'backgrounds', '08_monochrome.png'), path.join(dest, 'login.png'));
  count++;
  // 카지노 지하 투기장 배경 (2026-10-21, src/ui/arenaScreen.ts)
  copyFile(path.join(pack, 'backgrounds', '02_charcoal_gold.png'), path.join(out, 'ui', 'casino', 'arena-bg.png'));
  count++;
  // 타이틀 매치 배경·클리어 메달 (2026-10-21, src/ui/titleMatchScreen.ts)
  const titleDir = path.join(src, 'ui', '타이틀매치');
  if (fs.existsSync(path.join(titleDir, '02_charcoal_blue.png'))) {
    copyFile(path.join(titleDir, '02_charcoal_blue.png'), path.join(out, 'ui', 'title', 'title-bg.png'));
    // 밝은 테마 후보 배경 (2026-10-21)
    if (fs.existsSync(path.join(titleDir, '08_monochrome.png'))) copyFile(path.join(titleDir, '08_monochrome.png'), path.join(out, 'ui', 'title', 'title-bg-light.png'));
    const medal = PNG.sync.read(fs.readFileSync(path.join(titleDir, 'medal.png')));
    fs.mkdirSync(path.join(out, 'ui', 'title'), { recursive: true });
    fs.writeFileSync(path.join(out, 'ui', 'title', 'medal.png'), PNG.sync.write(downscale(medal, 96)));
    count += 2;
  }
  for (const file of fs.readdirSync(path.join(pack, 'ui')).filter((f) => f.endsWith('.png'))) {
    copyFile(path.join(pack, 'ui', file), path.join(dest, 'ui', file));
    count++;
  }
  for (const file of fs.readdirSync(path.join(pack, 'types')).filter((f) => f.endsWith('.png'))) {
    const from = path.join(pack, 'types', file);
    const to = path.join(dest, 'types', file);
    const png = PNG.sync.read(fs.readFileSync(from));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (png.width === TYPE_ICON && png.height === TYPE_ICON) fs.copyFileSync(from, to);
    else fs.writeFileSync(to, PNG.sync.write(downscale(png, TYPE_ICON)));
    count++;
  }
  // v2 배틀 UI (1920×1080 규격, 컬러 테마 8종 × 부품 16종). PNG 만 쓴다 → public/assets/ui/brave2/<테마>/<부품>.png
  const v2 = path.join(src, 'ui', 'brave_ui_v2_1920x1080', 'brave_ui_v2');
  if (fs.existsSync(v2)) {
    for (const theme of fs.readdirSync(v2).filter((d) => /^\d\d_/.test(d))) {
      for (const file of fs.readdirSync(path.join(v2, theme)).filter((f) => f.endsWith('.png'))) {
        copyFile(path.join(v2, theme, file), path.join(out, 'ui', 'brave2', theme, file));
        count++;
      }
    }
  }
  // 기술 버튼 v3 (자료/ui/move_box_v3): 19색(neutral + 타입 18) × normal/selected → public/assets/ui/movebox/
  const moveBox = path.join(src, 'ui', 'move_box_v3', 'move_box_v3');
  if (fs.existsSync(moveBox)) {
    for (const file of fs.readdirSync(moveBox).filter((f) => f.endsWith('.png'))) {
      copyFile(path.join(moveBox, file), path.join(out, 'ui', 'movebox', file));
      count++;
      // 칸을 가로로 늘려도 원·PP 칸이 찌그러지지 않게 3조각으로도 잘라 둔다 (<이름>-l/m/r.png, index.html .move-box)
      const png = PNG.sync.read(fs.readFileSync(path.join(moveBox, file)));
      count += writeThreeSlice(png, MOVE_BOX_SLICE, path.join(out, 'ui', 'movebox', file.replace(/\.png$/, '')));
    }
  }
  // 배틀 위 HUD hud07 (자료/ui/hud07_parallel_particles): 판·입자·타이머·HP 트랙/채움 부품 15장 → public/assets/ui/hud07/
  // (패널+입자+타이머 통합본 hud_overlay 는 개별 부품과 겹치므로 옮기지 않는다)
  const hud07 = path.join(src, 'ui', 'hud07_parallel_particles', 'hud07_parallel_particles', 'assets');
  if (fs.existsSync(hud07)) {
    for (const file of fs.readdirSync(hud07).filter((f) => f.endsWith('.png') && !f.startsWith('hud_overlay'))) {
      copyFile(path.join(hud07, file), path.join(out, 'ui', 'hud07', file));
      count++;
    }
  }
  // 흑백 반전 배틀 테마 + 홈 하단 스카이 메뉴 (자료/ui/sky_menu_and_battle_inverse)
  const sky = path.join(src, 'ui', 'sky_menu_and_battle_inverse', 'sky_menu_and_battle_inverse');
  if (fs.existsSync(sky)) {
    for (const file of fs.readdirSync(path.join(sky, 'battle_inverse')).filter((f) => f.endsWith('.png'))) {
      copyFile(path.join(sky, 'battle_inverse', file), path.join(out, 'ui', 'brave2', '09_inverse', file));
      count++;
    }
    for (const file of ['button.png', 'expanded.png']) {
      copyFile(path.join(sky, 'home_sky', file), path.join(out, 'ui', 'home', 'sky', file));
      count++;
    }
    // 펼친 메뉴를 칸 수별로 잘라 둔다: 위쪽 N칸 + 아래 테두리(25px) → expanded_<N>.png.
    // 한 장으로 만들어 두어야 게임이 가로로만 9-slice 해서 글자 길이에 맞춰 줄일 수 있다 (src/ui/homeMenu.ts).
    const expanded = PNG.sync.read(fs.readFileSync(path.join(sky, 'home_sky', 'expanded.png')));
    // 홈 메뉴 운영 칸이 6개가 되어 5칸 원본에서 흰 칸 한 줄(264~323)을 복제해 6칸 판을 만든다.
    // 그림을 늘리지 않고 같은 픽셀 줄을 반복하므로 계단/번짐이 없다 (2026-10-25).
    for (let rows = 1; rows <= 6; rows++) {
      const cut = rows === 6 ? 382 : SKY_ROW_TOP[rows];
      const height = cut + SKY_BOTTOM_EDGE;
      const piece = new PNG({ width: expanded.width, height });
      if (rows === 6) {
        PNG.bitblt(expanded, piece, 0, 0, expanded.width, 323, 0, 0);
        PNG.bitblt(expanded, piece, 0, 264, expanded.width, 59, 0, 323);
      } else {
        PNG.bitblt(expanded, piece, 0, 0, expanded.width, cut, 0, 0);
      }
      PNG.bitblt(expanded, piece, 0, expanded.height - SKY_BOTTOM_EDGE, expanded.width, SKY_BOTTOM_EDGE, 0, cut);
      fs.writeFileSync(path.join(out, 'ui', 'home', 'sky', `expanded_${rows}.png`), PNG.sync.write(piece));
      count++;
      count += writeThreeSlice(piece, SKY_PANEL_SLICE, path.join(out, 'ui', 'home', 'sky', `expanded_${rows}`));
    }
    // 버튼 그림 9조각 (스카이 버튼·확인창 판·홈 메뉴 버튼)
    const button = PNG.sync.read(fs.readFileSync(path.join(sky, 'home_sky', 'button.png')));
    count += writeNineSlice(button, SKY_BUTTON_SLICE, path.join(out, 'ui', 'home', 'sky', 'button'));
  }
  return count;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const count = copyBraveUi(path.join(ROOT, '..', '자료'), path.join(ROOT, 'public', 'assets'));
  console.log(`브레이브 UI 에셋 ${count}개를 public/assets 에 넣었습니다`);
}
