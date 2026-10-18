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
};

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
}

/** 날씨별 이름·색, 그리고 웨더볼·기분파가 바뀌는 타입 */
export const WEATHER_INFO: Record<Weather, { ko: string; color: string; type: string }> = {
  sun: { ko: '쾌청', color: '#ffc94d', type: 'Fire' },
  rain: { ko: '비', color: '#6fa8ff', type: 'Water' },
  sand: { ko: '모래바람', color: '#d9b877', type: 'Rock' },
  snow: { ko: '눈', color: '#cfeeff', type: 'Ice' },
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
