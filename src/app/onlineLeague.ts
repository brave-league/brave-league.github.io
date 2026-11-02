// 온라인 리그 (2026-10-30, 사용자 결정 · 계획 C:\Users\Yakotako\.claude\plans\golden-soaring-acorn.md).
// - 비동기 대전: 각자 등록한 로스터(6마리 사본)를 남이 AI 로 상대한다. 3판 2선승, 판마다 3마리, 양측 Lv.50.
// - 온라인 대전은 턴·피로도·부상·경험치를 쓰지 않는다 (세이브 속 포켓몬은 그대로).
// - 서버(supabase/migrations/0002_online_league.sql)의 ol_* 함수가 하루 도전 수·같은 상대 제한·엘로 점수를 맡는다.
//   여기는 그 함수를 부르는 얇은 층(OnlineLeagueApi) + 화면이 쓰는 계산(잠금·로스터 사본·매칭).
// - 매칭 (2026-10-30 사용자): 상대 목록·새로고침 없이 [매칭] 한 번에 한 명 → 바로 VS 창. 순서는
//   실제 플레이어 → 플레이어 CPU(예전에 등록했던 사람의 로스터, 이름·프로필 무작위) → 미리 넣은 가상 플레이어 CPU 30명
//   (data/online_cpu.json, scripts/online-cpu.cjs). 같은 순서 안에서는 내 점수와 가까운 순 (pickOpponent).
// - 개발 서버에서는 window.__pblOnlineFake 에 가짜 서버(createFakeOnlineLeague)를 꽂아 probe 가 실서버 없이 돈다.
import { normalizeMember, type LeagueMember } from './league';
import { RANKS, rankOf } from './ranks';
import { seasonIdAt, seasonMonday, shiftSeason } from './onlineLeagueRules';
import { supabase, supabaseConfigured } from './supabase';
import { normalizeTactics, type Tactics } from '../game/tactics';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';

/** 로스터 한 마리 (서버에 저장되는 사본) */
export interface OnlineMember extends LeagueMember {
  nickname?: string;
  tactics?: Tactics;
}

export interface OnlineMatch {
  id: string;
  season: string;
  defender: string | null;
  cpuId: string | null;
  opponentKey: string;
  defenderTeam: OnlineMember[];
  defenderName: string;
  defenderAvatarKey: string;
  defenderAvatarEmotion: string;
  defenderRating: number;
  startedAt: string;
}

export interface OnlineStatus {
  season: string;
  seasonEndsAt: string;
  today: string;
  dailyLimit: number;
  usedToday: number;
  minGamesForReward: number;
  sameOpponentPerSeason: number;
  registered: boolean;
  name: string;
  avatarKey: string;
  avatarEmotion: string;
  team: OnlineMember[];
  teamSeason: string;
  teamChangedToday: boolean;
  rating: number;
  wins: number;
  losses: number;
  games: number;
  defWins: number;
  defLosses: number;
  rank: number | null;
  players: number;
  openMatch: OnlineMatch | null;
  /** 오늘 싸웠거나 이번 시즌 n번 만난 상대 ('u:<id>' / 'c:<cpu id>') */
  blocked: string[];
  /** 보상을 안 받은 지난 시즌 */
  unclaimed: string[];
}

/** 매칭 풀의 한 사람 (실제 플레이어 또는 플레이어 CPU 의 원래 주인) */
export interface OnlinePoolEntry {
  userId: string;
  team: OnlineMember[];
  rating: number;
}

/** 서버가 주는 매칭 풀 (ol_match_pool): 나·오늘/시즌 n번 만난 사람은 이미 빠졌고, 점수가 가까운 순 */
export interface OnlineMatchPool {
  rating: number;
  /** 이번 시즌 로스터를 등록한 실제 플레이어 (1순위) */
  players: OnlinePoolEntry[];
  /** 이번 시즌엔 아직 안 온, 예전에 등록한 플레이어 = 플레이어 CPU (2순위) */
  ghosts: OnlinePoolEntry[];
}

export interface OnlineFinish {
  delta: number;
  rating: number;
  wins: number;
  losses: number;
  games: number;
}

export interface OnlineLeaderRow {
  rank: number;
  userId: string;
  name: string;
  avatarKey: string;
  avatarEmotion: string;
  rating: number;
  wins: number;
  losses: number;
  games: number;
}

export interface OnlineLeaderboard {
  season: string;
  players: number;
  top: OnlineLeaderRow[];
  me: OnlineLeaderRow | null;
}

export interface OnlineClaim {
  season: string;
  already: boolean;
  eligible: boolean;
  rank: number | null;
  rating: number | null;
  games: number;
  players: number;
}

export type OnlineOpponent =
  | { defender: string }
  | { ghost: string; name: string; avatarKey: string; avatarEmotion: string }
  | { cpuId: string; cpuName: string; cpuTeam: OnlineMember[]; avatarKey: string; avatarEmotion: string; rating: number };

export interface OnlineLeagueApi {
  status(): Promise<OnlineStatus>;
  register(input: { name: string; avatarKey: string; avatarEmotion: string; team: OnlineMember[] }): Promise<{ season: string; counted: boolean }>;
  matchPool(): Promise<OnlineMatchPool>;
  start(opponent: OnlineOpponent): Promise<{ resumed: boolean; match: OnlineMatch }>;
  finish(matchId: string, result: 'W' | 'L', score: string): Promise<OnlineFinish>;
  leaderboard(season?: string): Promise<OnlineLeaderboard>;
  claim(season: string): Promise<OnlineClaim>;
  /** 내가 그 시즌 보상을 받을 때 서버에 남은 기록 (online_league_claims 내 줄). 없으면 null */
  claimRecord(season: string): Promise<OnlineClaimRecord | null>;
}

/** online_league_claims 의 내 줄 — ol_claim 이 보상을 줄 때 적은 순위·점수·도전 수 */
export interface OnlineClaimRecord {
  season: string;
  rank: number | null;
  rating: number | null;
  games: number;
}

// ---- 오류 ----

const ERROR_TEXT: Record<string, string> = {
  not_signed_in: '구글 계정으로 로그인해야 참가할 수 있습니다.',
  invalid_team: '로스터가 올바르지 않습니다 (6마리·기술·노력치를 확인해 주세요).',
  roster_locked_today: '로스터는 하루에 한 번만 바꿀 수 있습니다. 내일 다시 바꿔 주세요.',
  no_roster: '이번 시즌 로스터를 먼저 등록해 주세요.',
  daily_limit: '오늘 도전을 모두 했습니다. 내일 다시 도전해 주세요.',
  opponent_blocked: '이 상대와는 오늘 이미 싸웠거나 이번 시즌에 충분히 만났습니다.',
  opponent_gone: '상대가 로스터를 바꾸는 중입니다. 다른 상대를 골라 주세요.',
  bad_opponent: '상대를 찾지 못했습니다.',
  match_closed: '시리즈 시간이 지나 결과를 올리지 못했습니다 (패배로 처리됨).',
  bad_result: '결과를 올리지 못했습니다.',
  season_not_over: '아직 끝나지 않은 시즌입니다.',
};

export class OnlineLeagueError extends Error {
  constructor(readonly code: string, message?: string) {
    super(message ?? ERROR_TEXT[code] ?? '온라인 리그 서버와 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    this.name = 'OnlineLeagueError';
  }
}

/** 서버 오류 글에서 코드(daily_limit 등)를 찾는다 */
function toError(error: unknown): OnlineLeagueError {
  if (error instanceof OnlineLeagueError) return error;
  const text = String((error as { message?: string })?.message ?? error ?? '');
  const code = Object.keys(ERROR_TEXT).find((key) => text.includes(key));
  return new OnlineLeagueError(code ?? 'network');
}

// ---- 응답 정리 (서버를 믿지 않고 모양을 맞춘다) ----

type Raw = Record<string, unknown>;
const num = (value: unknown, fallback = 0): number => (Number.isFinite(Number(value)) && value !== null ? Number(value) : fallback);
const text = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);

export function sanitizeTeam(value: unknown): OnlineMember[] {
  if (!Array.isArray(value)) return [];
  const out: OnlineMember[] = [];
  for (const raw of value.slice(0, 6)) {
    const member = normalizeMember(raw);
    if (!member) continue;
    const extra = (raw ?? {}) as Raw;
    const online: OnlineMember = { ...member, level: 50 };
    if (typeof extra.nickname === 'string' && extra.nickname.trim()) online.nickname = extra.nickname.trim().slice(0, 12);
    if (extra.tactics && typeof extra.tactics === 'object') online.tactics = normalizeTactics(extra.tactics as Partial<Tactics>);
    out.push(online);
  }
  return out;
}

function toMatch(raw: unknown): OnlineMatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Raw;
  return {
    id: text(m.id),
    season: text(m.season),
    defender: typeof m.defender === 'string' ? m.defender : null,
    cpuId: typeof m.cpu_id === 'string' ? m.cpu_id : null,
    opponentKey: text(m.opponent_key),
    defenderTeam: sanitizeTeam(m.defender_team),
    defenderName: text(m.defender_name, '???'),
    defenderAvatarKey: text(m.defender_avatar_key, '0000'),
    defenderAvatarEmotion: text(m.defender_avatar_emotion, 'Normal'),
    defenderRating: num(m.defender_rating, 1000),
    startedAt: text(m.started_at),
  };
}

function toStatus(raw: unknown): OnlineStatus {
  const s = (raw ?? {}) as Raw;
  return {
    season: text(s.season, seasonIdAt()),
    seasonEndsAt: text(s.season_ends_at),
    today: text(s.today),
    dailyLimit: num(s.daily_limit, 5),
    usedToday: num(s.used_today),
    minGamesForReward: num(s.min_games_for_reward, 5),
    sameOpponentPerSeason: num(s.same_opponent_per_season, 3),
    registered: s.registered === true,
    name: text(s.name),
    avatarKey: text(s.avatar_key, '0025'),
    avatarEmotion: text(s.avatar_emotion, 'Normal'),
    team: sanitizeTeam(s.team),
    teamSeason: text(s.team_season),
    teamChangedToday: s.team_changed_today === true,
    rating: num(s.rating, 1000),
    wins: num(s.wins),
    losses: num(s.losses),
    games: num(s.games),
    defWins: num(s.def_wins),
    defLosses: num(s.def_losses),
    rank: s.rank === null || s.rank === undefined ? null : num(s.rank),
    players: num(s.players),
    openMatch: toMatch(s.open_match),
    blocked: Array.isArray(s.blocked) ? s.blocked.filter((k): k is string => typeof k === 'string') : [],
    unclaimed: Array.isArray(s.unclaimed) ? s.unclaimed.filter((k): k is string => typeof k === 'string') : [],
  };
}

function toLeaderRow(raw: unknown): OnlineLeaderRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Raw;
  return {
    rank: num(r.rank, 0),
    userId: text(r.user_id),
    name: text(r.name, '???'),
    avatarKey: text(r.avatar_key, '0025'),
    avatarEmotion: text(r.avatar_emotion, 'Normal'),
    rating: num(r.rating, 1000),
    wins: num(r.wins),
    losses: num(r.losses),
    games: num(r.games),
  };
}

// ---- Supabase ----

export function createSupabaseOnlineLeague(): OnlineLeagueApi | null {
  const client = supabase;
  if (!client) return null;
  const call = async (fn: string, args?: Record<string, unknown>): Promise<unknown> => {
    const { data, error } = await client.rpc(fn, args ?? {});
    if (error) throw toError(error);
    return data;
  };
  return {
    status: async () => toStatus(await call('ol_status')),
    register: async (input) => {
      const data = (await call('ol_register', {
        p_name: input.name,
        p_avatar_key: input.avatarKey,
        p_avatar_emotion: input.avatarEmotion,
        p_team: input.team,
      })) as Raw;
      return { season: text(data?.season), counted: data?.counted === true };
    },
    matchPool: async () => {
      const data = ((await call('ol_match_pool')) ?? {}) as Raw;
      const list = (value: unknown): OnlinePoolEntry[] =>
        (Array.isArray(value) ? value : []).map((raw) => {
          const c = (raw ?? {}) as Raw;
          return { userId: text(c.user_id), team: sanitizeTeam(c.team), rating: num(c.rating, 1000) };
        }).filter((c) => c.userId);
      return { rating: num(data.rating, 1000), players: list(data.players), ghosts: list(data.ghosts) };
    },
    start: async (opponent) => {
      const args =
        'defender' in opponent
          ? { p_defender: opponent.defender }
          : 'ghost' in opponent
            ? { p_ghost: opponent.ghost, p_cpu_name: opponent.name, p_avatar_key: opponent.avatarKey, p_avatar_emotion: opponent.avatarEmotion }
            : {
                p_cpu_id: opponent.cpuId,
                p_cpu_name: opponent.cpuName,
                p_cpu_team: opponent.cpuTeam,
                p_avatar_key: opponent.avatarKey,
                p_avatar_emotion: opponent.avatarEmotion,
                p_cpu_rating: opponent.rating,
              };
      const data = (await call('ol_start', args)) as Raw;
      const match = toMatch(data?.match);
      if (!match) throw new OnlineLeagueError('bad_opponent');
      return { resumed: data?.resumed === true, match };
    },
    finish: async (matchId, result, score) => {
      const data = (await call('ol_finish', { p_match: matchId, p_result: result, p_score: score })) as Raw;
      return { delta: num(data?.delta), rating: num(data?.rating, 1000), wins: num(data?.wins), losses: num(data?.losses), games: num(data?.games) };
    },
    leaderboard: async (season) => {
      const data = (await call('ol_leaderboard', { p_season: season ?? null, p_limit: 50 })) as Raw;
      return {
        season: text(data?.season),
        players: num(data?.players),
        top: (Array.isArray(data?.top) ? data.top : []).map(toLeaderRow).filter((r): r is OnlineLeaderRow => r !== null),
        me: toLeaderRow(data?.me),
      };
    },
    claim: async (season) => {
      const data = (await call('ol_claim', { p_season: season })) as Raw;
      return {
        season: text(data?.season, season),
        already: data?.already === true,
        eligible: data?.eligible === true,
        rank: data?.rank === null || data?.rank === undefined ? null : num(data.rank),
        rating: data?.rating === null || data?.rating === undefined ? null : num(data.rating),
        games: num(data?.games),
        players: num(data?.players),
      };
    },
    claimRecord: async (season) => {
      // RLS(online_league_claims_own)가 내 줄만 보여 준다
      const { data, error } = await client
        .from('online_league_claims')
        .select('season, rank, rating, games')
        .eq('season', season)
        .maybeSingle();
      if (error) throw toError(error);
      if (!data) return null;
      const r = data as Raw;
      return {
        season: text(r.season, season),
        rank: r.rank === null || r.rank === undefined ? null : num(r.rank),
        rating: r.rating === null || r.rating === undefined ? null : num(r.rating),
        games: num(r.games),
      };
    },
  };
}

// ---- 가짜 서버 (probe 용, 서버 함수와 같은 규칙) ----

export interface FakeOnlinePlayer {
  userId: string;
  name: string;
  avatarKey: string;
  avatarEmotion: string;
  team: OnlineMember[];
  teamSeason: string;
  teamChangedOn: string | null;
}

interface FakeRating {
  rating: number;
  wins: number;
  losses: number;
  games: number;
  defWins: number;
  defLosses: number;
}

interface FakeMatch extends OnlineMatch {
  attacker: string;
  startedOn: string;
  startedMs: number;
  result: 'W' | 'L' | null;
  delta: number | null;
}

export interface FakeOnlineLeague extends OnlineLeagueApi {
  /** 로그인한 것처럼 볼지 (게스트 안내 확인용 false) */
  signedIn: boolean;
  me: string;
  /** 지금 시각 (probe 가 날짜·시즌을 옮긴다) */
  now: Date;
  dailyLimit: number;
  minGamesForReward: number;
  sameOpponentPerSeason: number;
  seriesMinutes: number;
  players: Map<string, FakeOnlinePlayer>;
  ratings: Map<string, FakeRating>;
  matches: FakeMatch[];
  claims: Set<string>;
  /** online_league_claims 대신 (probe 가 예전에 받은 기록을 직접 넣을 수 있다) */
  claimRecords: Map<string, OnlineClaimRecord>;
  /** 다른 유저 하나를 넣는다 (이번 시즌 로스터 확인됨) */
  addPlayer(player: Partial<FakeOnlinePlayer> & { userId: string; team: OnlineMember[] }, rating?: number): void;
}

export function createFakeOnlineLeague(): FakeOnlineLeague {
  const kstDay = (now: Date): string => new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const fake: FakeOnlineLeague = {
    signedIn: true,
    me: 'me',
    now: new Date(),
    dailyLimit: 5,
    minGamesForReward: 5,
    sameOpponentPerSeason: 3,
    seriesMinutes: 60,
    players: new Map(),
    ratings: new Map(),
    matches: [],
    claims: new Set(),
    claimRecords: new Map(),
    addPlayer(player, rating = 1000) {
      const season = seasonIdAt(fake.now);
      fake.players.set(player.userId, {
        name: player.name ?? player.userId,
        avatarKey: player.avatarKey ?? '0025',
        avatarEmotion: player.avatarEmotion ?? 'Normal',
        teamSeason: player.teamSeason ?? season,
        teamChangedOn: null,
        ...player,
      });
      ratingOf(season, player.userId).rating = rating;
    },
    async status() {
      need();
      closeStale();
      const season = seasonIdAt(fake.now);
      const today = kstDay(fake.now);
      const p = fake.players.get(fake.me);
      const r = fake.ratings.get(`${season}|${fake.me}`);
      const rows = seasonRows(season);
      const rank = r && r.games > 0 ? rows.find((row) => row.userId === fake.me)?.rank ?? null : null;
      const open = fake.matches.find((m) => m.attacker === fake.me && m.result === null) ?? null;
      const unclaimed = [...fake.ratings.entries()]
        .filter(([key, v]) => key.endsWith(`|${fake.me}`) && v.games > 0)
        .map(([key]) => key.split('|')[0])
        .filter((s) => s < season && !fake.claims.has(s))
        .sort()
        .reverse()
        .slice(0, 4);
      // 다음 월요일 0시 (한국 시간) = 이번 월요일(UTC 0시 Date) - 9시간 + 7일
      const monday = seasonMonday(season)?.getTime() ?? fake.now.getTime();
      return {
        season,
        seasonEndsAt: new Date(monday - 9 * 3600 * 1000 + 7 * 86400000).toISOString(),
        today,
        dailyLimit: fake.dailyLimit,
        usedToday: fake.matches.filter((m) => m.attacker === fake.me && m.startedOn === today).length,
        minGamesForReward: fake.minGamesForReward,
        sameOpponentPerSeason: fake.sameOpponentPerSeason,
        registered: Boolean(p),
        name: p?.name ?? '',
        avatarKey: p?.avatarKey ?? '0025',
        avatarEmotion: p?.avatarEmotion ?? 'Normal',
        team: p ? sanitizeTeam(p.team) : [],
        teamSeason: p?.teamSeason ?? '',
        teamChangedToday: Boolean(p && p.teamSeason === season && p.teamChangedOn === today),
        rating: r?.rating ?? 1000,
        wins: r?.wins ?? 0,
        losses: r?.losses ?? 0,
        games: r?.games ?? 0,
        defWins: r?.defWins ?? 0,
        defLosses: r?.defLosses ?? 0,
        rank: rank && rank > 0 ? rank : null,
        players: rows.length,
        openMatch: open ? strip(open) : null,
        blocked: blockedKeys(),
        unclaimed,
      };
    },
    async register(input) {
      need();
      if (input.team.length !== 6) throw new OnlineLeagueError('invalid_team');
      const season = seasonIdAt(fake.now);
      const today = kstDay(fake.now);
      const old = fake.players.get(fake.me);
      let counted = false;
      if (old && old.teamSeason === season && JSON.stringify(old.team) !== JSON.stringify(input.team)) {
        if (old.teamChangedOn === today) throw new OnlineLeagueError('roster_locked_today');
        counted = true;
      }
      fake.players.set(fake.me, {
        userId: fake.me,
        name: input.name.trim().slice(0, 12),
        avatarKey: input.avatarKey,
        avatarEmotion: input.avatarEmotion,
        team: JSON.parse(JSON.stringify(input.team)) as OnlineMember[],
        teamSeason: season,
        teamChangedOn: counted ? today : (old?.teamChangedOn ?? null),
      });
      ratingOf(season, fake.me);
      return { season, counted };
    },
    async matchPool() {
      need();
      const season = seasonIdAt(fake.now);
      const mine = fake.ratings.get(`${season}|${fake.me}`)?.rating ?? 1000;
      const blocked = new Set(blockedKeys());
      const pool = [...fake.players.values()]
        .filter((p) => p.userId !== fake.me && !blocked.has(`u:${p.userId}`))
        .map((p) => ({ p, rating: p.teamSeason === season ? ratingOf(season, p.userId).rating : lastRating(p.userId) }))
        .sort((a, b) => Math.max(Math.abs(a.rating - mine), 100) - Math.max(Math.abs(b.rating - mine), 100));
      const entry = ({ p, rating }: (typeof pool)[number]): OnlinePoolEntry => ({ userId: p.userId, team: sanitizeTeam(p.team), rating });
      return {
        rating: mine,
        players: pool.filter(({ p }) => p.teamSeason === season).slice(0, 20).map(entry),
        ghosts: pool.filter(({ p }) => p.teamSeason !== season).slice(0, 20).map(entry),
      };
    },
    async start(opponent) {
      need();
      const season = seasonIdAt(fake.now);
      const today = kstDay(fake.now);
      const mine = fake.players.get(fake.me);
      if (!mine || mine.teamSeason !== season) throw new OnlineLeagueError('no_roster');
      closeStale();
      const open = fake.matches.find((m) => m.attacker === fake.me && m.result === null);
      if (open) return { resumed: true, match: strip(open) };
      if (fake.matches.filter((m) => m.attacker === fake.me && m.startedOn === today).length >= fake.dailyLimit) {
        throw new OnlineLeagueError('daily_limit');
      }
      const key = 'defender' in opponent ? `u:${opponent.defender}` : 'ghost' in opponent ? `u:${opponent.ghost}` : `c:${opponent.cpuId}`;
      if (blockedKeys().includes(key)) throw new OnlineLeagueError('opponent_blocked');
      let match: FakeMatch;
      const base = { id: `m${fake.matches.length + 1}`, season, attacker: fake.me, opponentKey: key, startedAt: fake.now.toISOString(), startedOn: today, startedMs: fake.now.getTime(), result: null, delta: null };
      if ('defender' in opponent) {
        const opp = fake.players.get(opponent.defender);
        if (!opp || opp.teamSeason !== season || opp.userId === fake.me) throw new OnlineLeagueError('opponent_gone');
        match = { ...base, defender: opp.userId, cpuId: null, defenderTeam: sanitizeTeam(opp.team), defenderName: opp.name, defenderAvatarKey: opp.avatarKey, defenderAvatarEmotion: opp.avatarEmotion, defenderRating: ratingOf(season, opp.userId).rating };
      } else if ('ghost' in opponent) {
        const opp = fake.players.get(opponent.ghost);
        if (!opp || opp.userId === fake.me) throw new OnlineLeagueError('opponent_gone');
        match = { ...base, defender: null, cpuId: 'ghost', defenderTeam: sanitizeTeam(opp.team), defenderName: opponent.name.slice(0, 12) || 'CPU', defenderAvatarKey: opponent.avatarKey, defenderAvatarEmotion: opponent.avatarEmotion, defenderRating: lastRating(opp.userId) };
      } else {
        match = { ...base, defender: null, cpuId: opponent.cpuId, defenderTeam: sanitizeTeam(opponent.cpuTeam), defenderName: opponent.cpuName.slice(0, 12) || 'CPU', defenderAvatarKey: opponent.avatarKey, defenderAvatarEmotion: opponent.avatarEmotion, defenderRating: Math.min(2000, Math.max(500, opponent.rating)) };
      }
      fake.matches.push(match);
      ratingOf(season, fake.me);
      return { resumed: false, match: strip(match) };
    },
    async finish(matchId, result, score) {
      need();
      const m = fake.matches.find((x) => x.id === matchId && x.attacker === fake.me && x.result === null);
      if (!m || fake.now.getTime() - m.startedMs > fake.seriesMinutes * 60000) throw new OnlineLeagueError('match_closed');
      const delta = apply(m, result, score);
      const r = ratingOf(m.season, fake.me);
      return { delta, rating: r.rating, wins: r.wins, losses: r.losses, games: r.games };
    },
    async leaderboard(season) {
      need();
      const s = season ?? seasonIdAt(fake.now);
      const rows = seasonRows(s);
      return { season: s, players: rows.length, top: rows.slice(0, 50), me: rows.find((row) => row.userId === fake.me) ?? null };
    },
    async claim(season) {
      need();
      if (season >= seasonIdAt(fake.now)) throw new OnlineLeagueError('season_not_over');
      if (fake.claims.has(season)) return { season, already: true, eligible: false, rank: null, rating: null, games: 0, players: 0 };
      fake.claims.add(season);
      const rows = seasonRows(season);
      const me = rows.find((row) => row.userId === fake.me) ?? null;
      const games = fake.ratings.get(`${season}|${fake.me}`)?.games ?? 0;
      fake.claimRecords.set(season, { season, rank: me?.rank ?? null, rating: me?.rating ?? null, games });
      return { season, already: false, eligible: games >= fake.minGamesForReward, rank: me?.rank ?? null, rating: me?.rating ?? null, games, players: rows.length };
    },
    async claimRecord(season) {
      need();
      return fake.claimRecords.get(season) ?? null;
    },
  };

  function need(): void {
    if (!fake.signedIn) throw new OnlineLeagueError('not_signed_in');
  }
  function ratingOf(season: string, user: string): FakeRating {
    const key = `${season}|${user}`;
    let r = fake.ratings.get(key);
    if (!r) {
      r = { rating: 1000, wins: 0, losses: 0, games: 0, defWins: 0, defLosses: 0 };
      fake.ratings.set(key, r);
    }
    return r;
  }
  /** 그 사람의 가장 최근 시즌 점수 (플레이어 CPU 의 점수) */
  function lastRating(user: string): number {
    const rows = [...fake.ratings.entries()].filter(([key]) => key.endsWith(`|${user}`)).sort(([a], [b]) => (a < b ? 1 : -1));
    return rows[0]?.[1].rating ?? 1000;
  }
  function seasonRows(season: string): OnlineLeaderRow[] {
    const rows = [...fake.ratings.entries()]
      .filter(([key, r]) => key.startsWith(`${season}|`) && r.games > 0)
      .map(([key, r]) => {
        const userId = key.split('|')[1];
        const p = fake.players.get(userId);
        return { rank: 0, userId, name: p?.name ?? userId, avatarKey: p?.avatarKey ?? '0025', avatarEmotion: p?.avatarEmotion ?? 'Normal', rating: r.rating, wins: r.wins, losses: r.losses, games: r.games };
      })
      .sort((a, b) => b.rating - a.rating || b.wins - a.wins);
    // 점수가 같으면 공동 순위 (2026-10-30 사용자 지시). 승수는 같은 순위 안에서 보여 주는 순서만 정한다
    rows.forEach((row, i) => (row.rank = i > 0 && rows[i - 1].rating === row.rating ? rows[i - 1].rank : i + 1));
    return rows;
  }
  function blockedKeys(): string[] {
    const season = seasonIdAt(fake.now);
    const today = kstDay(fake.now);
    const counts = new Map<string, { n: number; today: boolean }>();
    for (const m of fake.matches) {
      if (m.attacker !== fake.me || m.season !== season) continue;
      const c = counts.get(m.opponentKey) ?? { n: 0, today: false };
      c.n += 1;
      c.today ||= m.startedOn === today;
      counts.set(m.opponentKey, c);
    }
    return [...counts.entries()].filter(([, c]) => c.today || c.n >= fake.sameOpponentPerSeason).map(([key]) => key);
  }
  function apply(m: FakeMatch, result: 'W' | 'L', _score: string): number {
    const r = ratingOf(m.season, m.attacker);
    const k = m.cpuId ? 16 : 32;
    const expected = 1 / (1 + 10 ** ((m.defenderRating - r.rating) / 400));
    const delta = Math.round(k * ((result === 'W' ? 1 : 0) - expected));
    r.rating = Math.max(0, r.rating + delta);
    if (result === 'W') r.wins += 1;
    else r.losses += 1;
    r.games += 1;
    if (m.defender) {
      const d = ratingOf(m.season, m.defender);
      if (result === 'W') d.defLosses += 1;
      else d.defWins += 1;
    }
    m.result = result;
    m.delta = delta;
    return delta;
  }
  function closeStale(): void {
    for (const m of fake.matches) {
      if (m.attacker === fake.me && m.result === null && fake.now.getTime() - m.startedMs > fake.seriesMinutes * 60000) apply(m, 'L', '0-2');
    }
  }
  function strip(m: FakeMatch): OnlineMatch {
    const { attacker: _a, startedOn: _s, startedMs: _m, result: _r, delta: _d, ...rest } = m;
    return JSON.parse(JSON.stringify(rest)) as OnlineMatch;
  }
  return fake;
}

declare global {
  interface Window {
    /** 개발 서버 probe: 가짜 온라인 리그 서버 (createFakeOnlineLeague) */
    __pblOnlineFake?: FakeOnlineLeague;
  }
}

/** 개발 서버에서 probe 가 꽂은 가짜 서버 */
export function fakeOnlineLeague(): FakeOnlineLeague | null {
  return import.meta.env.DEV && typeof window !== 'undefined' ? (window.__pblOnlineFake ?? null) : null;
}

/** 지금 쓸 서버 (가짜 → Supabase, 없으면 null) */
export function onlineLeagueApi(): OnlineLeagueApi | null {
  return fakeOnlineLeague() ?? createSupabaseOnlineLeague();
}

// ---- 잠금 ----

export const ONLINE_MIN_RANK = '브레이브';
export const ONLINE_LOCK_RANK_TEXT = '브레이브 트레이너부터 참가할 수 있습니다!';

/** 브레이브 트레이너(챔피언 포함) 이상인지 */
export function onlineRankReached(career: CareerSaveV1): boolean {
  return RANKS.indexOf(rankOf(career.player.rank)) >= RANKS.indexOf(ONLINE_MIN_RANK);
}

/** 들어갈 수 없는 까닭 (들어갈 수 있으면 null) */
export function onlineLeagueLock(career: CareerSaveV1, signedIn: boolean): string | null {
  if (!onlineRankReached(career)) return ONLINE_LOCK_RANK_TEXT;
  if (!signedIn) return '온라인 리그는 구글 계정으로 로그인해야 참가할 수 있습니다.\n설정 > [구글 계정으로 세이브 이전]으로 옮길 수 있습니다.';
  if (!fakeOnlineLeague() && !supabaseConfigured) return '지금은 온라인 리그 서버에 연결할 수 없습니다.';
  return null;
}

// ---- 로스터 ----

export const ONLINE_ROSTER_SIZE = 6;
export const ONLINE_PICK = 3;
export const ONLINE_LEVEL = 50;

/** 내 포켓몬 → 서버에 올릴 사본 (Lv.50 기준, 별명·전술 포함) */
export function rosterSnapshot(mons: OwnedPokemon[]): OnlineMember[] {
  return mons.slice(0, ONLINE_ROSTER_SIZE).map((mon) => {
    const member: OnlineMember = {
      species: mon.speciesKey,
      level: ONLINE_LEVEL,
      nature: mon.nature ?? 'hardy',
      ability: mon.ability,
      moves: [...mon.moves].slice(0, 4),
      item: mon.item,
      ivs: mon.ivs ? { ...mon.ivs } : null,
      evs: mon.evs ? { ...mon.evs } : null,
      shiny: mon.shiny,
      gender: mon.gender === 'male' || mon.gender === 'female' ? mon.gender : 'none',
    };
    if (mon.nickname) member.nickname = mon.nickname.slice(0, 12);
    if (mon.tactics) member.tactics = normalizeTactics(mon.tactics);
    return member;
  });
}

/** 세이브에 남기는 등록 표시 (놓아주기·합체 안전장치, src/app/onlineRoster.ts) */
export { ONLINE_ROSTER_FLAG, onlineRosterIds, withOnlineRoster } from './onlineRoster';

// ---- 매칭 ----

/** 미리 넣은 가상 플레이어 CPU 한 명 (data/online_cpu.json) */
export interface OnlineCpu {
  id: string;
  name: string;
  avatarKey: string;
  avatarEmotion: string;
  rating: number;
  team: OnlineMember[];
}

export async function loadOnlineCpus(base: string): Promise<OnlineCpu[]> {
  try {
    const response = await fetch(`${base}data/online_cpu.json`, { cache: 'no-store' });
    if (!response.ok) return [];
    const raw = (await response.json()) as { cpus?: unknown };
    return (Array.isArray(raw.cpus) ? raw.cpus : []).flatMap((value): OnlineCpu[] => {
      const c = (value ?? {}) as Raw;
      const id = text(c.id);
      if (!id) return [];
      return [{ id, name: text(c.name, 'CPU').slice(0, 12), avatarKey: text(c.avatarKey, '0025'), avatarEmotion: text(c.avatarEmotion, 'Normal'), rating: num(c.rating, 1000), team: sanitizeTeam(c.team) }];
    });
  } catch {
    return [];
  }
}

// 플레이어 CPU 의 무작위 이름 (꾸밈말 + 이름 + 가끔 숫자, 12자 안)
const NICK_HEAD = ['용감한', '졸린', '반짝이는', '느긋한', '날쌘', '수줍은', '배고픈', '씩씩한', '조용한', '신나는', '빛나는', '차가운', '따뜻한', '엉뚱한', '행복한', '진지한', '새벽의', '전설의', '동네', '떠도는'];
const NICK_TAIL = ['피카츄', '꼬렛', '이브이', '트레이너', '잠만보', '고라파덕', '파이리', '푸린', '토게피', '캠퍼', '등산가', '낚시꾼', '연구원', '배틀러', '도전자', '모험가', '꼬부기', '이상해씨', '나옹', '야돈'];

export function randomNickname(random: () => number = Math.random): string {
  const at = (list: string[]): string => list[Math.floor(random() * list.length)];
  const name = `${at(NICK_HEAD)}${at(NICK_TAIL)}`;
  return (random() < 0.5 ? `${name}${Math.floor(random() * 90) + 10}` : name).slice(0, 12);
}

/** 고른 상대 + 화면에 보일 모습 */
export interface OnlinePick {
  opponent: OnlineOpponent;
  tier: 'player' | 'ghost' | 'cpu';
  name: string;
  rating: number;
}

/**
 * 매칭: 실제 플레이어 → 플레이어 CPU → 미리 넣은 CPU 순서로, 같은 순서 안에서는 점수가 가까운 쪽(±100 안은 무작위)을 고른다.
 * 가까운 상대가 없으면 점수 차가 큰 상대라도 고른다. 로스터가 지금 규정에 안 맞거나 3마리보다 적으면 건너뛴다.
 * 서버 풀은 이미 가까운 순이고 막힌 사람이 빠져 있다. CPU 는 여기서 막힌 것('c:<id>')을 뺀다.
 */
export function pickOpponent(
  pool: OnlineMatchPool,
  cpus: OnlineCpu[],
  blocked: string[],
  fits: (team: OnlineMember[]) => boolean,
  face: () => { key: string; emotion: string },
  random: () => number = Math.random,
): OnlinePick | null {
  const ok = (team: OnlineMember[]): boolean => team.length >= ONLINE_PICK && fits(team);
  const nearest = <T extends { rating: number }>(list: T[]): T | null => {
    if (list.length === 0) return null;
    const gap = (x: T): number => Math.max(Math.abs(x.rating - pool.rating), 100);
    const best = Math.min(...list.map(gap));
    const close = list.filter((x) => gap(x) === best);
    return close[Math.floor(random() * close.length)];
  };
  const player = nearest(pool.players.filter((p) => ok(p.team)));
  if (player) return { opponent: { defender: player.userId }, tier: 'player', name: '', rating: player.rating };
  const ghost = nearest(pool.ghosts.filter((p) => ok(p.team)));
  if (ghost) {
    const look = face();
    const name = randomNickname(random);
    return { opponent: { ghost: ghost.userId, name, avatarKey: look.key, avatarEmotion: look.emotion }, tier: 'ghost', name, rating: ghost.rating };
  }
  const cpu = nearest(cpus.filter((c) => !blocked.includes(`c:${c.id}`) && ok(c.team)));
  if (cpu) {
    return {
      opponent: { cpuId: cpu.id, cpuName: cpu.name, cpuTeam: cpu.team, avatarKey: cpu.avatarKey, avatarEmotion: cpu.avatarEmotion, rating: cpu.rating },
      tier: 'cpu',
      name: cpu.name,
      rating: cpu.rating,
    };
  }
  return null;
}

// ---- 시리즈 (3판 2선승) ----

export interface OnlineSeriesState {
  matchId: string;
  games: Array<{ result: 'W' | 'L' | 'D'; playerSpecies: string[] }>;
}

export const ONLINE_SERIES_FLAG = 'onlineSeries';

export function seriesScore(state: OnlineSeriesState): { wins: number; losses: number } {
  return {
    wins: state.games.filter((g) => g.result === 'W').length,
    losses: state.games.filter((g) => g.result === 'L').length,
  };
}

/** 2승을 먼저 한 쪽이 나오면 끝 ('W' / 'L'), 아니면 null. 무승부 판은 다시 한다 */
export function seriesWinner(state: OnlineSeriesState): 'W' | 'L' | null {
  const { wins, losses } = seriesScore(state);
  if (wins >= 2) return 'W';
  if (losses >= 2) return 'L';
  return null;
}

export function readSeries(career: CareerSaveV1, matchId: string): OnlineSeriesState {
  const raw = career.flags[ONLINE_SERIES_FLAG];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as OnlineSeriesState;
      if (parsed.matchId === matchId && Array.isArray(parsed.games)) return parsed;
    } catch {
      // 깨진 기록은 새 시리즈로
    }
  }
  return { matchId, games: [] };
}

export function withSeries(career: CareerSaveV1, state: OnlineSeriesState | null): CareerSaveV1 {
  const flags = { ...career.flags };
  if (state) flags[ONLINE_SERIES_FLAG] = JSON.stringify(state);
  else delete flags[ONLINE_SERIES_FLAG];
  return { ...career, flags };
}

/** 지난 시즌 보상을 이 세이브에 이미 줬는지 */
export function rewardGiven(career: CareerSaveV1, season: string): boolean {
  return career.flags[`onlineReward:${season}`] === true;
}

/** 보상으로 실제 준 돈 (2026-11-02부터 적는다). 이 기록이 없는 보상은 그 전 빌드(그때의 보상표)로 받은 것 */
export const rewardMoneyFlag = (season: string): string => `onlineRewardMoney:${season}`;

/**
 * 지난 시즌 보상을 잘못 준 것의 보정 (2026-11-02 사용자).
 * 그 시즌·순위로 보상을 받았고, 받은 돈 기록(rewardMoneyFlag)이 없는(= 잘못된 보상표로 받은) 세이브에만 차액을 한 번 준다.
 * 지난 시즌 보정만 넣는다 — 시즌이 박혀 있어서 다른 시즌·다른 순위에는 절대 걸리지 않는다.
 */
export interface OnlineRewardFix {
  /** 세이브 플래그 onlineRewardFix:<id> 로 한 번만 */
  id: string;
  season: string;
  /** 서버 기록(online_league_claims)의 순위가 이것이어야 한다 */
  rank: number;
  /** 더 줄 돈 */
  money: number;
  /** 안내창 문구 */
  reason: string;
}

export const ONLINE_REWARD_FIXES: readonly OnlineRewardFix[] = [
  // 2위 상금을 40,000G 로 잘못 넣어 W44 2위가 40,000G 만 받았다 → 400,000G 와의 차액
  { id: '2026-W44-rank2', season: '2026-W44', rank: 2, money: 360000, reason: '2위 상금이 40,000G로 잘못 지급되어 차액을 보내 드립니다.' },
];

export const rewardFixFlag = (fix: OnlineRewardFix): string => `onlineRewardFix:${fix.id}`;

/** 서버 기록을 물어볼 만한 보정 (이 세이브에서 그 시즌 보상을 예전 빌드로 받았고, 아직 보정 전) */
export function rewardFixesToCheck(career: CareerSaveV1): OnlineRewardFix[] {
  return ONLINE_REWARD_FIXES.filter(
    (fix) => rewardGiven(career, fix.season) && career.flags[rewardFixFlag(fix)] !== true && !(rewardMoneyFlag(fix.season) in career.flags),
  );
}

/** 서버 기록이 보정 대상인지: 그 순위이고, 보상을 받을 만큼 도전했다 */
export function rewardFixApplies(fix: OnlineRewardFix, record: OnlineClaimRecord | null, minGames: number): boolean {
  return Boolean(record && record.season === fix.season && record.rank === fix.rank && record.games >= minGames);
}

/** '2026-W44' 의 다음 주 (화면용) */
export function nextSeason(season: string): string {
  return shiftSeason(season, 1);
}
