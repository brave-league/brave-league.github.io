// 배틀장의 양쪽에 걸리는 효과(리플렉터·빛의장막·신비의부적·순풍)와 트릭룸.
// 피해 계산(hit.ts)·상태이상 판정(pokemon.ts)·AI 가 모두 봐야 해서, 날씨·필드(climate.ts)처럼
// 한 판에 하나뿐인 상태를 여기에 따로 둔다. 바꾸는 것은 Game 이 한다.

/** 0 = 왼쪽, 1 = 오른쪽 (pokemon.ts 의 Side 와 같은 값) */
export type Side = 0 | 1;

/** 한 쪽에 걸리는 효과. 0 이면 꺼져 있고, 값은 남은 틱이다. */
export interface SideField {
  /** 리플렉터: 이 쪽이 받는 물리 기술의 피해가 절반 */
  reflect: number;
  /** 빛의장막: 이 쪽이 받는 특수 기술의 피해가 절반 */
  lightscreen: number;
  /** 신비의부적: 상대가 거는 상태이상을 막는다 */
  safeguard: number;
  /** 순풍: 이 쪽 포켓몬의 스피드가 2배 */
  tailwind: number;
  /** 흰안개: 이 쪽은 상대가 랭크를 내리지 못한다 */
  mist: number;
}

export const noSideField = (): SideField => ({ reflect: 0, lightscreen: 0, safeguard: 0, tailwind: 0, mist: 0 });

export const FIELD = {
  sides: [noSideField(), noSideField()] as [SideField, SideField],
  /** 트릭룸: 남은 틱. 0 이면 꺼져 있다 */
  trickRoom: 0,
  /** 중력: 땅 타입 면역을 무시하고 명중률이 오른다 */
  gravity: 0,
  /** 원더룸: 방어와 특수방어가 뒤바뀐다 */
  wonderRoom: 0,
  /** 물놀이: 불꽃 기술 위력이 1/3 */
  watersport: 0,
  /** 흙놀이: 전기 기술 위력이 1/3 */
  mudsport: 0,
  /** 이온샤워(플라스마피스트): 노말 기술이 전기 타입이 된다 */
  ionDeluge: 0,
  /** 마지막에 나온 퓨전플레어·퓨전볼트와 남은 틱 (짝 기술이 1턴 안에 나오면 위력 2배) */
  fusion: null as { id: string; ticks: number } | null,
};

/** 화면에 보여 줄 이름 */
export const SIDE_FIELD_KO: Record<keyof SideField, string> = {
  reflect: '리플렉터',
  lightscreen: '빛의장막',
  safeguard: '신비의부적',
  tailwind: '순풍',
  mist: '흰안개',
};

export function resetField(): void {
  FIELD.sides = [noSideField(), noSideField()];
  FIELD.trickRoom = 0;
  FIELD.gravity = 0;
  FIELD.wonderRoom = 0;
  FIELD.watersport = 0;
  FIELD.mudsport = 0;
  FIELD.ionDeluge = 0;
  FIELD.fusion = null;
}

/** 이 쪽이 지금 받는 피해를 절반으로 줄이는 장막이 있는지 (physical = 물리 기술) */
export function screenReduction(side: Side, physical: boolean): number {
  const field = FIELD.sides[side];
  return (physical ? field.reflect : field.lightscreen) > 0 ? 0.5 : 1;
}

export function tailwindNow(side: Side): boolean {
  return FIELD.sides[side].tailwind > 0;
}

/** 이 쪽이 신비의부적에 싸여 있는지 */
export function safeguardNow(side: Side): boolean {
  return FIELD.sides[side].safeguard > 0;
}

/** 트릭룸이 켜져 있는지 (느린 쪽이 기술을 먼저 낸다) */
export function trickRoomNow(): boolean {
  return FIELD.trickRoom > 0;
}
