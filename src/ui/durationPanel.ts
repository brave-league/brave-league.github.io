// 개발자 모드 '지속시간' 탭: 날씨·필드·설치기·장막·상태이상 등이 유지되는 시간을 정한다.
//
// 값은 화면에서 초로 보여 주고, 저장은 틱(1/60초)으로 한다. 바꾼 값은 바로 STATS 에 적용되므로
// (다음에 걸리는 효과부터) 개발자 모드를 닫고 배틀을 시작하면 그대로 쓴다.
// 저장은 scripts/duration-settings.json 과 게임이 읽는 public/assets/data/durations.json 에 함께 된다
// (vite.config.ts 의 /__dev/duration-settings).
import {
  changedDurations,
  DURATION_DEFAULTS,
  DURATION_DEFS,
  DURATION_GROUPS,
  durationValue,
  isChangedDuration,
  isPermanentDuration,
  PERMANENT_TICKS,
  resetDurations,
  setDuration,
  type DurationDef,
  type DurationKey,
  type DurationValue,
} from '../game/durations';
import {
  changedDamage,
  DAMAGE_DEFAULTS,
  DAMAGE_DEFS,
  DAMAGE_GROUPS,
  damageValue,
  isChangedDamage,
  resetDamage,
  setDamage,
  type DamageDef,
  type DamageKey,
} from '../game/damage';
import { el } from './dom';

const SAVE_URL = '/__dev/duration-settings';
const SAVE_DELAY_MS = 400;
const TICKS_PER_SECOND = 60;

/** 틱을 화면에 적는 초로 바꾼다 (소수 둘째 자리까지) */
function toSeconds(ticks: number): number {
  return Math.round((ticks / TICKS_PER_SECOND) * 100) / 100;
}

/**
 * 입력한 초를 틱으로 바꾼다. 화살표로 0.01초만 움직여 같은 틱이 나오면 그 방향으로 한 틱 옮긴다.
 */
function toTicks(seconds: number, shownTicks: number, min: number, max: number): number {
  let ticks = Math.round(seconds * TICKS_PER_SECOND);
  const shown = toSeconds(shownTicks);
  if (ticks === Math.round(shownTicks) && seconds !== shown) ticks += seconds > shown ? 1 : -1;
  return Math.min(max, Math.max(min, ticks));
}

/** 값 하나를 "15초", "2초~4.33초", "영구" 로 적는다 */
function formatValue(value: DurationValue): string {
  if (isPermanentDuration(value)) return '영구';
  return Array.isArray(value)
    ? `${toSeconds(value[0])}초~${toSeconds(value[1])}초`
    : `${toSeconds(value)}초`;
}

/** 최대 HP 비율(0.0625)을 화면에 적는 %(6.25)로 바꾼다 (소수 둘째 자리까지) */
function toPercent(fraction: number): number {
  return Math.round(fraction * 10000) / 100;
}

/** 화면에 적은 %(6.25)를 비율(0.0625)로 바꾼다 */
function toFraction(percent: number): number {
  return percent / 100;
}

/** 피해량 한 줄의 입력 칸과 표시 */
interface DamageRow {
  def: DamageDef;
  input: HTMLInputElement;
  note: HTMLSpanElement;
  reset: HTMLButtonElement;
  root: HTMLElement;
}

/** 한 줄의 입력 칸과 표시 */
interface Row {
  def: DurationDef;
  /** 범위형이면 low~high, 아니면 low 하나만 쓴다 */
  low: HTMLInputElement;
  high: HTMLInputElement | null;
  note: HTMLSpanElement;
  reset: HTMLButtonElement;
  /** '영구' 체크 상자 */
  permanent: HTMLInputElement;
  /** 영구를 풀었을 때 돌아갈 마지막 초 값 (영구 상태에서는 갱신하지 않는다) */
  lastFinite: DurationValue;
  root: HTMLElement;
}

export class DurationPanel {
  readonly root = el('section', 'dev-durations');
  private readonly grid = el('div', 'dev-duration-grid');
  private readonly status = el('p', 'dev-duration-status');
  private readonly summary = el('span', 'dev-duration-summary');
  private readonly rows = new Map<DurationKey, Row>();
  private readonly damageRows = new Map<DamageKey, DamageRow>();
  private saveTimer = 0;

  constructor() {
    // 저장 상태는 목록 위에 둔다. 항목이 많아 아래까지 스크롤하지 않아도 보이도록.
    this.root.append(this.buildHeader(), this.status, this.grid);
    this.buildRows();
    this.refresh();
  }

  private buildHeader(): HTMLElement {
    const bar = el('div', 'dev-duration-bar');
    const text = el('div', 'dev-duration-lead');
    text.append(
      el(
        'p',
        'dev-hint',
        '값을 바꾸면 바로 적용되고 자동으로 저장됩니다. 배틀 중에 이미 걸린 효과의 남은 시간은 바뀌지 않고, ' +
          '다음에 그 효과를 걸 때부터 새 값이 쓰입니다.',
      ),
      el(
        'p',
        'dev-hint',
        '수면·얼음·혼란은 "최소~최대" 범위이고, 걸릴 때마다 그 안에서 무작위로 정해집니다. ' +
          '초는 소수 둘째 자리까지 적을 수 있습니다 (0.02초 = 1틱).',
      ),
      el(
        'p',
        'dev-hint',
        '각 줄의 "영구"를 켜면 그 효과의 시간이 다 되지 않습니다. 다만 교체하면 사라지는 효과' +
          '(랭크 변화·도발·앙코르·록온·하품·멸망의노래 등)는 영구여도 교체하는 순간 풀립니다.',
      ),
      el(
        'p',
        'dev-hint',
        '아래 "피해량"은 최대 HP 비율을 %로, 혼란 자해는 기술 위력으로 적습니다 (1/16 = 6.25%). ' +
          '바꾼 값은 다음 피해부터 쓰이고, 기술·특성·도구 설명의 수치도 같이 바뀝니다.',
      ),
    );
    const actions = el('div', 'dev-duration-actions');
    const resetAll = el('button', 'btn-small', '전부 기본값으로');
    resetAll.type = 'button';
    resetAll.title = '모든 지속시간과 피해량을 기본값(src/game/stats.ts)으로 되돌리고 저장합니다';
    resetAll.addEventListener('click', () => {
      resetDurations();
      resetDamage();
      this.refresh();
      this.scheduleSave();
    });
    actions.append(this.summary, resetAll);
    bar.append(text, actions);
    return bar;
  }

  /** 묶음마다 제목과 줄을 만든다. 입력은 change(포커스를 잃거나 Enter) 때 적용한다. */
  private buildRows(): void {
    for (const group of DURATION_GROUPS) {
      const defs = DURATION_DEFS.filter((def) => def.group === group.id);
      if (defs.length === 0) continue;
      const section = el('section', 'dev-duration-group');
      section.append(el('h3', 'dev-duration-title', group.label), el('p', 'dev-note', group.hint));
      for (const def of defs) section.append(this.buildRow(def));
      this.grid.append(section);
    }
    this.buildDamageGroups();
  }

  private buildRow(def: DurationDef): HTMLElement {
    const root = el('div', 'dev-duration-row');
    const name = el('div', 'dev-duration-name');
    name.append(el('span', 'dev-duration-label', def.label), el('span', 'dev-note', def.hint));

    const inputs = el('div', 'dev-duration-inputs');
    const makeInput = (): HTMLInputElement => {
      const input = el('input', 'num');
      input.type = 'number';
      input.min = String(toSeconds(def.min));
      input.max = String(toSeconds(def.max));
      input.step = '0.01';
      input.inputMode = 'decimal';
      input.addEventListener('change', () => this.commit(def));
      return input;
    };
    const low = makeInput();
    let high: HTMLInputElement | null = null;
    if (def.range) {
      high = makeInput();
      inputs.append(low, el('span', 'dev-duration-tilde', '~'), high);
    } else {
      inputs.append(low);
    }
    inputs.append(el('span', 'dev-duration-unit', '초'));
    // '영구': 체크하면 초 입력을 잠그고 시간이 다 되지 않게 한다. 풀면 마지막 초 값으로 돌아간다.
    const permanentBox = el('input', 'dev-duration-permanent-box');
    permanentBox.type = 'checkbox';
    permanentBox.addEventListener('change', () => this.togglePermanent(def));
    const permanentLabel = el('label', 'dev-duration-permanent');
    permanentLabel.title = '시간이 다 되지 않게 합니다. 해제하면 초 입력이 다시 열립니다.';
    permanentLabel.append(permanentBox, el('span', '', '영구'));
    inputs.append(permanentLabel);

    const note = el('span', 'dev-note dev-duration-default');
    const reset = el('button', 'btn-small dev-duration-reset', '기본값');
    reset.type = 'button';
    reset.title = '이 항목만 기본값으로 되돌립니다';
    reset.addEventListener('click', () => {
      setDuration(def.key, DURATION_DEFAULTS[def.key]);
      this.refresh();
      this.scheduleSave();
    });

    root.append(name, inputs, note, reset);
    this.rows.set(def.key, {
      def,
      low,
      high,
      note,
      reset,
      permanent: permanentBox,
      lastFinite: DURATION_DEFAULTS[def.key],
      root,
    });
    return root;
  }

  /**
   * 피해량 묶음. 지속시간과 달리 단위가 %(최대 HP 비율) 또는 위력이라 따로 그린다.
   * 묶음 제목은 '피해량 · …' 로 붙여, 같은 목록 안에서 지속시간과 구분되게 한다.
   */
  private buildDamageGroups(): void {
    for (const group of DAMAGE_GROUPS) {
      const defs = DAMAGE_DEFS.filter((def) => def.group === group.id);
      if (defs.length === 0) continue;
      const section = el('section', 'dev-duration-group');
      section.append(
        el('h3', 'dev-duration-title', `피해량 · ${group.label}`),
        el('p', 'dev-note', group.hint),
      );
      for (const def of defs) section.append(this.buildDamageRow(def));
      this.grid.append(section);
    }
  }

  private buildDamageRow(def: DamageDef): HTMLElement {
    const root = el('div', 'dev-duration-row');
    const name = el('div', 'dev-duration-name');
    name.append(el('span', 'dev-duration-label', def.label), el('span', 'dev-note', def.hint));

    const inputs = el('div', 'dev-duration-inputs');
    const input = el('input', 'num');
    input.type = 'number';
    if (def.kind === 'power') {
      // 위력은 "위력 40" 처럼 단위를 앞에 둔다.
      inputs.append(el('span', 'dev-duration-unit', '위력'));
      input.min = String(def.min);
      input.max = String(def.max);
      input.step = '1';
    } else {
      // 최대 HP 비율은 %로 적는다 (1/16 → 6.25%).
      input.min = String(toPercent(def.min));
      input.max = String(toPercent(def.max));
      input.step = '0.01';
      input.inputMode = 'decimal';
    }
    input.addEventListener('change', () => this.commitDamage(def));
    inputs.append(input);
    if (def.kind === 'fraction') inputs.append(el('span', 'dev-duration-unit', '%'));

    const note = el('span', 'dev-note dev-duration-default');
    const reset = el('button', 'btn-small dev-duration-reset', '기본값');
    reset.type = 'button';
    reset.title = '이 항목만 기본값으로 되돌립니다';
    reset.addEventListener('click', () => {
      setDamage(def.key, DAMAGE_DEFAULTS[def.key]);
      this.refresh();
      this.scheduleSave();
    });

    root.append(name, inputs, note, reset);
    this.damageRows.set(def.key, { def, input, note, reset, root });
    return root;
  }

  /** 입력한 %·위력을 읽어 적용한다. 잘못된 값이면 지금 값으로 되돌린다. */
  private commitDamage(def: DamageDef): void {
    const row = this.damageRows.get(def.key);
    if (!row) return;
    const text = row.input.value.trim();
    const number = Number(text);
    // 빈 칸은 "그대로 두기"로 본다 (지우고 다른 곳을 눌렀을 때 0.01% 가 되지 않도록).
    if (text === '' || !Number.isFinite(number)) {
      this.refresh();
      return;
    }
    setDamage(def.key, def.kind === 'power' ? number : toFraction(number));
    this.refresh();
    this.scheduleSave();
  }

  /** '영구'를 켜고 끈다. 켤 때는 마지막 초 값을 기억해 두었다가, 끄면 그 값으로 돌아간다. */
  private togglePermanent(def: DurationDef): void {
    const row = this.rows.get(def.key);
    if (!row) return;
    if (row.permanent.checked) {
      const current = durationValue(def.key);
      if (!isPermanentDuration(current)) row.lastFinite = current;
      setDuration(def.key, def.range ? [PERMANENT_TICKS, PERMANENT_TICKS] : PERMANENT_TICKS);
    } else {
      setDuration(def.key, row.lastFinite);
    }
    this.refresh();
    this.scheduleSave();
  }

  /** 입력한 초를 읽어 적용한다. 잘못된 값이면 지금 값으로 되돌린다. */
  private commit(def: DurationDef): void {
    const row = this.rows.get(def.key);
    if (!row) return;
    const current = durationValue(def.key);
    // 영구 상태에서는 초 입력이 잠겨 있다. 혹시 이벤트가 와도 값을 덮어쓰지 않는다.
    if (isPermanentDuration(current)) return;
    // 빈 칸은 0 이 아니라 "그대로 두기"로 본다 (지우고 다른 곳을 눌렀을 때 0.02초가 되지 않도록).
    const lowText = row.low.value.trim();
    const lowSeconds = Number(lowText);
    if (lowText === '' || !Number.isFinite(lowSeconds)) {
      this.refresh();
      return;
    }
    const low = toTicks(
      lowSeconds,
      Array.isArray(current) ? current[0] : current,
      def.min,
      def.max,
    );
    if (def.range && row.high) {
      const highText = row.high.value.trim();
      const highSeconds = Number(highText);
      if (highText === '' || !Number.isFinite(highSeconds)) {
        this.refresh();
        return;
      }
      const high = toTicks(
        highSeconds,
        Array.isArray(current) ? current[1] : current,
        def.min,
        def.max,
      );
      setDuration(def.key, low <= high ? [low, high] : [high, low]);
    } else {
      setDuration(def.key, low);
    }
    this.refresh();
    this.scheduleSave();
  }

  /** 지금 값·기본값·바뀜 표시를 화면에 반영한다. */
  refresh(): void {
    let changed = 0;
    for (const [key, row] of this.rows) {
      const value = durationValue(key);
      const fallback = DURATION_DEFAULTS[key];
      const isChanged = isChangedDuration(key);
      const permanent = isPermanentDuration(value);
      if (isChanged) changed++;

      // 영구가 아닐 때만 '마지막 초 값'을 갱신한다. 영구를 풀면 이 값으로 돌아간다.
      if (!permanent) row.lastFinite = value;
      row.permanent.checked = permanent;
      row.low.disabled = permanent;
      if (row.high) row.high.disabled = permanent;
      if (permanent) {
        row.low.value = '';
        if (row.high) row.high.value = '';
      } else if (Array.isArray(value)) {
        row.low.value = String(toSeconds(value[0]));
        if (row.high) row.high.value = String(toSeconds(value[1]));
      } else {
        row.low.value = String(toSeconds(value));
      }
      row.note.textContent = isChanged ? `기본 ${formatValue(fallback)}` : '기본값';
      row.reset.hidden = !isChanged;
      row.root.classList.toggle('changed', isChanged);
    }
    // 피해량 줄도 같은 목록 안에 있으므로 '바뀐 항목' 수에 함께 센다.
    for (const [key, row] of this.damageRows) {
      const value = damageValue(key);
      const isChanged = isChangedDamage(key);
      if (isChanged) changed++;
      row.input.value =
        row.def.kind === 'power' ? String(Math.round(value)) : String(toPercent(value));
      const fallback = DAMAGE_DEFAULTS[key];
      row.note.textContent = isChanged
        ? `기본 ${row.def.kind === 'power' ? Math.round(fallback) : `${toPercent(fallback)}%`}`
        : '기본값';
      row.reset.hidden = !isChanged;
      row.root.classList.toggle('changed', isChanged);
    }
    this.summary.textContent = changed === 0 ? '바뀐 항목 없음' : `${changed}개 바꿈`;
    this.summary.classList.toggle('changed', changed > 0);
  }

  private setStatus(text: string, error = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('error', error);
  }

  private scheduleSave(): void {
    this.setStatus('저장 중…');
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.save(), SAVE_DELAY_MS);
  }

  private async save(): Promise<void> {
    try {
      const response = await fetch(SAVE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ durations: changedDurations(), damage: changedDamage() }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error ?? `HTTP ${response.status}`);
      this.setStatus('저장됨 · scripts/duration-settings.json 과 public/assets/data/durations.json');
    } catch (error) {
      console.error(error);
      this.setStatus(
        `저장 실패: ${error instanceof Error ? error.message : String(error)}` +
          ' (npm run dev 로 실행했을 때만 저장됩니다)',
        true,
      );
    }
  }
}

