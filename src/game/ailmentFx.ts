// 상태이상 연출 설정.
//
// 지금까지는 상태이상에 걸릴 때 한 번 재생되는 이펙트(vfx.json 의 brn·psn·tox·par·slp·frz·confusion)만 있었다.
// 여기서는 그 위에 **걸려 있는 동안 계속 도는 연출**을 상태이상마다 켜고 끈다.
// - timed: 걸린 뒤 정해진 시간(초) 동안만 돈다. (예: 불꽃이 2초 동안 타오른다)
// - permanent: 풀릴 때까지 계속 돈다. (예: 잠든 동안 Z 가 계속 떠 있다)
//
// 값은 scripts/duration-settings.json 의 ailmentFx 에 저장되고, 게임은
// public/assets/data/durations.json 을 통해 읽는다 (지속시간·피해량과 같은 길).
// 그리는 쪽은 renderer.ts 의 drawAilmentFx() 다.
export type AilmentFxKey = 'brn' | 'psn' | 'tox' | 'par' | 'slp' | 'frz' | 'confusion';

export type AilmentFxMode = 'timed' | 'permanent';

export interface AilmentFxSetting {
  /** false 면 걸려 있는 동안의 연출을 그리지 않는다 (걸릴 때 한 번 나오는 이펙트는 그대로) */
  enabled: boolean;
  mode: AilmentFxMode;
  /** timed 일 때 도는 시간 (틱, 60틱 = 1초) */
  ticks: number;
}

export interface AilmentFxDef {
  key: AilmentFxKey;
  /** 개발자 모드에 보여 줄 이름 */
  label: string;
  hint: string;
  /** 기본값 (처음에는 전부 꺼 둔다 — 지금까지의 화면을 바꾸지 않는다) */
  fallback: AilmentFxSetting;
}

/** timed 모드의 하한·상한 (0.05초 ~ 30초) */
const MIN_TICKS = 3;
const MAX_TICKS = 1800;

export const AILMENT_FX_DEFS: readonly AilmentFxDef[] = [
  {
    key: 'brn',
    label: '화상',
    hint: '불꽃이 타오르는 연출. "N초 동안"이면 그 시간만, "영구 반복"이면 풀릴 때까지',
    fallback: { enabled: false, mode: 'permanent', ticks: 120 },
  },
  {
    key: 'psn',
    label: '독',
    hint: '보라색 독이 피어오르는 연출',
    fallback: { enabled: false, mode: 'permanent', ticks: 120 },
  },
  {
    key: 'tox',
    label: '맹독',
    hint: '맹독(진한 보라) 연출. psn 과 따로 켤 수 있다',
    fallback: { enabled: false, mode: 'permanent', ticks: 120 },
  },
  {
    key: 'par',
    label: '마비',
    hint: '전기가 튀는 연출',
    fallback: { enabled: false, mode: 'permanent', ticks: 120 },
  },
  {
    key: 'slp',
    label: '잠듦',
    hint: 'Z 가 떠다니는 연출. 잠에서 깨면 사라진다',
    fallback: { enabled: false, mode: 'permanent', ticks: 120 },
  },
  {
    key: 'frz',
    label: '얼음',
    hint: '얼음 결정이 반짝이는 연출',
    fallback: { enabled: false, mode: 'permanent', ticks: 120 },
  },
  {
    key: 'confusion',
    label: '혼란',
    hint: '머리 위에서 도는 연출. 혼란은 5~10초만 유지되므로 "N초 동안"을 길게 잡아도 그보다 짧게 보인다',
    fallback: { enabled: false, mode: 'permanent', ticks: 120 },
  },
];

const DEF_BY_KEY = new Map(AILMENT_FX_DEFS.map((def) => [def.key, def]));

const clampTicks = (ticks: number): number =>
  Math.min(MAX_TICKS, Math.max(MIN_TICKS, Math.round(ticks)));

const copy = (setting: AilmentFxSetting): AilmentFxSetting => ({ ...setting });

/** 적용 중인 설정 (기본값에서 시작한다) */
const current = new Map<AilmentFxKey, AilmentFxSetting>(
  AILMENT_FX_DEFS.map((def) => [def.key, copy(def.fallback)]),
);

export function ailmentFxDef(key: AilmentFxKey): AilmentFxDef {
  return DEF_BY_KEY.get(key) as AilmentFxDef;
}

export function ailmentFxSetting(key: AilmentFxKey): AilmentFxSetting {
  return copy(current.get(key) ?? ailmentFxDef(key).fallback);
}

/** 복사본 (바깥에서 고쳐도 적용 값이 바뀌지 않는다) */
export function ailmentFxSettings(): Record<AilmentFxKey, AilmentFxSetting> {
  return Object.fromEntries(
    AILMENT_FX_DEFS.map((def) => [def.key, ailmentFxSetting(def.key)]),
  ) as Record<AilmentFxKey, AilmentFxSetting>;
}

/** 걸려 있는 동안 이 연출을 그릴지 (elapsedTicks = 상태이상에 걸린 뒤 지난 틱) */
export function ailmentFxActive(setting: AilmentFxSetting, elapsedTicks: number): boolean {
  if (!setting.enabled) return false;
  return setting.mode === 'permanent' || elapsedTicks < setting.ticks;
}

/** 저장 값·입력 검사. 쓸 수 없는 값이면 null. */
export function normalizeAilmentFx(key: AilmentFxKey, raw: unknown): AilmentFxSetting | null {
  if (!DEF_BY_KEY.has(key)) return null;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const enabled = typeof value.enabled === 'boolean' ? value.enabled : null;
  const mode = value.mode === 'timed' || value.mode === 'permanent' ? value.mode : null;
  const ticks =
    typeof value.ticks === 'number' && Number.isFinite(value.ticks) ? clampTicks(value.ticks) : null;
  if (enabled === null || mode === null || ticks === null) return null;
  return { enabled, mode, ticks };
}

export function setAilmentFx(key: AilmentFxKey, setting: AilmentFxSetting): void {
  const normalized = normalizeAilmentFx(key, setting);
  if (normalized) current.set(key, normalized);
}

/** 기본값과 다른지 (켜짐·표시 방식·시간 셋 다) */
export function isChangedAilmentFx(key: AilmentFxKey): boolean {
  const def = ailmentFxDef(key);
  const now = ailmentFxSetting(key);
  return (
    now.enabled !== def.fallback.enabled ||
    now.mode !== def.fallback.mode ||
    now.ticks !== def.fallback.ticks
  );
}

/** 바뀐 것만 모은다 (저장 파일에는 이것만 적는다). */
export function changedAilmentFx(): Partial<Record<AilmentFxKey, AilmentFxSetting>> {
  const out: Partial<Record<AilmentFxKey, AilmentFxSetting>> = {};
  for (const def of AILMENT_FX_DEFS) {
    if (isChangedAilmentFx(def.key)) out[def.key] = ailmentFxSetting(def.key);
  }
  return out;
}

/**
 * 저장 파일(public/assets/data/durations.json 의 ailmentFx)을 적용한다.
 * 일부 칸이 빠진 개체는 기본값으로 채운다. 잘못된 항목은 건너뛴다.
 */
export function applyAilmentFx(raw: unknown): void {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return;
  const entries = raw as Record<string, unknown>;
  for (const def of AILMENT_FX_DEFS) {
    const value = entries[def.key];
    if (value === undefined) continue;
    const merged =
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? { ...def.fallback, ...(value as Record<string, unknown>) }
        : value;
    const normalized = normalizeAilmentFx(def.key, merged);
    if (normalized) current.set(def.key, normalized);
  }
}

/** 전부 기본값(꺼짐)으로 되돌린다. */
export function resetAilmentFx(): void {
  for (const def of AILMENT_FX_DEFS) current.set(def.key, copy(def.fallback));
}
