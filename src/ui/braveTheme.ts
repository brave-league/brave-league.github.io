// 배틀 UI v2 (자료/ui/brave_ui_v2_1920x1080) 컬러 테마. 09 흑백 반전은 자료/ui/sky_menu_and_battle_inverse.
// 부품 16종은 테마마다 같은 규격·다른 색이라, 테마를 바꾸면 그림 주소와 글자색만 갈아 끼우면 된다.
// 양옆 교체 줄에만 쓰고 개발자 모드 'UI 테마' 탭에서 고른다 (위 HUD·남은 시간은 킷/캔버스 그대로,
// 아래 기술 칸은 기술 타입 색의 기술박스 v3 그림이라 테마가 없다 — ui/movePanel.ts).
// 배틀 무대(#stage)에 CSS 변수로 넣고, index.html 의 규칙이 그 변수를 쓴다:
//   교체 줄 --bs-<부품> · --bs-text · --bs-strip-text · --bs-face
import { ASSET_BASE } from '../assets/roster';

/** 테마를 고르는 영역 (지금은 양옆 교체 줄뿐) */
export type BraveArea = 'side';

/** 영역별로 쓰는 부품 (자료 폴더의 PNG 이름 그대로) */
const AREA_PARTS: Record<BraveArea, readonly string[]> = {
  side: [
    'sidebar_left',
    'sidebar_right',
    'portrait_normal',
    'portrait_selected',
    'hp_track',
    'hp_fill',
    'cooldown_track',
    'cooldown_fill',
  ],
};
const AREA_PREFIX: Record<BraveArea, string> = { side: '--bs-' };

export interface BraveThemeInfo {
  ko: string;
  /** 판(버튼·초상화 뒤판) 위 글자색 */
  text: string;
  /** 교체 줄 아래쪽 색 띠(대각선 아래) 위 글자색 */
  stripText: string;
  /** 초상화 뒤판 색 */
  face: string;
}

const DARK_INK = '#16171d';
const LIGHT_INK = '#f2f3f6';

/**
 * 테마별 글자색. 부품 그림의 실제 색(판 바탕, 사이드 아래 띠)을 뽑아 대비되는 쪽을 골랐다.
 * README: 어두운 테마(02·07)는 흰 글자, 나머지는 짙은 글자.
 */
export const BRAVE_THEMES: Record<string, BraveThemeInfo> = {
  '01_white_black': { ko: '흑백', text: DARK_INK, stripText: '#ffffff', face: '#f5f6fa' },
  '02_charcoal_gold': { ko: '차콜·골드', text: LIGHT_INK, stripText: '#1b1b1f', face: '#23252d' },
  '03_coral_cyan': { ko: '코랄', text: DARK_INK, stripText: '#ffffff', face: '#fff3f1' },
  '04_blue_red': { ko: '블루', text: DARK_INK, stripText: '#ffffff', face: '#edf4ff' },
  '05_mint': { ko: '민트', text: DARK_INK, stripText: '#ffffff', face: '#edf8f2' },
  '06_violet': { ko: '바이올렛', text: DARK_INK, stripText: '#ffffff', face: '#f3edff' },
  '07_charcoal': { ko: '차콜', text: LIGHT_INK, stripText: '#16171d', face: '#292d35' },
  '08_lavender_peach': { ko: '라벤더', text: DARK_INK, stripText: '#ffffff', face: '#f5f0fc' },
  // 01 흑백을 뒤집은 세트 (자료/ui/sky_menu_and_battle_inverse/battle_inverse): 검은 판 + 흰 포인트.
  // README: 일반 카드 글자는 흰색, 흰 띠 위 글자는 검은색.
  '09_inverse': { ko: '흑백 반전', text: LIGHT_INK, stripText: '#16171d', face: '#151821' },
};

export const DEFAULT_BRAVE_THEME = '01_white_black';
const STORAGE_KEY: Record<BraveArea, string> = { side: 'pbl-brave-theme-side' };

/** 테마 부품 그림 주소 (개발자 모드 미리보기도 쓴다) */
export function braveThemePart(id: string, part: string): string {
  return `${ASSET_BASE}ui/brave2/${id}/${part}.png`;
}

/** 이 영역에 저장해 둔 테마 (없거나 모르는 이름이면 기본) */
export function savedBraveTheme(area: BraveArea): string {
  try {
    const id = window.localStorage.getItem(STORAGE_KEY[area]);
    if (id && BRAVE_THEMES[id]) return id;
  } catch {
    // 저장 자리를 못 쓰면 기본 테마
  }
  return DEFAULT_BRAVE_THEME;
}

/**
 * 한 영역(교체 줄)에 테마를 입힌다. save 가 참이면 다음 실행에도 쓰도록 기억한다.
 * 모르는 이름이면 아무것도 하지 않고 false.
 */
export function applyBraveTheme(stage: HTMLElement, area: BraveArea, id: string, save = false): boolean {
  const theme = BRAVE_THEMES[id];
  if (!theme) return false;
  const prefix = AREA_PREFIX[area];
  for (const part of AREA_PARTS[area]) {
    stage.style.setProperty(`${prefix}${part.replace(/_/g, '-')}`, `url("${braveThemePart(id, part)}")`);
  }
  stage.style.setProperty('--bs-text', theme.text);
  stage.style.setProperty('--bs-strip-text', theme.stripText);
  stage.style.setProperty('--bs-face', theme.face);
  stage.dataset.sideTheme = id;
  if (save) {
    try {
      window.localStorage.setItem(STORAGE_KEY[area], id);
    } catch {
      // 기억 못 해도 이번 화면에는 입혀져 있다
    }
  }
  return true;
}
