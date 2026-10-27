// 운영 > 일정 (2026-10-21 사용자 지시): 지금 계절 14일 달력 (2026-10-27, 예전 21일).
// 7칸 × 2줄, 앞에 1·2주차. 칸 오른쪽 위에 작게 월~일. 일요일만 빨강, 일정 칸은 파란 테두리 + 내용, 오늘은 ▶/오늘 표시.
import { DAYS_PER_SEASON, DAYS_PER_WEEK, WEEKS_PER_SEASON, seasonNameOf, weekdayOf, yearOf } from '../app/gameTime';
import { seasonPhase, type ScheduleEvent } from '../app/schedule';
import type { CareerSaveV1 } from '../shared/types';
import { el } from './dom';
import './scheduleScreen.css';

export interface ScheduleScreenOptions {
  career: CareerSaveV1;
  events: ScheduleEvent[];
  /** [나가기]·Esc (턴을 쓰지 않는다) */
  onExit: () => void;
}


/** '주니어리그 1차전' → ['주니어리그', '1차전'], '친선전 · 이름' → ['친선전', '이름'] */
function splitEventLabel(label: string): [string, string] {
  const dot = label.indexOf(' · ');
  if (dot > 0) return [label.slice(0, dot), label.slice(dot + 3)];
  const at = label.lastIndexOf(' ');
  return at > 0 ? [label.slice(0, at), label.slice(at + 1)] : [label, ''];
}

export class ScheduleScreen {
  readonly root = el('div', 'schedule-screen');
  private readonly eventsByDay = new Map<number, ScheduleEvent[]>();

  constructor(private readonly options: ScheduleScreenOptions) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '일정');
    // 바깥(어두운 배경)을 누르면 닫는다. 패널 안쪽 클릭은 무시.
    this.root.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      if (event.target === this.root) this.options.onExit();
    });
    this.root.addEventListener('wheel', (event) => event.stopPropagation());
    for (const event of options.events) {
      const list = this.eventsByDay.get(event.day) ?? [];
      list.push(event);
      this.eventsByDay.set(event.day, list);
    }
    this.render();
  }

  show(): void {
    if (this.root.isConnected) return;
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.root.querySelector<HTMLElement>('[data-action="exit"]')?.focus({ preventScroll: true });
  }

  close(): void {
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
  }

  /** 리그 데이터가 뒤늦게 오면 친선전 상대 이름만 다시 그린다 (로딩 막 없이 바로 뜨게, 2026-10-22). */
  setEvents(events: ScheduleEvent[]): void {
    this.options.events = events;
    this.eventsByDay.clear();
    for (const event of events) {
      const list = this.eventsByDay.get(event.day) ?? [];
      list.push(event);
      this.eventsByDay.set(event.day, list);
    }
    if (this.root.isConnected) this.render();
  }

  /** probe·디버그용 */
  state(): { season: string; day: number; events: number; today: number } {
    return {
      season: seasonNameOf(this.options.career.player.season),
      day: this.options.career.player.day,
      events: this.options.events.length,
      today: this.options.career.player.day,
    };
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.options.onExit();
  };

  private render(): void {
    this.root.replaceChildren(this.buildPanel());
  }

  /** 화면의 70% 크기 흰 팝업. 박스 화면처럼 밝은 회보라 바탕 + 초록 사선. */
  private buildPanel(): HTMLElement {
    const panel = el('section', 'schedule-panel');
    panel.setAttribute('role', 'document');
    panel.addEventListener('pointerdown', (event) => event.stopPropagation());
    panel.append(this.buildDeco(), this.buildHead(), this.buildBoard(), this.buildLegend());
    return panel;
  }

  /** 박스 화면의 왼쪽 위 초록 사선 장식 */
  private buildDeco(): HTMLElement {
    return el('div', 'schedule-deco');
  }

  private buildHead(): HTMLElement {
    const player = this.options.career.player;
    const season = seasonNameOf(player.season);
    const head = el('header', 'schedule-head');
    const title = el('div', 'schedule-title-wrap');
    // 맨 위 왼쪽에 크게 프리시즌/정규시즌 (2026-10-27 사용자 지시). 'SCHEDULE · 일정' 은 그 위 한 줄로 작게
    const phase = seasonPhase(player.season);
    const phaseEl = el('h1', `schedule-phase ${phase === '프리시즌' ? 'is-pre' : 'is-regular'}`, phase);
    phaseEl.dataset.seasonPhase = phase;
    title.append(el('p', 'schedule-kicker', 'SCHEDULE · 일정'), phaseEl);
    const meta = el('div', 'schedule-meta');
    const line = el('p', 'schedule-meta-line');
    line.append(
      el('b', 'schedule-season', `${yearOf(player.season)}년차 · ${season}`),
      el('span', 'schedule-meta-sub', `${WEEKS_PER_SEASON}주 · ${DAYS_PER_SEASON}일`),
    );
    const today = el('p', 'schedule-today');
    if (player.day >= 1 && player.day <= DAYS_PER_SEASON) {
      today.append(
        el('span', 'schedule-today-arrow', '▶'),
        el('span', '', `오늘: ${player.day}일 (${weekdayOf(player.day)})`),
      );
    } else {
      today.append(el('span', 'schedule-today-arrow', '▶'), el('span', '', '오늘: 준비일'));
    }
    meta.append(line, today);
    const exit = el('button', 'schedule-exit', '나가기');
    exit.type = 'button';
    exit.dataset.action = 'exit';
    exit.addEventListener('click', () => this.options.onExit());
    head.append(title, meta, exit);
    return head;
  }

  private buildLegend(): HTMLElement {
    const legend = el('div', 'schedule-legend');
    legend.append(
      el('span', 'schedule-legend-item is-event', '파란 테두리 = 일정'),
      el('span', 'schedule-legend-item is-weekend', '빨강 = 일요일'),
      el('span', 'schedule-legend-item is-today', '▶ 오늘'),
    );
    return legend;
  }

  private buildBoard(): HTMLElement {
    const board = el('div', 'schedule-board');
    for (let week = 0; week < WEEKS_PER_SEASON; week += 1) {
      const row = el('section', 'schedule-week');
      const label = el('div', 'schedule-week-label');
      label.append(
        el('span', 'schedule-week-ko', `${week + 1}주차`),
        el('span', 'schedule-week-en', `WEEK ${week + 1}`),
      );
      const days = el('div', 'schedule-days');
      for (let index = 0; index < 7; index += 1) {
        days.append(this.buildDay(week * DAYS_PER_WEEK + index + 1));
      }
      row.append(label, days);
      board.append(row);
    }
    return board;
  }

  private buildDay(day: number): HTMLElement {
    const weekday = weekdayOf(day);
    const weekend = weekday === '일';
    const events = this.eventsByDay.get(day) ?? [];
    const today = this.options.career.player.day === day;
    // 부전승(bye)은 글자만 — 일정 칸 테두리를 두르지 않는다 (2026-10-27)
    const hasEvent = events.some((event) => event.kind !== 'bye' && !event.muted);
    // 리그에 나가지 않는 시즌의 경기는 흑백 (2026-10-27)
    const muted = events.length > 0 && events.every((event) => event.muted);
    const cell = el(
      'div',
      `schedule-day${weekend ? ' is-weekend' : ''}${hasEvent ? ' is-event' : ''}${muted ? ' is-muted' : ''}${today ? ' is-today' : ''}`,
    );
    cell.dataset.day = String(day);
    if (weekend) cell.dataset.weekend = 'true';
    if (today) cell.dataset.today = 'true';

    const head = el('div', 'schedule-day-head');
    const number = el('span', 'schedule-day-number');
    if (today) number.append(el('span', 'schedule-today-arrow', '▶'));
    number.append(el('span', '', String(day)));
    head.append(number, el('span', 'schedule-weekday', weekday));

    const list = el('div', 'schedule-events');
    for (const event of events) {
      // 날짜 칸 글자는 세로 두 줄로 크게 (2026-10-22 사용자 지시)
      const [line1, line2] = splitEventLabel(event.label);
      const item = el('div', `schedule-event is-${event.kind}${event.muted ? ' is-muted' : ''}`);
      item.append(el('span', 'schedule-event-line', line1));
      if (line2) item.append(el('span', 'schedule-event-line', line2));
      list.append(item);
    }
    cell.append(head, list);
    return cell;
  }
}
