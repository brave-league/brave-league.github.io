// 첫 파트너 고르기 자료 (scripts/copy-assets.mjs 가 만드는 data/starters.json).
import { ASSET_BASE } from './roster';

export interface StarterData {
  /** 1~9세대 스타팅 포켓몬 [풀, 불꽃, 물] (roster key) */
  starters: string[][];
  /** '운명의 포켓몬'으로 받을 수 있는 포켓몬 — 진화 전, 전설·환상·울트라비스트 제외 (roster key) */
  randomPool: string[];
}

export async function loadStarters(): Promise<StarterData> {
  const response = await fetch(`${ASSET_BASE}data/starters.json`);
  if (!response.ok) throw new Error('starters.json 로드 실패 (npm run assets 를 먼저 실행하세요)');
  return response.json();
}
