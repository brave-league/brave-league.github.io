// 리그 로스터 등록 화면 (2026-10-27, 규칙 src/app/leagueEntry.ts, 자료/계획/계획쓰.txt).
// - 왼쪽: [목장]/[박스] 탭으로 나눈 포켓몬 카드. 누르면 로스터(6) → 벤치(3) 순서로 채운다. 다시 누르면 뺀다.
// - 오른쪽: 로스터 6칸 · 벤치 3칸 (칸을 누르면 뺀다), '정규시즌 동안 박스에 들어갈 수 없습니다' 경고.
// - [등록하기]: 박스에서 고른 포켓몬은 목장으로 나온다 (목장 자리가 모자라면 안내).
import { portraitUrl, type RosterEntry } from '../assets/roster';
import { BENCH_SIZE, ROSTER_SIZE, rosterNeed } from '../app/leagueEntry';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import './leagueRosterScreen.css';

type Tab = 'ranch' | 'box';

export interface LeagueRosterOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  /** 예: '슈퍼 리그' */
  leagueName: string;
  /** 지금 등급의 목장 수용량 (로스터+벤치는 이만큼까지) */
  capacity: number;
  /** 맨 위 안내 */
  notice?: string;
  /** 강제로 열렸다 (닫기 없음) */
  forced?: boolean;
  /** 등록. 실패하면 던진다 (메시지가 화면에 보인다) */
  onRegister: (roster: string[], bench: string[]) => Promise<void>;
  onClose: () => void;
}

export class LeagueRosterScreen {
  readonly root: HTMLElement;
  private tab: Tab = 'ranch';
  private roster: string[] = [];
  private bench: string[] = [];
  private busy = false;
  private message = '';

  constructor(private readonly options: LeagueRosterOptions) {
    // 지난 로스터가 있으면(이 기능 전 세이브는 지금 스쿼드) 미리 채워 둔다
    const entry = options.career.leagueEntry;
    const owned = new Set(options.career.owned.map((mon) => mon.id));
    if (entry?.roster.length) {
      this.roster = entry.roster.filter((id) => owned.has(id)).slice(0, ROSTER_SIZE);
      this.bench = entry.bench.filter((id) => owned.has(id) && !this.roster.includes(id)).slice(0, BENCH_SIZE);
    }
    this.root = el('div', 'roster-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '리그 로스터 등록');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.render();
  }

  /** 미리 고를 포켓몬 (이 기능 전 세이브: 지금 리그 스쿼드) */
  preset(ids: string[]): void {
    const owned = new Set(this.options.career.owned.map((mon) => mon.id));
    const list = [...new Set(ids)].filter((id) => owned.has(id));
    this.roster = list.slice(0, ROSTER_SIZE);
    this.bench = list.slice(ROSTER_SIZE, ROSTER_SIZE + BENCH_SIZE);
    this.render();
  }

  show(): void {
    document.body.append(this.root);
  }

  close(): void {
    if (!this.root.isConnected) return;
    this.root.remove();
    this.options.onClose();
  }

  state(): { tab: Tab; roster: string[]; bench: string[]; message: string } {
    return { tab: this.tab, roster: [...this.roster], bench: [...this.bench], message: this.message };
  }

  private get need(): { roster: number; bench: number } {
    return rosterNeed(this.options.career.owned.length, this.options.capacity);
  }

  private isExploring(id: string): boolean {
    const career = this.options.career;
    const mon = career.owned.find((entry) => entry.id === id);
    return Boolean(mon?.exploring || career.explorations?.some((state) => state.monId === id));
  }

  private monsOf(tab: Tab): OwnedPokemon[] {
    const career = this.options.career;
    const byId = new Map(career.owned.map((mon) => [mon.id, mon]));
    const ids = tab === 'ranch' ? career.party : career.boxes.flat().filter(Boolean);
    return ids.map((id) => byId.get(id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
  }

  private toggle(id: string): void {
    if (this.busy) return;
    this.message = '';
    if (this.roster.includes(id)) this.roster = this.roster.filter((entry) => entry !== id);
    else if (this.bench.includes(id)) this.bench = this.bench.filter((entry) => entry !== id);
    else if (this.roster.length < this.need.roster) this.roster.push(id);
    else if (this.bench.length < this.need.bench) this.bench.push(id);
    else this.message = '로스터와 벤치가 가득 찼습니다. 뺄 포켓몬을 먼저 눌러 주세요.';
    this.render();
  }

  private nameOf(mon: OwnedPokemon): string {
    return mon.nickname || this.options.byKey.get(mon.speciesKey)?.ko || '포켓몬';
  }

  private face(mon: OwnedPokemon, className: string): HTMLElement {
    const wrap = el('span', className);
    const entry = this.options.byKey.get(mon.speciesKey);
    if (entry) {
      const img = document.createElement('img');
      img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      wrap.append(img);
    }
    return wrap;
  }

  private render(): void {
    const career = this.options.career;
    const byId = new Map(career.owned.map((mon) => [mon.id, mon]));
    const panel = el('section', 'roster-panel');

    const head = el('header', 'roster-head');
    head.append(el('h2', 'roster-title', '리그 로스터 등록'), el('span', 'roster-league', this.options.leagueName));
    panel.append(head);
    if (this.options.notice) panel.append(el('p', 'roster-notice', this.options.notice));

    const body = el('div', 'roster-body');
    // 왼쪽: 목장/박스 탭 + 카드
    const left = el('div', 'roster-left');
    const tabs = el('nav', 'roster-tabs');
    for (const [id, label] of [['ranch', '목장'], ['box', '박스']] as [Tab, string][]) {
      const button = el('button', `roster-tab${this.tab === id ? ' is-active' : ''}`, `${label} ${this.monsOf(id).length}`);
      button.type = 'button';
      button.dataset.tab = id;
      button.addEventListener('click', () => {
        this.tab = id;
        this.render();
      });
      tabs.append(button);
    }
    const grid = el('div', 'roster-grid');
    const mons = this.monsOf(this.tab);
    if (mons.length === 0) grid.append(el('p', 'roster-empty', this.tab === 'box' ? '박스가 비어 있습니다.' : '목장에 포켓몬이 없습니다.'));
    for (const mon of mons) {
      const inRoster = this.roster.includes(mon.id);
      const inBench = this.bench.includes(mon.id);
      const exploring = this.isExploring(mon.id);
      // 탐험중·입원중도 고를 수 있다 (2026-10-27, 그날 경기에는 못 나간다)
      const card = el('button', `roster-card${inRoster ? ' is-roster' : ''}${inBench ? ' is-bench' : ''}`);
      card.type = 'button';
      card.dataset.id = mon.id;
      card.append(this.face(mon, 'roster-card-face'));
      const text = el('span', 'roster-card-text');
      text.append(el('span', 'roster-card-name', this.nameOf(mon)), el('span', 'roster-card-level', exploring ? `Lv.${mon.level} · 탐험중` : (mon.hospitalTurns ?? 0) > 0 ? `Lv.${mon.level} · 입원중` : `Lv.${mon.level}`));
      card.append(text);
      if (inRoster || inBench) card.append(el('span', 'roster-card-tag', inRoster ? `로스터 ${this.roster.indexOf(mon.id) + 1}` : '벤치'));
      card.addEventListener('click', () => this.toggle(mon.id));
      grid.append(card);
    }
    left.append(tabs, grid);

    // 오른쪽: 로스터·벤치 칸
    const right = el('div', 'roster-right');
    const slots = (title: string, ids: string[], size: number, kind: string): HTMLElement => {
      const box = el('div', `roster-slots is-${kind}`);
      box.append(el('p', 'roster-slots-title', `${title} ${ids.length} / ${size}`));
      const list = el('div', 'roster-slot-list');
      for (let i = 0; i < size; i++) {
        const mon = ids[i] ? byId.get(ids[i]) : undefined;
        const slot = el('button', `roster-slot${mon ? ' is-filled' : ''}`);
        slot.type = 'button';
        slot.dataset.slot = `${kind}-${i}`;
        if (mon) {
          slot.append(this.face(mon, 'roster-slot-face'), el('span', 'roster-slot-name', this.nameOf(mon)));
          slot.title = '눌러서 빼기';
          slot.addEventListener('click', () => this.toggle(mon.id));
        } else {
          slot.append(el('span', 'roster-slot-empty', '비어 있음'));
          slot.disabled = true;
        }
        list.append(slot);
      }
      box.append(list);
      return box;
    };
    right.append(slots('로스터', this.roster, this.need.roster, 'roster'));
    if (this.need.bench > 0) right.append(slots('벤치', this.bench, this.need.bench, 'bench'));
    else right.append(el('p', 'roster-hint', `목장 수용량(${this.options.capacity}마리)이 부족해 벤치 없이 로스터만 등록합니다.`));
    right.append(
      el('p', 'roster-warn', '(해당 포켓몬들은 정규시즌 동안 박스에 들어갈 수 없습니다!)'),
      el('p', 'roster-hint', '정규 리그 경기의 스쿼드는 이 포켓몬들 중에서만 바꿀 수 있습니다. 벤치는 비워 둬도 됩니다. 박스에서 고른 포켓몬은 목장으로 옮겨집니다.'),
    );
    body.append(left, right);
    panel.append(body);

    const foot = el('footer', 'roster-foot');
    foot.append(el('p', 'roster-message', this.message));
    // 로스터만 다 채우면 된다 (벤치는 0~3, 2026-10-27). 모자라면 누를 때 무엇이 모자란지 알려 준다.
    const register = skyButton(this.busy ? '등록하는 중…' : '등록하기', 'is-primary roster-register');
    register.dataset.action = 'roster-register';
    register.disabled = this.busy;
    register.addEventListener('click', () => void this.submit());
    foot.append(register);
    if (!this.options.forced) {
      const close = skyButton('닫기', 'roster-close');
      close.dataset.action = 'roster-close';
      close.disabled = this.busy;
      close.addEventListener('click', () => this.close());
      foot.append(close);
    }
    panel.append(foot);
    this.root.replaceChildren(panel);
  }

  private async submit(): Promise<void> {
    if (this.busy) return;
    if (this.roster.length < this.need.roster) {
      this.message = `로스터를 ${this.need.roster}마리 골라 주세요. (지금 ${this.roster.length}마리)`;
      this.render();
      return;
    }
    this.busy = true;
    this.message = '';
    this.render();
    try {
      await this.options.onRegister([...this.roster], [...this.bench]);
      this.busy = false;
      this.close();
    } catch (error) {
      this.busy = false;
      this.message = error instanceof Error ? error.message : '등록하지 못했습니다.';
      this.render();
    }
  }
}
