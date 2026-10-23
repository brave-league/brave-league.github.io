// 운영 > 순위표 (2026-10-22, A안 클래식 표).
// 5개 리그 탭 · 내 순위 띠 · 순위/트레이너/승-무-패/승점/변동/최근 5경기.
// 데이터는 src/app/standings.ts — 리그 루프(2단계)가 career.league.standings 를 채우면 그대로 반영된다.
import { ASSET_BASE } from '../assets/roster';
import {
  buildStandings,
  hasAnyResult,
  playerLeague,
  standingsRoundLabel,
  type FormResult,
  type StandingsPlayer,
  type StandingsTeam,
} from '../app/standings';
import { LEAGUE_KO, type LeagueId, type LeagueSettings } from '../app/league';
import type { CareerSaveV1 } from '../shared/types';
import { el } from './dom';
import './standingsScreen.css';

export interface StandingsScreenOptions {
  career: CareerSaveV1;
  settings: LeagueSettings;
  playerTrainer: StandingsPlayer;
  onExit: () => void;
}

const LEAGUE_ORDER: LeagueId[] = ['junior', 'super', 'hyper', 'master', 'brave'];
const LEAGUE_COLORS: Record<LeagueId, string> = {
  junior: '#2e9e4f',
  super: '#2f7fd8',
  hyper: '#e06b1c',
  master: '#8a4fd6',
  brave: '#d4af37',
};

export class StandingsScreen {
  readonly root = el('div', 'standings-screen');
  private league: LeagueId;

  constructor(private readonly options: StandingsScreenOptions) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '순위표');
    this.root.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      if (event.target === this.root) this.options.onExit();
    });
    this.root.addEventListener('wheel', (event) => event.stopPropagation());
    this.league = playerLeague(options.career);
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

  /** probe·디버그용 */
  state(): { league: LeagueId; players: number; teams: number; playerRank: number | null } {
    const teams = this.teamsFor(this.league);
    const me = teams.find((team) => team.player);
    return { league: this.league, players: teams.length, teams: teams.length, playerRank: me?.rank ?? null };
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.options.onExit();
  };

  private teamsFor(league: LeagueId): StandingsTeam[] {
    return buildStandings(this.options.career, this.options.settings, league, this.options.playerTrainer);
  }

  private render(): void {
    const panel = el('section', 'standings-panel');
    panel.addEventListener('pointerdown', (event) => event.stopPropagation());
    panel.append(this.buildHead(), this.buildTabs(), this.buildBody());
    this.root.replaceChildren(panel);
  }

  private buildHead(): HTMLElement {
    const head = el('header', 'standings-head');
    const title = el('div', 'standings-title-wrap');
    title.append(el('p', 'standings-kicker', 'STANDINGS'), el('h1', 'standings-title', '순위표'));
    const center = el('div', 'standings-round');
    center.append(
      el('b', 'standings-league', LEAGUE_KO[this.league]),
      el('span', '', `${standingsRoundLabel(this.options.career)} · 승점 3/1/0`),
    );
    const exit = el('button', 'standings-exit', '나가기');
    exit.type = 'button';
    exit.dataset.action = 'exit';
    exit.addEventListener('click', () => this.options.onExit());
    head.append(title, center, exit);
    return head;
  }

  private buildTabs(): HTMLElement {
    const tabs = el('nav', 'standings-tabs');
    for (const league of LEAGUE_ORDER) {
      const count = this.teamsFor(league).length;
      const tab = el('button', `standings-tab${league === this.league ? ' is-active' : ''}`);
      tab.type = 'button';
      tab.style.setProperty('--league-color', LEAGUE_COLORS[league]);
      tab.append(
        el('span', 'standings-tab-dot'),
        el('span', '', LEAGUE_KO[league]),
        el('span', 'standings-tab-count', String(count)),
      );
      tab.addEventListener('click', () => {
        if (this.league === league) return;
        this.league = league;
        this.render();
      });
      tabs.append(tab);
    }
    return tabs;
  }

  private buildBody(): HTMLElement {
    const body = el('div', 'standings-body');
    const teams = this.teamsFor(this.league);
    const me = teams.find((team) => team.player) ?? null;
    body.append(this.buildStrip(me));
    if (!hasAnyResult(teams)) {
      body.append(el('p', 'standings-empty', '아직 이 리그 경기가 없습니다 — 날짜가 넘어가면 CPU 경기가 자동으로 반영됩니다.'));
    }
    const scroll = el('div', 'standings-scroll');
    scroll.append(this.buildTable(teams));
    body.append(scroll);
    if (me) body.append(el('p', 'standings-note', '내 경기는 직접 치면 반영됩니다.'));
    return body;
  }

  private buildStrip(me: StandingsTeam | null): HTMLElement {
    const strip = el('div', 'standings-me');
    if (!me) {
      strip.append(el('span', 'standings-me-empty', '이 리그에는 내 팀이 없습니다.'));
      return strip;
    }
    strip.append(
      el('span', 'standings-me-badge', '나'),
      el('b', '', `${me.name} · ${me.rank}위`),
      el('span', '', `· 승점 ${me.points} (${me.wins}-${me.draws}-${me.losses})`),
      this.changeEl(me),
    );
    const form = el('span', 'standings-me-form');
    form.append(this.formEl(me.form));
    strip.append(form);
    return strip;
  }

  private buildTable(teams: StandingsTeam[]): HTMLElement {
    const table = el('div', 'standings-table');
    const head = el('div', 'standings-thead');
    for (const text of ['순위', '트레이너', '승-무-패', '승점', '변동', '최근 5']) {
      head.append(el('span', '', text));
    }
    table.append(head);
    for (const team of teams) {
      const row = el('div', `standings-row${team.player ? ' is-me' : ''}`);
      const rank = el(
        'span',
        `standings-rank${team.rank === 1 ? ' is-gold' : team.rank === 2 ? ' is-silver' : team.rank === 3 ? ' is-bronze' : ''}`,
        String(team.rank),
      );
      const who = el('span', 'standings-who');
      who.append(this.faceEl(team));
      const name = el('span', 'standings-name');
      name.append(document.createTextNode(team.name));
      if (team.player) name.append(el('span', 'standings-me-badge', '나'));
      who.append(name);
      const wdl = el('span', 'standings-wdl', `${team.wins}-${team.draws}-${team.losses}`);
      const pts = el('span', 'standings-pts', String(team.points));
      const chg = el('span', 'standings-chg-cell');
      chg.append(this.changeEl(team));
      const form = el('span', 'standings-form-cell');
      form.append(this.formEl(team.form));
      row.append(rank, who, wdl, pts, chg, form);
      table.append(row);
    }
    return table;
  }

  private faceEl(team: StandingsTeam): HTMLElement {
    const face = el('span', 'standings-face');
    face.style.setProperty('--team-color', team.color);
    const fallback = () => {
      face.replaceChildren(document.createTextNode(team.name.slice(0, 1) || '?'));
    };
    if (team.image) {
      const img = document.createElement('img');
      img.src = team.player ? team.image : `${ASSET_BASE}${team.image}?v=${Date.now()}`;
      img.alt = team.name;
      img.draggable = false;
      img.addEventListener('error', fallback);
      face.append(img);
    } else {
      fallback();
    }
    return face;
  }

  private changeEl(team: StandingsTeam): HTMLElement {
    const span = el('span', 'standings-chg');
    if (team.previousRank === null) {
      span.classList.add('is-same');
      span.textContent = '–';
      return span;
    }
    const delta = team.previousRank - team.rank;
    if (delta > 0) {
      span.classList.add('is-up');
      span.textContent = `▲${delta}`;
    } else if (delta < 0) {
      span.classList.add('is-down');
      span.textContent = `▼${-delta}`;
    } else {
      span.classList.add('is-same');
      span.textContent = '–';
    }
    return span;
  }

  private formEl(form: FormResult[]): HTMLElement {
    const wrap = el('span', 'standings-form');
    for (const result of form) {
      wrap.append(el('i', `is-${result.toLowerCase()}`));
    }
    return wrap;
  }
}
