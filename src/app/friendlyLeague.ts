// 온라인 리그 친선전 (2026-10-31 사용자 결정).
// - 기존 online_league_* 테이블·함수(ol_*)와 완전히 별개. 서버는 friendly_rosters / friendly_recent_opponents + fl_* 만 쓴다.
// - 점수·순위·전적·보상 없음. 친선 로스터 등록/변경은 횟수·시간 제한 없음.
// - 매칭은 친선 로스터를 등록한 다른 사용자 중 무작위. 최근 상대 3명 제외 → 1명 제외 → 완전 랜덤 순서로 완화.
// - 시리즈는 이 기기 로컬에만 저장한다(상대/내 팀 스냅샷 + 3판 2선승 결과).
import { type OnlineMember } from './onlineLeague';
import { normalizeMember } from './league';
import { supabase, supabaseConfigured } from './supabase';
import type { CareerSaveV1 } from '../shared/types';

export const FRIENDLY_ROSTER_SIZE = 6;
export const FRIENDLY_PICK = 3;
export const FRIENDLY_SERIES_FLAG = 'friendlySeries';

export interface FriendlyProfile {
  name: string;
  avatarKey: string;
  avatarEmotion: string;
}

export interface FriendlyStatus {
  season: string;
  registered: boolean;
  profile: FriendlyProfile | null;
  team: OnlineMember[];
  rulesSeason: string | null;
}

export interface FriendlyOpponent extends FriendlyProfile {
  team: OnlineMember[];
}

export interface FriendlySeriesState {
  matchId: string;
  opponent: FriendlyOpponent;
  myTeam: OnlineMember[];
  games: Array<{ result: 'W' | 'L' | 'D'; playerSpecies: string[] }>;
  startedAt: string;
}

export interface FriendlyLeagueApi {
  status(): Promise<FriendlyStatus>;
  register(profile: FriendlyProfile, team: OnlineMember[]): Promise<{ season: string }>;
  randomOpponent(): Promise<FriendlyOpponent | null>;
}

export class FriendlyLeagueError extends Error {
  constructor(readonly code: string) {
    super(
      code === 'not_signed_in'
        ? '구글 계정으로 로그인해야 친선전을 할 수 있습니다.'
        : code === 'invalid_team'
          ? '친선 로스터가 올바르지 않습니다 (6마리·기술·능력치를 확인해 주세요).'
          : code === 'no_opponent'
            ? '지금은 매칭할 친선 상대가 없습니다.'
            : '친선전 서버 요청에 실패했습니다.',
    );
  }
}

type Raw = Record<string, unknown>;
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const teamOf = (value: unknown): OnlineMember[] =>
  Array.isArray(value)
    ? value
        .map((member) => {
          try {
            return normalizeMember(member as never);
          } catch {
            return null;
          }
        })
        .filter((member): member is OnlineMember => member !== null)
        .slice(0, FRIENDLY_ROSTER_SIZE)
    : [];
const profileOf = (raw: Raw): FriendlyProfile => ({
  name: text(raw.name) || '트레이너',
  avatarKey: text(raw.avatar_key ?? raw.avatarKey) || '0025',
  avatarEmotion: text(raw.avatar_emotion ?? raw.avatarEmotion) || 'Normal',
});

export function createSupabaseFriendlyApi(): FriendlyLeagueApi | null {
  const client = supabase;
  if (!client) return null;
  const call = async (fn: string, args?: Record<string, unknown>): Promise<unknown> => {
    const { data, error } = await client.rpc(fn, args ?? {});
    if (error) throw new FriendlyLeagueError(error.message.includes('not_signed_in') ? 'not_signed_in' : 'server');
    return data;
  };
  return {
    status: async () => {
      const data = ((await call('fl_status')) ?? {}) as Raw;
      const team = teamOf(data.team);
      return {
        season: text(data.season),
        registered: data.registered === true && team.length === FRIENDLY_ROSTER_SIZE,
        profile: data.registered === true ? profileOf(data) : null,
        team,
        rulesSeason: text(data.rules_season) || null,
      };
    },
    register: async (profile, team) => {
      const data = ((await call('fl_register', {
        p_name: profile.name,
        p_avatar_key: profile.avatarKey,
        p_avatar_emotion: profile.avatarEmotion,
        p_team: team,
      })) ?? {}) as Raw;
      return { season: text(data.season) };
    },
    randomOpponent: async () => {
      const data = (await call('fl_random_opponent')) as Raw | null;
      if (!data || typeof data !== 'object') return null;
      const team = teamOf(data.team);
      if (team.length !== FRIENDLY_ROSTER_SIZE) return null;
      return { ...profileOf(data), team };
    },
  };
}

// ---- 로컬 시리즈 ----

export function friendlySeriesScore(state: FriendlySeriesState): { wins: number; losses: number } {
  return {
    wins: state.games.filter((game) => game.result === 'W').length,
    losses: state.games.filter((game) => game.result === 'L').length,
  };
}

export function friendlySeriesWinner(state: FriendlySeriesState): 'W' | 'L' | null {
  const score = friendlySeriesScore(state);
  if (score.wins >= 2) return 'W';
  if (score.losses >= 2) return 'L';
  return null;
}

export function readFriendlySeries(career: CareerSaveV1): FriendlySeriesState | null {
  const raw = career.flags[FRIENDLY_SERIES_FLAG];
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as FriendlySeriesState;
    if (
      typeof parsed?.matchId === 'string' &&
      parsed.opponent?.team?.length === FRIENDLY_ROSTER_SIZE &&
      parsed.myTeam?.length === FRIENDLY_ROSTER_SIZE &&
      Array.isArray(parsed.games)
    ) {
      return parsed;
    }
  } catch {
    // 깨진 로컬 기록은 버린다
  }
  return null;
}

export function withFriendlySeries(career: CareerSaveV1, state: FriendlySeriesState | null): CareerSaveV1 {
  const flags = { ...career.flags };
  if (state) flags[FRIENDLY_SERIES_FLAG] = JSON.stringify(state);
  else delete flags[FRIENDLY_SERIES_FLAG];
  return { ...career, flags };
}

// ---- DEV fake ----

export interface FakeFriendlyRow {
  name: string;
  avatarKey: string;
  avatarEmotion: string;
  team: OnlineMember[];
}

export interface FakeFriendlyApi extends FriendlyLeagueApi {
  recent(): string[];
}

export function createFakeFriendlyApi(
  seed: FakeFriendlyRow[] = [],
  meProfile: FriendlyProfile = { name: '나', avatarKey: '0025', avatarEmotion: 'Normal' },
): FakeFriendlyApi {
  let meTeam: OnlineMember[] = [];
  let meProfileValue: FriendlyProfile | null = null;
  let recentNames: string[] = [];
  let season = '2026-W45';
  return {
    recent: () => [...recentNames],
    status: async () => ({
      season,
      registered: meTeam.length === FRIENDLY_ROSTER_SIZE,
      profile: meTeam.length === FRIENDLY_ROSTER_SIZE ? meProfileValue : null,
      team: meTeam,
      rulesSeason: meTeam.length === FRIENDLY_ROSTER_SIZE ? season : null,
    }),
    register: async (profile, team) => {
      meProfileValue = { ...profile };
      meTeam = team.map((member) => normalizeMember(member as never)).filter((member): member is OnlineMember => member !== null);
      return { season };
    },
    randomOpponent: async () => {
      const others = seed.filter((row) => row.name !== meProfile.name && row.team.length === FRIENDLY_ROSTER_SIZE);
      const byRecent = (count: number) => {
        const recent = recentNames.slice(-count);
        return others.filter((row) => !recent.includes(row.name));
      };
      let pool = byRecent(3);
      if (pool.length === 0) pool = byRecent(1);
      if (pool.length === 0) pool = others;
      if (pool.length === 0) return null;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      recentNames.push(pick.name);
      recentNames = recentNames.slice(-20);
      return { name: pick.name, avatarKey: pick.avatarKey, avatarEmotion: pick.avatarEmotion, team: pick.team };
    },
  };
}

declare global {
  interface Window {
    /** 개발 서버 probe: 가짜 친선전 서버 */
    __pblFriendlyFake?: FakeFriendlyApi;
  }
}

export function fakeFriendlyApi(): FakeFriendlyApi | null {
  return import.meta.env.DEV && typeof window !== 'undefined' ? (window.__pblFriendlyFake ?? null) : null;
}

export function friendlyLeagueApi(): FriendlyLeagueApi | null {
  return fakeFriendlyApi() ?? (supabaseConfigured ? createSupabaseFriendlyApi() : null);
}



