// 스카이 UI 그림(자료/ui/sky_menu_and_battle_inverse/home_sky) 조각 주소를 CSS 변수로 넣는다 (CSS 는 skyArt.css).
// 버튼 그림은 9조각(button-tl…br.png), 펼친 메뉴 그림은 칸 수별 3조각(expanded_<N>-l/m/r.png)으로
// scripts/brave-ui.mjs 가 미리 잘라 둔다. border-image 9-slice 는 소수 배율에서 조각 사이가 비쳐(격자 모양 틈)
// 조각을 여러 겹 background 로 겹쳐 깐다.
import { ASSET_BASE } from '../assets/roster';
import './skyArt.css';

const BUTTON_PIECES = ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'] as const;
const PANEL_PIECES = ['l', 'm', 'r'] as const;

/** 버튼 그림 9조각 주소(--skyb-<조각>)를 이 요소에 넣는다. 안의 .sky-button·.sky-dialog·.home-menu-button 이 쓴다. */
export function useSkyArt(root: HTMLElement): void {
  for (const piece of BUTTON_PIECES) {
    root.style.setProperty(`--skyb-${piece}`, `url("${ASSET_BASE}ui/home/sky/button-${piece}.png")`);
  }
}

/** 펼친 메뉴 판 그림(위쪽 rows 칸 + 아래 테두리) 3조각 주소(--skyp-<조각>)를 이 요소에 넣는다. */
export function useSkyPanelArt(panel: HTMLElement, rows: number): void {
  for (const piece of PANEL_PIECES) {
    panel.style.setProperty(`--skyp-${piece}`, `url("${ASSET_BASE}ui/home/sky/expanded_${rows}-${piece}.png")`);
  }
}
