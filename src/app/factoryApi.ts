// 배틀팩토리 랭킹 API (2026-10-31). 온라인 리그와 완전히 별개의 테이블·함수(bf_*)만 쓴다.
// - 구글 계정: 팩토리 런을 서버에 만들고 승리마다 연승을 올린다. 최고 연승·best_at은 서버가 정한다.
// - 게스트: 서버를 쓰지 않고 로컬 기록만 남긴다. 게스트 세이브를 구글 계정으로 옮길 때 importBest로 올린다.
// - 랭킹 조회는 게스트(anon)도 가능하다.
import { supabase, supabaseConfigured } from './supabase';

export interface FactoryRecord {
  name: string;
  best: number;
  bestAt: string | null;
  team: string[];
}

export interface FactoryActiveRun {
  runId: string;
  streak: number;
}

export interface FactoryStatus {
  record: FactoryRecord | null;
  active: FactoryActiveRun | null;
}

export interface FactoryLeaderRow {
  rank: number;
  name: string;
  best: number;
  team: string[];
}

export interface FactoryLeaderboard {
  rows: FactoryLeaderRow[];
  me: FactoryLeaderRow | null;
}

export interface FactoryApi {
  status(): Promise<FactoryStatus>;
  start(name: string): Promise<FactoryActiveRun>;
  win(runId: string, name: string, team: string[]): Promise<{ streak: number; best: number; bestAt: string | null }>;
  end(runId: string, reason: 'loss' | 'retire' | 'timeout' | 'draw'): Promise<void>;
  importBest(name: string, best: number, bestAt: string | null, team: string[]): Promise<FactoryRecord>;
  leaderboard(): Promise<FactoryLeaderboard>;
}

type Raw = Record<string, unknown>;
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const num = (value: unknown, fallback = 0): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const teamOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string').slice(0, 3) : [];

function toRecord(raw: unknown): FactoryRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Raw;
  const name = text(row.name);
  if (!name) return null;
  return { name, best: num(row.best_streak ?? row.best), bestAt: text(row.best_at ?? row.bestAt) || null, team: teamOf(row.best_team ?? row.team) };
}

function toRow(raw: unknown): FactoryLeaderRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Raw;
  const name = text(row.name);
  if (!name) return null;
  return { rank: num(row.rank), name, best: num(row.best_streak ?? row.best), team: teamOf(row.best_team ?? row.team) };
}

export function createSupabaseFactoryApi(): FactoryApi | null {
  const client = supabase;
  if (!client) return null;
  const call = async (fn: string, args?: Record<string, unknown>): Promise<unknown> => {
    const { data, error } = await client.rpc(fn, args ?? {});
    if (error) throw new Error(error.message || '배틀팩토리 서버 요청에 실패했습니다.');
    return data;
  };
  return {
    status: async () => {
      const data = ((await call('bf_status')) ?? {}) as Raw;
      const activeRaw = data.active as Raw | null | undefined;
      return {
        record: toRecord(data.record),
        active: activeRaw ? { runId: text(activeRaw.run_id ?? activeRaw.runId), streak: num(activeRaw.streak) } : null,
      };
    },
    start: async (name) => {
      const data = ((await call('bf_start', { p_name: name })) ?? {}) as Raw;
      return { runId: text(data.run_id ?? data.runId), streak: num(data.streak) };
    },
    win: async (runId, name, team) => {
      const data = ((await call('bf_win', { p_run: runId, p_name: name, p_team: team })) ?? {}) as Raw;
      return { streak: num(data.streak), best: num(data.best_streak ?? data.best), bestAt: text(data.best_at ?? data.bestAt) || null };
    },
    end: async (runId, reason) => {
      await call('bf_end', { p_run: runId, p_reason: reason });
    },
    importBest: async (name, best, bestAt, team) => {
      const data = await call('bf_import_best', { p_name: name, p_best: best, p_best_at: bestAt, p_team: team });
      return toRecord(data) ?? { name, best, bestAt, team };
    },
    leaderboard: async () => {
      const data = ((await call('bf_leaderboard', { p_limit: 50 })) ?? {}) as Raw;
      const rows = (Array.isArray(data.rows) ? data.rows : []).map(toRow).filter((row): row is FactoryLeaderRow => row !== null);
      return { rows, me: toRow(data.me) };
    },
  };
}

/** 개발 서버 probe용 가짜 서버. 실제 Supabase 없이 랭킹·동률·이전 흐름을 확인한다. */
export interface FakeFactoryApi extends FactoryApi {
  rows: FactoryLeaderRow[];
  setNow(iso: string): void;
}

export function createFakeFactoryApi(
  seed: Array<{ name: string; best: number; bestAt: string; team?: string[] }> = [],
  meName = '나',
): FakeFactoryApi {
  let now = new Date('2026-10-31T12:00:00.000Z');
  let meBest = 0;
  let meBestAt: string | null = null;
  let meTeam: string[] = [];
  let active: FactoryActiveRun | null = null;
  let serial = 0;
  const others = seed.map((row) => ({ ...row }));
  const rows = (): FactoryLeaderRow[] => {
    const all = [
      ...others.map((row) => ({ name: row.name, best: row.best, bestAt: row.bestAt, team: row.team ?? [] })),
      // 순위표가 비어 보이지 않게 두는 가상 기록 (2026-10-31 사용자)
      { name: '오로라', best: 5, bestAt: '2026-01-01T00:00:00.000Z', team: ['0130', '0237', '0272'] },
      ...(meBest > 0 ? [{ name: meName, best: meBest, bestAt: meBestAt ?? now.toISOString(), team: meTeam }] : []),
    ].sort((a, b) => b.best - a.best || a.bestAt.localeCompare(b.bestAt) || a.name.localeCompare(b.name));
    let rank = 0;
    let last = Number.NaN;
    return all.map((row) => {
      if (row.best !== last) {
        rank += 1;
        last = row.best;
      }
      return { rank, name: row.name, best: row.best, team: row.team };
    });
  };
  return {
    rows: [],
    setNow: (iso) => {
      now = new Date(iso);
    },
    status: async () => ({
      record: meBest > 0 ? { name: meName, best: meBest, bestAt: meBestAt, team: meTeam } : null,
      active,
    }),
    start: async () => {
      if (!active) active = { runId: `fake-run-${++serial}`, streak: 0 };
      return { ...active };
    },
    win: async (_runId, _name, team) => {
      if (!active) throw new Error('진행 중인 도전이 없습니다.');
      active.streak += 1;
      if (active.streak > meBest) {
        meBest = active.streak;
        meBestAt = now.toISOString();
        meTeam = [...team];
        now = new Date(now.getTime() + 1000);
      }
      return { streak: active.streak, best: meBest, bestAt: meBestAt };
    },
    end: async () => {
      active = null;
    },
    importBest: async (_name, best, bestAt, team) => {
      if (best > meBest) {
        meBest = best;
        meBestAt = bestAt;
        meTeam = [...team];
      }
      return { name: meName, best: meBest, bestAt: meBestAt, team: meTeam };
    },
    leaderboard: async () => {
      const all = rows();
      const mine = all.find((row) => row.name === meName) ?? null;
      return { rows: all.slice(0, 50), me: mine && !all.slice(0, 50).includes(mine) ? mine : null };
    },
  };
}

declare global {
  interface Window {
    /** 개발 서버 probe: 가짜 배틀팩토리 서버 */
    __pblFactoryFake?: FakeFactoryApi;
  }
}

export function fakeFactoryApi(): FakeFactoryApi | null {
  return import.meta.env.DEV && typeof window !== 'undefined' ? (window.__pblFactoryFake ?? null) : null;
}

export function factoryApi(): FactoryApi | null {
  return fakeFactoryApi() ?? (supabaseConfigured ? createSupabaseFactoryApi() : null);
}





