// 온라인 리그 화면 (2026-10-30, 홈 HUD 도감 밑 아이콘). 데이터·서버: src/app/onlineLeague.ts, 시즌 규정·보상: src/app/onlineLeagueRules.ts.
// 왼쪽: 내 프로필(표정 초상화·이름·점수·순위·전적·오늘 남은 도전) + 이번 시즌 제목·규정·보상표.
// 오른쪽 탭: [도전] [매칭] 버튼 하나(목록·새로고침 없음, 잡히면 바로 VS 창) · [순위표] 상위 50명 · [로스터] 6마리 등록(하루 1번 바꾸기, 규정 검사) · [프로필] 그림·이름.
// 도전하면 시리즈(3판 2선승)는 게임의 VS 창(friendlyScreen, main showOnlineVs)으로 넘긴다: 내 로스터 6마리 중 3마리 → 배틀. 시리즈가 끝나면 main 이 이 화면을 다시 연다.
// 온라인 대전은 턴·피로도·부상·경험치를 쓰지 않는다 — 이 화면은 세이브를 고치지 않고, 로스터 표시·보상만 main 콜백으로 한다.
import { type RosterEntry } from '../assets/roster';
import {
  ONLINE_ROSTER_SIZE,
  OnlineLeagueError,
  onlineRosterIds,
  readSeries,
  rewardGiven,
  rosterSnapshot,
  pickOpponent,
  seriesScore,
  type OnlineClaim,
  type OnlineCpu,
  type OnlineLeaderboard,
  type OnlineLeagueApi,
  type OnlineMatch,
  type OnlineMember,
  type OnlinePick,
  type OnlineStatus,
} from '../app/onlineLeague';
import {
  bracketLabel,
  rosterViolations,
  rulesText,
  seasonRangeText,
  type OnlineSeasonConfig,
  type SpecialSpecies,
} from '../app/onlineLeagueRules';
import { ranchOrder } from '../app/career';
import { furnitureDef } from '../app/furnitureCatalog';
import { DATA } from '../game/data';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { AvatarPicker, avatarFace, loadBoxIconInfo, memberIconUrl, type EmotionIndex } from './avatarPicker';
import {
  FRIENDLY_ROSTER_SIZE,
  FriendlyLeagueError,
  friendlySeriesScore,
  readFriendlySeries,
  type FriendlyLeagueApi,
  type FriendlyProfile,
  type FriendlySeriesState,
  type FriendlyStatus,
} from '../app/friendlyLeague';
import { el } from './dom';
import { alertSky, confirmSky, skyButton, useSkyArt } from './skyDialog';
import './onlineLeagueScreen.css';

type Tab = 'challenge' | 'friendly' | 'ranking' | 'roster' | 'profile';
type IconInfo = Record<string, { shiny: boolean; female: boolean }>;

export interface OnlineLeagueScreenOptions {
  api: OnlineLeagueApi;
  career: () => CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  /** 이 시즌에 적용되는 설정 */
  config: (season: string) => OnlineSeasonConfig;
  special: SpecialSpecies;
  emotions: EmotionIndex;
  /** 미리 넣은 가상 플레이어 CPU (매칭 3순위, 규정 검사는 이 화면이 한다) */
  cpus: OnlineCpu[];
  /** 기본 이름 (트레이너 이름) */
  playerName: string;
  /** 처음에 띄울 안내 (판 결과 등) */
  notice?: string;
  /** 로스터를 등록했다 — 세이브에 놓아주기·합체 안전장치 표시 */
  onRosterSaved: (ids: string[], season: string) => Promise<void>;
  /** 친선전 API (온라인 리그와 별도 테이블) */
  friendlyApi: FriendlyLeagueApi;
  /** 친선 시리즈를 VS 창으로 연다 */
  onOpenFriendlySeries: (series: FriendlySeriesState, team: OnlineMember[]) => Promise<void>;
  /** 친선 시리즈 로컬 저장/삭제 */
  onFriendlySeriesChange: (series: FriendlySeriesState | null) => Promise<void>;
  /** 처음 열 탭 (친선 시리즈에서 돌아올 때) */
  initialTab?: Tab;
  /** 시리즈를 VS 창으로 연다 (이 화면은 main 이 닫는다). team = 내 로스터 6마리 */
  onOpenSeries: (match: OnlineMatch, team: OnlineMember[]) => Promise<void>;
  /** 지난 시즌 보상을 세이브에 준다. 받은 내용 안내 글을 돌려준다 */
  onClaim: (claim: OnlineClaim, config: OnlineSeasonConfig) => Promise<string>;
  /** 잘못 준 지난 시즌 보상의 보정 (onlineLeague.ts ONLINE_REWARD_FIXES). 준 것마다 안내 글을 돌려준다 */
  onRewardFix?: (minGames: number) => Promise<string[]>;
  onClose: () => void;
}

const itemKo = (id: string): string => DATA.items[id]?.ko ?? id;

export class OnlineLeagueScreen {
  readonly root: HTMLElement;
  private status: OnlineStatus | null = null;
  private tab: Tab = 'challenge';
  /** 마지막 매칭 결과 (probe·디버그용) */
  private lastPick: OnlinePick | null = null;
  private board: OnlineLeaderboard | null = null;
  private notice: string;
  private error = '';
  private busy = false;
  private icons: IconInfo = {};
  private friendly: FriendlyStatus | null = null;
  private friendlyError = '';
  private friendlyDraft: string[] | null = null;
  /** 로스터 고치기: 고른 포켓몬 id (null = 보기) */
  private draft: string[] | null = null;
  /** 프로필 고치기 (등록 전에도 고를 수 있다). 처음 들어오면 무작위 초상화로 채운다 */
  private profile: { name: string; key: string; emotion: string } | null = null;
  /** 프로필 탭에서 [변경]을 눌러 초상화 고르기를 열었는지 */
  private picking = false;
  private readonly side = el('aside', 'ol-side');
  private readonly main = el('section', 'ol-main');
  private readonly tabs = el('div', 'ol-tabs');
  private readonly body = el('div', 'ol-body');
  private readonly message = el('p', 'ol-notice');

  constructor(private readonly options: OnlineLeagueScreenOptions) {
    this.notice = options.notice ?? '';
    this.tab = options.initialTab ?? 'challenge';
    this.root = el('div', 'ol-screen');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '온라인 리그');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('wheel', (event) => event.stopPropagation());
    const close = skyButton('나가기', 'ol-close');
    close.dataset.action = 'ol-close';
    close.addEventListener('click', () => this.close());
    for (const [tab, label] of [
      ['challenge', '도전'],
      ['friendly', '친선전'],
      ['ranking', '순위표'],
      ['roster', '로스터'],
      ['profile', '프로필'],
    ] as Array<[Tab, string]>) {
      const button = el('button', 'ol-tab', label);
      button.type = 'button';
      button.dataset.tab = tab;
      button.addEventListener('click', () => this.showTab(tab));
      this.tabs.append(button);
    }
    this.main.append(this.tabs, this.message, this.body);
    this.root.append(el('div', 'ol-deco'), this.side, this.main, close);
  }

  async show(): Promise<void> {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.body.replaceChildren(el('p', 'ol-empty', '온라인 리그에 연결하는 중…'));
    this.icons = await loadBoxIconInfo();
    await this.reload();
    // 처음 들어온 사람: 프로필(초상화·표정)을 무작위로 정해 둔다 (2026-10-30 사용자: 고르기 귀찮을 테니). 로스터 등록 때 함께 저장되고, [프로필] 탭 [변경]으로 바꾼다
    if (this.status && !this.status.registered && !this.profile) {
      const face = this.randomFace();
      this.profile = { name: (this.options.playerName || '트레이너').slice(0, 12), key: face.key, emotion: face.emotion };
      this.render();
    }
    await this.afterLoad();
    if (this.options.initialTab === 'friendly') await this.showTab('friendly');
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  /** probe·디버그용 */
  get state(): { status: OnlineStatus | null; tab: Tab; lastPick: OnlinePick | null } {
    return { status: this.status, tab: this.tab, lastPick: this.lastPick };
  }

  private onKey = (event: KeyboardEvent): void => {
    event.stopPropagation();
    if (event.key === 'Escape' && !document.querySelector('.sky-dialog-backdrop')) {
      event.preventDefault();
      this.close();
    }
  };

  // ---- 서버 ----

  private async reload(): Promise<void> {
    try {
      this.status = await this.options.api.status();
      this.error = '';
    } catch (error) {
      this.status = null;
      this.error = error instanceof OnlineLeagueError ? error.message : '온라인 리그 서버와 연결하지 못했습니다.';
    }
    this.render();
  }

  private config(): OnlineSeasonConfig | null {
    return this.status ? this.options.config(this.status.season) : null;
  }

  private lookup() {
    return {
      dexNo: (species: string) => Number(this.options.byKey.get(species)?.no ?? NaN),
      speciesKo: (species: string) => this.options.byKey.get(species)?.ko ?? species,
      itemKo,
      special: this.options.special,
    };
  }

  private violations(team: Array<{ species: string; item: string | null }>): string[] {
    const config = this.config();
    return config ? rosterViolations(team, config.rules, this.lookup()) : [];
  }

  /** 열고 나서: 지난 시즌 보상 받기 · 새 시즌 로스터 다시 확인 · 진행 중 시리즈 */
  private async afterLoad(): Promise<void> {
    const status = this.status;
    if (!status) return;
    // 지난 시즌 보상
    for (const season of status.unclaimed) {
      try {
        const claim = await this.options.api.claim(season);
        if (claim.already || rewardGiven(this.options.career(), season)) continue;
        const text = await this.options.onClaim(claim, this.options.config(season));
        await alertSky(text, this.root, { label: '받기' });
      } catch (error) {
        console.warn('온라인 리그 시즌 보상을 받지 못했습니다', error);
      }
    }
    // 잘못 준 지난 시즌 보상의 차액 (2026-11-02)
    try {
      for (const text of (await this.options.onRewardFix?.(status.minGamesForReward)) ?? []) {
        await alertSky(text, this.root, { label: '받기' });
      }
    } catch (error) {
      console.warn('온라인 리그 보상 보정을 받지 못했습니다', error);
    }
    // 새 시즌: 지난 로스터가 이번 규정에 맞으면 저절로 다시 확인 (바꾸기 횟수로 안 센다)
    if (status.registered && status.teamSeason !== status.season && status.team.length === ONLINE_ROSTER_SIZE) {
      const problems = this.violations(status.team);
      if (problems.length === 0) {
        try {
          await this.options.api.register({ name: status.name, avatarKey: status.avatarKey, avatarEmotion: status.avatarEmotion, team: status.team });
          this.notice = '새 시즌이 시작됐습니다. 지난 로스터를 그대로 등록했습니다.';
        } catch (error) {
          this.notice = error instanceof Error ? error.message : '로스터를 다시 등록하지 못했습니다.';
        }
      } else {
        this.notice = `새 시즌 규정에 맞지 않아 로스터를 다시 등록해야 합니다: ${problems.join(' · ')}`;
        this.tab = 'roster';
      }
    }
    if (status.unclaimed.length || status.teamSeason !== status.season) await this.reload();
    if (this.status?.openMatch) {
      this.notice ||= '끝나지 않은 시리즈가 있습니다. 이어서 하세요.';
    }
    this.render();
  }

  /** 플레이어 CPU 의 무작위 프로필: 표정 초상화 중 하나 */
  private randomFace(): { key: string; emotion: string } {
    const keys = Object.keys(this.options.emotions);
    if (keys.length === 0) return { key: '0025', emotion: 'Normal' };
    const key = keys[Math.floor(Math.random() * keys.length)];
    const moods = this.options.emotions[key] ?? [];
    return { key, emotion: moods.length ? moods[Math.floor(Math.random() * moods.length)] : 'Normal' };
  }

  private async loadBoard(): Promise<void> {
    try {
      this.board = await this.options.api.leaderboard();
    } catch (error) {
      this.board = null;
      this.error = error instanceof Error ? error.message : '순위표를 불러오지 못했습니다.';
    }
  }

  private async run(task: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.render();
    try {
      await task();
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async showTab(tab: Tab): Promise<void> {
    this.tab = tab;
    this.error = '';
    this.render();
    if (tab === 'ranking') await this.loadBoard();
    if (tab === 'friendly') await this.loadFriendly();
    this.render();
  }

  // ---- 그리기 ----

  private render(): void {
    for (const button of this.tabs.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      button.setAttribute('aria-pressed', String(button.dataset.tab === this.tab));
      button.disabled = this.busy || !this.status;
    }
    this.message.textContent = this.error || this.notice;
    this.message.classList.toggle('is-error', Boolean(this.error));
    this.message.hidden = !this.message.textContent;
    this.renderSide();
    if (!this.status) {
      this.body.replaceChildren(el('p', 'ol-empty', this.error || '온라인 리그에 연결하는 중…'));
      return;
    }
    if (this.tab === 'challenge') this.body.replaceChildren(this.renderChallenge());
    else if (this.tab === 'friendly') this.body.replaceChildren(this.renderFriendly());
    else if (this.tab === 'ranking') this.body.replaceChildren(this.renderRanking());
    else if (this.tab === 'roster') this.body.replaceChildren(this.renderRoster());
    else this.body.replaceChildren(this.renderProfile());
  }

  private renderSide(): void {
    if (this.tab === 'friendly') {
      this.renderFriendlySide();
      return;
    }
    const status = this.status;
    const config = this.config();
    const nodes: HTMLElement[] = [el('h2', 'ol-title', '온라인 리그')];
    if (!status || !config) {
      this.side.replaceChildren(...nodes);
      return;
    }
    const card = el('div', 'ol-me');
    const name = status.name || this.options.playerName;
    card.append(
      avatarFace(this.profile?.key ?? status.avatarKey, this.profile?.emotion ?? status.avatarEmotion, this.options.emotions, 72),
      el('strong', 'ol-me-name', name),
      el('span', 'ol-me-rating', `${status.rating}점`),
      el('span', 'ol-me-rank', status.rank ? `${status.rank}위 / ${status.players}명` : '순위 없음 (도전하면 올라갑니다)'),
      el('span', 'ol-me-record', `도전 ${status.wins}승 ${status.losses}패 · 방어 ${status.defWins}승 ${status.defLosses}패`),
      el('span', `ol-me-today${status.usedToday >= status.dailyLimit ? ' is-done' : ''}`, `오늘 남은 도전 ${Math.max(0, status.dailyLimit - status.usedToday)} / ${status.dailyLimit}`),
    );
    const season = el('div', 'ol-season');
    season.append(
      el('strong', 'ol-season-title', config.title),
      el('span', 'ol-season-range', `${status.season} · ${seasonRangeText(status.season)}`),
      el('span', 'ol-season-left', `시즌 끝까지 ${timeLeft(status.seasonEndsAt)}`),
    );
    if (config.note) season.append(el('p', 'ol-season-note', config.note));
    const rules = el('ul', 'ol-rules');
    for (const line of rulesText(config.rules, itemKo)) rules.append(el('li', '', line));
    const rewards = el('ul', 'ol-rewards');
    rewards.append(el('li', 'ol-rewards-head', `시즌 보상 (도전 ${status.minGamesForReward}번 이상)`));
    for (const bracket of config.rewards) {
      const prize = [
        bracket.money > 0 ? `${bracket.money.toLocaleString('ko-KR')}G` : '',
        ...bracket.items.map((item) => `${itemKo(item.id)} ×${item.qty}`),
        ...bracket.furniture.map((entry) => `${furnitureDef(entry.id)?.name ?? entry.id}${entry.qty > 1 ? ` ×${entry.qty}` : ''}`),
      ].filter(Boolean);
      rewards.append(el('li', '', `${bracketLabel(bracket)}: ${prize.join(' · ') || '없음'}`));
    }
    nodes.push(card, season, rules, rewards);
    this.side.replaceChildren(...nodes);
  }

  private memberCard(member: OnlineMember, extra = ''): HTMLElement {
    const entry = this.options.byKey.get(member.species);
    const card = el('div', `ol-mon${extra ? ` ${extra}` : ''}`);
    card.dataset.species = member.species;
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    if (entry) img.src = memberIconUrl(this.icons, entry, member.shiny, member.gender === 'female');
    const text = el('span', 'ol-mon-text');
    text.append(
      el('strong', '', `${member.nickname || entry?.ko || member.species}${member.shiny ? ' ★' : ''}`),
      el('span', '', member.item ? itemKo(member.item) : '도구 없음'),
    );
    card.append(img, text);
    return card;
  }

  // ---- 도전 ----

  private rosterReady(): string | null {
    const status = this.status!;
    if (!status.registered || status.team.length < ONLINE_ROSTER_SIZE) return '먼저 [로스터] 탭에서 6마리를 등록해 주세요.';
    if (status.teamSeason !== status.season) return '이번 시즌 규정에 맞게 [로스터]를 다시 등록해 주세요.';
    return null;
  }

  private renderChallenge(): HTMLElement {
    const status = this.status!;
    const wrap = el('div', 'ol-challenge');
    const blocked = this.rosterReady();
    if (status.openMatch) {
      const open = el('div', 'ol-open');
      const score = seriesScore(readSeries(this.options.career(), status.openMatch.id));
      open.append(
        el('strong', '', `진행 중인 시리즈: ${status.openMatch.defenderName} (${score.wins}승 ${score.losses}패)`),
        el('span', '', `시작 뒤 60분이 지나면 패배로 처리됩니다 · ${minutesLeft(status.openMatch.startedAt)}`),
      );
      const resume = skyButton('이어하기', 'is-primary');
      resume.dataset.action = 'ol-resume';
      resume.disabled = this.busy;
      resume.addEventListener('click', () => void this.run(() => this.options.onOpenSeries(status.openMatch!, status.team)));
      open.append(resume);
      wrap.append(open);
    }
    const head = el('div', 'ol-challenge-head');
    const left = Math.max(0, status.dailyLimit - status.usedToday);
    head.append(
      el(
        'strong',
        '',
        blocked ??
          (left > 0
            ? `[매칭]을 누르면 내 점수와 비슷한 상대 한 명과 바로 시리즈를 시작합니다 (오늘 ${left}번 남음 · 같은 상대는 하루 1번, 시즌 ${status.sameOpponentPerSeason}번까지)`
            : '오늘 도전을 모두 했습니다. 내일 다시 오세요.'),
      ),
    );
    wrap.append(head);
    if (blocked) {
      const go = skyButton('로스터 등록하러 가기', 'is-primary');
      go.dataset.action = 'ol-go-roster';
      go.addEventListener('click', () => void this.showTab('roster'));
      wrap.append(go);
      return wrap;
    }
    const match = skyButton(this.busy ? '상대를 찾는 중…' : '매칭', 'is-primary ol-match');
    match.dataset.action = 'ol-match';
    match.disabled = this.busy || left <= 0 || Boolean(status.openMatch);
    match.addEventListener('click', () => void this.match());
    wrap.append(match);
    return wrap;
  }

  /** [매칭]: 서버 풀(실제 플레이어·플레이어 CPU) + 미리 넣은 CPU 에서 한 명을 골라 바로 시리즈를 시작한다 */
  private async match(): Promise<void> {
    await this.run(async () => {
      // 막힌 상대·남은 도전은 지금 상태로 본다
      this.status = await this.options.api.status();
      const status = this.status;
      if (this.rosterReady()) throw new Error(this.rosterReady()!);
      if (status.openMatch) {
        await this.options.onOpenSeries(status.openMatch, status.team);
        return;
      }
      if (status.usedToday >= status.dailyLimit) throw new Error('오늘 도전을 모두 했습니다. 내일 다시 도전해 주세요.');
      const pool = await this.options.api.matchPool();
      const pick = pickOpponent(pool, this.options.cpus, status.blocked, (team) => this.violations(team).length === 0, () => this.randomFace());
      if (!pick) throw new Error('지금은 매칭할 상대가 없습니다. 잠시 뒤 다시 시도해 주세요.');
      this.lastPick = pick;
      const result = await this.options.api.start(pick.opponent);
      await this.options.onOpenSeries(result.match, status.team);
    });
  }

  // ---- 친선전 ----

  private friendlyProfile(): FriendlyProfile {
    if (this.friendly?.profile) return this.friendly.profile;
    const status = this.status;
    const fallback = this.randomFace();
    return {
      name: (status?.name || this.options.playerName || '트레이너').slice(0, 12),
      avatarKey: status?.registered ? status.avatarKey : fallback.key,
      avatarEmotion: status?.registered ? status.avatarEmotion : fallback.emotion,
    };
  }

  private async loadFriendly(): Promise<void> {
    try {
      this.friendly = await this.options.friendlyApi.status();
      this.friendlyError = '';
      if (this.friendly.registered && this.friendly.rulesSeason !== this.friendly.season && this.friendly.team.length === FRIENDLY_ROSTER_SIZE) {
        const config = this.options.config(this.friendly.season);
        const problems = rosterViolations(this.friendly.team, config.rules, this.lookup());
        if (problems.length === 0) {
          try {
            await this.options.friendlyApi.register(this.friendlyProfile(), this.friendly.team);
            this.friendly = await this.options.friendlyApi.status();
            this.notice = '새 시즌 규정에 맞춰 친선 로스터를 자동으로 다시 등록했습니다.';
          } catch (error) {
            this.friendlyError = error instanceof Error ? error.message : '친선 로스터를 다시 등록하지 못했습니다.';
          }
        } else {
          this.friendlyError = `현재 시즌 규정에 맞지 않습니다. 다시 등록해 주세요: ${problems.join(' · ')}`;
        }
      }
    } catch (error) {
      this.friendly = null;
      this.friendlyError = error instanceof Error ? error.message : '친선전 서버와 연결하지 못했습니다.';
    }
  }

  private renderFriendlySide(): void {
    const f = this.friendly;
    const nodes: HTMLElement[] = [el('h2', 'ol-title', '친선전'), el('p', 'ol-hint', '순위·점수 없음 · 등록한 파티끼리 무작위 매칭')];
    if (f?.registered) {
      const profile = f.profile ?? this.friendlyProfile();
      const card = el('div', 'ol-me');
      card.append(
        avatarFace(profile.avatarKey, profile.avatarEmotion, this.options.emotions, 72),
        el('strong', 'ol-me-name', profile.name),
        el('span', 'ol-me-record', `친선 로스터 ${f.team.length}마리`),
        el('span', 'ol-hint', '로스터는 언제든 바꿀 수 있습니다.'),
      );
      nodes.push(card);
    } else {
      nodes.push(el('p', 'ol-empty', '친선 로스터를 등록하면 이곳에 표시됩니다.'));
    }
    const active = readFriendlySeries(this.options.career());
    if (active) {
      const score = friendlySeriesScore(active);
      nodes.push(el('p', 'ol-hint', `진행 중인 친선 시리즈 · ${score.wins}승 ${score.losses}패`));
    }
    nodes.push(el('p', 'ol-hint', '온라인 리그 점수·순위·전적과 완전히 별개입니다.'));
    this.side.replaceChildren(...nodes);
  }

  private async loadFriendlyForEdit(): Promise<void> {
    await this.loadFriendly();
    const owned = this.ownedChoices();
    const bySpecies = new Map<string, OwnedPokemon>();
    for (const mon of owned) if (!bySpecies.has(mon.speciesKey)) bySpecies.set(mon.speciesKey, mon);
    this.friendlyDraft = (this.friendly?.team ?? [])
      .map((member) => bySpecies.get(member.species)?.id)
      .filter((id): id is string => Boolean(id))
      .slice(0, FRIENDLY_ROSTER_SIZE);
    this.render();
  }

  private renderFriendly(): HTMLElement {
    if (this.friendlyDraft !== null) return this.renderFriendlyEdit();
    const wrap = el('div', 'ol-friendly');
    wrap.append(el('p', 'ol-ranking-head', '친선전 · 랭킹/점수 없음'));
    wrap.append(el('p', 'ol-hint', '상대는 친선 CPU 풀(친선 로스터 + 정식 도전 로스터 복사본) 중 무작위 · 최근 상대 3명은 피해서 매칭'));
    if (this.friendlyError) wrap.append(el('p', 'ol-empty is-error', this.friendlyError));
    const f = this.friendly;
    if (!f || !f.registered) {
      wrap.append(el('p', 'ol-empty', '아직 친선 로스터가 없습니다. 6마리를 등록해 주세요.'));
      const register = skyButton('친선 로스터 등록', 'is-primary');
      register.dataset.action = 'fl-register';
      register.disabled = this.busy;
      register.addEventListener('click', () => void this.loadFriendlyForEdit());
      wrap.append(register);
      return wrap;
    }
    const active = readFriendlySeries(this.options.career());
    if (active) {
      const score = friendlySeriesScore(active);
      const box = el('div', 'ol-open');
      box.append(
        el('strong', '', `진행 중인 친선 시리즈: ${active.opponent.name}`),
        el('span', '', `${score.wins}승 ${score.losses}패 · 시간 제한 없음`),
      );
      const resume = skyButton('이어하기', 'is-primary');
      resume.dataset.action = 'fl-resume';
      resume.disabled = this.busy;
      resume.addEventListener('click', () => void this.run(() => this.options.onOpenFriendlySeries(active, active.myTeam)));
      const discard = skyButton('폐기', 'ol-close');
      discard.dataset.action = 'fl-discard';
      discard.disabled = this.busy;
      discard.addEventListener('click', () => void this.discardFriendly());
      box.append(resume, discard);
      wrap.append(box);
    }
    const head = el('div', 'ol-challenge-head');
    head.append(el('strong', '', `${f.profile?.name ?? this.friendlyProfile().name} · 친선 로스터 6마리`));
    const edit = skyButton('바꾸기');
    edit.dataset.action = 'fl-edit';
    edit.disabled = this.busy;
    edit.addEventListener('click', () => void this.loadFriendlyForEdit());
    head.append(edit);
    wrap.append(head);
    const grid = el('div', 'ol-roster-grid');
    for (const member of f.team) grid.append(this.memberCard(member));
    wrap.append(grid);
    const match = skyButton(this.busy ? '상대를 찾는 중…' : '랜덤 매칭', 'is-primary ol-match');
    match.dataset.action = 'fl-match';
    match.disabled = this.busy || Boolean(active) || Boolean(this.friendlyError);
    match.addEventListener('click', () => void this.matchFriendly());
    wrap.append(match);
    if (active) wrap.append(el('p', 'ol-hint', '진행 중인 시리즈를 끝내거나 폐기한 뒤 새로 매칭할 수 있습니다.'));
    return wrap;
  }

  private renderFriendlyEdit(): HTMLElement {
    const wrap = el('div', 'ol-roster');
    const draft = this.friendlyDraft ?? [];
    const chosen = draft.map((id) => this.ownedChoices().find((mon) => mon.id === id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
    const snapshot = rosterSnapshot(chosen);
    const config = this.options.config(this.friendly?.season ?? this.status!.season);
    const problems = rosterViolations(snapshot, config.rules, this.lookup());
    const head = el('div', 'ol-roster-head');
    head.append(el('strong', '', `친선 로스터 고르기 ${draft.length} / ${FRIENDLY_ROSTER_SIZE}`));
    const cancel = skyButton('취소');
    cancel.dataset.action = 'fl-edit-cancel';
    cancel.addEventListener('click', () => {
      this.friendlyDraft = null;
      this.render();
    });
    const save = skyButton('등록', 'is-primary');
    save.dataset.action = 'fl-edit-save';
    save.disabled = this.busy || draft.length !== FRIENDLY_ROSTER_SIZE || problems.length > 0;
    save.addEventListener('click', () => void this.saveFriendly(chosen));
    head.append(cancel, save);
    wrap.append(head, el('p', 'ol-hint', '친선 로스터는 하루 제한 없이 언제든 바꿀 수 있습니다. 등록한 포켓몬은 놓아주기·합체가 막히지 않습니다.'));
    if (problems.length) {
      const list = el('ul', 'ol-violations');
      for (const problem of problems) list.append(el('li', '', problem));
      wrap.append(list);
    }
    const grid = el('div', 'ol-owned-grid');
    for (const mon of this.ownedChoices()) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      const picked = draft.includes(mon.id);
      const button = el('button', `ol-owned${picked ? ' is-picked' : ''}`);
      button.type = 'button';
      button.dataset.mon = mon.id;
      button.setAttribute('aria-pressed', String(picked));
      button.disabled = !picked && draft.length >= FRIENDLY_ROSTER_SIZE;
      const img = document.createElement('img');
      img.src = memberIconUrl(this.icons, entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      const text = el('span', 'ol-mon-text');
      text.append(el('strong', '', `${mon.nickname || entry.ko}${mon.shiny ? ' ★' : ''}`), el('span', '', `Lv.${mon.level} · ${mon.item ? itemKo(mon.item) : '도구 없음'}`));
      button.append(img, text);
      button.addEventListener('click', () => {
        const at = draft.indexOf(mon.id);
        if (at >= 0) draft.splice(at, 1);
        else if (draft.length < FRIENDLY_ROSTER_SIZE) draft.push(mon.id);
        this.render();
      });
      grid.append(button);
    }
    wrap.append(grid);
    return wrap;
  }

  private async saveFriendly(chosen: OwnedPokemon[]): Promise<void> {
    if (chosen.length !== FRIENDLY_ROSTER_SIZE) return;
    const team = rosterSnapshot(chosen);
    const config = this.options.config(this.friendly?.season ?? this.status!.season);
    const problems = rosterViolations(team, config.rules, this.lookup());
    if (problems.length) {
      this.error = problems.join(' · ');
      this.render();
      return;
    }
    await this.run(async () => {
      await this.options.friendlyApi.register(this.friendlyProfile(), team);
      this.friendly = await this.options.friendlyApi.status();
      this.friendlyError = '';
      this.friendlyDraft = null;
      this.notice = '친선 로스터를 등록했습니다.';
    });
  }

  private async matchFriendly(): Promise<void> {
    await this.run(async () => {
      if (!this.friendly?.registered) throw new Error('먼저 친선 로스터를 등록해 주세요.');
      const active = readFriendlySeries(this.options.career());
      if (active) {
        await this.options.onOpenFriendlySeries(active, active.myTeam);
        return;
      }
      const opponent = await this.options.friendlyApi.randomOpponent();
      if (!opponent) throw new FriendlyLeagueError('no_opponent');
      const series: FriendlySeriesState = {
        matchId: `friendly-${crypto.randomUUID()}`,
        opponent,
        myTeam: this.friendly.team,
        games: [],
        startedAt: new Date().toISOString(),
      };
      await this.options.onFriendlySeriesChange(series);
      await this.options.onOpenFriendlySeries(series, this.friendly.team);
    });
  }

  private async discardFriendly(): Promise<void> {
    if (!(await confirmSky('진행 중인 친선 시리즈를 폐기할까요?\n로컬 기록만 지우며 온라인 리그에는 영향이 없습니다.', this.root, { yes: '폐기', no: '취소' }))) return;
    await this.options.onFriendlySeriesChange(null);
    this.notice = '친선 시리즈를 폐기했습니다.';
    this.render();
  }
  // ---- 순위표 ----

  private renderRanking(): HTMLElement {
    const wrap = el('div', 'ol-ranking');
    const board = this.board;
    if (!board) {
      wrap.append(el('p', 'ol-empty', '순위표를 불러오는 중…'));
      return wrap;
    }
    wrap.append(el('p', 'ol-ranking-head', `${board.season} · 참가 ${board.players}명 (도전을 한 번 이상 한 사람)`));
    const list = el('ol', 'ol-ranking-list');
    const row = (r: OnlineLeaderboard['top'][number], mine: boolean): HTMLElement => {
      const li = el('li', `ol-rank-row${mine ? ' is-me' : ''}`);
      li.append(
        el('span', 'ol-rank-no', `${r.rank}`),
        avatarFace(r.avatarKey, r.avatarEmotion, this.options.emotions, 36),
        el('strong', 'ol-rank-name', r.name),
        el('span', 'ol-rank-rating', `${r.rating}점`),
        el('span', 'ol-rank-record', `${r.wins}승 ${r.losses}패`),
      );
      return li;
    };
    const meId = board.me?.userId;
    for (const r of board.top) list.append(row(r, r.userId === meId));
    if (board.me && !board.top.some((r) => r.userId === meId)) {
      list.append(el('li', 'ol-rank-gap', '…'), row(board.me, true));
    }
    if (board.top.length === 0) list.append(el('li', 'ol-empty', '아직 이번 시즌 기록이 없습니다.'));
    wrap.append(list);
    return wrap;
  }

  // ---- 로스터 ----

  private ownedChoices(): OwnedPokemon[] {
    // 박스 화면 순서: 목장 칸(즐겨찾기 먼저) → 박스 1번부터 칸 순서 (2026-10-31 사용자: 어떤 메뉴든 박스에 넣어 둔 순서)
    const career = this.options.career();
    const byId = new Map(career.owned.map((mon) => [mon.id, mon]));
    const boxed = career.boxes.flat().map((id) => byId.get(id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
    return [...ranchOrder(career), ...boxed].filter((mon) => this.options.byKey.has(mon.speciesKey));
  }

  private renderRoster(): HTMLElement {
    const status = this.status!;
    const wrap = el('div', 'ol-roster');
    const changedToday = status.teamChangedToday;
    const sameSeason = status.teamSeason === status.season;
    if (this.draft === null) {
      const head = el('div', 'ol-roster-head');
      head.append(
        el(
          'strong',
          '',
          !status.registered
            ? '아직 로스터가 없습니다. 6마리(도구 포함)를 등록하세요.'
            : sameSeason
              ? `등록한 로스터 · 방어 ${status.defWins}승 ${status.defLosses}패`
              : '지난 시즌 로스터 — 이번 시즌 규정으로 다시 등록해야 합니다.',
        ),
      );
      const edit = skyButton(status.registered ? '바꾸기' : '등록하기', 'is-primary');
      edit.dataset.action = 'ol-roster-edit';
      edit.disabled = this.busy || (changedToday && sameSeason);
      if (changedToday && sameSeason) head.append(el('span', 'ol-roster-lock', '오늘 이미 바꿨습니다. 내일 바꿀 수 있습니다.'));
      edit.addEventListener('click', () => {
        // 지금 로스터(세이브에 남긴 id 중 아직 가진 것)에서 시작한다
        const owned = new Set(this.ownedChoices().map((mon) => mon.id));
        this.draft = status.registered ? onlineRosterIds(this.options.career()).filter((id) => owned.has(id)).slice(0, ONLINE_ROSTER_SIZE) : [];
        this.render();
      });
      head.append(edit);
      wrap.append(head);
      wrap.append(
        el('p', 'ol-hint', '로스터는 등록한 순간의 모습(Lv.50 기준 능력·기술·도구)으로 도전과 방어에 쓰입니다. 세이브 속 포켓몬을 키워도 바뀌지 않고, 바꾸기는 하루 1번입니다. 등록한 포켓몬은 놓아주기·합체가 막힙니다.'),
      );
      const grid = el('div', 'ol-roster-grid');
      for (const member of status.team) grid.append(this.memberCard(member));
      wrap.append(grid);
      return wrap;
    }
    // 고르기
    const draft = this.draft;
    const chosen = draft.map((id) => this.ownedChoices().find((mon) => mon.id === id)).filter((m): m is OwnedPokemon => Boolean(m));
    const snapshot = rosterSnapshot(chosen);
    const problems = this.violations(snapshot);
    const head = el('div', 'ol-roster-head');
    head.append(el('strong', '', `로스터 고르기 ${draft.length} / ${ONLINE_ROSTER_SIZE}`));
    const cancel = skyButton('취소');
    cancel.dataset.action = 'ol-roster-cancel';
    cancel.addEventListener('click', () => {
      this.draft = null;
      this.render();
    });
    const save = skyButton('등록', 'is-primary');
    save.dataset.action = 'ol-roster-save';
    save.disabled = this.busy || draft.length !== ONLINE_ROSTER_SIZE || problems.length > 0;
    save.addEventListener('click', () => void this.saveRoster(chosen));
    head.append(cancel, save);
    wrap.append(head);
    if (problems.length) {
      const list = el('ul', 'ol-violations');
      for (const p of problems) list.append(el('li', '', p));
      wrap.append(list);
    }
    const grid = el('div', 'ol-owned-grid');
    for (const mon of this.ownedChoices()) {
      const entry = this.options.byKey.get(mon.speciesKey)!;
      const picked = draft.includes(mon.id);
      const button = el('button', `ol-owned${picked ? ' is-picked' : ''}`);
      button.type = 'button';
      button.dataset.mon = mon.id;
      button.setAttribute('aria-pressed', String(picked));
      button.disabled = !picked && draft.length >= ONLINE_ROSTER_SIZE;
      const img = document.createElement('img');
      img.src = memberIconUrl(this.icons, entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      const text = el('span', 'ol-mon-text');
      text.append(el('strong', '', `${mon.nickname || entry.ko}${mon.shiny ? ' ★' : ''}`), el('span', '', `Lv.${mon.level} · ${mon.item ? itemKo(mon.item) : '도구 없음'}`));
      button.append(img, text);
      button.addEventListener('click', () => {
        const at = draft.indexOf(mon.id);
        if (at >= 0) draft.splice(at, 1);
        else if (draft.length < ONLINE_ROSTER_SIZE) draft.push(mon.id);
        this.render();
      });
      grid.append(button);
    }
    wrap.append(grid);
    return wrap;
  }

  private async saveRoster(chosen: OwnedPokemon[]): Promise<void> {
    const status = this.status!;
    const team = rosterSnapshot(chosen);
    if (team.length !== ONLINE_ROSTER_SIZE) return;
    const changing = status.registered && status.teamSeason === status.season;
    if (changing && !(await confirmSky('로스터는 하루에 한 번만 바꿀 수 있습니다. 이대로 등록할까요?', this.root, { yes: '등록', no: '취소' }))) return;
    await this.run(async () => {
      const profile = this.profileValue();
      const result = await this.options.api.register({ name: profile.name, avatarKey: profile.key, avatarEmotion: profile.emotion, team });
      await this.options.onRosterSaved(chosen.map((mon) => mon.id), result.season);
      this.draft = null;
      this.notice = '로스터를 등록했습니다.';
      await this.reload();
    });
  }

  // ---- 프로필 ----

  private profileValue(): { name: string; key: string; emotion: string } {
    const status = this.status!;
    return (
      this.profile ?? {
        name: (status.name || this.options.playerName || '트레이너').slice(0, 12),
        key: status.registered ? status.avatarKey : '0025',
        emotion: status.registered ? status.avatarEmotion : 'Normal',
      }
    );
  }

  private renderProfile(): HTMLElement {
    const status = this.status!;
    const value = this.profileValue();
    const wrap = el('div', 'ol-profile');
    const row = el('div', 'ol-profile-row');
    const name = document.createElement('input');
    name.type = 'text';
    name.className = 'ol-profile-name';
    name.maxLength = 12;
    name.value = value.name;
    name.placeholder = '이름 (12자)';
    name.setAttribute('aria-label', '온라인 리그 이름');
    name.addEventListener('input', () => {
      this.profile = { ...this.profileValue(), name: name.value.trim().slice(0, 12) };
    });
    const save = skyButton(status.registered ? '저장' : '로스터 등록 때 함께 저장', 'is-primary');
    save.dataset.action = 'ol-profile-save';
    save.disabled = this.busy || !status.registered;
    save.addEventListener('click', () =>
      void this.run(async () => {
        const v = this.profileValue();
        if (!v.name) throw new Error('이름을 적어 주세요.');
        // 로스터는 그대로 (바꾸기 횟수로 세지 않는다)
        await this.options.api.register({ name: v.name, avatarKey: v.key, avatarEmotion: v.emotion, team: status.team });
        this.profile = null;
        this.picking = false;
        this.notice = '프로필을 저장했습니다.';
        await this.reload();
      }),
    );
    row.append(el('span', 'ol-profile-label', '이름'), name, save);
    // 초상화: 평소엔 지금 모습 + [변경]. [변경]을 누르면 고르기(검색·표정)를 연다
    const faceRow = el('div', 'ol-profile-face');
    const change = skyButton(this.picking ? '닫기' : '변경');
    change.dataset.action = 'ol-profile-change';
    change.addEventListener('click', () => {
      this.picking = !this.picking;
      this.render();
    });
    faceRow.append(
      avatarFace(value.key, value.emotion, this.options.emotions, 96),
      el('span', 'ol-hint', status.registered ? '초상화를 바꾸려면 [변경]을 누르세요.' : '처음엔 초상화가 무작위로 정해집니다. 바꾸려면 [변경]을 누르세요.'),
      change,
    );
    wrap.append(row, faceRow);
    if (!this.picking) return wrap;
    const picker = new AvatarPicker({
      byKey: this.options.byKey,
      emotions: this.options.emotions,
      key: value.key,
      emotion: value.emotion,
      onChange: (key, emotion) => {
        this.profile = { ...this.profileValue(), key, emotion };
        this.renderSide();
        faceRow.firstElementChild?.replaceWith(avatarFace(key, emotion, this.options.emotions, 96));
      },
    });
    wrap.append(picker.root);
    return wrap;
  }
}

function timeLeft(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return '곧 끝남';
  const hours = Math.floor(ms / 3600000);
  return hours >= 24 ? `${Math.floor(hours / 24)}일 ${hours % 24}시간` : `${hours}시간 ${Math.floor((ms % 3600000) / 60000)}분`;
}

function minutesLeft(startedAt: string): string {
  const left = 60 - Math.floor((Date.now() - new Date(startedAt).getTime()) / 60000);
  return left > 0 ? `남은 시간 ${left}분` : '시간이 지났습니다';
}







