import { ASSET_BASE } from '../assets/roster';

/**
 * 로그인/홈 UI 지도 배경. 원본(3358×1874)은 텍스처가 커서 리페인트 때 화면이 번쩍이므로
 * 1920px 로 줄인 판을 쓴다 (node scripts/resize-map-bg.mjs 로 다시 만든다).
 */
export const MAP_SCREEN_BACKGROUND = `${ASSET_BASE}ui/map-screen-1920.png`;
