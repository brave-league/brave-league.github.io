// 우측 상단 HUD 밑의 작은 톱니바퀴와 설정 판 (DEV 홈 UI 전용).
// HUD 에 보이는 수치(계절·일·시간대·등급·돈)와 자리(크기 배율·오른쪽/위 여백)를 바로 바꿔 보고 저장한다.
// 저장은 개발용 localStorage 키에만 한다 — 로그인/게스트 커리어 세이브와 섞이지 않는다.
// 나중에 커리어 화면으로 옮길 때는 수치를 세이브(CareerSaveV1)에서 받고 이 판은 빼면 된다.

import {
  normalizePobreLayout,
  normalizePobreState,
  POBRE_DEFAULT_LAYOUT,
  POBRE_DEFAULT_STATE,
  POBRE_PERIODS,
  POBRE_RANKS,
  POBRE_SEASONS,
  type PobreHud,
  type PobreHudLayout,
  type PobreHudState,
} from './pobreHud';

const STORAGE_KEY = 'pbl-dev-home-hud-v1';
/** HUD 아래쪽 끝과 톱니바퀴 사이 (px) */
const GEAR_GAP = 4;
const GEAR_SIZE = 26;

interface Saved {
  state: PobreHudState;
  layout: PobreHudLayout;
}

function loadSaved(): Saved {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
    return { state: normalizePobreState(parsed?.state), layout: normalizePobreLayout(parsed?.layout) };
  } catch {
    return { state: { ...POBRE_DEFAULT_STATE }, layout: { ...POBRE_DEFAULT_LAYOUT } };
  }
}

const GEAR_SVG = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M10.3 2h3.4l.5 2.6c.6.2 1.2.5 1.7.8l2.2-1.5 2.4 2.4-1.5 2.2c.3.5.6 1.1.8 1.7l2.6.5v3.4l-2.6.5c-.2.6-.5 1.2-.8 1.7l1.5 2.2-2.4 2.4-2.2-1.5c-.5.3-1.1.6-1.7.8l-.5 2.6h-3.4l-.5-2.6c-.6-.2-1.2-.5-1.7-.8l-2.2 1.5-2.4-2.4 1.5-2.2c-.3-.5-.6-1.1-.8-1.7L2 13.7v-3.4l2.6-.5c.2-.6.5-1.2.8-1.7L3.9 5.9l2.4-2.4 2.2 1.5c.5-.3 1.1-.6 1.7-.8L10.3 2zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/>
  </svg>`;

export class PobreHudSettings {
  readonly gear: HTMLButtonElement;
  readonly panel: HTMLElement;
  private readonly fields: {
    season: HTMLSelectElement;
    day: HTMLInputElement;
    period: HTMLSelectElement;
    rank: HTMLSelectElement;
    money: HTMLInputElement;
    scale: HTMLInputElement;
    right: HTMLInputElement;
    top: HTMLInputElement;
  };

  /** @param container HUD 와 같은 화면 루트 (톱니바퀴·판을 여기에 붙인다) */
  constructor(
    private readonly hud: PobreHud,
    container: HTMLElement,
  ) {
    const saved = loadSaved();
    hud.setState(saved.state);
    hud.setLayout(saved.layout);

    this.gear = document.createElement('button');
    this.gear.type = 'button';
    this.gear.className = 'pobre-gear';
    this.gear.dataset.pobreGear = '';
    this.gear.setAttribute('aria-label', '우측 상단 UI 설정');
    this.gear.setAttribute('aria-expanded', 'false');
    this.gear.innerHTML = GEAR_SVG;

    const options = (list: readonly string[]) => list.map((v) => `<option value="${v}">${v}</option>`).join('');
    this.panel = document.createElement('section');
    this.panel.className = 'pobre-settings';
    this.panel.dataset.pobreSettings = '';
    this.panel.hidden = true;
    this.panel.setAttribute('aria-label', '우측 상단 UI 설정');
    this.panel.innerHTML = `
      <h3>우측 상단 UI</h3>
      <label>계절 <select data-field="season">${options(POBRE_SEASONS)}</select></label>
      <label>일 <input data-field="day" type="number" min="0" max="999" step="1" /></label>
      <label>시간대 <select data-field="period">${options(POBRE_PERIODS)}</select></label>
      <label>등급 <select data-field="rank">${options(POBRE_RANKS)}</select></label>
      <label>돈 <input data-field="money" type="number" min="0" step="100" /></label>
      <p class="pobre-settings-group">자리·크기 (1280×720 화면 기준)</p>
      <label>크기 배율 <input data-field="scale" type="number" min="0.25" max="4" step="0.01" /></label>
      <label>오른쪽 여백 <input data-field="right" type="number" step="1" /></label>
      <label>위 여백 <input data-field="top" type="number" step="1" /></label>
      <button class="pobre-settings-reset" type="button" data-pobre-reset>기본값으로</button>
    `;
    const field = <T extends HTMLElement>(name: string) => {
      const el = this.panel.querySelector<T>(`[data-field="${name}"]`);
      if (!el) throw new Error(`HUD 설정 칸 ${name} 을 만들지 못했습니다`);
      return el;
    };
    this.fields = {
      season: field('season'),
      day: field('day'),
      period: field('period'),
      rank: field('rank'),
      money: field('money'),
      scale: field('scale'),
      right: field('right'),
      top: field('top'),
    };
    container.append(this.gear, this.panel);

    this.gear.addEventListener('click', () => this.setOpen(this.panel.hidden));
    // 입력 중에 뒤쪽 선택/배틀 화면의 키보드 단축키가 같이 반응하지 않게 막는다.
    this.panel.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.code === 'Escape') this.setOpen(false);
    });
    this.panel.addEventListener('input', () => this.applyFields());
    this.panel.addEventListener('change', () => {
      this.applyFields();
      this.fillFields(); // 범위 밖 값은 맞춘 값으로 다시 보여 준다.
    });
    this.panel.querySelector('[data-pobre-reset]')?.addEventListener('click', () => {
      this.hud.setState(POBRE_DEFAULT_STATE);
      this.hud.setLayout(POBRE_DEFAULT_LAYOUT);
      this.fillFields();
      this.place();
      this.save();
    });

    this.fillFields();
    this.place();
  }

  setOpen(open: boolean): void {
    this.panel.hidden = !open;
    this.gear.setAttribute('aria-expanded', String(open));
    if (open) this.fillFields();
  }

  private applyFields(): void {
    const f = this.fields;
    this.hud.setState({
      season: f.season.value as PobreHudState['season'],
      day: Number(f.day.value),
      period: f.period.value as PobreHudState['period'],
      rank: f.rank.value as PobreHudState['rank'],
      money: Number(f.money.value),
    });
    this.hud.setLayout({ scale: Number(f.scale.value), right: Number(f.right.value), top: Number(f.top.value) });
    this.place();
    this.save();
  }

  private fillFields(): void {
    const s = this.hud.getState();
    const l = this.hud.getLayout();
    const f = this.fields;
    f.season.value = s.season;
    f.day.value = String(s.day);
    f.period.value = s.period;
    f.rank.value = s.rank;
    f.money.value = String(s.money);
    f.scale.value = String(l.scale);
    f.right.value = String(l.right);
    f.top.value = String(l.top);
  }

  /** 톱니바퀴는 HUD 오른쪽 끝에 맞춰 바로 밑, 설정 판은 그 밑에 둔다. */
  private place(): void {
    const { right } = this.hud.getLayout();
    const gearTop = this.hud.bottom() + GEAR_GAP;
    this.gear.style.right = `${right}px`;
    this.gear.style.top = `${gearTop}px`;
    this.panel.style.right = `${right}px`;
    this.panel.style.top = `${gearTop + GEAR_SIZE + 6}px`;
  }

  private save(): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ state: this.hud.getState(), layout: this.hud.getLayout() }),
      );
    } catch {
      // 저장 자리를 못 쓰는 곳이면 이번 화면에서만 적용된다.
    }
  }
}
