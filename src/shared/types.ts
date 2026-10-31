// 커리어(리그 경영) 저장 모델의 공용 타입.
// 배틀 엔진은 이 파일을 직접 읽지 않는다. 배틀과 커리어 사이는 BattleRequest/BattleResult로만 잇는다.
// 세부 초안은 인수인계/리그게임.md 5장과 같다.

import type { Tactics } from '../game/tactics';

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
  /** 전투 전에 내리는 작전 지시 (선택 화면의 작전 탭과 같은 값). 없으면 기본값 */
  tactics?: Tactics;
  /**
   * 레벨업으로 배웠지만 아직 배우지/그만두지 않은 기술 (목장의 전구 말풍선).
   * 저장해 두었다가 목장에서 하나씩 처리한다.
   */
  pendingMoves?: string[];
  /** 지금까지 배웠던 기술(잊은 기술 포함). 기술 변경에서 다시 배울 수 있다. */
  learnedMoves?: string[];
  /** 목장 알림(말풍선) 상태. 알림이 실제로 있는지는 pendingMoves·진화 조건으로 판단하고, 여기에는 순서·나중에만 둔다. */
  notices?: Partial<Record<PokemonNoticeKind, PokemonNotice>>;
  /** 급소 진화 조건을 채움 (가라르파오리: 한 판 안에서 급소 3번, 2026-10-29). 진화하면 지운다 */
  critEvolveReady?: boolean;
  item: string | null;
  /** 즐겨찾기 — 선택 목록에서 최상단 (2026-10-24) */
  favorite?: boolean;
  /** 탐험중 — 어떤 행동에도 출전할 수 없다 (2026-10-24) */
  exploring?: boolean;
  friendship: number;
  gender: Gender;
  shiny: boolean;
  /** 전투 밖 현재 HP */
  hp: number;
  status: StatusId;
  /** 0~100, 경영에서 쓰는 피로도. 100이면 그 포켓몬은 행동에 참여할 수 없다 */
  fatigue: number;
  /** 부상 목록. 종류별 1회. 포켓몬센터 입원 뒤 퇴원할 때 지워진다 */
  injuries?: InjuryType[];
  /** 입원 남은 턴. 0/없음이면 정상 */
  hospitalTurns?: number;
  /** ISO 8601 */
  acquiredAt: string;
  /**
   * 합체 (2026-10-29, src/app/fusion.ts): 합체한 버드렉스·큐레무 안에 그대로 넣어 둔 상대 포켓몬(블리자포스·레이스포스·
   * 제크로무·레시라무). 합체하는 동안 이 개체는 owned·목장·박스에 없고, 분리하면 레벨·기술·도구·id 그대로 돌아온다.
   */
  fusedWith?: OwnedPokemon;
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
  /** 계절 1~14일 */
  day: number;
  home: string;
  away: string;
  played: boolean;
  /** 매치 승자 id. null = 무승부. 아직 안 했으면 없음 */
  winner?: string | null;
}

export interface LeagueFinalState {
  league: string;
  season: number;
  home: string;
  away: string;
  playerIn: boolean;
  played: boolean;
  winner?: string | null;
  runnerUp?: string | null;
}

export interface LeagueState {
  season: number;
  week: number;
  schedule: MatchFixture[];
  standings: Record<string, TeamRecord>;
  currentOpponent?: string;
  /** 5개 리그 순위표 (CPU 시뮬 결과). 키 = trainer id, 내 팀 = 'player' */
  standingsByLeague?: Partial<Record<LeagueKey, Record<string, TeamRecord>>>;
  /** 5개 리그 픽스처 (6라운드, 2026-10-27 전 시즌은 7라운드). 내 경기 포함 */
  fixturesByLeague?: Partial<Record<LeagueKey, LeagueFixture[]>>;
  /** 이미 CPU 시뮬한 계절 날짜 (같은 날 두 번 돌지 않게) */
  simulatedDays?: number[];
  /** 플레이어 리그 결승 (2026-10-24) */
  final?: LeagueFinalState;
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
  /**
   * 요일 대신 HUD 에 보일 글자 (2026-10-25, 스토리). 튜토리얼 날(봄 0일)은 '튜토리얼'.
   * 이 값이 있으면 일요일 잠금·경기일·주간 뉴스를 따지지 않는 특별한 날로 본다.
   */
  dayLabel?: string;
  /** 마지막으로 승급한 날 (절대 일 = (계절 차례 - 1) × 14 + 날, src/app/story/storyData.ts absoluteDay) */
  promotedAt?: number;
}

/** 스토리 진행 (2026-10-25, src/app/story). 세이브에 남아 앱을 꺼도 체크포인트부터 이어진다. */
export interface StoryProgress {
  /** 진행 중인 스토리. 다음 접속 때 checkpoint 부터 다시 재생한다. */
  active?: StoryActive | null;
  /** 끝낸 스토리 id → 마지막으로 끝낸 날(절대 일)·횟수 */
  done?: Record<string, { at: number; count: number }>;
}

export interface StoryActive {
  id: string;
  /** 체크포인트 이름 (없으면 처음부터) */
  checkpoint: string;
  /** 스토리 변수 (선택지·배틀 결과 등) */
  vars: Record<string, string>;
  /**
   * 이미 적용한 상태 변경 스텝 id (보상·배틀·날짜 등). 이어하기 때 다시 실행하지 않아
   * 보상이 두 번 들어오거나 날짜가 두 번 넘어가지 않는다. 변경과 같은 저장에 함께 적는다.
   */
  doneSteps?: string[];
}

/** 첫 커리어 세이브. 필드를 바꾸면 version을 올리고 migrate 함수를 남긴다. */
/** 뉴스 종류. 우선순위는 챔피언(리그) > 리그 > 날씨 > 경제. */
export type NewsKind = 'champion' | 'league' | 'weather' | 'economy' | 'exploration';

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
  /** 계절 안의 날 (1~14) */
  day: number;
  /** 계절 안의 주차 (1~2) */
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
}

export interface TrainingUpgrades {
  /** 기구 추가 (성공 시 노력치 +5/10/15/20) */
  gear: number;
  /** 안전 교육 (훈련 성공률 +5/10/15%p) */
  safety: number;
  /** 시설 확장 (동시 훈련 2/3마리) */
  space: number;
}

export interface ExplorationUpgrades {
  /** 탐사 장치 강화 (레어 이상 아이템 확률 +5/10/15%p) */
  device: number;
  /** 빠른 발걸음 (즉시 귀환 확률 +10/20/30%) */
  quick: number;
  /** 예전 '수분 보충' (2026-10-26 에 없앴다. 산 만큼 돈을 돌려주고 0 으로 둔다 — refundWaterUpgrade) */
  water: number;
  /** 동료 모집: 동시에 보낼 수 있는 탐험 +1/+2 (2026-10-26) */
  party?: number;
  /** 냄새 탐지 (알 발견 확률 +10/20/30%p, 2026-10-24 · 10-29 상향) */
  smell: number;
}

/** 부화장 둥지에 올린 알. 종·개체값·이로치는 부화할 때 뽑는다. */
export interface HatcheryEgg {
  id: string;
  /** 0부터 시작하는 둥지 번호 */
  slot: number;
  startSeason: number;
  startDay: number;
  hatchSeason: number;
  hatchDay: number;
}

export interface HatcheryState {
  eggs: HatcheryEgg[];
}

export type RanchAnimalKind = 'miltank' | 'mareep' | 'porygon';

/** 목장에서 기르는 동물 (포켓몬 개체가 아니다). */
export interface RanchAnimal {
  id: string;
  kind: RanchAnimalKind;
  /** 종별 0~2번 자리. 위치 좌표는 개발자 모드의 목장 배치 설정을 쓴다. */
  slot: number;
  /** 짝수 날에 생산되어 아직 받지 않았으면 true */
  ready: boolean;
}

export interface RanchState {
  animals: RanchAnimal[];
  /** 가축 대형 울타리의 재질 (운영 > 목장 [울타리변경], 2026-10-27). 없으면 기본(나무) */
  fence?: string;
}

export interface HatcheryUpgrades {
  /** 온도 조절 (부화 일수 -1/-2) */
  temperature: number;
  /** 둥지 추가 (둥지 +1/+2) */
  nest: number;
  /** 부화환경 조성 (3V 이상 고품질 확률 +5/10/15%p) */
  environment: number;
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

/** 배틀팩토리 도전 종료 사유 (2026-10-31) */
export type FactoryEndReason = 'loss' | 'retire' | 'timeout' | 'draw';

export interface FactoryHistoryEntry {
  startedAt: string;
  endedAt: string;
  streak: number;
  reason: FactoryEndReason;
}

export interface FactoryRunState {
  id: string;
  startedAt: string;
  streak: number;
  phase: 'draft' | 'vs' | 'swap' | 'battle';
  /** 드래프트 중이면 6마리, 확정 뒤에는 3마리 */
  draft?: OwnedPokemon[];
  team: OwnedPokemon[];
  /** 상대 3마리 (배열 순서 = 출전 순서) */
  opponent?: OwnedPokemon[];
  /** 서버에서 발급한 런 id (구글 + 온라인일 때) */
  serverRunId?: string;
  /** 전투 시작 시각. 전투 중 앱이 닫혔는지 판별한다 */
  battleStartedAt?: string;
  /** 전투를 시작한 빌드(스크립트 주소). 배포로 바뀌면 같은 상대와 다시 시작한다 */
  battleBuild?: string;
}

export interface FactoryState {
  best: number;
  bestAt: string | null;
  /** 최고 연승을 달성한 전투에 쓴 3마리 (도감 아이콘용 종 key, 순서 포함) */
  bestTeam?: string[];
  history: FactoryHistoryEntry[];
  run: FactoryRunState | null;
  /** 서버에 아직 못 올린 최고 기록 (게스트/오프라인) */
  pendingBest?: { best: number; bestAt: string; team?: string[] } | null;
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
  /** 도감: 한 번이라도 가져 본 포켓몬의 종 key (저장할 때 지금 가진 것을 더한다, src/app/dex.ts, 2026-10-29) */
  dex?: string[];
  /** 가방: 아이템 id -> 개수 (2026-10-24) */
  inventory?: Record<string, number>;
  /** 가방 최신순 (최근에 얻은 id가 앞) */
  inventoryOrder?: string[];
  league: LeagueState;
  flags: Record<string, boolean | number | string>;
  /** 주간 뉴스 보관함 (2026-10-22) */
  news?: NewsState;
  /** 이번 주 날씨 (2026-10-22) */
  weather?: WeatherState;
  /** 이번 주 아르바이트 시급 배율 (2026-10-22) */
  economy?: EconomyState;
  /** 배틀팩토리 기록·진행 중 도전 (2026-10-31) */
  factory?: FactoryState;
  /** 훈련장 업그레이드 레벨 (2026-10-23) */
  training?: TrainingUpgrades;
  center?: CenterUpgrades;
  partTimeUpgrades?: PartTimeUpgrades;
  safariUpgrades?: SafariUpgrades;
  battleUpgrades?: BattleUpgrades;
  /** 탐험 업그레이드 레벨 (2026-10-24) */
  explorationUpgrades?: ExplorationUpgrades;
  /** 진행 중인 탐험 (한 번에 하나) */
  /** 예전 세이브의 탐험 하나 (2026-10-26 부터는 explorations 를 쓴다. 읽을 때는 app/exploration.ts explorationsOf) */
  exploration?: ExplorationState;
  /** 진행 중인 탐험들 (동료 모집 업그레이드로 동시에 1~3개, 2026-10-26) */
  explorations?: ExplorationState[];
  /** 간호순 조기 퇴원 팝업을 기다리는 포켓몬 id (2026-10-24) */
  pendingEarlyDischarges?: string[];
  /** 입원 기간이 끝나 정상 퇴원한 포켓몬 id (2026-10-25) */
  pendingNormalDischarges?: string[];
  /** 알 부화장 (2026-10-24) */
  hatchery?: HatcheryState;
  hatcheryUpgrades?: HatcheryUpgrades;
  /** 스폰서 계약 (2026-10-27, src/app/sponsor.ts). 프리시즌+정규시즌 한 묶음마다 새로 */
  sponsor?: SponsorState;
  /** 목장 꾸미기: 바닥 타일·가구·트로피 (2026-10-27, src/app/decor.ts) */
  decor?: DecorState;
  /** 리그 출전 등록·로스터 (2026-10-27, src/app/leagueEntry.ts) */
  leagueEntry?: LeagueEntryState;
  /** 스폰서 업그레이드 (슬롯 확장 0~2) */
  sponsorUpgrades?: { slots: number };
  /** 목장 동물 (2026-10-24) */
  ranch?: RanchState;
  /** 스토리 진행 (2026-10-25) */
  story?: StoryProgress;
  /** 플레이어가 목장에 설치한 시설 (2026-10-26, src/app/farmFacilities.ts). 가진 것(설치 전)은 가방 아이템 */
  facilities?: { placed: PlacedFacility[] };
}

export type PlacedFacilitySize = 's' | 'm' | 'l';

/** 목장에 놓은 울타리 하나. col·row 는 땅 격자(96 세계 px)의 왼쪽 위 칸 (src/ui/homeFacilities.ts) */
export interface PlacedFacility {
  id: string;
  size: PlacedFacilitySize;
  /** 울타리 재질 id (homeFacilities FENCE_MATERIALS) */
  fence: string;
  col: number;
  row: number;
}

export type ExplorationKind = 'simple' | 'normal' | 'hard';

/** 목장에 놓은 가구 하나 (칸 = 목장 격자, src/app/decor.ts) */
export interface PlacedDecor {
  uid: string;
  /** 가구 id (src/app/furnitureCatalog.ts) */
  item: string;
  col: number;
  row: number;
}

/** 목장 꾸미기 (2026-10-27) */
export interface DecorState {
  /** 보관함: 가구 id → 개수 (철거한 것·트로피) */
  owned: Record<string, number>;
  placed: PlacedDecor[];
  /** 바닥 타일: 'col,row' → 바닥 테마 id */
  floors: Record<string, string>;
}

/** 리그 출전 등록 (2026-10-27, src/app/leagueEntry.ts) */
export interface LeagueEntryState {
  /** 그 정규시즌의 계절 차례 */
  season: number;
  /** 출전하는지 */
  joined: boolean;
  /** 로스터 6마리 · 벤치 3마리 (포켓몬 id) */
  roster: string[];
  bench: string[];
}

export interface ExplorationState {
  kind: ExplorationKind;
  monId: string;
  season: number;
  departDay: number;
  /** 이 날짜가 되면 귀환 (보낸 날을 1일로 센다) */
  returnDay: number;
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

/** 스폰서 계약 한 묶음 (봄+여름 또는 가을+겨울, 2026-10-27) */
export interface SponsorState {
  /** 묶음 번호 = 그 묶음 프리시즌의 계절 번호 (봄·가을) */
  bundle: number;
  /** 스폰서별 이번 묶음 지원 금액 (기본 10,000G ±50%) */
  offers: Record<string, number>;
  /** 포켓몬매니아의 이번 묶음 타입 3개 */
  maniaTypes: string[];
  /** 계약한 스폰서 id */
  contracts: string[];
  /** 계약을 마쳤거나 거절했다 (프리시즌 마지막 날 팝업을 다시 띄우지 않는다) */
  decided: boolean;
  /** 정규시즌에도 고를 수 있다 (기능 업데이트 전부터 정규시즌을 하던 세이브, 한 번) */
  lateAllowed?: boolean;
  /** 미션 진행 (스폰서 id → 횟수) */
  progress: Record<string, number>;
  /** 리그 공식전 연승 (배틀프론티어) */
  streak: number;
  /** 정규시즌 부상 횟수 (포켓몬센터 연합) */
  injuries: number;
  /** 보상을 받은 스폰서 id */
  paid: string[];
}


