// 전투 피해량 설정.
//
// 기본값은 stats.ts 의 STATS 에 있고, 개발자 모드 '지속시간' 탭의 '피해량' 묶음에서 바꾼 값은
// scripts/duration-settings.json 의 damage 에 저장된다. 개발 서버(vite.config.ts)가 게임이 읽는
// public/assets/data/durations.json 도 같이 갱신하므로, 다음에 게임을 열면 그 값이 적용된다.
//
// 지속시간(durations.ts)과 같은 방식으로 STATS 의 해당 칸만 덮어쓴다. 게임 코드는 지금까지처럼
// STATS.burnDamage 처럼 읽으면 된다.
//
// 값은 두 꼴이다.
// - fraction: 최대 HP 비율 (화상·독·맹독·씨뿌리기·울퉁불퉁멧·까칠한피부). 0.0625 = 6.25% = 1/16
// - power: 기술 위력 (혼란 자해). 타입 없는 물리 공격의 위력이다.
import { STATS } from './stats';

export type DamageKey =
  | 'burnDamage'
  | 'poisonDamage'
  | 'toxicDamage'
  | 'leechDamage'
  | 'rockyHelmetDamage'
  | 'roughSkinDamage'
  | 'confusionSelfPower';

export type DamageKind = 'fraction' | 'power';

export type DamageGroup = 'status' | 'contact' | 'confusion';

export interface DamageGroupInfo {
  id: DamageGroup;
  label: string;
  hint: string;
}

export interface DamageDef {
  key: DamageKey;
  group: DamageGroup;
  /** 개발자 모드에 보여 줄 이름 */
  label: string;
  /** 이 값이 무엇을 뜻하는지 */
  hint: string;
  kind: DamageKind;
  /** 저장 값의 하한·상한 (fraction 은 비율, power 는 위력) */
  min: number;
  max: number;
}

/** 화면에 보여 줄 묶음 (이 차례대로 그린다) */
export const DAMAGE_GROUPS: readonly DamageGroupInfo[] = [
  {
    id: 'status',
    label: '상태이상 지속 피해',
    hint: '1턴(위의 상태이상 피해 간격)마다 최대 HP 에서 빠지는 비율입니다. 맹독은 피해마다 이 비율만큼 더 아파집니다.',
  },
  {
    id: 'contact',
    label: '접촉 피해',
    hint: '접촉하는 기술에 맞았을 때 때린 쪽이 잃는 최대 HP 비율입니다.',
  },
  {
    id: 'confusion',
    label: '혼란 자해',
    hint: '혼란에 빠진 포켓몬이 자신을 공격할 때의 위력입니다 (타입 없는 물리 공격). 확률은 여기서 바꾸지 않습니다.',
  },
];

/** 비율의 하한·상한 (0.01% ~ 50%) */
const FRACTION_MIN = 0.0001;
const FRACTION_MAX = 0.5;
/** 위력의 하한·상한 */
const POWER_MIN = 1;
const POWER_MAX = 300;

export const DAMAGE_DEFS: readonly DamageDef[] = [
  {
    key: 'burnDamage',
    group: 'status',
    label: '화상',
    hint: '화상 상태에서 1턴마다 잃는 최대 HP 비율',
    kind: 'fraction',
    min: FRACTION_MIN,
    max: FRACTION_MAX,
  },
  {
    key: 'poisonDamage',
    group: 'status',
    label: '독',
    hint: '독 상태에서 1턴마다 잃는 최대 HP 비율',
    kind: 'fraction',
    min: FRACTION_MIN,
    max: FRACTION_MAX,
  },
  {
    key: 'toxicDamage',
    group: 'status',
    label: '맹독 (1회차)',
    hint: '맹독의 첫 피해 비율. 다음 피해부터 2배·3배… 로 늘어난다.',
    kind: 'fraction',
    min: FRACTION_MIN,
    max: FRACTION_MAX,
  },
  {
    key: 'leechDamage',
    group: 'status',
    label: '씨뿌리기',
    hint: '씨앗을 심긴 포켓몬이 1턴마다 잃는 최대 HP 비율 (그 절반(healScale)을 심은 쪽이 회복)',
    kind: 'fraction',
    min: FRACTION_MIN,
    max: FRACTION_MAX,
  },
  {
    key: 'rockyHelmetDamage',
    group: 'contact',
    label: '울퉁불퉁멧',
    hint: '울퉁불퉁멧을 든 포켓몬을 접촉 기술로 때린 쪽이 잃는 최대 HP 비율',
    kind: 'fraction',
    min: FRACTION_MIN,
    max: FRACTION_MAX,
  },
  {
    key: 'roughSkinDamage',
    group: 'contact',
    label: '까칠한피부',
    hint: '까칠한피부 특성을 가진 포켓몬을 접촉 기술로 때린 쪽이 잃는 최대 HP 비율',
    kind: 'fraction',
    min: FRACTION_MIN,
    max: FRACTION_MAX,
  },
  {
    key: 'confusionSelfPower',
    group: 'confusion',
    label: '혼란 자해 위력',
    hint: '혼란에 빠진 포켓몬이 자신을 공격할 때의 기술 위력 (기본 40)',
    kind: 'power',
    min: POWER_MIN,
    max: POWER_MAX,
  },
];

const DEF_BY_KEY = new Map(DAMAGE_DEFS.map((def) => [def.key, def]));

/** STATS 의 값을 읽어 기본값 스냅샷을 만든다 (applyDamage 보다 먼저 실행된다). */
function readStat(key: DamageKey): number {
  return STATS[key];
}

/** 바꾸기 전의 기본값. 개발자 모드의 '기본값' 표시와 저장할 값 판단에 쓴다. */
export const DAMAGE_DEFAULTS: Record<DamageKey, number> = Object.fromEntries(
  DAMAGE_DEFS.map((def) => [def.key, readStat(def.key)]),
) as Record<DamageKey, number>;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** 지금 적용돼 있는 값 (바뀌었으면 바뀐 값) */
export function damageValue(key: DamageKey): number {
  return readStat(key);
}

/**
 * 저장 파일·입력에서 온 값을 검사해 STATS 에 넣을 값으로 맞춘다.
 * 비율은 소수 넷째 자리(0.01%)까지, 위력은 정수로 맞춘다. 쓸 수 없는 값이면 null.
 */
export function normalizeDamage(key: DamageKey, raw: unknown): number | null {
  const def = DEF_BY_KEY.get(key);
  if (!def || typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  if (def.kind === 'power') return clamp(Math.round(raw), def.min, def.max);
  return clamp(Math.round(raw * 10000) / 10000, def.min, def.max);
}

/** 이 값이 기본값과 다른지 (반올림한 저장 값끼리 비교한다) */
export function isChangedDamage(key: DamageKey): boolean {
  const current = normalizeDamage(key, damageValue(key));
  const fallback = normalizeDamage(key, DAMAGE_DEFAULTS[key]);
  return current === null || fallback === null || current !== fallback;
}

/** 바뀐 값만 모은다 (저장 파일에는 이것만 적는다). */
export function changedDamage(): Partial<Record<DamageKey, number>> {
  const out: Partial<Record<DamageKey, number>> = {};
  for (const def of DAMAGE_DEFS) {
    if (!isChangedDamage(def.key)) continue;
    out[def.key] = normalizeDamage(def.key, damageValue(def.key)) ?? DAMAGE_DEFAULTS[def.key];
  }
  return out;
}

/** STATS 의 한 칸을 바꾼다. */
export function setDamage(key: DamageKey, value: number): void {
  const normalized = normalizeDamage(key, value);
  if (normalized === null) return;
  (STATS as unknown as Record<DamageKey, number>)[key] = normalized;
}

/**
 * 저장 파일(public/assets/data/durations.json 의 damage)을 STATS 에 적용한다.
 * 모르는 키·잘못된 값은 건너뛴다.
 */
export function applyDamage(raw: unknown): void {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return;
  for (const [key, value] of Object.entries(raw)) {
    if (!DEF_BY_KEY.has(key as DamageKey)) continue;
    setDamage(key as DamageKey, value as number);
  }
}

/** 전부 기본값으로 되돌린다 (개발자 모드의 '전부 기본값' 버튼). */
export function resetDamage(): void {
  const stats = STATS as unknown as Record<DamageKey, number>;
  for (const def of DAMAGE_DEFS) stats[def.key] = DAMAGE_DEFAULTS[def.key];
}
