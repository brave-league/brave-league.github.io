// 커리어(리그 경영) 저장 모델의 공용 타입.
// 배틀 엔진은 이 파일을 직접 읽지 않는다. 배틀과 커리어 사이는 BattleRequest/BattleResult로만 잇는다.
// 세부 초안은 인수인계/리그게임.md 5장과 같다.

/** 노력치·개체값처럼 여섯 능력치에 하나씩 붙는 값 */
export interface StatSpread {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export type Gender = 'male' | 'female' | 'none';

export type StatusId = 'none' | 'brn' | 'par' | 'slp' | 'frz' | 'psn' | 'tox';

/**
 * 세이브 안의 실제 포켓몬 한 마리. `roster`의 종족 템플릿과 다르다.
 * `id`는 세이브 안에서 절대 바뀌지 않는다 (파티·박스·배틀 결과가 이 id를 가리킨다).
 */
export interface OwnedPokemon {
  id: string;
  /** roster key (종족) */
  speciesKey: string;
  /** 기본 폼. 메가진화·전투 중 폼은 저장하지 않는다. */
  formKey?: string;
  nickname?: string;
  level: number;
  exp: number;
  ivs?: StatSpread;
  evs?: StatSpread;
  nature?: string;
  ability: string;
  /** 1~4개 */
  moves: string[];
  /** moves와 같은 순서의 남은 PP */
  pp: number[];
  item: string | null;
  friendship: number;
  gender: Gender;
  shiny: boolean;
  /** 전투 밖 현재 HP */
  hp: number;
  status: StatusId;
  /** 0~100, 경영에서 쓰는 피로도 */
  fatigue: number;
  /** ISO 8601 */
  acquiredAt: string;
}

export interface MatchRecord {
  winner: 0 | 1;
  score: string;
  turns: number;
  survivors: string[];
  mvp?: string;
  money: number;
  exp: Record<string, number>;
}

export interface MatchFixture {
  id: string;
  day: number;
  opponent: string;
  played: boolean;
  result?: MatchRecord;
}

export interface TeamRecord {
  played: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
}

export interface LeagueState {
  season: number;
  week: number;
  schedule: MatchFixture[];
  standings: Record<string, TeamRecord>;
  currentOpponent?: string;
}

export interface CareerPlayer {
  name: string;
  money: number;
  /** 1부터 */
  day: number;
  season: number;
  reputation: number;
}

/** 첫 커리어 세이브. 필드를 바꾸면 version을 올리고 migrate 함수를 남긴다. */
export interface CareerSaveV1 {
  version: 1;
  saveId: string;
  /** ISO 8601 */
  createdAt: string;
  /** ISO 8601 */
  updatedAt: string;
  player: CareerPlayer;
  owned: OwnedPokemon[];
  /** OwnedPokemon.id, 최대 6 */
  party: string[];
  /** 박스별 OwnedPokemon.id */
  boxes: string[][];
  league: LeagueState;
  flags: Record<string, boolean | number | string>;
}

/** 저장 파일로 내보낼 때의 겉포장. 계정·비밀번호는 절대 들어가지 않는다. */
export interface SaveFile {
  kind: 'pbl-save';
  formatVersion: 1;
  exportedAt: string;
  career: CareerSaveV1;
}

/** 저장 슬롯 요약 (이어하기 화면·불러오기 목록) */
export interface SaveSummary {
  slot: number;
  saveId: string;
  playerName: string;
  updatedAt: string;
  createdAt: string;
}

/** 로그인한 사용자에게 보여 줄 프로필 (비밀번호·세션 토큰은 넣지 않는다) */
export interface AuthProfile {
  id: string;
  /** Google 계정 이메일 */
  email: string;
  /** Google 이름. 비어 있으면 이메일 앞부분을 쓴다. */
  displayName: string;
  /** Google 프로필 사진 주소 (없을 수 있다) */
  avatarUrl?: string;
}

/** 배틀에 넘기는 요청. 배틀 코드는 CareerSave를 직접 읽지 않는다. */
export interface BattleRequest {
  playerTeam: OwnedPokemon[];
  opponentTeam: OwnedPokemon[];
  rules: { levelCap?: number; items?: boolean; mega?: boolean };
  seed: number;
}

/** 배틀이 끝나고 커리어로 돌려주는 결과 */
export interface BattleResult {
  winner: 0 | 1;
  turns: number;
  /** OwnedPokemon.id */
  survivors: string[];
  finalHp: Record<string, number>;
  finalStatus: Record<string, string>;
  expGained: Record<string, number>;
  money: number;
  injuries: string[];
  mvp?: string;
}
