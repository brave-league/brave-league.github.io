// 주간 날씨 (2026-10-22, 자료/계획/뉴스변동사항 계획.txt).
// - 매주 월요일(계절 1·8일)에 날씨가 바뀌고 주간 뉴스로 알린다.
// - 훈련 중인 포켓몬의 타입이 상승 타입이면 노력치 2배, 하락 타입이면 성공률 15%p 감소.
// - 그림은 사용자가 public/assets/ui/news/weather/<id>.png 로 넣기 전까지 null(빈 칸).
import type { CareerSaveV1, WeatherState } from '../shared/types';
import { weekOf } from './gameTime';
import { withUpdatedAt } from './career';

export interface WeatherTemplate {
  id: string;
  name: string;
  /** 훈련 노력치 2배 */
  typesUp: string[];
  /** 훈련 성공률 15%p 감소 */
  typesDown: string[];
}

export const WEATHERS: WeatherTemplate[] = [
  { id: 'heatwave', name: '폭염', typesUp: ['Fire', 'Dragon'], typesDown: ['Grass', 'Ice'] },
  { id: 'storm', name: '폭풍', typesUp: ['Water', 'Flying'], typesDown: ['Fire', 'Rock'] },
  { id: 'thunderstorm', name: '뇌우', typesUp: ['Electric', 'Steel'], typesDown: ['Water', 'Flying'] },
  { id: 'coldwave', name: '한파', typesUp: ['Ice', 'Fighting'], typesDown: ['Dragon', 'Ground'] },
  { id: 'yellowdust', name: '황사', typesUp: ['Rock', 'Ground'], typesDown: ['Electric', 'Steel'] },
  { id: 'fog', name: '안개', typesUp: ['Ghost', 'Dark'], typesDown: ['Fighting', 'Normal'] },
  { id: 'smog', name: '스모그', typesUp: ['Poison', 'Bug'], typesDown: ['Fairy', 'Grass'] },
  { id: 'clear', name: '맑음', typesUp: ['Normal', 'Grass'], typesDown: ['Ghost', 'Dark'] },
  { id: 'aurora', name: '오로라', typesUp: ['Psychic', 'Fairy'], typesDown: ['Poison', 'Bug'] },
];

/** 검증기록/probe 가 경계를 확인할 수 있게 rng 를 받는다. */
export function weatherById(id: string): WeatherTemplate | undefined {
  return WEATHERS.find((weather) => weather.id === id);
}

/** assets 기준 그림 경로 (사용자가 넣기 전에는 파일이 없어도 된다) */
export function weatherImagePath(id: string): string {
  return `ui/news/weather/${id}.png`;
}

export function weekKeyOf(career: CareerSaveV1): string {
  return `${career.player.season}:${weekOf(career.player.day)}`;
}

/** 이번 주 날씨. 없거나 지난 주 것이면 새로 뽑는다. 같은 날씨가 연달아 오지 않게 한 번만 다시 뽑는다. */
export function ensureWeeklyWeather(career: CareerSaveV1, rng: () => number = Math.random): CareerSaveV1 {
  const season = Math.max(1, Math.floor(career.player.season) || 1);
  const week = weekOf(career.player.day);
  if (career.weather?.season === season && career.weather.week === week) return career;
  let template = WEATHERS[Math.min(WEATHERS.length - 1, Math.floor(rng() * WEATHERS.length))];
  if (career.weather && career.weather.id === template.id) {
    const index = (WEATHERS.indexOf(template) + 1 + Math.floor(rng() * (WEATHERS.length - 1))) % WEATHERS.length;
    template = WEATHERS[index];
  }
  const weather: WeatherState = {
    season,
    week,
    id: template.id,
    name: template.name,
    typesUp: [...template.typesUp],
    typesDown: [...template.typesDown],
    image: weatherImagePath(template.id),
  };
  return withUpdatedAt({ ...career, weather });
}

export interface TrainingWeather {
  weather: WeatherState;
  /** 훈련 노력치 2배 */
  bonus: boolean;
  /** 훈련 성공률 15%p 감소 */
  penalty: boolean;
}

/** 지금 주 날씨가 훈련 중인 포켓몬 타입에 어떻게 걸리는지. 이번 주 날씨가 아니면 null. */
export function trainingWeatherFor(
  career: CareerSaveV1,
  types: readonly string[],
): TrainingWeather | null {
  const weather = career.weather;
  if (!weather) return null;
  if (weather.season !== career.player.season || weather.week !== weekOf(career.player.day)) return null;
  const has = (list: string[]): boolean => list.some((type) => types.includes(type));
  return {
    weather,
    bonus: has(weather.typesUp),
    penalty: has(weather.typesDown),
  };
}
