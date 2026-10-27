// 홈 화면 왼쪽 아래의 스카이 메뉴 (자료/ui/sky_menu_and_battle_inverse/home_sky).
// 포켓몬 / 훈련 / 운영 / 상점 / 배틀 / 외출 버튼을 한 줄로 두고, 누르면 그 버튼 위로 하위 메뉴가 펼쳐진다.
// - 버튼 그림 button.png(360×72) 과 펼친 메뉴 expanded.png(360×348, 5칸·첫 칸 선택 상태)를 쓴다.
//   하위 항목이 N개면 위쪽 N칸 + 아래 테두리만 미리 잘라 둔 expanded_<N>.png(scripts/brave-ui.mjs)를 쓴다.
//   버튼과 펼친 판 모두 미리 잘라 둔 조각(skyArt.ts)을 겹쳐 깔아, 양 끝 장식은 두고 가로를 글자 길이에 맞춘다.
// - '배틀 > 프리배틀'은 프리배틀 로비(난이도부터), '배틀 > 타이틀 매치'는 타이틀 매치 화면(src/ui/titleMatchScreen.ts),
//   '운영 > 목장'과 '운영 > 알 부화장'은 각각 따로 연다 (2026-10-25).
//   '운영 > 순위표'는 5개 리그 순위표(src/ui/standingsScreen.ts),
//   일정(14일 달력, src/ui/scheduleScreen.ts)은 2026-10-25부터 운영 메뉴가 아니라 HUD 왼쪽의 달력 아이콘으로 연다.
//   친선전은 경기일 농장 버튼으로만 연다(src/ui/friendlyScreen.ts),
//   '외출 > 사파리존'은 사파리 맵 목록, '외출 > 아르바이트'는 아르바이트, '훈련 > 트레이닝'은 훈련 창을 연다 (onSelect, 플레이어 목장). 나머지 준비중 칸은 무반응.
// - 다른 버튼을 누르거나, 메뉴 밖을 누르거나, Esc 를 누르면 접힌다.
import { el } from './dom';
import { useSkyArt, useSkyPanelArt } from './skyArt';

interface MenuEntry {
  id: string;
  label: string;
  items: string[];
  /** 하위 메뉴 없이 버튼을 누르면 바로 연다 (배틀 팝업, 2026-10-23) */
  direct?: boolean;
}

// 2026-10-20: 운영 자리에 훈련(▸ 트레이닝), 일정은 없애고 운영은 그 다음 자리, 외출 세 번째에 아르바이트, 네 번째에 카지노 (사용자 지시)
const ENTRIES: MenuEntry[] = [
  { id: 'pokemon', label: '포켓몬', items: ['박스', '가방', '포켓몬 목록'] },
  // 2026-10-26: 연구소 (특성·성격 변경, 턴을 쓰지 않는다)
  { id: 'training', label: '훈련', items: ['트레이닝', '연구소'] },
  // 2026-10-26: 맨 아래 '날짜 넘기기' (아무것도 하지 않고 하루를 넘긴다)
  // 2026-10-27: 순위표·뉴스는 HUD 왼쪽 아이콘(일정 옆)으로 옮겼다
  { id: 'manage', label: '운영', items: ['포켓몬센터', '목장', '알 부화장', '날짜 넘기기'] },
  // 2026-10-26: 시설(울타리)은 도구 안 탭이 아니라 따로 (사용자 지시)
  { id: 'shop', label: '상점', items: ['도구', '시설', '가구'] },
  // 2026-10-21: 상점과 외출 사이에 배틀 (외출 > 배틀을 옮김, 사용자 지시)
  { id: 'battle', label: '배틀', items: [], direct: true },
  { id: 'outing', label: '외출', items: ['사파리존', '아르바이트', '카지노', '탐험'] },
];

/** 펼친 메뉴 그림에서 칸 N+1 이 시작하는 y (원본 px) = expanded_<N>.png 에서 아래 테두리가 붙는 자리 */
const ROW_CUT = [33, 89, 149, 208, 268, 323, 382];
/** 펼친 메뉴 그림 칸 수 */
const MAX_ROWS = 6;
/** 지금 기능이 연결된 하위 항목. 나머지(준비중)는 눌러도 메뉴를 그대로 둔다. */
const ACTIONABLE = new Set(['박스', '가방', '포켓몬 목록', '트레이닝', '순위표', '뉴스', '포켓몬센터', '목장', '알 부화장', '날짜 넘기기', '프리배틀', '타이틀 매치', '사파리존', '아르바이트', '카지노', '탐험', '도구', '시설', '가구', '연구소']);
/** 아직 준비 중인 칸 (화살표 커서, 무반응) */
const SOON = new Set(['준비중']);

export class HomeMenu {
  readonly root = el('nav', 'home-menu');
  private open: string | null = null;
  private blocked = new Set<string>();
  private readonly items = new Map<string, { item: HTMLElement; button: HTMLButtonElement; panel: HTMLElement }>();
  private readonly rows = new Map<string, HTMLElement>();

  /**
   * @param onSelect 하위 항목을 골랐을 때 (menuId, label). '준비중'은 부르지 않는다.
   * @param onBlocked 경기일 낮/황혼에 잠긴 탭을 눌렀을 때 (menuId).
   */
  constructor(
    container: HTMLElement,
    private readonly onSelect?: (menuId: string, label: string) => void,
    private readonly onBlocked?: (menuId: string) => void,
  ) {
    this.root.setAttribute('aria-label', '홈 메뉴');
    // 버튼 그림 9조각 주소 (skyArt.ts — 조각을 겹쳐 깔아 소수 배율에서도 틈이 없다)
    useSkyArt(this.root);
    for (const entry of ENTRIES) this.root.append(this.buildEntry(entry));
    container.append(this.root);
    // 메뉴 밖을 누르면 접는다 (지도 끌기 등은 그대로 된다).
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (this.open && !this.root.contains(event.target as Node)) this.setOpen(null);
      },
      true,
    );
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && this.open) {
        event.preventDefault();
        this.setOpen(null);
      }
    });
  }

  /** 지금 펼쳐진 메뉴 (없으면 null) */
  get opened(): string | null {
    return this.open;
  }

  setOpen(id: string | null): void {
    this.open = id;
    for (const [key, parts] of this.items) {
      const isOpen = key === id;
      parts.panel.hidden = !isOpen;
      parts.item.classList.toggle('is-open', isOpen);
      parts.button.setAttribute('aria-expanded', String(isOpen));
    }
  }

  /**
   * 하위 항목을 흑백으로 잠근다 (2026-10-26, 오늘 이미 이용한 카지노). 눌러도 아무 일도 없고,
   * 마우스를 올리면 이유가 뜬다. reason 이 비면 푼다.
   */
  setItemDisabled(label: string, reason = ''): void {
    const row = this.rows.get(label);
    if (!row) return;
    row.classList.toggle('is-day-locked', Boolean(reason));
    row.setAttribute('aria-disabled', String(Boolean(reason)));
    if (reason) {
      row.dataset.lockTip = reason;
      row.setAttribute('aria-description', reason);
    } else {
      delete row.dataset.lockTip;
      row.removeAttribute('aria-description');
    }
  }

  /** 탐험중처럼 특정 하위 항목만 잠근다 (행은 눌러서 안내를 받을 수 있게 남긴다). */
  setItemBlocked(label: string, reason = ''): void {
    const row = this.rows.get(label);
    if (!row) return;
    row.classList.toggle('is-exploring-locked', Boolean(reason));
    row.setAttribute('aria-disabled', String(Boolean(reason)));
    if (reason) {
      row.dataset.lockTip = reason;
      row.setAttribute('aria-description', reason);
    } else {
      delete row.dataset.lockTip;
      row.removeAttribute('aria-description');
    }
  }

  /** 경기일 낮/황혼: 훈련·배틀·외출 탭을 회색으로 잠근다. 열려 있던 탭은 접는다. */
  setBlocked(ids: readonly string[]): void {
    this.blocked = new Set(ids);
    for (const [key, parts] of this.items) {
      const blocked = this.blocked.has(key);
      parts.item.classList.toggle('is-blocked', blocked);
      parts.button.setAttribute('aria-disabled', String(blocked));
    }
    if (this.open && this.blocked.has(this.open)) this.setOpen(null);
  }

  private buildEntry(entry: MenuEntry): HTMLElement {
    const item = el('div', 'home-menu-item');
    item.dataset.menu = entry.id;
    const button = el('button', 'home-menu-button', entry.label);
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => {
      if (this.blocked.has(entry.id)) {
        this.onBlocked?.(entry.id);
        return;
      }
      if (entry.direct) {
        this.setOpen(null);
        this.onSelect?.(entry.id, entry.label);
        return;
      }
      this.setOpen(this.open === entry.id ? null : entry.id);
    });

    if (entry.direct) {
      item.append(button);
      this.items.set(entry.id, { item, button, panel: el('div', '') });
      return item;
    }

    // 하위 메뉴: 위쪽 N칸 + 아래 테두리를 잘라 둔 그림 한 장. 높이(원본 px)는 CSS 변수로 넘긴다.
    const rows = Math.min(entry.items.length, MAX_ROWS);
    const panel = el('div', 'home-menu-panel');
    panel.hidden = true;
    panel.style.setProperty('--sky-cut', String(ROW_CUT[rows]));
    useSkyPanelArt(panel, rows);
    entry.items.slice(0, rows).forEach((label, i) => {
      const row = el('button', 'home-menu-row', label);
      row.type = 'button';
      row.dataset.item = label;
      this.rows.set(label, row);
      // 첫 칸은 그림에 선택(진한 파랑)으로 그려져 있어 흰 글자, 나머지는 짙은 파랑 (README)
      if (i === 0) row.classList.add('is-first');
      // 준비중 칸은 누를 것이 없다는 뜻으로 화살표 커서를 쓴다
      if (SOON.has(label)) row.classList.add('is-soon');
      // 기능이 연결된 칸만 메뉴를 접고 알린다. 준비중은 무반응이다.
      row.addEventListener('click', () => {
        if (!this.onSelect || !ACTIONABLE.has(label)) return;
        // 흑백으로 잠긴 칸(오늘 이용한 카지노)은 눌러도 반응하지 않는다
        if (row.classList.contains('is-day-locked')) return;
        this.setOpen(null);
        this.onSelect(entry.id, label);
      });
      panel.append(row);
    });
    item.append(panel, button);
    this.items.set(entry.id, { item, button, panel });
    return item;
  }
}
