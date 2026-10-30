// 운영 > 순위표 데이터 (2026-10-22).
// - 5개 리그 탭: 리그 시즌 구성(순위표 기록의 팀 — 시즌마다 승강, leagueFixtures.ts seasonMembership)으로 나눈다. 시즌 전이면 시작 리그.
// - 승점/전적은 career.league.standings (키 = trainer id, 플레이어 = 'player') 에서 읽는다.
//   리그 루프(2단계)가 아직 없어서 지금은 비어 있으면 0점·경기 전으로 나온다.
// - previousRank / form 은 TeamRecord 의 선택 필드. 2단계에서 라운드마다 채운다.
import type { CareerSaveV1, TeamRecord } from '../shared/types';
import type { LeagueId, LeagueSettings, LeagueTrainer } from './league';
import { rankOf } from './ranks';

export const STANDINGS_PLAYER_KEY = 'player';
/** 리그 인원이 홀수일 때 쉬는 자리 (예전 세이브의 경기표에 남아 있다). 내가 쉬는 라운드는 부전승으로 적는다 */
export const LEAGUE_BYE = '__bye';
export const STANDINGS_ROUNDS = 6;

export type FormResult = 'W' | 'D' | 'L';

export interface StandingsTeam {
  id: string;
  name: string;
  color: string;
  image: string | null;
  player: boolean;
  played: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  rank: number;
  /** null 이면 변동 표시 없음 */
  previousRank: number | null;
  form: FormResult[];
}

export interface StandingsPlayer {
  name: string;
  image: string | null;
}

const EMPTY_RECORD: TeamRecord = { played: 0, wins: 0, losses: 0, draws: 0, points: 0 };

export function leagueOfRank(rank: string | null | undefined): LeagueId {
  switch (rankOf(rank)) {
    case '주니어':
      return 'junior';
    case '슈퍼':
      return 'super';
    case '하이퍼':
      return 'hyper';
    case '마스터':
      return 'master';
    default:
      return 'brave';
  }
}

/** 플레이어가 지금 속한 리그 (순위표 기본 탭) */
/**
 * 내 리그. 이번 리그 시즌 경기표가 있으면 내가 실제로 들어 있는 리그를 끝까지 쓴다 (2026-10-27:
 * 시즌 도중 등급이 바뀐 세이브 — 개발자 HUD 설정·스토리 승급 등 — 는 새 등급 리그에 내 경기가 없어
 * 경기 버튼이 뜨지 않았다). 바뀐 등급의 리그는 다음 리그 시즌부터.
 */
export function playerLeague(career: CareerSaveV1): LeagueId {
  const byRank = leagueOfRank(career.player.rank);
  const { league, player } = career;
  if (league.season !== player.season || !league.fixturesByLeague) return byRank;
  const hasMe = (id: LeagueId): boolean =>
    (league.fixturesByLeague?.[id] ?? []).some((f) => f.home === STANDINGS_PLAYER_KEY || f.away === STANDINGS_PLAYER_KEY);
  if (hasMe(byRank)) return byRank;
  const found = (Object.keys(league.fixturesByLeague) as LeagueId[]).find(hasMe);
  return found ?? byRank;
}

export function standingsRoundLabel(career: CareerSaveV1): string {
  // 예전 7라운드 시즌은 7라운드까지 보인다 (2026-10-27: 6라운드)
  const week = Math.max(1, Math.floor(career.league.week) || 1);
  const records = recordsFor(career, playerLeague(career));
  const anyPlayed = Object.values(records).some((record) => record.played > 0);
  return anyPlayed ? `${week}라운드` : '경기 전';
}

/** 리그별 기록: 5개 리그 맵 → 내 리그는 기존 standings 로 폴백 */
export function recordsFor(career: CareerSaveV1, league: LeagueId): Record<string, TeamRecord> {
  const byLeague = career.league.standingsByLeague?.[league];
  if (byLeague) return byLeague;
  return league === playerLeague(career) ? career.league.standings ?? {} : {};
}

/** 한 리그의 순위표. 리그 시즌을 시작했으면 그 시즌 구성(승강 반영, 순위표 기록의 팀), 아니면 시작 리그 */
export function buildStandings(
  career: CareerSaveV1,
  settings: LeagueSettings,
  league: LeagueId,
  player: StandingsPlayer,
): StandingsTeam[] {
  const records = recordsFor(career, league);
  const teams: StandingsTeam[] = [];
  const recorded = Object.keys(records).filter((id) => id !== LEAGUE_BYE);
  const members =
    recorded.length > 0
      ? recorded
      : [
          ...settings.trainers.filter((trainer) => trainer.startLeague === league).map((trainer) => trainer.id),
          ...(league === playerLeague(career) ? [STANDINGS_PLAYER_KEY] : []),
        ];
  for (const id of members) {
    if (id === STANDINGS_PLAYER_KEY) continue;
    const trainer = settings.trainers.find((entry) => entry.id === id);
    if (trainer) teams.push(trainerTeam(trainer, records[id]));
  }
  if (members.includes(STANDINGS_PLAYER_KEY) || (recorded.length === 0 && league === playerLeague(career))) {
    teams.push(playerTeam(player, records[STANDINGS_PLAYER_KEY]));
  }
  teams.sort(compareTeams);
  teams.forEach((team, index) => {
    team.rank = index + 1;
  });
  return teams;
}

export function hasAnyResult(teams: StandingsTeam[]): boolean {
  return teams.some((team) => team.played > 0);
}

function trainerTeam(trainer: LeagueTrainer, record: TeamRecord | undefined): StandingsTeam {
  return fromRecord({
    id: trainer.id,
    name: trainer.name || trainer.id,
    color: trainer.color,
    image: trainer.image,
    player: false,
    record,
  });
}

function playerTeam(player: StandingsPlayer, record: TeamRecord | undefined): StandingsTeam {
  return fromRecord({
    id: STANDINGS_PLAYER_KEY,
    name: player.name || '나',
    color: '#4c8fe8',
    image: player.image,
    player: true,
    record,
  });
}

function fromRecord(base: {
  id: string;
  name: string;
  color: string;
  image: string | null;
  player: boolean;
  record: TeamRecord | undefined;
}): StandingsTeam {
  const record = base.record ?? EMPTY_RECORD;
  return {
    id: base.id,
    name: base.name,
    color: base.color,
    image: base.image,
    player: base.player,
    played: record.played,
    wins: record.wins,
    losses: record.losses,
    draws: record.draws,
    points: record.points,
    rank: 0,
    previousRank: typeof record.previousRank === 'number' ? record.previousRank : null,
    form: Array.isArray(record.form) ? record.form.slice(-5) : [],
  };
}

function compareTeams(a: StandingsTeam, b: StandingsTeam): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.wins !== a.wins) return b.wins - a.wins;
  if (b.draws !== a.draws) return b.draws - a.draws;
  if (a.losses !== b.losses) return a.losses - b.losses;
  // 완전 동률이면 플레이어가 그 안에서 맨 위 (2026-10-30 사용자 지시: 가나다순 예외). CPU끼리는 가나다순
  if (a.player !== b.player) return a.player ? -1 : 1;
  return a.name.localeCompare(b.name, 'ko');
}
