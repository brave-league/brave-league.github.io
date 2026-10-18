// 개발자 모드 '상태연출' 탭: 상태이상에 걸려 있는 동안 도는 연출을 상태이상마다 켜고 끈다.
//
// - 표시 방식을 '초 동안'(timed)으로 두면 걸린 뒤 정한 시간만큼만 돌고,
//   '영구 반복'(permanent)으로 두면 풀릴 때까지 계속 돈다.
// - 바꾼 값은 바로 적용되고 자동으로 저장된다 (scripts/duration-settings.json 의 ailmentFx,
//   게임이 읽는 public/assets/data/durations.json). 그리는 쪽은 renderer.ts 의 drawAilmentFx().
import {
  AILMENT_FX_DEFS,
  ailmentFxDef,
  ailmentFxSetting,
  changedAilmentFx,
  isChangedAilmentFx,
  resetAilmentFx,
  setAilmentFx,
  type AilmentFxDef,
  type AilmentFxKey,
  type AilmentFxSetting,
} from '../game/ailmentFx';
import { AILMENT_INFO } from '../game/effects';
import { el } from './dom';

const SAVE_URL = '/__dev/duration-settings';
const SAVE_DELAY_MS = 400;
const TICKS_PER_SECOND = 60;
/** 초 입력의 하한·상한 (ailmentFx.ts 의 틱 범위와 같다: 0.05초 ~ 30초) */
const MIN_SECONDS = 3 / TICKS_PER_SECOND;
const MAX_SECONDS = 1800 / TICKS_PER_SECOND;

/** 틱을 화면에 적는 초로 (소수 둘째 자리까지) */
function toSeconds(ticks: number): number {
  return Math.round((ticks / TICKS_PER_SECOND) * 100) / 100;
}

/** 설정을 "꺼짐"·"영구 반복"·"2초" 로 적는다 */
function formatSetting(setting: AilmentFxSetting): string {
  if (!setting.enabled) return '꺼짐';
  return setting.mode === 'permanent' ? '영구 반복' : `${toSeconds(setting.ticks)}초`;
}

/** 한 줄의 입력 칸과 표시 */
interface Row {
  def: AilmentFxDef;
  toggle: HTMLInputElement;
  mode: HTMLSelectElement;
  seconds: HTMLInputElement;
  note: HTMLSpanElement;
  reset: HTMLButtonElement;
  root: HTMLElement;
}

export class AilmentFxPanel {
  readonly root = el('section', 'dev-durations dev-ailments');
  private readonly grid = el('div', 'dev-duration-grid');
  private readonly status = el('p', 'dev-duration-status');
  private readonly summary = el('span', 'dev-duration-summary');
  private readonly rows = new Map<AilmentFxKey, Row>();
  private saveTimer = 0;

  constructor() {
    this.root.append(this.buildHeader(), this.status, this.grid);
    this.buildRows();
    this.refresh();
  }

  private buildHeader(): HTMLElement {
    const bar = el('div', 'dev-duration-bar');
    const lead = el('div', 'dev-duration-lead');
    lead.append(
      el(
        'p',
        'dev-hint',
        '상태이상에 걸릴 때 한 번 재생되는 이펙트는 그대로이고, 여기서는 그 위에 ' +
          '"걸려 있는 동안 계속 도는 연출"을 상태이상마다 켭니다.',
      ),
      el(
        'p',
        'dev-hint',
        '"영구 반복"은 상태이상이 풀릴 때까지(교체·치료 포함) 계속 돕니다. ' +
          '"N초 동안"은 걸린 뒤 그 시간만큼만 돌고, 끝나기 직전 0.5초 동안 서서히 사라집니다.',
      ),
      el(
        'p',
        'dev-hint',
        '처음에는 전부 꺼져 있어 지금까지의 화면과 같습니다. 초는 0.05초 단위로 적을 수 있습니다.',
      ),
    );
    const actions = el('div', 'dev-duration-actions');
    const resetAll = el('button', 'btn-small', '전부 끄기');
    resetAll.type = 'button';
    resetAll.title = '모든 상태연출을 기본값(꺼짐)으로 되돌리고 저장합니다';
    resetAll.addEventListener('click', () => {
      resetAilmentFx();
      this.refresh();
      this.scheduleSave();
    });
    actions.append(this.summary, resetAll);
    bar.append(lead, actions);
    return bar;
  }

  private buildRows(): void {
    const section = el('section', 'dev-duration-group');
    section.append(
      el('h3', 'dev-duration-title', '상태이상 연출'),
      el(
        'p',
        'dev-note',
        '연출 그림은 상태이상마다 게임에 들어 있는 이펙트(불꽃·독·전기·Z 등)를 그대로 씁니다.',
      ),
    );
    for (const def of AILMENT_FX_DEFS) section.append(this.buildRow(def));
    this.grid.append(section);
  }

  private buildRow(def: AilmentFxDef): HTMLElement {
    const root = el('div', 'dev-duration-row');
    const name = el('div', 'dev-duration-name');
    const label = el('span', 'dev-duration-label');
    const swatch = el('span', 'dev-ailment-swatch');
    swatch.style.background = AILMENT_INFO[def.key].color;
    label.append(swatch, document.createTextNode(def.label));
    name.append(label, el('span', 'dev-note', def.hint));

    const inputs = el('div', 'dev-duration-inputs');
    // 켜기/끄기
    const toggle = el('input', 'dev-duration-permanent-box');
    toggle.type = 'checkbox';
    toggle.addEventListener('change', () => this.commit(def));
    const toggleLabel = el('label', 'dev-duration-permanent');
    toggleLabel.title = '이 상태이상의 계속 도는 연출을 그립니다.';
    toggleLabel.append(toggle, el('span', '', '표시'));
    // 표시 방식
    const mode = el('select', 'dev-ailment-mode');
    for (const [value, text] of [
      ['timed', '초 동안'],
      ['permanent', '영구 반복'],
    ] as const) {
      const option = el('option', '', text);
      option.value = value;
      mode.append(option);
    }
    mode.title = '초 동안 = 걸린 뒤 정한 시간만큼 / 영구 반복 = 풀릴 때까지';
    mode.addEventListener('change', () => this.commit(def));
    // 초
    const seconds = el('input', 'num');
    seconds.type = 'number';
    seconds.min = String(MIN_SECONDS);
    seconds.max = String(MAX_SECONDS);
    seconds.step = '0.05';
    seconds.inputMode = 'decimal';
    seconds.addEventListener('change', () => this.commit(def));
    inputs.append(toggleLabel, mode, seconds, el('span', 'dev-duration-unit', '초'));

    const note = el('span', 'dev-note dev-duration-default');
    const reset = el('button', 'btn-small dev-duration-reset', '기본값');
    reset.type = 'button';
    reset.title = '이 항목만 기본값(꺼짐)으로 되돌립니다';
    reset.addEventListener('click', () => {
      setAilmentFx(def.key, ailmentFxDef(def.key).fallback);
      this.refresh();
      this.scheduleSave();
    });

    root.append(name, inputs, note, reset);
    this.rows.set(def.key, { def, toggle, mode, seconds, note, reset, root });
    return root;
  }

  /** 화면의 체크·방식·초를 읽어 적용한다. 잘못된 초는 지금 값으로 되돌린다. */
  private commit(def: AilmentFxDef): void {
    const row = this.rows.get(def.key);
    if (!row) return;
    const current = ailmentFxSetting(def.key);
    const enabled = row.toggle.checked;
    const mode = row.mode.value === 'timed' ? 'timed' : 'permanent';
    let ticks = current.ticks;
    const text = row.seconds.value.trim();
    const value = Number(text);
    if (text !== '' && Number.isFinite(value)) {
      // 범위를 넘는 값은 ailmentFx.ts 가 다시 자른다.
      ticks = Math.round(value * TICKS_PER_SECOND);
    } else if (text !== '') {
      this.refresh();
      return;
    }
    setAilmentFx(def.key, { enabled, mode, ticks });
    this.refresh();
    this.scheduleSave();
  }

  /** 지금 값·기본값·바뀜 표시를 화면에 반영한다. */
  refresh(): void {
    let changed = 0;
    for (const [key, row] of this.rows) {
      const setting = ailmentFxSetting(key);
      const changedRow = isChangedAilmentFx(key);
      if (changedRow) changed++;
      row.toggle.checked = setting.enabled;
      row.mode.value = setting.mode;
      row.mode.disabled = !setting.enabled;
      row.seconds.disabled = !setting.enabled || setting.mode === 'permanent';
      row.seconds.value = String(toSeconds(setting.ticks));
      row.note.textContent = changedRow
        ? `기본 ${formatSetting(ailmentFxDef(key).fallback)}`
        : '기본값';
      row.reset.hidden = !changedRow;
      row.root.classList.toggle('changed', changedRow);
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
        body: JSON.stringify({ ailmentFx: changedAilmentFx() }),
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
