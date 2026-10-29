// 배틀 > 타이틀 매치 화면 (2026-10-21, 규칙 src/app/titleMatch.ts). 1280×720 한 장, 배경 자료/ui/타이틀매치/02_charcoal_blue.png → ui/title/title-bg.png.
// 목록: 맨 위 '타이틀 매치 · 봄'(지금 계절) / [★1]~[★5] 탭(기본 ★1) / 카드 세로 나열(스크롤, 스크롤바 숨김) / 오른쪽 위 [나가기]
//   카드(사용자가 고른 A안): ★ · 제목 · 형식 태그 · 규정 / 설명 / 등장 포켓몬 얼굴+경기 레벨(박스 아이콘은 종마다 크기가 들쭉날쭉해 초상화) / 보상(클리어했으면 '연습 경기') · 클리어 메달(오른쪽 위)
// 상세(카드를 누르면): 그 매치만 크게 — 상대 초상화·Lv(경기 레벨) · 규정 · 설명, 아래 내 목장 포켓몬 출전 선택
//   규정에 안 맞는 포켓몬은 회색(이유 표시)으로 못 고르고, 최대 playerCount 마리까지 고른 순서대로 나간다. [뒤로] → 목록, [출전 (n/N)].
// Esc: 상세 → 목록, 목록 → 나가기.
import { ASSET_BASE, portraitUrl, type RosterEntry } from '../assets/roster';
import { ownedStats } from '../app/career';
import { canParticipate, participationBlockReason } from '../app/fatigue';
import {
  battleLevel,
  ineligibleReason,
  isCleared,
  kindText,
  matchesFor,
  rewardOf,
  ruleTexts,
} from '../app/titleMatch';
import type { TitleMatch } from '../app/titleMatchData';
import type { Tactics } from '../game/tactics';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { turnCostIcon } from './battleLobby';
import { el } from './dom';
import { fatigueGauge } from './fatigueGauge';
import { tacticsButtonFor } from './tacticsDialog';
import './titleMatchScreen.css';

export interface TitleMatchScreenOptions {
  matches: TitleMatch[];
  /** 지금 계절 이름 (봄·여름·가을·겨울) */
  season: string;
  career: CareerSaveV1;
  /** 목장 포켓몬 (출전 후보, 목장 순서) */
  party: OwnedPokemon[];
  byKey: Map<string, RosterEntry>;
  /** 카드의 [작전] 저장. 실패하면 던진다. */
  onChangeTactics: (monId: string, tactics: Tactics) => Promise<void>;
  /** [출전]: 배틀을 시작한다. 오류를 던지면 화면에 보여 준다. */
  onStart: (match: TitleMatch, ids: string[]) => Promise<void>;
  /** [나가기]·Esc (턴은 쓰지 않는다) */
  onExit: () => void;
}

const stars = (n: number): string => '★'.repeat(n);
const gold = (n: number): string => `${n.toLocaleString('ko-KR')} G`;

/** 화면 테마 (2026-10-21): dark = 02_charcoal_blue(기본), light = 08_monochrome 밝은 테마 후보 */
export type TitleTheme = 'dark' | 'light';

export class TitleMatchScreen {
  /** 새로 여는 화면의 테마 (probe·비교용으로 바꿀 수 있다) */
  static theme: TitleTheme = 'dark';
  readonly root = el('div', 'title-screen');
  private stars = 1;
  private match: TitleMatch | null = null;
  private selected: string[] = [];
  private busy = false;
  private error = '';
  private listScroll = 0;

  constructor(private readonly options: TitleMatchScreenOptions) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '타이틀 매치');
    const theme = TitleMatchScreen.theme;
    this.root.dataset.theme = theme;
    this.root.style.setProperty('--title-bg', `url("${ASSET_BASE}ui/title/${theme === 'light' ? 'title-bg-light' : 'title-bg'}.png")`);
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('wheel', (event) => event.stopPropagation());
    this.render();
  }

  show(): void {
    if (this.root.isConnected) return;
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
  }

  close(): void {
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
  }

  /** probe·디버그용 */
  state(): { stars: number; match: string | null; selected: string[]; busy: boolean } {
    return { stars: this.stars, match: this.match?.id ?? null, selected: [...this.selected], busy: this.busy };
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape' || this.busy) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.match) this.back();
    else this.options.onExit();
  };

  private back(): void {
    this.match = null;
    this.selected = [];
    this.error = '';
    this.render();
  }

  private render(): void {
    const keepScroll = this.root.querySelector('.title-list')?.scrollTop;
    if (keepScroll !== undefined) this.listScroll = keepScroll;
    const exit = el('button', 'title-exit', '나가기');
    exit.type = 'button';
    exit.dataset.action = 'exit';
    exit.disabled = this.busy;
    exit.addEventListener('click', () => {
      if (!this.busy) this.options.onExit();
    });
    const heading = el('h1', 'title-heading');
    heading.append(el('span', '', '타이틀 매치'), el('span', 'title-heading-dot', '·'), el('span', 'title-heading-season', this.options.season));
    this.root.replaceChildren(heading, exit, this.match ? this.renderDetail(this.match) : this.renderList());
    const list = this.root.querySelector<HTMLElement>('.title-list');
    if (list) list.scrollTop = this.listScroll;
  }

  // ---- 목록 ----

  private renderList(): HTMLElement {
    const wrap = el('div', 'title-browse');
    const tabs = el('div', 'title-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const n of [1, 2, 3, 4, 5]) {
      const tab = el('button', `title-tab${n === this.stars ? ' is-active' : ''}`, `★${n}`);
      tab.type = 'button';
      tab.dataset.stars = String(n);
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(n === this.stars));
      tab.addEventListener('click', () => {
        if (this.stars === n) return;
        this.stars = n;
        this.listScroll = 0;
        const old = this.root.querySelector<HTMLElement>('.title-list');
        if (old) old.scrollTop = 0;
        this.render();
      });
      tabs.append(tab);
    }
    const list = el('div', 'title-list');
    const matches = matchesFor(this.options.matches, this.options.season, this.stars);
    if (matches.length === 0) list.append(el('p', 'title-empty', '이 난이도의 타이틀 매치가 없습니다.'));
    for (const match of matches) list.append(this.card(match));
    wrap.append(tabs, list);
    return wrap;
  }

  private card(match: TitleMatch): HTMLElement {
    const cleared = isCleared(this.options.career, match.id);
    const card = el('button', `title-card${cleared ? ' is-cleared' : ''}`);
    card.type = 'button';
    card.dataset.match = match.id;
    const head = el('div', 'title-card-head');
    head.append(
      el('span', 'title-stars', stars(match.stars)),
      el('strong', 'title-name', match.name),
      el('span', 'title-kind', kindText(match)),
    );
    const rules = ruleTexts(match.rules);
    head.append(el('span', 'title-rule', rules.length > 0 ? rules.join(' · ') : '제한 없음'));
    const desc = el('p', 'title-desc', match.desc);
    const foot = el('div', 'title-card-foot');
    const mons = el('div', 'title-mons');
    for (const member of match.team) {
      const entry = this.options.byKey.get(member.species);
      if (!entry) continue;
      // 얼굴 밑에 경기 레벨 (레벨 고정·Lv.50 보정 뒤, 2026-10-21 사용자 지시)
      const mon = el('span', 'title-mon-cell');
      const img = document.createElement('img');
      img.className = 'title-mon-icon';
      img.alt = entry.ko;
      img.draggable = false;
      img.src = portraitUrl(entry, member.shiny, member.gender === 'female');
      mon.append(img, el('span', 'title-mon-lv', `Lv.${battleLevel(member.level, match.rules)}`));
      mons.append(mon);
    }
    const reward = el('span', 'title-reward', cleared ? '연습 경기' : gold(rewardOf(match)));
    foot.append(mons, reward);
    card.append(head, desc, foot);
    if (cleared) {
      const medal = document.createElement('img');
      medal.className = 'title-medal';
      medal.src = `${ASSET_BASE}ui/title/medal.png`;
      medal.alt = '클리어';
      medal.draggable = false;
      card.append(medal);
    }
    card.addEventListener('click', () => {
      if (this.busy) return;
      const list = this.root.querySelector<HTMLElement>('.title-list');
      this.listScroll = list?.scrollTop ?? 0;
      this.match = match;
      this.selected = [];
      this.error = '';
      this.render();
    });
    return card;
  }


  // ---- 상세 · 출전 선택 ----

  private renderDetail(match: TitleMatch): HTMLElement {
    const cleared = isCleared(this.options.career, match.id);
    const wrap = el('div', 'title-detail');
    wrap.dataset.match = match.id;

    const info = el('section', `title-info${cleared ? ' is-cleared' : ''}`);
    const top = el('div', 'title-info-top');
    const name = el('h2', 'title-info-name');
    name.append(turnCostIcon(), el('span', '', match.name));
    top.append(el('span', 'title-stars', stars(match.stars)), name, el('span', 'title-kind', kindText(match)));
    if (cleared) {
      const medal = document.createElement('img');
      medal.className = 'title-info-medal';
      medal.src = `${ASSET_BASE}ui/title/medal.png`;
      medal.alt = '클리어';
      top.append(medal);
    }
    const rules = ruleTexts(match.rules);
    const meta = el('p', 'title-info-meta');
    meta.append(
      el('span', 'title-rule', `규정: ${rules.length > 0 ? rules.join(' · ') : '제한 없음'}`),
      el('span', 'title-reward', cleared ? '연습 경기 (보상 없음)' : `첫 클리어 보상 ${gold(rewardOf(match))} + 경험치`),
    );
    const foes = el('div', 'title-foes');
    for (const member of match.team) {
      const entry = this.options.byKey.get(member.species);
      if (!entry) continue;
      const foe = el('div', 'title-foe');
      const img = document.createElement('img');
      img.src = portraitUrl(entry, member.shiny, member.gender === 'female');
      img.alt = '';
      img.draggable = false;
      foe.append(img, el('strong', '', entry.ko), el('span', '', `Lv.${battleLevel(member.level, match.rules)}`));
      foes.append(foe);
    }
    info.append(top, meta, el('p', 'title-info-desc', match.desc), foes);

    const pick = el('section', 'title-pick');
    pick.append(el('p', 'title-pick-lead', `출전 포켓몬 (최대 ${match.playerCount}마리, 고른 순서대로 나갑니다)`));
    const grid = el('div', 'title-party');
    for (const mon of this.options.party) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      const ruleReason = ineligibleReason(entry, mon, match.rules);
      const fatigueReason = canParticipate(mon) ? null : participationBlockReason(mon);
      const reason = [ruleReason, fatigueReason].filter(Boolean).join(' · ') || null;
      const order = this.selected.indexOf(mon.id);
      // [작전] 버튼을 카드 안에 넣어야 해서 <button> 대신 role=button 으로 만든다 (2026-10-25).
      const card = el('div', `title-mon${order >= 0 ? ' is-selected' : ''}${reason ? ' is-blocked' : ''}`);
      card.dataset.id = mon.id;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      if (reason) card.setAttribute('aria-disabled', 'true');
      const face = el('span', 'title-mon-face');
      const img = document.createElement('img');
      img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      face.append(img);
      if (order >= 0) face.append(el('span', 'title-mon-order', String(order + 1)));
      const text = el('span', 'title-mon-text');
      const level = battleLevel(mon.level, match.rules);
      text.append(
        el('strong', '', mon.nickname || entry.ko),
        el('span', '', level !== mon.level ? `Lv.${mon.level} → ${level}` : `Lv.${mon.level}`),
        el('span', reason ? 'title-mon-reason' : 'title-mon-hp', reason ?? `HP ${ownedStats(entry, { ...mon, level }).hp}`),
        fatigueGauge(mon),
      );
      // [작전]은 카드 안 오른쪽 끝에 둔다 — 이름/HP 는 text 가 줄어들며 말줄임된다.
      card.append(face, text, tacticsButtonFor(mon, mon.nickname || entry.ko, this.options.onChangeTactics));
      card.addEventListener('click', (event) => {
        if ((event.target as HTMLElement).closest('.tactics-open')) return;
        this.toggle(mon.id, reason, match);
      });
      card.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if ((event.target as HTMLElement).closest('.tactics-open')) return;
        event.preventDefault();
        this.toggle(mon.id, reason, match);
      });
      grid.append(card);
    }
    if (grid.childElementCount === 0) grid.append(el('p', 'title-empty', '목장에 포켓몬이 없습니다.'));
    pick.append(grid);
    if (this.error) pick.append(el('p', 'title-error', this.error));

    const foot = el('div', 'title-foot');
    const back = el('button', 'title-button', '뒤로');
    back.type = 'button';
    back.dataset.action = 'back';
    back.disabled = this.busy;
    back.addEventListener('click', () => {
      if (!this.busy) this.back();
    });
    const start = el('button', 'title-button is-primary', this.busy ? '불러오는 중…' : `출전 (${this.selected.length}/${match.playerCount})`);
    start.type = 'button';
    start.dataset.action = 'start';
    start.disabled = this.busy || this.selected.length === 0;
    start.addEventListener('click', () => void this.start(match));
    foot.append(back, start);
    wrap.append(info, pick, foot);
    return wrap;
  }

  private toggle(id: string, reason: string | null, match: TitleMatch): void {
    if (this.busy) return;
    if (reason) {
      this.error = `이 매치에 나갈 수 없습니다 (${reason}).`;
      this.render();
      return;
    }
    const index = this.selected.indexOf(id);
    if (index >= 0) {
      this.selected.splice(index, 1);
      this.error = '';
    } else if (this.selected.length >= match.playerCount) {
      this.error = `이 매치는 최대 ${match.playerCount}마리까지 나갈 수 있습니다.`;
    } else {
      this.selected.push(id);
      this.error = '';
    }
    this.render();
  }

  private async start(match: TitleMatch): Promise<void> {
    if (this.busy || this.selected.length === 0) return;
    this.busy = true;
    this.error = '';
    this.render();
    try {
      await this.options.onStart(match, [...this.selected]);
    } catch (error) {
      console.error('타이틀 매치를 시작하지 못했습니다', error);
      this.busy = false;
      this.error = error instanceof Error ? error.message : '타이틀 매치를 시작하지 못했습니다.';
      this.render();
    }
  }
}
