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

/** 목장 알림(머리 위 말풍선)의 종류: learn = 새 기술(전구), evolve = 진화 가능(별) */
export type PokemonNoticeKind = 'learn' | 'evolve';

/**
 * 목장 알림 하나의 상태. 말풍선은 한 마리에 하나만 뜨고, '나중에'를 누르지 않은 알림 중 at 이 가장 늦은 것이다.
 * '나중에'를 누른 알림은 말풍선으로는 다시 뜨지 않고, 목장 오른쪽 세로 아이콘의 목록에서만 연다.
 */
export interface PokemonNotice {
  /** 알림이 생긴 때 (Date.now()) */
  at: number;
  /** '나중에'를 눌렀다 */
  snoozed: boolean;
}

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
  /** 총 경험치 (레벨 1 = 0, 원작 성장률표 기준) */
  exp: number;
  ivs?: StatSpread;
  evs?: StatSpread;
  nature?: string;
  ability: string;
  /** 1~4개 */
  moves: string[];
  /** moves와 같은 순서의 남은 PP */
  pp: number[];
  /**
   * 레벨업으로 배웠지만 아직 배우지/그만두지 않은 기술 (목장의 전구 말풍선).
   * 저장해 두었다가 목장에서 하나씩 처리한다.
   */
  pendingMoves?: string[];
  /** 목장 알림(말풍선) 상태. 알림이 실제로 있는지는 pendingMoves·진화 조건으로 판단하고, 여기에는 순서·나중에만 둔다. */
  notices?: Partial<Record<PokemonNoticeKind, PokemonNotice>>;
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
  /** 계절 안의 날. 첫 시작은 0 (튜토리얼 날), 그 뒤 1부터 */
  day: number;
  /** 계절 차례 (1 = 첫 봄, 2 = 여름, … 5 = 다음 봄). 이름은 (season - 1) % 4 로 봄·여름·가을·겨울 */
  season: number;
  reputation: number;
  /** 하루 중 때 ('낮' | '황혼' | '밤'). 옛 세이브에 없으면 낮 */
  period?: string;
  /** 트레이너 등급 ('주니어' | '슈퍼' | …, ui/pobreHud.ts POBRE_RANKS). 옛 세이브에 없으면 주니어 */
  rank?: string;
  /** 배틀 배속 (1 · 1.5 · 2 · 2.5). 옛 세이브에 없으면 1 */
  battleSpeed?: number;
  /** 카지노를 마지막으로 한 날 ("계절-날", src/app/casino.ts). 오늘과 같으면 하루 1회를 이미 썼다 */
  casinoDay?: string;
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
  /** 목장에 있는 포켓몬(OwnedPokemon.id). 트레이너 등급별 수용량(주니어 6 · 슈퍼 10 · 하이퍼 15 · 마스터 20 · 브레이브 25 · 챔피언 30, src/app/ranks.ts). 배틀 출전은 그중 최대 3마리 */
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
