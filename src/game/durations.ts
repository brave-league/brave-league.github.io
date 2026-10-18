// 배틀이 끝날 때까지 유지되는 효과(날씨·필드·설치기·장막·상태이상 등)의 지속시간.
//
// 기본값은 stats.ts 의 STATS 에 있고, 개발자 모드의 '지속시간' 탭에서 바꾼 값은
// scripts/duration-settings.json 에 저장된다. 개발 서버(vite.config.ts 의 /__dev/duration-settings)가
// 게임이 읽는 public/assets/data/durations.json 도 같이 갱신하므로, 다음에 게임을 열면 그 값이 적용된다.
//
// 게임 코드는 지금까지처럼 STATS.weatherTicks 처럼 읽으면 된다. applyDurations() 가 STATS 의 해당 칸만
// 덮어쓰기 때문이다 (기본값은 DURATION_DEFAULTS 에 따로 남겨 둔다).
//
// '영구'는 저장 파일에 -1 로 적고, 게임 안에서는 PERMANENT_TICKS 라는 아주 긴 틱 값으로 바꿔 쓴다.
// 이렇게 하면 타이머가 0 보다 큰지 보는 기존 판정과 1틱씩 줄이는 코드를 그대로 쓸 수 있다.
// 다만 교체하면 풀리는 효과(랭크 변화·도발·앙코르·록온·하품·멸망의노래 등)는 영구로 두어도
// 교체하는 순간 leaveField 가 지운다 — '영구'는 시간이 다 되지 않는다는 뜻이지, 교체를 막는 뜻이 아니다.
import { STATS } from './stats';

/** 한 값(숫자) 또는 무작위 범위 [최소, 최대]. 단위는 틱이다. */
export type DurationValue = number | [number, number];

export type DurationKey =
  | 'weatherTicks'
  | 'terrainTicks'
  | 'hazardTicks'
  | 'screenTicks'
  | 'tailwindTicks'
  | 'trickRoomTicks'
  | 'tauntTicks'
  | 'encoreTicks'
  | 'magicRoomTicks'
  | 'yawnTicks'
  | 'perishTicks'
  | 'fairyLockTicks'
  | 'trapTicks'
  | 'bindTicks'
  | 'stageTicks'
  | 'sureCritTicks'
  | 'lockOnTicks'
  | 'restTicks'
  | 'sleepTicks'
  | 'freezeTicks'
  | 'confusionTicks'
  | 'turnTicks';

export type DurationGroup = 'climate' | 'field' | 'status' | 'other';

export interface DurationGroupInfo {
  id: DurationGroup;
  label: string;
  hint: string;
}

export interface DurationDef {
  key: DurationKey;
  group: DurationGroup;
  /** 개발자 모드에 보여 줄 이름 */
  label: string;
  /** 이 값이 무엇을 뜻하는지 */
  hint: string;
  /** true 면 [최소, 최대] 두 값 (무작위 지속시간) */
  range: boolean;
  /** 저장 단위(틱)의 하한·상한 */
  min: number;
  max: number;
}

/** 화면에 보여 줄 묶음 (이 차례대로 그린다) */
export const DURATION_GROUPS: readonly DurationGroupInfo[] = [
  {
    id: 'climate',
    label: '날씨 · 필드',
    hint: '한 판에 하나뿐인 배틀장 전체 효과입니다. 바위·그라운드코트 같은 도구로 늘어난 시간에는 climateExtend 배율이 곱해집니다.',
  },
  {
    id: 'field',
    label: '설치기 · 진영 효과',
    hint: '한쪽 진영에 걸리는 효과입니다. 이미 걸려 있을 때 다시 쓰면 이 시간으로 새로 채워집니다.',
  },
  {
    id: 'status',
    label: '상태이상 · 잠자기',
    hint: '상태이상이 풀리기까지의 시간입니다. 수면·얼음·혼란은 매번 이 범위 안에서 무작위로 정해집니다.',
  },
  {
    id: 'other',
    label: '그 밖의 지속 효과',
    hint: '구속·랭크 변화·하품·멸망의노래처럼 포켓몬이나 필드에 남는 효과입니다.',
  },
];

const MIN_TICKS = 1;
/** 10분. 이보다 긴 값은 한 판에서 의미가 없어 상한으로 둔다. */
const MAX_TICKS = 600 * 60;

/**
 * '영구'를 뜻하는 게임 안의 틱 값 (1년). 표준 배틀 제한(6마리 × 100초 = 10분)보다 훨씬 길어
 * 사실상 끝나지 않는다. 저장 파일에는 이 값을 그대로 쓰지 않고 -1 로 적는다.
 */
export const PERMANENT_TICKS = 60 * 60 * 60 * 24 * 365;
/** 저장 파일·개발자 모드 요청에서 '영구'를 뜻하는 표식 */
export const PERMANENT_SAVED = -1;

/** 이 틱 값이 '영구'인지 */
export function isPermanentTicks(ticks: number): boolean {
  return ticks >= PERMANENT_TICKS;
}

/** 이 설정 값이 '영구'인지 (범위형은 두 값이 모두 영구일 때) */
export function isPermanentDuration(value: DurationValue): boolean {
  return Array.isArray(value) ? isPermanentTicks(value[0]) && isPermanentTicks(value[1]) : isPermanentTicks(value);
}

/**
 * 메모리 안의 값을 저장 파일에 적을 값으로 바꾼다. 영구는 -1 하나로 적어 파일이 길어지지 않게 한다.
 * (범위형도 영구면 -1 하나로 충분하다 — 읽을 때 양 끝을 모두 영구로 편다.)
 */
export function serializeDuration(value: DurationValue): DurationValue {
  if (isPermanentDuration(value)) return PERMANENT_SAVED;
  return Array.isArray(value) ? [value[0], value[1]] : value;
}

/**
 * 지속시간 목록. key 는 STATS 의 칸 이름과 같다.
 */
export const DURATION_DEFS: readonly DurationDef[] = [
  {
    key: 'weatherTicks',
    group: 'climate',
    label: '날씨',
    hint: '쾌청·비·모래바람·눈이 이어지는 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'terrainTicks',
    group: 'climate',
    label: '필드',
    hint: '일렉트릭·그래스·사이코·미스트필드가 이어지는 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'hazardTicks',
    group: 'field',
    label: '설치기',
    hint: '압정·독압정·스텔스록·끈적끈적네트가 깔려 있는 시간 (겹쳐 깔면 다시 채워진다)',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'screenTicks',
    group: 'field',
    label: '리플렉터 · 빛의장막 · 신비의부적',
    hint: '이 쪽이 받는 피해를 줄이거나 상태이상을 막는 장막의 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'tailwindTicks',
    group: 'field',
    label: '순풍',
    hint: '이 쪽 스피드가 2배가 되는 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'trickRoomTicks',
    group: 'field',
    label: '트릭룸',
    hint: '느린 쪽이 먼저 움직이는 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'sleepTicks',
    group: 'status',
    label: '잠듦',
    hint: '기술·특성으로 잠들었을 때 (공격을 맞으면 바로 깬다)',
    range: true,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'freezeTicks',
    group: 'status',
    label: '얼음',
    hint: '얼어 있을 때 (맞아도 풀리지 않는다)',
    range: true,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'confusionTicks',
    group: 'status',
    label: '혼란',
    hint: '혼란에 빠져 있을 때',
    range: true,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'restTicks',
    group: 'status',
    label: '잠자기',
    hint: '잠자기 기술로 잠드는 시간 (HP 를 가득 채운다)',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'turnTicks',
    group: 'status',
    label: '1턴 (상태이상 피해 간격)',
    hint: '독·화상 피해, 씨뿌리기, 먹다남은음식 같은 "매 턴" 효과의 간격',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'stageTicks',
    group: 'other',
    label: '랭크 변화',
    hint: '공격·방어 등의 랭크 변화와 급소율 변화가 풀리기까지',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'sureCritTicks',
    group: 'other',
    label: '급소 확정',
    hint: '자신의 기술이 반드시 급소에 맞는 상태가 이어지는 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'lockOnTicks',
    group: 'other',
    label: '록온 · 마음의눈',
    hint: '조준이 유지되어 다음 기술이 반드시 맞는 시간 (그 전에 기술을 쓰면 바로 소모된다)',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'tauntTicks',
    group: 'other',
    label: '도발',
    hint: '상대가 변화기를 쓰지 못하는 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'encoreTicks',
    group: 'other',
    label: '앙코르',
    hint: '상대가 마지막 기술만 되풀이하는 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'magicRoomTicks',
    group: 'other',
    label: '매직룸 · 금제',
    hint: '도구의 효과가 사라지는 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'yawnTicks',
    group: 'other',
    label: '하품',
    hint: '하품을 건 뒤 잠들기까지의 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'perishTicks',
    group: 'other',
    label: '멸망의노래',
    hint: '노래를 들은 포켓몬이 쓰러지기까지의 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'fairyLockTicks',
    group: 'other',
    label: '페어리록',
    hint: '아무도 교체하지 못하는 시간',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'trapTicks',
    group: 'other',
    label: '구속기',
    hint: '조이기·회오리불꽃 등에 묶여 이동하지 못하는 시간 (기술별 설정이 없을 때의 기본값)',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
  {
    key: 'bindTicks',
    group: 'other',
    label: '속박형 기술',
    hint: '속박형 공격기에 맞은 상대가 이동하지 못하는 시간 (기술별 설정이 없을 때의 기본값)',
    range: false,
    min: MIN_TICKS,
    max: MAX_TICKS,
  },
];

const DEF_BY_KEY = new Map(DURATION_DEFS.map((def) => [def.key, def]));

/** STATS 의 값을 읽어 기본값 스냅샷을 만든다 (applyDurations 보다 먼저 실행된다). */
function readStat(key: DurationKey): DurationValue {
  const value = (STATS as unknown as Record<DurationKey, DurationValue>)[key];
  return typeof value === 'number' ? value : [value[0], value[1]];
}

/** 바꾸기 전의 기본값. 개발자 모드의 '기본값' 표시와 저장할 값 판단에 쓴다. */
export const DURATION_DEFAULTS: Record<DurationKey, DurationValue> = Object.fromEntries(
  DURATION_DEFS.map((def) => [def.key, readStat(def.key)]),
) as Record<DurationKey, DurationValue>;

/** 지금 적용돼 있는 값 (바뀌었으면 바뀐 값) */
export function durationValue(key: DurationKey): DurationValue {
  return readStat(key);
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * 저장 파일·입력에서 온 값을 검사해 틱 단위로 맞춘다.
 * 범위형은 두 값을 작은 것부터 정렬한다. 쓸 수 없는 값이면 null.
 */
export function normalizeDuration(key: DurationKey, raw: unknown): DurationValue | null {
  const def = DEF_BY_KEY.get(key);
  if (!def) return null;
  // '영구' 표식(-1)과 문자열 표기도 받는다. 범위형은 양 끝을 모두 영구로 편다.
  if (raw === PERMANENT_SAVED || raw === 'permanent') {
    return def.range ? [PERMANENT_TICKS, PERMANENT_TICKS] : PERMANENT_TICKS;
  }
  if (def.range) {
    if (!Array.isArray(raw) || raw.length !== 2) return null;
    const [a, b] = raw;
    if (typeof a !== 'number' || typeof b !== 'number') return null;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    // 손으로 고친 파일이 [영구, 영구] 처럼 적혀 있어도 받아 준다.
    if (isPermanentTicks(a) || isPermanentTicks(b) || a === PERMANENT_SAVED || b === PERMANENT_SAVED) {
      return [PERMANENT_TICKS, PERMANENT_TICKS];
    }
    const low = clamp(Math.round(Math.min(a, b)), def.min, def.max);
    const high = clamp(Math.round(Math.max(a, b)), def.min, def.max);
    return [low, high];
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  if (isPermanentTicks(raw) || raw === PERMANENT_SAVED) return PERMANENT_TICKS;
  return clamp(Math.round(raw), def.min, def.max);
}

/** 이 값이 기본값과 다른지 */
export function isChangedDuration(key: DurationKey): boolean {
  const current = durationValue(key);
  const fallback = DURATION_DEFAULTS[key];
  if (Array.isArray(current) || Array.isArray(fallback)) {
    if (!Array.isArray(current) || !Array.isArray(fallback)) return true;
    return current[0] !== fallback[0] || current[1] !== fallback[1];
  }
  return current !== fallback;
}

/** 바뀐 값만 모은다 (저장 파일에는 이것만 적는다). */
export function changedDurations(): Partial<Record<DurationKey, DurationValue>> {
  const out: Partial<Record<DurationKey, DurationValue>> = {};
  for (const def of DURATION_DEFS) {
    if (isChangedDuration(def.key)) out[def.key] = serializeDuration(durationValue(def.key));
  }
  return out;
}

/** STATS 의 한 칸을 바꾼다. 범위형은 새 배열을 넣어 다른 곳이 들고 있는 값과 섞이지 않게 한다. */
export function setDuration(key: DurationKey, value: DurationValue): void {
  const normalized = normalizeDuration(key, value);
  if (normalized === null) return;
  (STATS as unknown as Record<DurationKey, DurationValue>)[key] = Array.isArray(normalized)
    ? [normalized[0], normalized[1]]
    : normalized;
}

/**
 * 저장 파일(public/assets/data/durations.json 의 durations)을 STATS 에 적용한다.
 * 모르는 키·잘못된 값은 건너뛴다. 저장 파일이 없으면 아무 일도 하지 않는다.
 */
export function applyDurations(raw: unknown): void {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return;
  for (const [key, value] of Object.entries(raw)) {
    if (!DEF_BY_KEY.has(key as DurationKey)) continue;
    setDuration(key as DurationKey, value as DurationValue);
  }
}

/** 전부 기본값으로 되돌린다 (개발자 모드의 '전부 기본값' 버튼). */
export function resetDurations(): void {
  for (const def of DURATION_DEFS) {
    const fallback = DURATION_DEFAULTS[def.key];
    (STATS as unknown as Record<DurationKey, DurationValue>)[def.key] = Array.isArray(fallback)
      ? [fallback[0], fallback[1]]
      : fallback;
  }
}

