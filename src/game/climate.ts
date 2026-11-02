// 날씨와 필드: 배틀장 전체에 걸리는 상태.
// 피해 계산(hit.ts)·특성(abilities.ts)·AI 가 모두 봐야 해서, 한 판에 하나뿐인 이 상태를 여기에 따로 둔다.
// 바꾸는 것은 Game 이 한다 (setWeather · setTerrain).

import type { Terrain, Weather } from './moveParser';

export type { Terrain, Weather };

export const CLIMATE = {
  weather: null as Weather | null,
  /** 날씨가 끝날 때까지 남은 틱 */
  weatherTicks: 0,
  terrain: null as Terrain | null,
  terrainTicks: 0,
  /** 에어록·날씨부정이 필드에 있어서 날씨의 효과가 꺼져 있는지 (날씨 자체는 남아 있다) */
  weatherOff: false,
  /**
   * 아주 강한 날씨 (원시회귀의 끝의대지·시작의바다, 2026-10-28): 그 특성의 포켓몬이 필드에 있는 동안 끝나지 않고
   * 다른 날씨로 바뀌지 않으며, 쾌청이면 물 공격기·비면 불꽃 공격기가 통하지 않는다 (hit.ts)
   */
  strong: false,
};

/** 아주 강한 날씨를 부르는 특성 → 그 날씨. 델타스트림(메가레쿠쟈)의 난기류도 같은 틀이다 (2026-11-02) */
export const STRONG_WEATHER: Record<string, Weather> = { desolateland: 'sun', primordialsea: 'rain', deltastream: 'wind' };

/**
 * 난기류: 비행 타입의 약점이 없어진다. 비행에 효과가 굉장한 기술이면 비행 몫(×2)을 덜어 낸 배율을 돌려준다.
 * 프리즈드라이·겨냥표적처럼 이미 고친 배율에도 그대로 나눈다 (갸라도스에 프리즈드라이 ×4 → ×2).
 */
export function strongWindsEff(type: string, defenderTypes: readonly string[], eff: number, typeMultiplier: (type: string, types: readonly string[]) => number): number {
  if (weatherNow() !== 'wind' || eff <= 0 || !defenderTypes.includes('Flying')) return eff;
  const flying = typeMultiplier(type, ['Flying']);
  return flying > 1 ? eff / flying : eff;
}

/** 지금 아주 강한 날씨 때문에 이 타입의 공격기가 통하지 않는지 */
export function strongWeatherBlocks(type: string): boolean {
  const weather = weatherNow();
  return CLIMATE.strong && ((weather === 'sun' && type === 'Water') || (weather === 'rain' && type === 'Fire'));
}

/** 지금 효과가 있는 날씨. 날씨가 없거나 에어록으로 꺼져 있으면 null */
export function weatherNow(): Weather | null {
  return CLIMATE.weatherOff ? null : CLIMATE.weather;
}

export function terrainNow(): Terrain | null {
  return CLIMATE.terrain;
}

export function resetClimate(): void {
  CLIMATE.weather = null;
  CLIMATE.weatherTicks = 0;
  CLIMATE.terrain = null;
  CLIMATE.terrainTicks = 0;
  CLIMATE.weatherOff = false;
  CLIMATE.strong = false;
}

/** 날씨별 이름·색, 그리고 웨더볼·기분파가 바뀌는 타입 */
export const WEATHER_INFO: Record<Weather, { ko: string; color: string; type: string }> = {
  sun: { ko: '쾌청', color: '#ffc94d', type: 'Fire' },
  rain: { ko: '비', color: '#6fa8ff', type: 'Water' },
  sand: { ko: '모래바람', color: '#d9b877', type: 'Rock' },
  snow: { ko: '눈', color: '#cfeeff', type: 'Ice' },
  // 웨더볼은 난기류에서 노말 그대로다 (원작)
  wind: { ko: '난기류', color: '#9fe0c8', type: 'Normal' },
};

/** 필드별 이름·색, 그리고 대지의파동·의태가 바뀌는 타입 */
export const TERRAIN_INFO: Record<Terrain, { ko: string; color: string; type: string }> = {
  electric: { ko: '일렉트릭필드', color: '#f5d442', type: 'Electric' },
  grassy: { ko: '그래스필드', color: '#6fd66a', type: 'Grass' },
  psychic: { ko: '사이코필드', color: '#e07ad0', type: 'Psychic' },
  misty: { ko: '미스트필드', color: '#f2a8d8', type: 'Fairy' },
};

/** 모래바람에 피해를 입지 않는 타입 */
export const SAND_IMMUNE_TYPES = ['Rock', 'Ground', 'Steel'];
