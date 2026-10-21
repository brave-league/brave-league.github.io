// 개발자 모드 'UI 테마' 탭: 배틀 UI v2(자료/ui/brave_ui_v2_1920x1080)의 컬러 테마(+ 흑백 반전)를
// 양옆 교체 줄에 고른다 (기술 칸은 타입 색 v3 그림이라 테마가 없다). 누르면 바로 무대에 입히고 다음 실행에도 기억한다 (ui/braveTheme.ts).
import {
  applyBraveTheme,
  BRAVE_THEMES,
  braveThemePart,
  DEFAULT_BRAVE_THEME,
  savedBraveTheme,
  type BraveArea,
} from './braveTheme';
import { el } from './dom';

const AREAS: Array<{ area: BraveArea; title: string; hint: string }> = [
  { area: 'side', title: '양옆 교체 줄', hint: '사이드 패널 · 초상화 테두리 · HP·교체 게이지' },
];

export class UiThemePanel {
  readonly root = el('section', 'dev-themes');
  private readonly cards = new Map<BraveArea, Map<string, HTMLButtonElement>>();

  constructor() {
    this.root.append(
      el(
        'p',
        'dev-hint',
        '배틀 화면의 양옆 교체 줄에 입힐 색 테마를 고릅니다. 고르면 바로 적용되고 다음 실행에도 기억합니다. ' +
          '(위 체력 UI와 남은 시간은 바뀌지 않습니다)',
      ),
    );
    for (const { area, title, hint } of AREAS) this.root.append(this.buildArea(area, title, hint));
    this.refresh();
  }

  /** 다른 곳(콘솔 등)에서 바뀌었을 수 있으니 탭을 열 때마다 고른 표시를 맞춘다. */
  refresh(): void {
    for (const { area } of AREAS) {
      const current = this.stage()?.dataset.sideTheme ?? savedBraveTheme(area);
      for (const [id, card] of this.cards.get(area) ?? []) {
        card.setAttribute('aria-pressed', String(id === current));
      }
    }
  }

  private stage(): HTMLElement | null {
    return document.getElementById('stage');
  }

  private pick(area: BraveArea, id: string): void {
    const stage = this.stage();
    if (stage) applyBraveTheme(stage, area, id, true);
    this.refresh();
  }

  private buildArea(area: BraveArea, title: string, hint: string): HTMLElement {
    const section = el('div', 'dev-theme-area');
    const head = el('div', 'dev-theme-head');
    const reset = el('button', 'btn-small', '기본값으로');
    reset.type = 'button';
    reset.addEventListener('click', () => this.pick(area, DEFAULT_BRAVE_THEME));
    head.append(el('h3', 'dev-theme-title', title), el('span', 'dev-theme-hint', hint), reset);
    const grid = el('div', 'dev-theme-grid');
    const cards = new Map<string, HTMLButtonElement>();
    for (const [id, info] of Object.entries(BRAVE_THEMES)) {
      const card = el('button', 'dev-theme-card');
      card.type = 'button';
      card.dataset.theme = id;
      card.dataset.area = area;
      card.append(this.preview(area, id), el('span', 'dev-theme-name', `${id.slice(0, 2)} ${info.ko}`));
      card.addEventListener('click', () => this.pick(area, id));
      cards.set(id, card);
      grid.append(card);
    }
    this.cards.set(area, cards);
    section.append(head, grid);
    return section;
  }

  /** 그 테마의 실제 부품 그림으로 만든 작은 미리보기 */
  private preview(area: BraveArea, id: string): HTMLElement {
    const box = el('span', `dev-theme-preview dev-theme-preview--${area}`);
    const img = (part: string, className: string): HTMLImageElement => {
      const image = el('img', className);
      image.src = braveThemePart(id, part);
      image.alt = '';
      image.loading = 'lazy';
      image.draggable = false;
      return image;
    };
    box.append(img('sidebar_left', 'dev-theme-side'), img('portrait_selected', 'dev-theme-portrait'));
    return box;
  }
}
