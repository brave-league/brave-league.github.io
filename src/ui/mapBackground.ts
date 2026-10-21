import { ASSET_BASE } from '../assets/roster';

/**
 * 로그인/홈 UI 지도 배경. 원본(3358×1874)은 텍스처가 커서 리페인트 때 화면이 번쩍이므로
 * 1920px 로 줄인 판을 쓴다 (node scripts/resize-map-bg.mjs 로 다시 만든다).
 */
export const MAP_SCREEN_BACKGROUND = `${ASSET_BASE}ui/map-screen-1920.png`;

/** 목장(홈 UI) 계절 지도 그림 파일 이름 (public/assets/ui/home/<이름>.png, 4320×2640) */
export const SEASON_MAP_IMAGE: Record<'봄' | '여름' | '가을' | '겨울', string> = {
  봄: 'spring',
  여름: 'summer',
  가을: 'autumn',
  겨울: 'winter',
};

/** 목장 계절 지도 그림 주소 */
export function seasonMapUrl(season: keyof typeof SEASON_MAP_IMAGE): string {
  return `${ASSET_BASE}ui/home/${SEASON_MAP_IMAGE[season]}.png`;
}
