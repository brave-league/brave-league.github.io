// 배틀팩토리 화면 (2026-10-31 사용자 결정).
// - 카지노 지하 투기장의 카드 정보 배치(초상화·특성·도구·종족값·기술)를 렌탈 3마리와 교체 화면에 쓴다.
// - VS/출전 순서는 기존 친선전 화면(FriendlyScreen)을 그대로 쓰고, 정보 제한만 friendScreen 옵션으로 준다.
// - 랭킹은 온라인 리그와 별개. 게스트는 로컬 기록만, 구글은 서버 기록(bf_*)을 함께 쓴다.
import { ASSET_BASE, portraitUrl, type RosterEntry } from '../assets/roster';
import { itemIconEl } from '../assets/itemIcon';
import {
  applyFactoryBest,
  confirmFactoryDraft,
  createFactoryDraft,
  endFactoryRun,
  factoryIntel,
  factoryMemberOf,
  factoryOf,
  healFactoryTeam,
  queueFactoryPending,
  rollFactoryOpponent,
  rollFactoryRentals,
} from '../app/factory';
import type { FactoryApi, FactoryLeaderboard, FactoryLeaderRow } from '../app/factoryApi';
import type { CareerSaveV1, FactoryRunState, FactoryState, OwnedPokemon } from '../shared/types';
import { DATA } from '../game/data';
import { abilityDescription } from '../game/abilityText';
import { el } from './dom';
import { confirmSky } from './skyDialog';
import { FriendlyScreen } from './friendlyScreen';
import './factoryScreen.css';

export interface FactoryScreenOptions {
  career: () => CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  roster: RosterEntry[];
  api: FactoryApi | null;
  signedIn: boolean;
  playerName: string;
  playerImage: string | null;
  onSave: (state: FactoryState) => Promise<void>;
  onBattle: (team: OwnedPokemon[], opponent: OwnedPokemon[], streak: number) => Promise<'W' | 'L' | 'D'>;
  onExit: () => void;
}

type View = 'hub' | 'draft' | 'swap' | 'records' | 'ranking' | 'result';

const STAT_LABEL: Array<[key: string, label: string]> = [
  ['hp', 'HP'],
  ['atk', '공'],
  ['def', '방'],
  ['spa', '특공'],
  ['spd', '특방'],
  ['spe', '스피드'],
];

export class FactoryScreen {
  readonly root = el('div', 'factory-screen');
  private view: View = 'hub';
  private tab: 'play' | 'records' | 'ranking' = 'play';
  private busy = false;
  private notice = '';
  private draft: OwnedPokemon[] = [];
  private draftFocus = '';
  private draftPicked: string[] = [];
  private swapOpponent = 0;
  private swapOwn = 0;
  private result: { streak: number; best: number; reason: 'win' | 'loss' | 'retire' | 'timeout' | 'draw'; newBest: boolean } | null = null;
  private leaderboard: FactoryLeaderboard | null = null;
  private rankingError = '';
  private boxIcons: Record<string, { shiny: boolean; female: boolean }> = {};
  private vs: FriendlyScreen | null = null;

  constructor(private readonly options: FactoryScreenOptions) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '배틀팩토리');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
  }

  show(): void {
    if (!this.root.isConnected) document.body.append(this.root);
    this.render();
    void this.loadDexIcons();
    void this.prepare();
  }

  close(): void {
    this.vs?.close();
    this.vs = null;
    this.root.remove();
  }

  private async loadDexIcons(): Promise<void> {
    try {
      const response = await fetch(`${ASSET_BASE}data/box_icons.json`);
      if (response.ok) this.boxIcons = (await response.json()) as Record<string, { shiny: boolean; female: boolean }>;
      if (this.tab === 'ranking') this.render();
    } catch {
      // 도감 아이콘이 없으면 초상화로 대체
    }
  }

  private get state(): FactoryState {
    return factoryOf(this.options.career());
  }

  private async prepare(): Promise<void> {
    const state = this.state;
    if (state.run?.phase === 'battle') {
      const run = state.run;
      // 배포로 빌드가 바뀐 경우: 같은 상대와 전투를 다시 시작하고 연승은 유지한다.
      if (run.battleBuild && run.battleBuild !== this.buildStamp()) {
        const resumed: FactoryRunState = { ...run, phase: 'vs', battleStartedAt: undefined, battleBuild: undefined };
        await this.save({ ...state, run: resumed });
        this.notice = '배포/새로고침으로 전투가 중단되어 같은 상대와 다시 시작할 수 있습니다. 연승은 유지됩니다.';
        this.render();
        return;
      }
      // 같은 빌드에서 앱이 닫혔다. 그 도전은 패배로 마감한다.
      const ended = endFactoryRun(state, run, 'timeout');
      await this.save(ended.state);
      if (run.serverRunId) void this.options.api?.end(run.serverRunId, 'timeout').catch(() => undefined);
      this.notice = '전투 도중 연결이 끊겨 도전이 종료되었습니다.';
      this.view = 'hub';
      this.tab = 'play';
      this.render();
      return;
    }
    await this.syncRemote();
    // 배틀팩토리에 들어오면 항상 메인(허브)부터 보여 준다. 진행 중인 도전은 [이어서 도전]으로 연다.
    this.render();
  }

  /** 구글 기록·진행 중 런을 로컬과 맞춘다. 실패해도 로컬 플레이는 계속한다. */
  private async syncRemote(): Promise<void> {
    const api = this.options.api;
    if (!this.options.signedIn || !api) return;
    try {
      const remote = await api.status();
      let state = this.state;
      if (remote.record && (!state.bestAt || remote.record.best > state.best || (remote.record.best === state.best && remote.record.bestAt && remote.record.bestAt < state.bestAt))) {
        state = { ...state, best: remote.record.best, bestAt: remote.record.bestAt, bestTeam: remote.record.team };
      }
      if (state.pendingBest && (!remote.record || state.pendingBest.best > remote.record.best)) {
        try {
          const team = state.pendingBest.team ?? state.bestTeam ?? [];
          const rec = await api.importBest(this.options.playerName, state.pendingBest.best, state.pendingBest.bestAt, team);
          state = { ...state, best: Math.max(state.best, rec.best), bestAt: rec.bestAt ?? state.bestAt, bestTeam: rec.team, pendingBest: null };
        } catch {
          // 다음에 다시 시도
        }
      }
      if (!state.run && remote.active) {
        // 다른 기기/이전 세션에서 남은 서버 런. 로컬에 팀이 없으므로 종료한다.
        await api.end(remote.active.runId, 'timeout').catch(() => undefined);
      }
      if (state.run && !state.run.serverRunId) {
        if (remote.active) await api.end(remote.active.runId, 'timeout').catch(() => undefined);
        try {
          const started = await api.start(this.options.playerName);
          state = { ...state, run: { ...state.run, serverRunId: started.runId } };
        } catch {
          // 오프라인
        }
      }
      if (state.best !== this.state.best || state.bestAt !== this.state.bestAt || state.pendingBest !== this.state.pendingBest || state.run?.serverRunId !== this.state.run?.serverRunId) {
        await this.save(state);
      }
    } catch {
      // 서버를 못 쓰면 로컬 기록으로 계속
    }
  }

  private async save(state: FactoryState): Promise<void> {
    try {
      await this.options.onSave(state);
    } catch (error) {
      this.notice = error instanceof Error ? error.message : '배틀팩토리 기록을 저장하지 못했습니다.';
    }
  }

  private resumeRun(run: FactoryRunState): void {
    if (run.phase === 'draft') this.openDraft(run);
    else if (run.phase === 'swap') this.openSwap(run);
    else if (run.phase === 'vs') this.openVs(run);
    else this.openHub();
  }

  private openHub(): void {
    this.vs?.close();
    this.vs = null;
    this.view = 'hub';
    this.tab = 'play';
    this.render();
  }

  private openDraft(run: FactoryRunState): void {
    this.view = 'draft';
    this.draft = run.draft ?? run.team;
    this.draftPicked = run.team.map((mon) => mon.id).filter((id) => this.draft.some((mon) => mon.id === id));
    if (!this.draftFocus) this.draftFocus = this.draft[0]?.id ?? '';
    this.render();
  }

  private openSwap(_run: FactoryRunState): void {
    this.view = 'swap';
    this.swapOpponent = 0;
    this.swapOwn = 0;
    this.render();
  }

  private openVs(run: FactoryRunState): void {
    if (!run.opponent || run.opponent.length < 3) {
      void this.nextOpponent(run);
      return;
    }
    this.vs?.close();
    this.view = 'hub';
    this.render();
    this.root.hidden = true;
    const intel = factoryIntel(run.streak);
    const members = run.opponent.map((mon) => factoryMemberOf(mon));
    const screen = new FriendlyScreen({
      career: this.options.career(),
      playerTrainer: { name: this.options.playerName, image: this.options.playerImage },
      party: run.team,
      squad: run.team,
      plan: {
        week: 1,
        league: 'brave',
        drop: 0,
        trainer: {
          id: 'factory-opponent',
          name: '배틀팩토리',
          image: null,
          color: '#f4c64e',
          startLeague: 'brave',
          rosters: { junior: [], super: [], hyper: [], master: [], brave: [] },
        },
        members,
      },
      status: { kind: 'today', week: 1, seasonName: '배틀팩토리', weekday: '' },
      series: [],
      singleMatch: true,
      hideStatus: true,
      title: '배틀팩토리',
      subtitle: `${run.streak}연승 도전 · Lv.50`,
      dateLabel: `상대 정보 ${intel.reveal} / 3 · ${run.streak}연승`,
      metaText: '3마리 출전',
      foeIntel: intel,
      pickMin: 3,
      pickMax: 3,
      byKey: this.options.byKey,
      onSquadChange: async () => undefined,
      onChangeTactics: async (monId, tactics) => {
        const current = this.state.run;
        if (!current) return;
        const team = current.team.map((mon) => (mon.id === monId ? { ...mon, tactics } : mon));
        await this.save({ ...this.state, run: { ...current, team } });
      },
      onStart: async (ids) => {
        const current = this.state.run;
        if (!current) return;
        const picked = ids.map((id) => current.team.find((mon) => mon.id === id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
        if (picked.length !== 3) {
          this.notice = '출전할 3마리를 골라 주세요.';
          return;
        }
        const ordered = this.orderTeam(current.team, ids);
        if (!ordered) return;
        this.vs?.close();
        this.vs = null;
        this.root.hidden = true;
        this.busy = true;
        this.render();
        const run: FactoryRunState = { ...current, team: ordered, phase: 'battle', battleStartedAt: new Date().toISOString(), battleBuild: this.buildStamp() };
        await this.save({ ...this.state, run });
        try {
          const outcome = await this.options.onBattle(ordered, current.opponent ?? [], current.streak);
          await this.finishBattle(outcome, run);
        } catch (error) {
          this.busy = false;
          this.notice = error instanceof Error ? error.message : '전투를 시작하지 못했습니다.';
          const restored: FactoryRunState = { ...run, phase: 'vs', battleStartedAt: undefined, battleBuild: undefined };
          await this.save({ ...this.state, run: restored });
          this.root.hidden = false;
          this.render();
        }
      },
      onExit: () => {
        this.vs?.close();
        this.vs = null;
        this.root.hidden = false;
        this.openHub();
      },
    });
    this.vs = screen;
    screen.show();
  }

  private orderTeam(team: OwnedPokemon[], ids: string[]): OwnedPokemon[] | null {
    const byId = new Map(team.map((mon) => [mon.id, mon]));
    const ordered = ids.map((id) => byId.get(id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
    return ordered.length === 3 ? ordered : null;
  }

  private showLoading(): HTMLElement {
    const cover = el('div', 'factory-loading');
    cover.append(el('span', 'factory-loading-spinner'), el('p', '', '전투 결과 정리 중…'));
    document.body.append(cover);
    return cover;
  }

  private async finishBattle(outcome: 'W' | 'L' | 'D', run: FactoryRunState): Promise<void> {
    this.busy = false;
    this.vs?.close();
    this.vs = null;
    // 결과를 저장하는 동안 허브가 잠깐 비치지 않게 전체를 덮는다 (2026-10-31).
    this.root.hidden = true;
    const cover = this.showLoading();
    try {
      let state = this.state;
      if (outcome === 'W') {
        const streak = run.streak + 1;
        const teamKeys = run.team.map((mon) => mon.speciesKey);
        state = applyFactoryBest(state, streak, new Date(), teamKeys);
        const newBest = state.best === streak;
        state = { ...state, run: { ...run, streak, phase: 'swap', battleStartedAt: undefined, battleBuild: undefined } };
        if (run.serverRunId && this.options.api) {
          try {
            const rec = await this.options.api.win(run.serverRunId, this.options.playerName, teamKeys);
            state = { ...state, best: Math.max(state.best, rec.best), bestAt: rec.bestAt ?? state.bestAt };
          } catch {
            state = queueFactoryPending(state, state.best, state.bestAt, teamKeys);
          }
        } else if (this.options.signedIn && this.options.api) {
          state = queueFactoryPending(state, state.best, state.bestAt, teamKeys);
        }
        await this.save(state);
        this.openSwap(this.state.run ?? { ...run, streak, phase: 'swap', team: run.team });
        this.result = { streak, best: this.state.best, reason: 'win', newBest };
        return;
      }
      const reason = outcome === 'D' ? 'draw' : 'loss';
      if (run.serverRunId) void this.options.api?.end(run.serverRunId, reason).catch(() => undefined);
      const ended = endFactoryRun(state, run, reason);
      this.result = { streak: ended.entry.streak, best: this.state.best, reason: outcome === 'D' ? 'draw' : 'loss', newBest: false };
      this.view = 'result';
      await this.save(ended.state);
      this.render();
    } catch (error) {
      this.notice = error instanceof Error ? error.message : '전투 결과를 정리하지 못했습니다.';
      this.view = 'hub';
      this.render();
    } finally {
      this.root.hidden = false;
      cover.remove();
    }
  }
  private async nextOpponent(run: FactoryRunState): Promise<void> {
    try {
      const opponent = rollFactoryOpponent(this.options.roster, run.team);
      const next = { ...run, opponent, phase: 'vs' as const };
      await this.save({ ...this.state, run: next });
      this.openVs(next);
    } catch (error) {
      this.notice = error instanceof Error ? error.message : '다음 상대를 만들지 못했습니다.';
      this.openHub();
    }
  }

  private async startRun(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = '';
    this.render();
    try {
      const rentals = rollFactoryRentals(this.options.roster);
      let run = createFactoryDraft(rentals);
      if (this.options.signedIn && this.options.api) {
        try {
          const active = await this.options.api.start(this.options.playerName);
          run = { ...run, serverRunId: active.runId };
        } catch {
          // 오프라인/서버 없음
        }
      }
      await this.save({ ...this.state, run });
      this.busy = false;
      this.openDraft(this.state.run ?? run);
    } catch (error) {
      this.busy = false;
      this.notice = error instanceof Error ? error.message : '도전을 시작하지 못했습니다.';
      this.render();
    }
  }

  private render(): void {
    this.root.replaceChildren();
    if (this.view === 'draft') {
      this.renderDraft();
      return;
    }
    if (this.view === 'swap') {
      this.renderSwap();
      return;
    }
    if (this.view === 'result') {
      this.renderResult();
      return;
    }
    this.renderShell();
  }

  private renderShell(): void {
    const state = this.state;
    const head = el('header', 'factory-top');
    const brand = el('div', 'factory-brand');
    brand.append(el('span', 'factory-mark', 'F'), el('h1', '', '배틀팩토리'), el('p', '', 'Lv.50 · 렌탈 연승 배틀'));
    head.append(brand);
    const tabs = el('nav', 'factory-tabs');
    for (const [id, label] of [['play', '도전'], ['records', '기록'], ['ranking', '랭킹']] as const) {
      const button = el('button', `factory-tab${this.tab === id ? ' is-on' : ''}`, label);
      button.type = 'button';
      button.addEventListener('click', () => {
        this.tab = id;
        this.view = id === 'play' ? 'hub' : id;
        this.notice = '';
        this.render();
        if (id === 'ranking') void this.loadRanking();
      });
      tabs.append(button);
    }
    head.append(tabs);
    const best = el('div', 'factory-best');
    best.append(el('span', '', 'BEST'), el('b', '', String(state.best)), el('span', '', '연승'));
    head.append(best);
    this.root.append(head);

    if (this.tab === 'records') {
      this.renderRecords();
    } else if (this.tab === 'ranking') {
      this.renderRanking();
    } else {
      this.renderPlay();
    }
  }

  private renderPlay(): void {
    const state = this.state;
    const run = state.run;
    const body = el('main', 'factory-body factory-hub');
    if (!run) {
      const empty = el('section', 'factory-empty');
      empty.append(
        el('p', 'factory-kicker', 'NEW CHALLENGE'),
        el('h2', '', '6마리 중 3마리를 골라 연승을 시작하세요'),
        el('p', 'factory-muted', 'Lv.50 렌탈 · 전설/환상/울트라비스트/패러독스 제외 · 공격 기술 3개 이상'),
      );
      const start = el('button', 'factory-primary', '새 도전');
      start.type = 'button';
      start.disabled = this.busy;
      start.addEventListener('click', () => void this.startRun());
      empty.append(start);
      body.append(empty);
    } else {
      const info = el('div', 'factory-run-head');
      const left = el('div', '');
      left.append(el('p', 'factory-kicker', 'CURRENT RUN'), this.ringEl(run.streak));
      const phase = run.phase === 'swap' ? '상대와 교체할 차례' : run.phase === 'vs' ? '다음 전투 준비' : '드래프트';
      left.append(el('p', 'factory-muted', `${phase} · 최고 ${state.best}연승`));
      info.append(left);
      const actions = el('div', 'factory-run-actions');
      const go = el('button', 'factory-primary', run.phase === 'swap' ? '교체하기' : '이어서 도전');
      go.type = 'button';
      go.addEventListener('click', () => {
        if (run.phase === 'draft') this.openDraft(run);
        else if (run.phase === 'swap') this.openSwap(run);
        else this.resumeRun(run);
      });
      const retire = el('button', 'factory-secondary', '연승 포기');
      retire.type = 'button';
      retire.addEventListener('click', () => void this.retire());
      actions.append(go, retire);
      info.append(actions);
      body.append(info);
      if (run.phase === 'draft' && run.draft?.length) {
        const preview = el('div', 'factory-preview');
        preview.append(el('p', 'factory-muted', '드래프트 후보 6마리 · [이어서 도전]을 눌러 3마리를 고르세요.'));
        const grid = el('div', 'factory-preview-grid');
        for (const mon of run.draft) {
          const entry = this.options.byKey.get(mon.speciesKey);
          const card = el('button', 'factory-preview-card');
          card.type = 'button';
          const img = document.createElement('img');
          if (entry) img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
          const types = el('span', 'factory-preview-types');
          for (const type of entry?.types ?? []) {
            const icon = document.createElement('img');
            icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
            icon.alt = type;
            types.append(icon);
          }
          const item = el('span', 'factory-preview-item');
          if (mon.item) item.append(itemIconEl(mon.item), document.createTextNode(DATA.items[mon.item]?.ko ?? mon.item));
          card.append(img, el('span', '', entry?.ko ?? mon.speciesKey), types, item);
          card.addEventListener('click', () => this.openDraft(run));
          grid.append(card);
        }
        preview.append(grid);
        body.append(preview);
      } else {
        const cards = el('div', 'factory-team-cards');
        run.team.forEach((mon, index) => cards.append(this.pokemonCard(mon, { number: index + 1, compact: false })));
        body.append(cards);
      }
    }
    if (this.notice) body.append(el('p', 'factory-notice', this.notice));
    this.root.append(body);
    this.root.append(this.footer());
  }

  private renderRecords(): void {
    const state = this.state;
    const body = el('main', 'factory-body factory-scroll');
    const best = el('section', 'factory-record-best');
    best.append(el('p', 'factory-kicker', 'MY RECORD'), this.streakEl(state.best));
    best.append(el('p', 'factory-muted', state.bestAt ? `달성 ${new Date(state.bestAt).toLocaleString('ko-KR')}` : '아직 기록이 없습니다.'));
    body.append(best);
    if (!this.options.signedIn) {
      body.append(el('p', 'factory-notice', '게스트 기록은 이 기기에만 저장됩니다. 랭킹에 올리려면 설정 > 구글 계정으로 세이브 이전을 해 주세요.'));
    }
    const list = el('div', 'factory-history');
    if (state.history.length === 0) list.append(el('p', 'factory-muted', '도전 기록이 없습니다.'));
    for (const entry of state.history) {
      const row = el('div', 'factory-history-row');
      row.append(
        el('b', '', `${entry.streak}연승`),
        el('span', '', new Date(entry.endedAt).toLocaleDateString('ko-KR')),
        el('span', '', entry.reason === 'retire' ? '포기' : entry.reason === 'timeout' ? '접속 종료' : entry.reason === 'draw' ? '무승부' : '패배'),
      );
      list.append(row);
    }
    body.append(list);
    if (this.notice) body.append(el('p', 'factory-notice', this.notice));
    this.root.append(body);
    this.root.append(this.footer());
  }

  private renderRanking(): void {
    const body = el('main', 'factory-body factory-scroll');
    body.append(el('p', 'factory-kicker', 'ALL-TIME RANKING'));
    body.append(el('h2', 'factory-page-title', '연승 랭킹'));
    body.append(el('p', 'factory-muted', '같은 연승은 같은 순위 · 먼저 달성한 사람이 위 · 프로필 사진 없음'));
    if (!this.leaderboard) {
      body.append(el('p', 'factory-muted', this.rankingError || '랭킹을 불러오는 중입니다.'));
    } else {
      const table = el('div', 'factory-rank-table');
      const head = el('div', 'factory-rank-head');
      head.append(el('span', '', '순위'), el('span', '', '닉네임'), el('span', '', '최종 3마리'), el('span', '', '기록'));
      table.append(head);
      for (const row of this.leaderboard.rows) table.append(this.rankRow(row));
      if (this.leaderboard.me && !this.leaderboard.rows.some((row) => row.rank === this.leaderboard?.me?.rank && row.name === this.leaderboard?.me?.name && row.best === this.leaderboard?.me?.best)) {
        table.append(this.rankRow(this.leaderboard.me, true));
      }
      body.append(table);
    }
    if (!this.options.signedIn) {
      body.append(el('p', 'factory-notice', '게스트는 랭킹을 볼 수 있습니다. 내 기록을 올리려면 구글 계정으로 세이브를 이전해 주세요.'));
    }
    this.root.append(body);
    this.root.append(this.footer());
  }

  private rankRow(row: FactoryLeaderRow, me = false): HTMLElement {
    const node = el('div', `factory-rank-row${me ? ' is-me' : ''}`);
    const team = el('span', 'factory-rank-team');
    for (const key of row.team) {
      const entry = this.options.byKey.get(key);
      if (!entry) continue;
      const img = document.createElement('img');
      img.src = this.boxIcons[entry.key] ? `${ASSET_BASE}box/regular/${entry.key}.png` : portraitUrl(entry, false, false);
      img.alt = entry.ko;
      img.title = entry.ko;
      team.append(img);
    }
    node.append(el('b', '', String(row.rank)), el('span', '', row.name), team, el('span', '', `${row.best}연승`));
    return node;
  }

  /** 지금 페이지의 빌드 주소. 배포로 스크립트가 바뀌면 값이 달라진다. */
  private buildStamp(): string {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
    return script?.src || location.href;
  }

  private ringEl(count: number): HTMLElement {
    const node = el('div', 'factory-ring');
    node.append(el('b', '', String(count)), el('span', '', '연승'));
    return node;
  }

  private streakEl(count: number): HTMLElement {
    const node = el('div', 'factory-streak');
    node.append(el('b', '', String(count)), el('span', '', '연승'));
    return node;
  }

  private async loadRanking(): Promise<void> {
    this.leaderboard = null;
    this.rankingError = '';
    this.render();
    if (!this.options.api) {
      this.rankingError = '지금은 랭킹 서버에 연결할 수 없습니다.';
      this.render();
      return;
    }
    try {
      this.leaderboard = await this.options.api.leaderboard();
    } catch (error) {
      this.rankingError = error instanceof Error ? error.message : '랭킹을 불러오지 못했습니다.';
    }
    this.render();
  }

  private renderDraft(): void {
    const run = this.state.run;
    if (!run) {
      this.openHub();
      return;
    }
    this.root.replaceChildren();
    const focused = this.draft.find((mon) => mon.id === this.draftFocus) ?? this.draft[0];
    const body = el('main', 'factory-body factory-draft');
    const top = el('div', 'factory-page-head');
    top.append(el('div', '', '드래프트'), el('p', 'factory-muted', '6마리 중 3마리를 고릅니다. 카드를 누르면 기술·종족값을 볼 수 있습니다.'));
    body.append(top);
    const picker = el('div', 'factory-draft-picker');
    for (const mon of this.draft) {
      const entry = this.options.byKey.get(mon.speciesKey);
      const pick = this.draftPicked.indexOf(mon.id);
      const chip = el('button', `factory-draft-chip${mon.id === this.draftFocus ? ' is-focus' : ''}${pick >= 0 ? ' is-picked' : ''}`);
      chip.type = 'button';
      chip.dataset.item = mon.id;
      const img = document.createElement('img');
      if (entry) img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      const types = el('span', 'factory-draft-types');
      for (const type of entry?.types ?? []) {
        const icon = document.createElement('img');
        icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
        icon.alt = type;
        types.append(icon);
      }
      const item = el('span', 'factory-draft-item');
      if (mon.item) item.append(itemIconEl(mon.item), document.createTextNode(DATA.items[mon.item]?.ko ?? mon.item));
      chip.append(img, el('span', 'factory-draft-name', entry?.ko ?? mon.speciesKey), types, item);
      if (pick >= 0) chip.append(el('b', '', String(pick + 1)));
      let longPressed = false;
      let holdTimer = 0;
      chip.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') this.focusDraft(mon.id);
      });
      chip.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse') return;
        this.focusDraft(mon.id);
        longPressed = false;
        window.clearTimeout(holdTimer);
        holdTimer = window.setTimeout(() => {
          longPressed = true;
        }, 450);
      });
      const clearHold = () => window.clearTimeout(holdTimer);
      chip.addEventListener('pointerup', clearHold);
      chip.addEventListener('pointercancel', clearHold);
      chip.addEventListener('pointerleave', clearHold);
      chip.addEventListener('contextmenu', (event) => event.preventDefault());
      chip.addEventListener('click', () => {
        this.draftFocus = mon.id;
        if (longPressed) {
          longPressed = false;
          this.focusDraft(mon.id);
          return;
        }
        this.toggleDraft(mon.id);
      });
      picker.append(chip);
    }
    const detail = this.draftDetailEl(focused);
    const side = el('aside', 'factory-draft-side');
    side.append(el('p', 'factory-kicker', 'PICK 3'));
    for (let index = 0; index < 3; index++) {
      const mon = this.draft.find((one) => one.id === this.draftPicked[index]);
      const slot = el('div', 'factory-draft-slot');
      if (mon) {
        const entry = this.options.byKey.get(mon.speciesKey);
        const img = document.createElement('img');
        if (entry) img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
        slot.append(img, el('b', '', String(index + 1)), el('span', '', entry?.ko ?? mon.speciesKey));
        slot.addEventListener('click', () => {
          this.draftPicked.splice(index, 1);
          this.renderDraft();
        });
      } else slot.append(el('span', 'factory-draft-empty', '?'));
      side.append(slot);
    }
    const cancel = el('button', 'factory-secondary', '취소');
    cancel.type = 'button';
    cancel.addEventListener('click', () => void this.cancelDraft());
    const start = el('button', 'factory-primary', '출전');
    start.type = 'button';
    start.disabled = this.draftPicked.length !== 3;
    start.addEventListener('click', () => void this.confirmDraft());
    side.append(cancel, start);
    body.append(picker, detail, side);
    if (this.notice) body.append(el('p', 'factory-notice', this.notice));
    this.root.append(body);
    this.root.append(this.footer('6마리 중 3마리'));
  }

  private draftDetailEl(focused?: OwnedPokemon): HTMLElement {
    const detail = el('div', 'factory-draft-detail');
    if (focused) {
      detail.append(this.pokemonCard(focused, { number: 0, compact: false, hideHeader: true }));
      const add = el('button', `factory-primary${this.draftPicked.includes(focused.id) ? ' is-on' : ''}`, this.draftPicked.includes(focused.id) ? '선택 해제' : '이 카드 선택');
      add.type = 'button';
      add.addEventListener('click', () => this.toggleDraft(focused.id));
      detail.append(add);
    }
    return detail;
  }

  /** 마우스 hover·모바일 누르고 있기: 선택하지 않고 상세 카드만 바꾼다. */
  private focusDraft(id: string): void {
    if (this.draftFocus === id || !this.draft.some((mon) => mon.id === id)) return;
    this.draftFocus = id;
    const focused = this.draft.find((mon) => mon.id === id);
    const old = this.root.querySelector('.factory-draft-detail');
    if (old) old.replaceWith(this.draftDetailEl(focused));
    this.root.querySelectorAll<HTMLElement>('.factory-draft-chip').forEach((chip) => {
      chip.classList.toggle('is-focus', chip.dataset.item === id);
    });
  }

  private toggleDraft(id: string): void {
    const at = this.draftPicked.indexOf(id);
    if (at >= 0) {
      this.draftPicked.splice(at, 1);
    } else if (this.draftPicked.length < 3) {
      this.draftPicked.push(id);
    }
    this.renderDraft();
  }

  private async cancelDraft(): Promise<void> {
    const state = this.state;
    if (state.run?.serverRunId) void this.options.api?.end(state.run.serverRunId, 'retire').catch(() => undefined);
    await this.save({ ...state, run: null });
    this.openHub();
  }

  private async confirmDraft(): Promise<void> {
    const run = this.state.run;
    if (!run || this.draftPicked.length !== 3) return;
    const team = this.draftPicked.map((id) => this.draft.find((mon) => mon.id === id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
    if (team.length !== 3) return;
    this.busy = true;
    this.renderDraft();
    try {
      const opponent = rollFactoryOpponent(this.options.roster, team);
      const next = confirmFactoryDraft(run, team, opponent);
      await this.save({ ...this.state, run: next });
      this.busy = false;
      this.openVs(next);
    } catch (error) {
      this.busy = false;
      this.notice = error instanceof Error ? error.message : '상대를 만들지 못했습니다.';
      this.renderDraft();
    }
  }

  private renderSwap(): void {
    const run = this.state.run;
    if (!run || !run.opponent) {
      this.openHub();
      return;
    }
    this.root.replaceChildren();
    const mine = run.team;
    const foe = run.opponent;
    const body = el('main', 'factory-body');
    const head = el('div', 'factory-page-head');
    head.append(el('h2', '', `${run.streak}연승! 교체할까요?`), el('p', 'factory-muted', '상대 3마리 중 1마리와 내 1마리를 바꿉니다. 기술·종족값·도구를 보고 고르세요.'));
    body.append(head);
    const swap = el('div', 'factory-swap');
    const left = el('section', 'factory-swap-side');
    left.append(el('p', 'factory-kicker', '내 3마리 · 1마리 선택'));
    left.append(this.selector(mine, 'own'));
    const focusedMine = mine[this.swapOwn] ?? mine[0];
    if (focusedMine) left.append(this.pokemonCard(focusedMine, { number: 0, compact: true, selected: true }));
    const right = el('section', 'factory-swap-side');
    right.append(el('p', 'factory-kicker', '상대 3마리 · 1마리 선택'));
    right.append(this.selector(foe, 'opponent'));
    const focusedFoe = foe[this.swapOpponent] ?? foe[0];
    if (focusedFoe) right.append(this.pokemonCard(focusedFoe, { number: 0, compact: true, selected: true }));
    swap.append(left, el('div', 'factory-swap-arrow', '⇄'), right);
    body.append(swap);
    const foot = el('div', 'factory-sticky-actions');
    const skip = el('button', 'factory-secondary', '건너뛰기');
    skip.type = 'button';
    skip.addEventListener('click', () => void this.skipSwap(run));
    const ok = el('button', 'factory-primary', '교체하고 계속');
    ok.type = 'button';
    ok.addEventListener('click', () => void this.confirmSwap(run));
    foot.append(el('span', 'factory-muted', `${foe[this.swapOpponent] && mine[this.swapOwn] ? `${this.nameOf(mine[this.swapOwn])} ↔ ${this.nameOf(foe[this.swapOpponent])}` : ''}`), skip, ok);
    body.append(foot);
    if (this.notice) body.append(el('p', 'factory-notice', this.notice));
    this.root.append(body);
    this.root.append(this.footer('교체·건너뛰기 뒤 전원 회복'));
  }

  private selector(team: OwnedPokemon[], side: 'opponent' | 'own'): HTMLElement {
    const row = el('div', 'factory-swap-select');
    team.forEach((mon, index) => {
      const active = (side === 'opponent' ? this.swapOpponent : this.swapOwn) === index;
      const entry = this.options.byKey.get(mon.speciesKey);
      const button = el('button', `factory-swap-chip${active ? ' is-on' : ''}`);
      button.type = 'button';
      const img = document.createElement('img');
      if (entry) img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      button.append(img, el('span', '', entry?.ko ?? mon.speciesKey));
      button.addEventListener('click', () => {
        if (side === 'opponent') this.swapOpponent = index;
        else this.swapOwn = index;
        this.renderSwap();
      });
      row.append(button);
    });
    return row;
  }

  private async confirmSwap(run: FactoryRunState): Promise<void> {
    const foe = run.opponent?.[this.swapOpponent];
    const own = run.team[this.swapOwn];
    if (!foe || !own) return;
    this.busy = true;
    this.renderSwap();
    const team = healFactoryTeam(run.team.map((mon) => (mon.id === own.id ? foe : mon)), this.options.byKey);
    try {
      const opponent = rollFactoryOpponent(this.options.roster, team);
      const next: FactoryRunState = { ...run, team, opponent, phase: 'vs' };
      await this.save({ ...this.state, run: next });
      this.busy = false;
      this.openVs(next);
    } catch (error) {
      this.busy = false;
      this.notice = error instanceof Error ? error.message : '교체하지 못했습니다.';
      this.renderSwap();
    }
  }

  private async skipSwap(run: FactoryRunState): Promise<void> {
    this.busy = true;
    this.renderSwap();
    const team = healFactoryTeam(run.team, this.options.byKey);
    try {
      const opponent = rollFactoryOpponent(this.options.roster, team);
      const next: FactoryRunState = { ...run, team, opponent, phase: 'vs' };
      await this.save({ ...this.state, run: next });
      this.busy = false;
      this.openVs(next);
    } catch (error) {
      this.busy = false;
      this.notice = error instanceof Error ? error.message : '다음 상대를 만들지 못했습니다.';
      this.renderSwap();
    }
  }

  private async retire(): Promise<void> {
    const run = this.state.run;
    if (!run) return;
    const yes = await confirmSky('연승 도전을 포기할까요? 최고 연승은 그대로 남습니다.', document.body, { yes: '포기', no: '계속' });
    if (!yes) return;
    if (run.serverRunId) void this.options.api?.end(run.serverRunId, 'retire').catch(() => undefined);
    const ended = endFactoryRun(this.state, run, 'retire');
    await this.save(ended.state);
    this.result = { streak: ended.entry.streak, best: this.state.best, reason: 'retire', newBest: false };
    this.view = 'result';
    this.render();
  }

  private renderResult(): void {
    const result = this.result;
    if (!result) {
      this.openHub();
      return;
    }
    const body = el('main', 'factory-body factory-result');
    const title = result.reason === 'win' ? '도전 계속' : result.reason === 'retire' ? '도전 포기' : result.reason === 'timeout' ? '도전 종료' : result.reason === 'draw' ? '무승부' : '도전 종료';
    body.append(el('p', 'factory-kicker', 'RESULT'), el('h2', '', title));
    body.append(this.streakEl(result.streak));
    body.append(el('p', 'factory-muted', result.newBest ? '신기록입니다!' : `최고 기록 ${result.best}연승`));
    const ok = el('button', 'factory-primary', '확인');
    ok.type = 'button';
    ok.addEventListener('click', () => {
      this.result = null;
      this.openHub();
    });
    body.append(ok);
    this.root.append(body);
    this.root.append(this.footer());
  }

  private footer(note = '승리하면 상대 1마리와 교체 · 연승이 높을수록 상대 정보가 줄어듭니다'): HTMLElement {
    const foot = el('footer', 'factory-foot');
    foot.append(el('span', '', note));
    const right = el('div', 'factory-foot-right');
    const close = el('button', 'factory-exit', '나가기');
    close.type = 'button';
    close.addEventListener('click', () => this.options.onExit());
    right.append(close, el('p', 'factory-warning', '배틀 중 새로고침이나 접속 끊김은 패배 처리됩니다!'));
    foot.append(right);
    return foot;
  }

  private nameOf(mon: OwnedPokemon): string {
    return this.options.byKey.get(mon.speciesKey)?.ko ?? mon.speciesKey;
  }

  private pokemonCard(
    mon: OwnedPokemon,
    options: { number: number; compact: boolean; selected?: boolean; hideHeader?: boolean },
  ): HTMLElement {
    const entry = this.options.byKey.get(mon.speciesKey);
    const card = el('article', `factory-mon${options.compact ? ' is-compact' : ''}${options.selected ? ' is-selected' : ''}${options.hideHeader ? ' is-detail' : ''}`);
    if (entry) {
      const tone = entry.types[0]?.toLowerCase() ?? 'normal';
      card.classList.add(`type-${tone}`);
    }
    if (!options.hideHeader) {
      const head = el('div', 'factory-mon-head');
      head.append(el('span', '', options.number > 0 ? `RENTAL ${String(options.number).padStart(2, '0')}` : 'RENTAL'), el('span', '', `Lv.${mon.level}`));
      card.append(head);
    }
    const top = el('div', 'factory-mon-top');
    const img = document.createElement('img');
    if (entry) img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
    img.alt = entry?.ko ?? mon.speciesKey;
    const info = el('div', 'factory-mon-info');
    info.append(el('div', 'factory-mon-name', entry?.ko ?? mon.speciesKey));
    const types = el('div', 'factory-types');
    for (const type of entry?.types ?? []) {
      const icon = document.createElement('img');
      icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
      icon.alt = type;
      types.append(icon);
    }
    info.append(types);
    top.append(img, info);
    card.append(top);

    const ability = DATA.abilities[mon.ability];
    if (ability) {
      const line = el('p', 'factory-ability');
      line.append(el('b', '', ability.ko), el('span', '', abilityDescription(mon.ability) ?? ''));
      card.append(line);
    }
    const item = el('div', 'factory-item');
    if (mon.item) item.append(itemIconEl(mon.item), el('b', '', DATA.items[mon.item]?.ko ?? mon.item));
    else item.append(el('span', 'factory-muted', '지닌 도구 없음'));
    card.append(item);

    const statTitle = el('div', 'factory-stat-title');
    statTitle.append(el('span', '', '종족값'), el('span', '', '6능력치'));
    card.append(statTitle);
    const stats = el('div', 'factory-stats');
    STAT_LABEL.forEach(([, label], index) => {
      const value = entry?.base?.[index];
      const one = el('span', '');
      one.append(document.createTextNode(label), el('b', '', value !== undefined ? String(value) : '—'));
      stats.append(one);
    });
    card.append(stats);

    const moves = el('div', 'factory-moves');
    mon.moves.forEach((id) => {
      const move = DATA.moves[id];
      const row = el('span', '');
      if (move) {
        const icon = document.createElement('img');
        icon.src = `${ASSET_BASE}ui/brave/types/${move.type.toLowerCase()}.png`;
        icon.alt = move.type;
        row.append(icon, document.createTextNode(move.ko));
      } else row.append(document.createTextNode(id));
      moves.append(row);
    });
    card.append(moves);
    return card;
  }
}




















