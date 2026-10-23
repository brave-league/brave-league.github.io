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
export type PokemonNoticeKind = 'learn' | 'evolve' | 'injury';

/** 부상 종류 (한 포켓몬에 종류별 1회까지) */
export type InjuryType = 'leg' | 'head' | 'body' | 'back' | 'arm' | 'waist';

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
  /** 0~100, 경영에서 쓰는 피로도. 100이면 그 포켓몬은 행동에 참여할 수 없다 */
  fatigue: number;
  /** 부상 목록. 종류별 1회, 회복 수단은 추후(센터·아이템) */
  injuries?: InjuryType[];
  /** 입원 남은 턴. 0/없음이면 정상 */
  hospitalTurns?: number;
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
  /** 지난 라운드 순위 — 없으면 순위 변동을 '–'로 표시 (2026-10-22 순위표) */
  previousRank?: number;
  /** 최근 5경기 (오래된 → 최신). 없으면 표시하지 않는다 */
  form?: Array<'W' | 'D' | 'L'>;
}

/** 리그 구분 (src/app/league.ts 의 LeagueId 와 같은 값) */
export type LeagueKey = 'junior' | 'super' | 'hyper' | 'master' | 'brave';

/** CPU 리그 픽스처 — 내 경기는 home/away 중 하나가 'player' */
export interface LeagueFixture {
  round: number;
  /** 계절 1~21일 */
  day: number;
  home: string;
  away: string;
  played: boolean;
  /** 매치 승자 id. null = 무승부. 아직 안 했으면 없음 */
  winner?: string | null;
}

export interface LeagueState {
  season: number;
  week: number;
  schedule: MatchFixture[];
  standings: Record<string, TeamRecord>;
  currentOpponent?: string;
  /** 5개 리그 순위표 (CPU 시뮬 결과). 키 = trainer id, 내 팀 = 'player' */
  standingsByLeague?: Partial<Record<LeagueKey, Record<string, TeamRecord>>>;
  /** 5개 리그 픽스처 (7라운드). 내 경기 포함 */
  fixturesByLeague?: Partial<Record<LeagueKey, LeagueFixture[]>>;
  /** 이미 CPU 시뮬한 계절 날짜 (같은 날 두 번 돌지 않게) */
  simulatedDays?: number[];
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
  /** 첫 시작에서 고른 캐릭터 (프로필 초상화). 옛 세이브에는 없음 */
  portrait?: 'male' | 'female';
  /** 카지노를 마지막으로 한 날 ("계절-날", src/app/casino.ts). 오늘과 같으면 하루 1회를 이미 썼다 */
  casinoDay?: string;
}

/** 첫 커리어 세이브. 필드를 바꾸면 version을 올리고 migrate 함수를 남긴다. */
/** 뉴스 종류. 우선순위는 챔피언(리그) > 리그 > 날씨 > 경제. */
export type NewsKind = 'champion' | 'league' | 'weather' | 'economy';

/** 경제 뉴스의 상승/하락 항목 */
export interface NewsEconomyMove {
  jobId: string;
  cause: string;
}

export interface NewsEconomy {
  /** 아르바이트 id -> 시급 배율 (1.0 기준) */
  multipliers: Record<string, number>;
  up: NewsEconomyMove[];
  down: NewsEconomyMove[];
}

/** 저장되는 뉴스 한 건 (최대 10건) */
export interface NewsItem {
  id: string;
  kind: NewsKind;
  /** 절대 계절 차례 (1 = 첫 봄) */
  season: number;
  /** 계절 안의 날 (1~21) */
  day: number;
  /** 계절 안의 주차 (1~3) */
  week: number;
  title: string;
  /** 문단별 본문 */
  lines: string[];
  /** assets 기준 그림 경로. 없으면 null */
  image: string | null;
  /** image 가 없거나 404면 대신 시도할 그림 (트레이너/포켓몬 초상화) */
  fallbackImage?: string | null;
  /** 포켓몬 초상화면 정사각형 칸에 비율을 지켜 넣는다 (트레이너 그림은 채움) */
  portrait?: boolean;
  /** 날씨 뉴스: 훈련 노력치 2배 / 성공률 15% 감소 타입 */
  typesUp?: string[];
  typesDown?: string[];
  /** 경제 뉴스: 직업별 배율과 상승·하락 이유 */
  economy?: NewsEconomy;
  /** 리그 뉴스: 관련 트레이너 / 포켓몬 종족 키 */
  trainerId?: string | null;
  species?: string | null;
}

export interface CenterUpgrades {
  facility: number;
  nurse: number;
}

export interface PartTimeUpgrades {
  career: number;
  skill: number;
  knowhow: number;
}

export interface SafariUpgrades {
  balls: number;
  ballTier: number;
  habitat: number;
  friendly: number;
}

export interface BattleUpgrades {
  intermediate: boolean;
  advanced: boolean;
  exp: number;
  stamina: number;
}

export interface TrainingUpgrades {
  /** 기구 추가 (성공 시 노력치 +5/10/15/20) */
  gear: number;
  /** 안전 교육 (훈련 성공률 +5/10/15%p) */
  safety: number;
  /** 시설 확장 (동시 훈련 2/3마리) */
  space: number;
}

export interface NewsState {
  /** 최신 뉴스가 앞. 최대 10건 */
  items: NewsItem[];
  /** 마지막으로 뉴스를 만든 주 (season:week) */
  lastWeekKey: string;
  /** 마지막으로 팝업을 닫은 주 (season:week) */
  lastSeenKey: string;
  /** 지금 챔피언 이름 (첫 챔피언은 레드) */
  champion: string;
}

/** 이번 주 날씨. 훈련 노력치·성공률에 영향을 준다. */
export interface WeatherState {
  season: number;
  week: number;
  id: string;
  name: string;
  typesUp: string[];
  typesDown: string[];
  /** assets 기준 그림 경로 (사용자가 넣기 전에는 null) */
  image: string | null;
}

/** 이번 주 아르바이트 시급 배율. 모든 직업은 1.0에서 시작해 매주 새로 뽑는다. */
export interface EconomyState {
  season: number;
  week: number;
  multipliers: Record<string, number>;
  up: NewsEconomyMove[];
  down: NewsEconomyMove[];
}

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
  /** 주간 뉴스 보관함 (2026-10-22) */
  news?: NewsState;
  /** 이번 주 날씨 (2026-10-22) */
  weather?: WeatherState;
  /** 이번 주 아르바이트 시급 배율 (2026-10-22) */
  economy?: EconomyState;
  /** 훈련장 업그레이드 레벨 (2026-10-23) */
  training?: TrainingUpgrades;
  center?: CenterUpgrades;
  partTimeUpgrades?: PartTimeUpgrades;
  safariUpgrades?: SafariUpgrades;
  battleUpgrades?: BattleUpgrades;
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
