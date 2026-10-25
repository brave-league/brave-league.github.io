// 홈 화면 우측 상단 HUD (자료/ui/pobre_ui_v2).
// 크림색 계단형 패널 + 낮/황혼/밤 원형 아이콘 위에 계절·일·시간대·트레이너 등급·돈을 글자로 얹는다.
// 자료의 hud.js 는 캔버스에 그리지만, 게임 화면 전체가 1280×720 한 장을 확대·축소해 보이는 구조라
// 캔버스는 크게 볼 때 흐려진다. 그래서 그림은 <img>, 글자는 실제 글자(DOM)로 같은 좌표에 놓는다.
// 좌표·글자 크기·최대 폭은 자료의 layout.json·hud.js 값을 그대로 옮겼다 (UI 로컬 246×152, 원점 왼쪽 위).

import { ASSET_BASE } from '../assets/roster';
import { isWeekend, weekdayOf, weekOf } from '../app/gameTime';
import { rankLabel, RANKS } from '../app/ranks';
import './pobreHud.css';

export const POBRE_SEASONS = ['봄', '여름', '가을', '겨울'] as const;
export const POBRE_PERIODS = ['낮', '황혼', '밤'] as const;
/** 트레이너 등급 (표는 src/app/ranks.ts: 주니어·슈퍼·하이퍼·마스터·브레이브·챔피언) */
export const POBRE_RANKS = RANKS;
export type PobreSeason = (typeof POBRE_SEASONS)[number];
export type PobrePeriod = (typeof POBRE_PERIODS)[number];
export type PobreRank = (typeof POBRE_RANKS)[number];

/** HUD 에 보여 줄 게임 상태. 나중에 커리어 세이브(날짜·돈·등급)에 연결한다. */
export interface PobreHudState {
  season: PobreSeason;
  /** 몇 년차인지 (1부터). 계절 옆에 작게 '(n년차)' 로 적는다 */
  year: number;
  /** 1~999 */
  day: number;
  period: PobrePeriod;
  rank: PobreRank;
  /** 0 이상 정수 */
  money: number;
  /** 요일 대신 보일 글자 (튜토리얼 날 '튜토리얼', 2026-10-25 스토리). 비우면 요일 */
  dayLabel?: string;
}

/** 화면(1280×720) 위 자리와 크기. 오른쪽 위 모서리에 붙여 놓는다. */
export interface PobreHudLayout {
  /** 자료 원래 크기(246×152)에 곱하는 배율 */
  scale: number;
  /** 화면 오른쪽 끝에서 떨어진 거리 (px) */
  right: number;
  /** 화면 위쪽 끝에서 떨어진 거리 (px) */
  top: number;
}

/** UI 로컬 크기 (layout.json widgetSize) */
export const POBRE_SIZE = { width: 246, height: 152 } as const;

export const POBRE_DEFAULT_STATE: PobreHudState = {
  season: '가을',
  year: 1,
  day: 1,
  period: '낮',
  rank: '주니어',
  money: 800,
};

/**
 * 기본 자리: 사용자가 기준으로 준 스크린샷(스타듀밸리풍, 1335×749)의 우측 상단 UI 를
 * 1280×720 으로 옮기면 약 280×168 크기로 오른쪽 위 모서리에 거의 붙어 있다 → 246×152 의 1.12배, 여백 4px.
 */
export const POBRE_DEFAULT_LAYOUT: PobreHudLayout = { scale: 1.12, right: 4, top: 4 };

const PERIOD_IMAGE: Record<PobrePeriod, string> = { 낮: 'day', 황혼: 'dusk', 밤: 'night' };

/** 글자 칸: 기준점(가운데 또는 오른쪽 끝)·처음 글자 크기·최대 폭 (hud.js 의 text() 인자 그대로) */
interface TextSlot {
  x: number;
  y: number;
  size: number;
  maxWidth: number;
  align: 'center' | 'right';
}
const SLOTS = {
  season: { x: 44, y: 36, size: 24, maxWidth: 74, align: 'center' },
  day: { x: 126, y: 36, size: 28, maxWidth: 72, align: 'center' },
  period: { x: 208, y: 84, size: 14, maxWidth: 58, align: 'center' },
  rank: { x: 92, y: 87, size: 16, maxWidth: 150, align: 'center' },
  money: { x: 224, y: 131, size: 15, maxWidth: 88, align: 'right' },
} satisfies Record<string, TextSlot>;
type SlotName = keyof typeof SLOTS;

/** 날 칸 폭 (계절 칸 끝 ~ 시간 아이콘 앞)·큰 날 글자·작은 요일 글자 */
const DAY_MAX_WIDTH = 88;
const DAY_FONT = 29;
const DAY_SMALL_FONT = 15;

/** 긴 글자는 칸에 들어올 때까지 글자 크기를 줄인다 (hud.js 와 같이 최소 9px). */
const FONT_FAMILY = "'Galmuri11B', 'Malgun Gothic', sans-serif";
const MIN_FONT = 9;
/** 계절 옆 '(n년차)' 글자 크기와 계절 이름과의 틈 */
const YEAR_FONT = 12;
const YEAR_GAP = 2;
let measureCtx: CanvasRenderingContext2D | null = null;
function fitFontSize(text: string, slot: TextSlot): number {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return slot.size;
  let size = slot.size;
  while (size > MIN_FONT) {
    measureCtx.font = `bold ${size}px ${FONT_FAMILY}`;
    if (measureCtx.measureText(text).width <= slot.maxWidth) break;
    size--;
  }
  return size;
}

function clampInt(value: number, low: number, high: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(high, Math.max(low, Math.round(value)));
}

/** 저장값·입력값을 믿지 않고 올바른 상태로 맞춘다. */
export function normalizePobreState(value: Partial<PobreHudState> | null | undefined): PobreHudState {
  const base = POBRE_DEFAULT_STATE;
  const v = value ?? {};
  return {
    season: POBRE_SEASONS.includes(v.season as PobreSeason) ? (v.season as PobreSeason) : base.season,
    year: clampInt(Number(v.year), 1, 999, base.year),
    // 첫 시작(튜토리얼 날)은 0일이다 (app/career.ts createStarterCareer)
    day: clampInt(Number(v.day), 0, 999, base.day),
    period: POBRE_PERIODS.includes(v.period as PobrePeriod) ? (v.period as PobrePeriod) : base.period,
    rank: POBRE_RANKS.includes(v.rank as PobreRank) ? (v.rank as PobreRank) : base.rank,
    money: clampInt(Number(v.money), 0, Number.MAX_SAFE_INTEGER, base.money),
    dayLabel: typeof v.dayLabel === 'string' && v.dayLabel ? v.dayLabel.slice(0, 8) : undefined,
  };
}

export function normalizePobreLayout(value: Partial<PobreHudLayout> | null | undefined): PobreHudLayout {
  const base = POBRE_DEFAULT_LAYOUT;
  const v = value ?? {};
  const scale = Number(v.scale);
  const right = Number(v.right);
  const top = Number(v.top);
  return {
    scale: Number.isFinite(scale) ? Math.min(4, Math.max(0.25, scale)) : base.scale,
    right: Number.isFinite(right) ? Math.min(1000, Math.max(-100, right)) : base.right,
    top: Number.isFinite(top) ? Math.min(600, Math.max(-100, top)) : base.top,
  };
}

export class PobreHud {
  /** 화면에 붙일 요소. 클릭을 받지 않는다 (아래 지도·포켓몬 조작을 막지 않게). */
  readonly el: HTMLElement;
  private state: PobreHudState = { ...POBRE_DEFAULT_STATE };
  private layout: PobreHudLayout = { ...POBRE_DEFAULT_LAYOUT };
  private readonly icons = new Map<PobrePeriod, HTMLImageElement>();
  private readonly texts = new Map<SlotName, HTMLElement>();
  /** 상태가 바뀔 때마다 부른다 (홈 화면이 계절에 맞춰 지도 그림을 바꾸는 데 쓴다). */
  onChange: ((state: PobreHudState) => void) | null = null;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'pobre-hud';
    this.el.setAttribute('role', 'img');
    this.el.style.width = `${POBRE_SIZE.width}px`;
    this.el.style.height = `${POBRE_SIZE.height}px`;

    const panel = document.createElement('img');
    panel.className = 'pobre-hud-panel';
    panel.src = `${ASSET_BASE}ui/pobre/panel.png`;
    panel.alt = '';
    panel.draggable = false;
    this.el.append(panel);

    // 세 아이콘을 모두 붙여 두고 하나만 보인다 (시간대가 바뀔 때 그림을 새로 받느라 비지 않게).
    for (const period of POBRE_PERIODS) {
      const icon = document.createElement('img');
      icon.className = 'pobre-hud-icon';
      icon.src = `${ASSET_BASE}ui/pobre/${PERIOD_IMAGE[period]}.png`;
      icon.alt = '';
      icon.draggable = false;
      this.icons.set(period, icon);
      this.el.append(icon);
    }

    for (const name of Object.keys(SLOTS) as SlotName[]) {
      const slot = SLOTS[name];
      const text = document.createElement('span');
      text.className = `pobre-hud-text pobre-hud-${name}`;
      text.style.left = `${slot.x}px`;
      text.style.top = `${slot.y}px`;
      text.style.transform = slot.align === 'right' ? 'translate(-100%, -50%)' : 'translate(-50%, -50%)';
      this.texts.set(name, text);
      this.el.append(text);
    }

    this.render();
    this.applyLayout();
    // 픽셀 글꼴이 늦게 도착하면 글자 폭이 달라지므로 다시 맞춘다.
    void document.fonts?.load(`bold 16px ${FONT_FAMILY}`).then(() => this.render());
  }

  getState(): PobreHudState {
    return { ...this.state };
  }

  getLayout(): PobreHudLayout {
    return { ...this.layout };
  }

  /** 바뀐 값만 넘기면 된다. 잘못된 값은 기본/허용 범위로 맞춘다. */
  setState(patch: Partial<PobreHudState>): void {
    this.state = normalizePobreState({ ...this.state, ...patch });
    this.render();
    this.onChange?.(this.getState());
  }

  setLayout(patch: Partial<PobreHudLayout>): void {
    this.layout = normalizePobreLayout({ ...this.layout, ...patch });
    this.applyLayout();
  }

  /** HUD 가 화면에서 차지하는 아래쪽 끝 (톱니바퀴를 그 밑에 둘 때 쓴다). */
  bottom(): number {
    return this.layout.top + POBRE_SIZE.height * this.layout.scale;
  }

  private applyLayout(): void {
    const { scale, right, top } = this.layout;
    this.el.style.right = `${right}px`;
    this.el.style.top = `${top}px`;
    this.el.style.transform = `scale(${scale})`;
  }

  private render(): void {
    const s = this.state;
    for (const [period, icon] of this.icons) icon.hidden = period !== s.period;
    this.setSeasonText(s.season, `${s.year}년차 · ${weekOf(s.day)}주`);
    this.setDayText(s.day, s.dayLabel);
    this.setText('period', s.period);
    // 챔피언은 '챔피언'만, 나머지는 'n 트레이너' (사용자 지시)
    this.setText('rank', rankLabel(s.rank));
    this.setText('money', `${s.money.toLocaleString('ko-KR')} G`);
    this.el.setAttribute(
      'aria-label',
      `${s.year}년차 ${s.season} ${weekOf(s.day)}주차 ${s.dayLabel ?? `${weekdayOf(s.day)}요일`} ${s.day}일, ${s.period}, ${rankLabel(s.rank)}, ${s.money.toLocaleString('ko-KR')} 골드`,
    );
  }

  /**
   * 계절 칸: 큰 계절 이름, 그 아래 작은 줄 'n년차 · n주' (주차의 '차'는 뺐다, 사용자 지시) (사용자 결정 2026-10-21: 날 칸 C3안, 년차·주차는 계절 아래로).
   * 계절 글자는 칸 폭(74)에 맞춰 줄이고, 아래 줄은 YEAR_FONT 로 고정.
   */
  private setSeasonText(season: string, subLabel: string): void {
    const el = this.texts.get('season');
    if (!el) return;
    const name = document.createElement('span');
    name.className = 'pobre-hud-season-name';
    name.textContent = season;
    name.style.fontSize = `${fitFontSize(season, SLOTS.season)}px`;
    const small = document.createElement('span');
    small.className = 'pobre-hud-year';
    small.textContent = subLabel;
    small.style.fontSize = `${YEAR_FONT}px`;
    el.replaceChildren(name, small);
    el.style.fontSize = '';
  }

  /** 날 칸: 큰 'n일' + 작은 '(요일)' 한 줄 (사용자 결정 C3안). 일요일만 빨강 */
  private setDayText(day: number, label?: string): void {
    const el = this.texts.get('day');
    if (!el) return;
    // 요일 대신 글자를 쓰는 날(튜토리얼 등)은 일요일 빨강도 쓰지 않는다
    const weekend = !label && isWeekend(day);
    const big = document.createElement('span');
    big.className = 'pobre-hud-daynum';
    big.textContent = `${day}일`;
    const weekday = document.createElement('span');
    weekday.className = `pobre-hud-weekday${weekend ? ' is-weekend' : ''}${label ? ' is-label' : ''}`;
    weekday.textContent = label || weekdayOf(day);
    const small = document.createElement('span');
    small.className = 'pobre-hud-daysmall';
    small.style.fontSize = `${DAY_SMALL_FONT}px`;
    small.style.marginLeft = `${YEAR_GAP}px`;
    small.append('(', weekday, ')');
    measureCtx ??= document.createElement('canvas').getContext('2d');
    let smallWidth = 0;
    if (measureCtx) {
      measureCtx.font = `bold ${DAY_SMALL_FONT}px ${FONT_FAMILY}`;
      smallWidth = measureCtx.measureText(`(${weekday.textContent})`).width + YEAR_GAP;
    }
    el.classList.toggle('is-weekend', weekend);
    el.replaceChildren(big, small);
    el.style.fontSize = `${fitFontSize(big.textContent, { ...SLOTS.day, size: DAY_FONT, maxWidth: Math.max(24, DAY_MAX_WIDTH - smallWidth) })}px`;
  }

  private setText(name: SlotName, value: string): void {
    const el = this.texts.get(name);
    if (!el) return;
    el.textContent = value;
    el.style.fontSize = `${fitFontSize(value, SLOTS[name])}px`;
  }
}
