/**
 * 메가진화 연출에 쓰는 그림.
 *
 * 자료/ui/mega_evolution 의 시트를 scripts/copy-assets.mjs 가 public/assets/ui 로 옮겨 둔 것이다
 * (그 폴더의 AI_GUIDE.md·animation.json 참고). 투명 RGBA 960×960 한 장이고, 160×160 칸 6열×6행
 * (36칸)을 왼쪽 위부터 오른쪽으로 읽은 다음 다음 줄로 내려간다. 80ms 씩 한 번만 재생하며,
 * 마지막 두 칸은 투명해서 연출이 저절로 사라진다(그래서 반복 재생이 필요 없다).
 *
 * 빛 띠 · 흰 구체 · 무지개 마크 · 금빛 섬광이 이미 한 장에 합쳐진 시트라, 겹쳐 그릴 레이어가 따로
 * 없다 (자료: "포켓몬 위에 출력하고 추가 마크나 이전 레이어를 겹치지 마세요"). 좌우 반전도 하지
 * 않는다 — 적 측도 같은 그림이다. 시간표에 따른 계산은 game/megaFx.ts 가 한다.
 */
import { ASSET_BASE } from './roster';

/** 시트 한 칸의 크기와 칸 세기 (6열×6행 = 36칸) */
export const MEGA_SHEET = { cell: 160, columns: 6, frames: 36 } as const;

/**
 * 연출 시트 (public/assets/ui). 배틀 화면의 메가진화 아이콘(`ui/mega-evolution.webp`,
 * 자료/ui/mega evolution.webp)과 다른 그림이라 이름을 갈라 둔다.
 */
const SHEET = 'ui/mega-evolution-sheet.png';

let sheet: HTMLImageElement | null = null;

/** 그릴 수 있는 시트를 돌려준다. 아직 불러오는 중이면 null (그 프레임은 건너뛴다). */
export function megaSheet(): HTMLImageElement | null {
  if (!sheet) {
    sheet = new Image();
    sheet.src = `${ASSET_BASE}${SHEET}`;
  }
  return sheet.complete && sheet.naturalWidth > 0 ? sheet : null;
}

/** 첫 메가진화부터 연출이 보이도록 미리 받아 둔다 (배틀 시작 전에 부른다). */
export function preloadMegaFx(): void {
  megaSheet();
}
