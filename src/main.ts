import './ui/fontScale.css';
// 검은 막(.tutorial-fade)은 스토리 모듈보다 먼저 쓰인다 — 늦게 불러오면 막이 투명해 아래 화면이 비친다 (2026-10-26)
import './ui/tutorialDialog.css';
import { preloadItemIcons } from './assets/itemIcon';
import { preloadMegaFx } from './assets/megaFx';
import { preloadSwapFx } from './assets/releaseFx';
import { preloadRings } from './assets/ring';
import { ASSET_BASE, loadFormChanges, loadMegaForms, loadRoster, portraitUrl, type RosterEntry } from './assets/roster';
import { abilityForms, heldItemForm, setFormData } from './game/forms';
import { loadHeadlessSpriteSet, loadSpriteSet } from './assets/spriteSet';
import { preloadVfx } from './assets/vfx';
import { createAuthService } from './app/auth';
import { SupabaseCareerStore, SyncedCareerStore, clearSaveReset } from './app/cloudSave';
import {
  buildOfOwned,
  createStarterCareer,
  createStarterOwned,
  createWildOwned,
  hasChosenStarter,
  healParty,
  moveInRanch,
  normalizeOwned,
  ownedStats,
  partyMons,
  withUpdatedAt,
} from './app/career';
import {
  applyBattleResult,
  battleExpReward,
  discardPendingMove,
  FREE_BATTLE_GROUPS,
  FREE_BATTLE_TIERS,
  freeBattleUnlockedBy,
  grantBattleExp,
  learnPendingMove,
  mergeRewardRows,
  rollWildTeam,
  type BattleRewardRow,
  type FreeBattleTier,
  type WildOpponent,
} from './app/freeBattle';
import {
  adjustFriendship,
  canMegaWithFriendship,
  FRIENDSHIP_LOSS,
  FRIENDSHIP_WIN,
} from './app/friendship';
import { isConsumable, useConsumable } from './app/consumables';
import { setNickname } from './app/nickname';
import { accountDbName, guestDbName, LocalCareerStore, type CareerStore } from './app/save';
import { loadStarters } from './assets/starters';
import { TICK_MS, VIEW_H, VIEW_W } from './config';
import { ABILITIES } from './game/abilities';
import { ABILITY_TEXT } from './game/abilityText';
import { ailmentFxSetting, ailmentFxSettings } from './game/ailmentFx';
import { baseStatsOf, defaultBuild } from './game/build';
import { DATA, levelUpMovesAt, loadGameData } from './game/data';
import { DAMAGE_DEFS, damageValue } from './game/damage';
import {
  EXP,
  EXP_LEVEL_MAX,
  expForLevel,
  expProgress,
  levelForExp,
  wildEligible,
} from './game/exp';
import { Game, type TeamSetup } from './game/game';
import { FIELD } from './game/field';
import { hitInfo } from './game/hit';
import { currentMap, ensureMapImage, loadMaps, mapList, useMap, type MapDef } from './game/maps';
import { pickFreeBattleMap } from './game/freeBattleMaps';
import type { MegaLook } from './game/pokemon';
import { STATS } from './game/stats';
import { BattleCamera } from './render/camera';
import { Renderer } from './render/renderer';
import { BattleFX } from './ui/battleFx';
import { BattleHud } from './ui/battleHud';
import { BattleLobby } from './ui/battleLobby';
import { BattleResultScreen } from './ui/battleResultScreen';
import { BattleSpeedBox, normalizeBattleSpeed, type BattleSpeed } from './ui/battleSpeedBox';
import { applyBraveTheme, BRAVE_THEMES, savedBraveTheme, type BraveArea } from './ui/braveTheme';
import type { DevTools } from './ui/devTools';
import { MegaButton } from './ui/megaButton';
import { MoveDemo } from './ui/moveDemo';
import { MoveLearnPanel } from './ui/moveLearnPanel';
import { EvolvePanel } from './ui/evolvePanel';
import { evolutionTarget, evolveOwned, preEvolutionMap, recordCritEvolution, setEvolutionCareer, snoozeNotice } from './app/evolution';
import { applyActionFatigue, canParticipate, injuryHpScale, injuryStages, participationBlockReason } from './app/fatigue';
import { battleExpMultiplier, battleFatigueCost, battleGroupUnlocked, officialMatchFatigueCost } from './app/battleUpgrades';
import { addInventory, buyInventoryItem, dropRemovedItems, equipInventoryItem, sellInventoryItem, unequipItem } from './app/inventory';
import { canPlayToday as canPlayCasinoToday } from './app/casino';
import {
  buySponsorSlot,
  canPickSponsor,
  contractSponsors,
  ensureSponsorBundle,
  recordSponsorGame,
  recordSponsorSeries,
  refuseSponsors,
  sponsorDecisionDue,
  SPONSORS,
  type SponsorGameRecord,
  type SponsorPayout,
} from './app/sponsor';
import { cpuSeriesSquad, type SeriesGame, type SeriesResult } from './app/cpuSeriesSquad';
import { isFacilityItem, moveFence, ownedFences, placedFacilities, placeFence, removeFence } from './app/farmFacilities';
import { toggleFavorite } from './app/favorites';
import { setOwnedMoves } from './app/moveEdit';
import { setOwnedTactics } from './app/tacticsEdit';
import type { Tactics } from './game/tactics';
import { loadItemGrades, loadItemPrices } from './app/itemPrices';
import {
  canSendMoreExploration,
  explorationDaysLeft,
  explorationsOf,
  resolveExplorations,
  sendExploration,
  type ExplorationReturn,
} from './app/exploration';
import { explorationEarlyReturnChance, refundWaterUpgrade } from './app/explorationUpgrades';
import { hatchDueEggs, type HatchedEgg } from './app/hatchery';
import { collectRanchProducts, ensureRanchDefaults, tickRanchProducts } from './app/ranch';
import { loadHomeLayoutForGame } from './ui/homeLayout';
import { sound } from './app/sound';
import { partTimeFatigueCost } from './app/partTimeUpgrades';
import type { PokemonNoticeKind } from './shared/types';
import { WEEKS_PER_SEASON, absoluteDay, advanceTime, periodOf, seasonNameOf, weekOf, weekdayOf, yearOf } from './app/gameTime';
import { loadSafariMaps, rollSafariFixed, rollSafariMons, safariMapImage, unlockSafari, type SafariMap } from './app/safari';
import { storyGuard } from './ui/story/storyGuard';
import { DEFAULT_RULES, type StoryDef, type StoryRank, type StoryRules } from './app/story/storyTypes';
import type { BattleOutcome, StoryBattleRequest, StoryHost, StoryRunOptions } from './ui/story/storyRunner';
import { SAFARI_UPGRADE_CATEGORIES, buySafariUpgrade, safariBallCount, safariBallType, safariFleeReduction, safariLevel, safariSpawnCount, type SafariUpgradeId } from './app/safariUpgrades';
import { addCaught, loadCatchRules } from './app/safariCatch';
import type { SafariLobby } from './ui/safariLobby';
import type { BoxScreen } from './ui/boxScreen';
import type { TrainingScreen } from './ui/trainingScreen';
import type { PartTimeScreen } from './ui/partTimeScreen';
import type { CasinoLobby } from './ui/casinoLobby';
import type { ArenaScreen } from './ui/arenaScreen';
import { loadingCurtainState, preloadLoadingCurtain, runTransition } from './ui/loadingCurtain';
import { bootLoadingFailed, bootLoadingHidden, hideBootLoading, setBootStatus } from './ui/bootLoading';
import { MovePanel } from './ui/movePanel';
import type { DevHomeScreen } from './ui/devHomeScreen';
import { HOLIDAY_BLOCKED_MENUS, MATCH_BLOCKED_ITEMS, MATCH_BLOCKED_MENUS, advanceToEvening, friendlyMatchInfo, isHoliday } from './app/matchDay';
import { ensureLeagueSeason, LEAGUE_FINAL_DAY, leagueRoundDays } from './app/leagueFixtures';
import { rebuildLeagueStandings } from './app/leagueStandings';
import { simulateCpuDay } from './app/leagueSim';
import { migrateSeasonLength } from './app/seasonMigration';
import { awardTrophy, backfillTrophies, buyDecor, hasTrophy, buyFloorTiles, decorOf, eraseFloor, moveDecor, moveFloor, paintFloor, placeDecor, removeDecor } from './app/decor';
import { declineLeague, leagueEntryDue, registerLeague, rosterDue, rosterIds } from './app/leagueEntry';
import { leagueOfRank, playerLeague } from './app/standings';
import {
  finishLeagueMatch,
  forfeitMissedLeagueMatches,
  settlePlayerByes,
  alignPlayerBye,
  leagueMatchToday,
  leagueSeries,
  migrateAutoLeagueLosses,
  recordLeagueGame,
  LEAGUE_WIN_GOLD,
} from './app/leagueMatch';
import {
  LEAGUE_PRIZES,
  leagueCapPrize,
  ensureLeagueFinal,
  finalReady,
  finalSeries,
  finalSeriesScore,
  finalSquad,
  finalTeamName,
  finalTrainer,
  leagueName,
  promotePlayerRank,
  repairMissedFinal,
  recordFinalGame,
  setFinalSquad,
} from './app/leagueFinal';
import { ensureWeeklyNews, markNewsSeen, unseenNews, updateChampion } from './app/news';
import { ensureWeeklyEconomy } from './app/economy';
import { ensureWeeklyWeather } from './app/weather';
import type { NewsItem } from './shared/types';
import { enemyOwned } from './app/titleMatch';
import { rosterFor, type LeagueId, type LeagueMember } from './app/league';
import { RANK_TABLE, RANKS, rankOf } from './app/ranks';
import { isChunkLoadError, STALE_BUILD_TEXT } from './app/chunkError';
import { runDayTransition } from './ui/dayTransition';
import { NewsPopup } from './ui/newsPopup';
import type { AwardTrainer } from './ui/leagueAwardScreen';
import { isElectronApp, LoginScreen, shouldShowLogin } from './ui/loginScreen';
import { caughtSpecies, setDexLineage, withLowerStages } from './app/dex';
import { claimPlay, setKickedHandler, stopSaving } from './app/playSession';
import { showDisconnected } from './ui/disconnectScreen';
import {
  clearGuestTransfer,
  describeCareer,
  GuestCareerStore,
  isMovedGuest,
  markGuestTransfer,
  readGuestTransfer,
  setLoginNotice,
} from './app/guestTransfer';
import { MAP_SCREEN_BACKGROUND } from './ui/mapBackground';
import { disableTooltips } from './ui/noTooltips';
import { installDragScroll } from './ui/dragScroll';
import { installTouchSupport } from './ui/touchInput';
import { installMobileFullscreen } from './ui/fullscreen';
import { preloadImages, preloadWithin } from './ui/preload';
import { registerAssetCache } from './app/serviceWorker';
import { watchForUpdates } from './app/updateNotice';
import { startPresence } from './app/presence';
import { skyArtUrls } from './ui/skyArt';
import { seasonMapUrl } from './ui/mapBackground';
import { SelectScreen, type Pick, type TeamPick } from './ui/selectScreen';
import { BRAVE_STARTERS, ORIGINAL_EXTRA, StarterScreen, startingCardUrls } from './ui/starterScreen';
import { TeamBar } from './ui/teamBar';
import type { AuthProfile, CareerSaveV1, OwnedPokemon } from './shared/types';

const MAX_STEPS_PER_FRAME = 5;

/** 지난번 목장 계절 (처음 목장 지도를 미리 받을 때 쓴다). 저장소를 못 쓰면 봄 */
const LAST_SEASON_KEY = 'pbl:lastSeason';
function lastSeason(): '봄' | '여름' | '가을' | '겨울' {
  try {
    const value = localStorage.getItem(LAST_SEASON_KEY);
    if (value === '봄' || value === '여름' || value === '가을' || value === '겨울') return value;
  } catch {
    // 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)
  }
  return '봄';
}
function rememberSeason(season: '봄' | '여름' | '가을' | '겨울'): void {
  try {
    localStorage.setItem(LAST_SEASON_KEY, season);
  } catch {
    // 무시
  }
}

async function main(): Promise<void> {
  // 스토리 입력 막기를 가장 먼저 만든다: 창 캡처 리스너 중 맨 앞에서 받아야 다른 화면보다 먼저 끊을 수 있다 (2026-10-25).
  storyGuard();
  // 마우스를 올려도 브라우저 기본 말풍선(title)이 어느 화면에서도 뜨지 않게 한다.
  disableTooltips();
  // 모바일 대응 (2026-10-21): 목록은 끌어서 스크롤, 길게 누르기 메뉴 막기
  installDragScroll();
  installTouchSupport();
  // 모바일 브라우저: 첫 터치에 전체화면(주소창 숨김)·가로 고정
  installMobileFullscreen();
  // 웹 배포본: 그림·데이터를 한 번 받으면 서버에 다시 묻지 않고 꺼내 쓰는 캐시 (GitHub Pages 10분 캐시 대신)
  setBootStatus(
    '게임 파일을 준비하는 중…',
    navigator.onLine
      ? '처음 실행은 게임 파일을 내려받아 조금 걸릴 수 있어요. 이후에는 오프라인에서도 실행됩니다.'
      : '저장된 게임 파일로 오프라인 실행 중입니다.',
  );
  const assetCacheReady = registerAssetCache();
  // 게임을 켠 채 새 배포가 나가면 2초 안내 (2026-10-29, src/app/updateNotice.ts)
  watchForUpdates();
  // 지금 접속자 수 채널에 들어간다 (로그인 화면을 건너뛰는 접속도 세도록 시작할 때, 2026-10-28 src/app/presence.ts)
  startPresence();
  // 웹: 목장 지도(지난번 계절)·스카이 UI 그림·목장 화면 코드를 로그인 화면 동안 미리 받는다 (2026-10-21, 사용자 지시)
  preloadImages([...skyArtUrls(), seasonMapUrl(lastSeason())]);
  void import('./ui/devHomeScreen');
  // 사이트에 들어오면 로그인 화면을 먼저 보여 준다. 아래 로딩(맵·로스터·기술)이 끝날 때까지
  // 덮고 있다가, Google 로그인/게스트를 고르면 걷힌다. 검증 캡처는 ?skipLogin=1 로 건너뛴다.
  const auth = createAuthService();
  let profile: AuthProfile | null = null;
  let careerStore: CareerStore | null = null;
  let syncedCareer: SyncedCareerStore | null = null;
  // DEV 홈 청크가 도착할 때까지 로그인 화면 뒤에 깔아 둘 지도 배경.
  let devPending: HTMLElement | null = null;
  function showDevHomePending(): void {
    if (devPending) return;
    const pending = document.createElement('div');
    pending.id = 'dev-home-pending';
    // 배경색은 검정 (fixed 요소의 배경색은 아이패드 상태 표시줄 띠 색이 된다, index.html body 참고). 지도 그림이 다 덮는다.
    pending.style.cssText = `position:fixed;inset:0;z-index:949;background:#000 url("${MAP_SCREEN_BACKGROUND}") center/cover no-repeat;`;
    document.body.append(pending);
    devPending = pending;
  }
  function clearDevHomePending(): void {
    devPending?.remove();
    devPending = null;
  }
  // 개발 서버 전용 홈 UI 편집 화면. 로그인 지도와 저장 데이터를 섞지 않는다.
  // DEV 메뉴에서 처음 열 때 동적 import 해서 빌드본의 엔트리 CSS/JS에 섞이지 않게 한다.
  // 변수 자체를 클로저 안에서 대입하면 TS 가 바깥에서 null 로 좁혀 버리므로 홀더를 쓴다.
  const devScreen: { home: DevHomeScreen | null } = { home: null };
  let devRoster: RosterEntry[] = [];
  // 첫 실행은 서비스워커가 핵심 파일을 캐시에 담을 때까지 기다린다 (최대 12초).
  // 이후 실행은 이미 캐시가 있어 바로 지나간다.
  setBootStatus('오프라인 캐시를 준비하는 중…', '처음 실행은 게임 파일을 내려받아 조금 걸릴 수 있어요.');
  await Promise.race([
    assetCacheReady,
    new Promise<void>((resolve) => window.setTimeout(resolve, 12000)),
  ]);
  // 맵 목록(맵 그림까지)과 포켓몬 목록·기술 데이터. 로그인 화면이 떠 있는 동안 받아 두고,
  // 게스트/로그인으로 들어갈 때(파트너 고르기·목장)도 이 준비를 기다린다.
  const gameReady = Promise.all([
    loadMaps(),
    loadRoster(),
    loadGameData(),
    // 캔버스 글자(도트 글꼴)가 첫 프레임부터 대체 글꼴로 그려지지 않게 미리 받는다 (실패해도 진행).
    document.fonts.load('15px "Galmuri11B"').catch(() => []),
  ]);

  // 지금 플레이 중인 커리어·목장·배틀 로비/결과/기술 습득 창. 목장은 한 번 만들고 계속 쓴다.
  let activeCareer: CareerSaveV1 | null = null;
  let activeStore: CareerStore | null = null;
  let farm: DevHomeScreen | null = null;
  let rosterByKey = new Map<string, RosterEntry>();
  let battleLobby: BattleLobby | null = null;
  let resultScreen: BattleResultScreen | null = null;
  /**
   * 공식전(친선전·리그·결승) 시리즈 동안 이긴 판마다 받은 경험치 결과 줄 (2026-10-27). 시리즈가 끝나면 결과 창에 한꺼번에 보인다.
   * 메모리에만 둔다 — 시리즈 도중 새로고침하면 사라지고 마지막 판 줄만 보인다 (경험치 자체는 판마다 세이브에 들어간다).
   */
  const seriesExp = new Map<string, { rows: BattleRewardRow[]; total: number }>();
  let moveLearn: MoveLearnPanel | null = null;
  let evolvePanel: EvolvePanel | null = null;
  /** 외출 > 사파리존: 맵 목록 창, 사파리 화면(한 번 만들어 맵마다 다시 쓴다), 지금 사파리 안인지 */
  let safariLobby: SafariLobby | null = null;
  let safariScreen: DevHomeScreen | null = null;
  let inSafari = false;
  /** 포켓몬 > 박스 화면 */
  let boxScreen: BoxScreen | null = null;
  let bagScreen: import('./ui/bagScreen').BagScreen | null = null;
  let shopScreen: import('./ui/shopScreen').ShopScreen | null = null;
  let pokemonListScreen: import('./ui/pokemonListScreen').PokemonListScreen | null = null;
  let explorationHub: import('./ui/explorationHub').ExplorationHub | null = null;
  /** 스폰서 지원금 지급 알림 (목장이 보이면 차례로) */
  let sponsorPayoutQueue: SponsorPayout[] = [];
  let sponsorScreen: import('./ui/sponsorScreen').SponsorScreen | null = null;
  /** 리그 로스터 등록 화면 (2026-10-27) */
  let leagueRosterScreen: import('./ui/leagueRosterScreen').LeagueRosterScreen | null = null;
  let sponsorPopupTimer = 0;
  let sponsorPopupBusy = false;
  /** 수분 보충 환불 금액 (목장이 보이면 한 번 알린다) */
  let waterRefundNotice = 0;
  /** 훈련 > 연구소 (src/ui/labScreen.ts) */
  let labScreen: import('./ui/labScreen').LabScreen | null = null;
  /** 온라인 리그 (홈 HUD 도감 밑, 2026-10-30) */
  let onlineScreen: import('./ui/onlineLeagueScreen').OnlineLeagueScreen | null = null;
  let onlineOpening = false;
  /** 온라인 리그 시리즈 VS 창 (친선전·리그와 같은 friendlyScreen) */
  let onlineVsScreen: import('./ui/friendlyScreen').FriendlyScreen | null = null;
  /** 친선전 VS 창 (온라인 리그와 별도 시리즈) */
  let friendlyVsScreen: import('./ui/friendlyScreen').FriendlyScreen | null = null;
  /** 배틀팩토리 (2026-10-31, 홈 HUD 스폰서 옆) */
  let factoryScreen: import('./ui/factoryScreen').FactoryScreen | null = null;
  let factoryOpening = false;
  /** 배틀팩토리 전투에서 잠깐 바꾼 맵을 돌려놓을 원래 맵 */
  let factoryMapRestore: MapDef | null = null;
  /** 훈련 팝업 */
  let trainingScreen: TrainingScreen | null = null;
  /** 아르바이트 팝업 */
  let partTimeScreen: PartTimeScreen | null = null;
  /** 카지노 판 · 지하 투기장 화면 */
  let casinoLobby: CasinoLobby | null = null;
  let arenaScreen: ArenaScreen | null = null;
  /** 배틀 > 타이틀 매치 화면 (src/ui/titleMatchScreen.ts) */
  let titleScreen: import('./ui/titleMatchScreen').TitleMatchScreen | null = null;
  let friendlyScreen: import('./ui/friendlyScreen').FriendlyScreen | null = null;
  let leagueAward: import('./ui/leagueAwardScreen').LeagueAwardScreen | null = null;
  let promotionPopup: import('./ui/promotionPopup').PromotionPopup | null = null;
  let scheduleScreen: import('./ui/scheduleScreen').ScheduleScreen | null = null;
  let standingsScreen: import('./ui/standingsScreen').StandingsScreen | null = null;
  /** 주간 뉴스 팝업·운영 > 뉴스 목록·개발자 뉴스 추가 */
  let newsPopup: import('./ui/newsPopup').NewsPopup | null = null;
  let injuryPopup: import('./ui/injuryPopup').InjuryPopup | null = null;
  let newsArchive: import('./ui/newsArchive').NewsArchive | null = null;
  let centerScreen: import('./ui/centerScreen').CenterScreen | null = null;
  let battleHub: import('./ui/battleHub').BattleHub | null = null;
  let safariUpgradeDialog: import('./ui/upgradeDialog').UpgradeDialog | null = null;
  let newsTimer = 0;
  /** 주간 뉴스 확인이 예약됐거나 진행 중인지 (탐험 귀환 팝업보다 뉴스가 먼저 뜨게 한다) */
  let weeklyNewsScheduled = false;
  let explorationReturnTimer = 0;
  let pendingExplorationReturn: ExplorationReturn | null = null;
  /** 같은 날 여러 탐험이 돌아오면 팝업을 차례로 띄운다 (2026-10-26). pendingExplorationReturn 은 그 맨 앞 */
  let explorationReturnQueue: ExplorationReturn[] = [];
  let explorationReturnOpening = false;
  let explorationReturnPopup: import('./ui/explorationReturnPopup').ExplorationReturnPopup | null = null;
  let earlyDischargeTimer = 0;
  let earlyDischargePopup: import('./ui/earlyDischargePopup').EarlyDischargePopup | null = null;
  let eggHatchTimer = 0;
  let eggHatchPopup: import('./ui/eggHatchPopup').EggHatchPopup | null = null;
  let pendingHatcheryHatches: HatchedEgg[] = [];
  let hatcheryScreen: import('./ui/hatcheryScreen').HatcheryScreen | null = null;
  /** 타이틀 매치가 자기 맵으로 바꿨을 때 되돌릴 원래 맵 */
  let titleMapRestore: MapDef | null = null;
  /** 프리배틀 랜덤 맵을 쓴 뒤 돌아갈 원래 맵 */
  let freeBattleMapRestore: MapDef | null = null;
  /** 투기장 결과 창 (뜬 동안은 다시 띄우지 않는다) */
  let arenaResult: HTMLElement | null = null;
  /** 지하 투기장 배틀 중 내가 건 쪽 (0 = 레드·왼쪽, 1 = 블루·오른쪽). 항복하면 이쪽이 진다. 투기장 밖에서는 null */
  let arenaPickSide: 0 | 1 | null = null;
  /** 지금 프리배틀 중인지 (Esc·R 로 선택 화면에 돌아가거나 리셋하지 않게) */
  let careerBattle = false;
  // ---- 스토리 (2026-10-25, src/ui/story) ----
  /** 스토리 재생 중: 뉴스·탐험 귀환·부화·퇴원 팝업과 경기일 버튼을 끝날 때까지 미룬다 */
  let storyRunning = false;
  /** 지금 재생 중인 스토리 (스토리 배틀이 교체 지시 스텝이 있는지 보려고) */
  let runningStory: StoryDef | null = null;
  /** 발동할 스토리를 고르는 중 (그 사이 뉴스가 먼저 뜨지 않게) */
  let storyChecking = false;
  /** 스토리 대사·선택지·팝업이 떠 있다: 배틀 틱·목장 입력까지 모두 멈춘다 */
  let storyFrozen = false;
  /** 스토리 '승급 팝업' 스텝이 마지막으로 띄운 등급 (엔딩이 챔피언 팝업을 띄웠는지 보려고, 2026-10-28) */
  let storyPromotionShown = '';
  /** 스토리 예외 규칙 (부상 없음·회복 턴 무소모·사파리 고정 …). 스토리가 끝나면 기본값 */
  let storyRules: StoryRules = { ...DEFAULT_RULES, safariSpecies: [] };
  /** 스토리 사건 구독 (safari-done · heal-done · arena-done · ranch-collect · free-battle-done) */
  const storyListeners = new Map<string, Set<(detail?: string) => void>>();
  function emitStory(event: string, detail?: string): void {
    for (const listener of [...(storyListeners.get(event) ?? [])]) listener(detail);
  }
  /** 스토리가 재생 중이거나 고르는 중: 다른 자동 팝업은 기다린다 */
  function storyBusy(): boolean {
    return storyRunning || storyChecking;
  }
  /** 배틀 배속 (1 · 1.5 · 2 · 2.5). 세이브 player.battleSpeed 에서 읽고, 버튼을 누르면 저장한다. */
  let battleSpeed: BattleSpeed = 1;
  /** 배속 저장은 눌린 순서대로 줄 세운다 (배틀 결과 저장과 순서가 뒤집혀 옛 세이브를 덮지 않게). */
  let battleSpeedSave: Promise<void> = Promise.resolve();
  /** CPU 리그 시뮬용 헤드리스 팀(AnimData 메타·메가 포함) 캐시 — 리그:트레이너:라인업 */
  const cpuTeamCache = new Map<string, TeamSetup>();
  // 로그인 화면이 먼저 뜨면 목장이 배틀 화면(select·fx·카메라)보다 먼저 열릴 수 있다.
  // 외출 > 배틀은 이 약속이 풀린 뒤에 시작한다.
  const battleReadyHolder: { resolve: (() => void) | null } = { resolve: null };
  const battleReady = new Promise<void>((resolve) => {
    battleReadyHolder.resolve = resolve;
  });

  /**
   * 플레이어 목장(홈 화면 플레이어 모드)을 연다: 개발용 UI 없이 세이브 파티의 포켓몬(개체 정보 그대로)만 세우고,
   * 위 HUD 에 세이브의 계절·날·때·등급·돈을 띄운다.
   */
  /** 스폰서 후보 로고 주소. 강제 팝업이 열릴 때 빈 칸이 보이지 않게 미리 받아 둔다 (2026-10-27) */
  function sponsorLogoUrls(): string[] {
    return SPONSORS.map((def) => `${ASSET_BASE}ui/sponsor/${def.logo}`);
  }

  /** 홈에 세울 파티의 스프라이트/초상화를 미리 받아 둔다 (텍스트 먼저·그림 나중 현상 방지). */
  async function preloadPartyForHome(career: CareerSaveV1, byKey: Map<string, RosterEntry>): Promise<void> {
    const tasks = partyMons(career, byKey).map((mon) => {
      const entry = byKey.get(mon.speciesKey);
      if (!entry) return Promise.resolve();
      const shiny = Boolean(mon.shiny);
      const female = mon.gender === 'female';
      return Promise.all([
        preloadImages([portraitUrl(entry, shiny, female)]),
        loadSpriteSet(entry, shiny, female).then(() => undefined).catch(() => undefined),
      ]).then(() => undefined);
    });
    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 10000));
    await Promise.race([Promise.all(tasks).then(() => undefined), timeout]);
  }

  /** 홈이 뜬 뒤 한가할 때 탭에서 쓸 그림·화면 코드를 미리 받아 둔다 (탭 첫 클릭 팝인 방지). */
  function warmHomeAssets(career: CareerSaveV1, byKey: Map<string, RosterEntry>): void {
    window.setTimeout(() => {
      const urls = [
        `${ASSET_BASE}ui/center/heal.png`,
        `${ASSET_BASE}ui/center/hospital.png`,
        `${ASSET_BASE}ui/battle/free.png`,
        `${ASSET_BASE}ui/battle/title.png`,
        `${ASSET_BASE}ui/home/gear.png`,
        `${ASSET_BASE}ui/icons/timer-icon.png`,
        `${ASSET_BASE}ui/character/male-portrait.png`,
        `${ASSET_BASE}ui/character/female-portrait.png`,
        `${ASSET_BASE}ui/exploration/forest.png`,
        `${ASSET_BASE}ui/exploration/cave.png`,
        `${ASSET_BASE}ui/exploration/volcano.png`,
        // 스폰서 후보 로고 (2026-10-27): 강제 팝업·HUD 를 처음 열 때 바로 보이게
        ...sponsorLogoUrls(),
      ];
      for (const mon of career.owned.slice(0, 60)) {
        const entry = byKey.get(mon.speciesKey);
        if (entry) urls.push(portraitUrl(entry, mon.shiny, mon.gender === 'female'));
      }
      void preloadImages(urls);
      sound.preloadCries();
      // 시상식·승급 팝업은 결승 직후 한 번뿐이라, 게임을 켠 채 새 배포가 나가 파일이 404 가 되면 건너뛰어졌다
      // (2026-10-30 제보: 슈퍼리그 결승 뒤 배포 알림 → 시상식 없음). 접속할 때 미리 받아 둔다.
      void import('./ui/leagueAwardScreen').catch(() => undefined);
      void import('./ui/promotionPopup').catch(() => undefined);
      // 스토리·엔딩도 같은 까닭으로 (재생기·크레딧·스토리 배틀 VS 창·결과 창 코드)
      void import('./ui/story/storyRunner').catch(() => undefined);
      void import('./ui/story/storyCredits').catch(() => undefined);
      void import('./app/story/storyData').catch(() => undefined);
      void import('./ui/friendlyScreen').catch(() => undefined);
      void import('./ui/skyDialog').catch(() => undefined);
      // 탭 화면 코드와 그 화면의 대표 그림을 백그라운드에서 받아 둔다.
      void import('./app/partTime').then(({ PART_TIME_JOBS }) =>
        preloadImages(PART_TIME_JOBS.map((job) => `${ASSET_BASE}ui/parttime/${job.id}.png`)),
      );
      void import('./app/safari').then(async (safari) => {
        const maps = await safari.loadSafariMaps();
        await preloadImages(maps.map((map) => safari.safariThumb(map)));
      }).catch(() => undefined);
      void import('./game/data').then(({ DATA }) => {
        void preloadImages(Object.keys(DATA.types).map((type) => `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`));
      });
      void import('./ui/boxScreen');
      void import('./ui/centerScreen');
      void import('./ui/battleHub');
      void import('./ui/explorationHub');
      void import('./ui/safariLobby');
      void import('./ui/partTimeScreen');
      void import('./ui/trainingScreen');
      void import('./ui/scheduleScreen');
      void import('./ui/standingsScreen');
      void import('./ui/newsArchive');
    }, 1200);
  }

  async function openFarm(roster: RosterEntry[], nextCareer: CareerSaveV1, store: CareerStore): Promise<void> {
    // 로딩 막 뒤에서 이 세이브 계절의 지도·스카이 UI 를 다 받을 때까지 기다린다 (최대 12초, 처음 들어갈 때 그림이 늦게 뜨지 않게)
    const season = seasonNameOf(nextCareer.player.season);
    rememberSeason(season);
    rosterByKey = new Map(roster.map((entry) => [entry.key, entry]));
    // 도감: 잡은 종의 아래 진화 단계도 잡은 것으로 (2026-11-08). 이 뒤 첫 저장이 예전 기록의 아래 단계까지 채운다
    setDexLineage(preEvolutionMap(rosterByKey));
    // 한 계절 21일 → 14일 (2026-10-27): 예전 달력 세이브를 한 번만 옮긴다. 리그 보정보다 먼저 (날짜 기준이 같아야 한다)
    {
      const migrated = migrateSeasonLength(nextCareer);
      if (migrated !== nextCareer) {
        nextCareer = migrated;
        await store.save(nextCareer).catch((error) => console.warn('새 달력으로 옮긴 세이브를 저장하지 못했습니다', error));
      }
    }
    // 트로피 기능 전에 리그를 이기고 올라온 세이브: 등급 아래 리그 트로피를 한 번 넣어 준다 (2026-10-27)
    {
      const backfill = backfillTrophies(nextCareer, rankOf(nextCareer.player.rank));
      if (backfill.career !== nextCareer) {
        nextCareer = backfill.career;
        await store.save(nextCareer).catch((error) => console.warn('트로피를 저장하지 못했습니다', error));
      }
    }
    // 없앤 도구(은색병뚜껑, 2026-10-28)를 가방·지닌 도구에서 뺀다
    {
      const cleaned = dropRemovedItems(nextCareer);
      if (cleaned) {
        nextCareer = cleaned;
        await store.save(nextCareer).catch((error) => console.warn('없앤 도구를 정리한 세이브를 저장하지 못했습니다', error));
      }
    }
    nextCareer = await fixAutoLeagueLosses(nextCareer, store);
    nextCareer = await healLeague(nextCareer, store);
    // 스폰서 묶음 맞추기 (업데이트 전 세이브가 정규시즌이면 이번 한 번 고를 수 있게) — 2026-10-27
    {
      const sponsorRoll = ensureSponsorBundle(nextCareer);
      if (sponsorRoll.career !== nextCareer) {
        nextCareer = sponsorRoll.career;
        queueSponsorPayouts(sponsorRoll.payouts);
        await store.save(nextCareer).catch((error) => console.warn('스폰서 정보를 저장하지 못했습니다', error));
      }
    }
    // 없앤 '수분 보충' 업그레이드를 산 세이브는 쓴 돈을 한 번 돌려준다 (2026-10-26)
    const water = refundWaterUpgrade(nextCareer);
    if (water.refund > 0) {
      nextCareer = water.career;
      waterRefundNotice = water.refund;
      await store.save(nextCareer).catch((error) => console.warn('수분 보충 환불을 저장하지 못했습니다', error));
    }
    activeCareer = nextCareer;
    activeStore = store;
    // 지도·스카이와 파티 스프라이트를 동시에 받아 첫 목장이 늦어지지 않게 한다.
    const partyPreload = farm ? Promise.resolve() : preloadPartyForHome(nextCareer, rosterByKey);
    // 스폰서 로고도 미리 받아 둔다 (2026-10-27) — 첫 불러오기 직후 강제 팝업이 열려도 그림이 비지 않게
    const sponsorArtPreload = preloadWithin(sponsorLogoUrls(), 4000);
    await Promise.all([preloadWithin([seasonMapUrl(season), ...skyArtUrls()], 12000), partyPreload, sponsorArtPreload]);
    void sound.playBgm('home');
    battleSpeed = normalizeBattleSpeed(nextCareer.player.battleSpeed);
    let created = false;
    if (!farm) {
      const { DevHomeScreen: Screen } = await import('./ui/devHomeScreen');
      const homeLayout = await loadHomeLayoutForGame();
      farm = new Screen({
        mode: 'player',
        partners: partyMons(nextCareer, rosterByKey),
        hudState: hudStateOf(nextCareer),
        rank: nextCareer.player.rank,
        ranchAnimals: nextCareer.ranch?.animals ?? [],
        homeLayout,
        // 탐험 나간 포켓몬은 목장에 세우지 않고 오른쪽 알림 줄에 초상화로 (2026-10-26)
        exploringOf: () => {
          const career = activeCareer;
          if (!career) return [];
          // 동료 모집으로 여러 마리가 동시에 탐험할 수 있다 (2026-10-26)
          return explorationsOf(career).flatMap((state) => {
            const owned = career.owned.find((mon) => mon.id === state.monId);
            const daysLeft = explorationDaysLeft(career, state.monId);
            return owned && daysLeft !== null ? [{ owned, daysLeft }] : [];
          });
        },
        // 건축 모드(왼쪽 위 망치): 산 울타리 설치·이동·철거 → 세이브 (2026-10-26)
        playerFacilities: facilityStateOf(nextCareer),
        onFacilityChange: (change) => {
          if (!activeCareer || !activeStore) return null;
          const next =
            change.kind === 'place'
              ? placeFence(activeCareer, change.facility)
              : change.kind === 'remove'
                ? removeFence(activeCareer, change.id)
                : moveFence(activeCareer, change.id, change.col, change.row);
          if (!next) return null;
          activeCareer = next;
          void activeStore.save(next).catch((error) => console.warn('시설을 저장하지 못했습니다', error));
          return facilityStateOf(next);
        },
        // 목장 꾸미기: 바닥 타일·가구 (2026-10-27, src/app/decor.ts)
        onDecorChange: (pick, grid) => {
          if (!activeCareer || !activeStore) return { error: '세이브를 찾지 못했습니다.' };
          const before = activeCareer;
          let next: CareerSaveV1 | null = null;
          if (pick.kind === 'remove') next = removeDecor(before, pick.uid);
          else if (pick.kind === 'erase') next = eraseFloor(before, pick.col, pick.row);
          else {
            const result =
              pick.kind === 'place'
                ? placeDecor(before, pick.item, pick.col, pick.row, grid)
                : pick.kind === 'paint'
                  ? paintFloor(before, pick.theme, pick.col, pick.row, grid)
                  : pick.kind === 'move'
                    ? moveDecor(before, pick.uid, pick.col, pick.row, grid)
                    : pick.kind === 'move-floor'
                      ? moveFloor(before, pick.from, pick.col, pick.row, grid)
                      : pick.key.startsWith('floor:')
                        ? buyFloorTiles(before, pick.key.slice(6), pick.count)
                        : buyDecor(before, pick.key, pick.count);
            if ('error' in result) return result;
            next = result.career;
          }
          if (!next) return { error: '여기에는 없습니다.' };
          activeCareer = next;
          farm?.setHudState(hudStateOf(next));
          void activeStore.save(next).catch((error) => console.warn('꾸미기를 저장하지 못했습니다', error));
          return { decor: decorOf(next), money: next.player.money };
        },
        onCollectRanchProduct: async (productId) => {
          if (!activeCareer) return null;
          const next = collectRanchProducts(activeCareer, productId);
          if (!next) return null;
          activeCareer = next;
          await store.save(next);
          emitStory('ranch-collect', productId);
          return next.ranch?.animals ?? [];
        },
        // 설정 > [타이틀로]: 세이브는 그대로 두고 로그인(타이틀) 화면으로 돌아간다.
        onTitle: () => window.location.reload(),
        // 설정 > [세이브 초기화]: 더블 확인 뒤 세이브를 지우고 로그인 화면으로.
        onReset: async () => {
          try {
            await store.delete(0);
          } catch (error) {
            console.warn('세이브를 지우지 못했습니다', error);
          }
          window.location.reload();
        },
        // 설정 > 복구 코드 (2026-10-26): 안내받은 유저만 쓴다
        onRepairCode: (code) => applyRepairCode(code),
        // 설정 > [구글 계정으로 세이브 이전] (2026-10-29): 게스트일 때만 보인다
        onTransferToGoogle: !profile && auth.configured && !isElectronApp() ? () => startGuestTransfer(store) : undefined,
        canReplayEnding: () => Boolean(activeCareer && rankOf(activeCareer.player.rank) === '챔피언'),
        onReplayEnding: () => replayEndingCredits(),
        // 홈 바로가기: 가방(설정 톱니바퀴 아래) · 일정(HUD 왼쪽)
        onOpenBag: () => void openBag(),
        // 도감 (2026-10-29, 가방 밑)
        onOpenDex: () => void openDex(),
        // 온라인 리그 (2026-10-30, 도감 밑). 브레이브 트레이너 전에는 흑백 + 안내 (refreshMenuLocks)
        onOpenOnlineLeague: () => void openOnlineLeague(),
        onOpenSchedule: () => void openSchedule(),
        // HUD 왼쪽 순위표·뉴스 아이콘 (2026-10-27, 운영 탭에서 옮김)
        onOpenStandings: () => void openStandings(),
        onOpenNews: () => void openNewsArchive(),
        // 스폰서 (2026-10-27, 뉴스 왼쪽)
        onOpenSponsor: () => void openSponsor(),
        // 배틀팩토리 (2026-10-31, 스폰서 옆)
        onOpenFactory: () => void openFactory(),
        // 정보창 [이름바꾸기] = 별명 (2026-10-29, src/app/nickname.ts)
        onRenameMon: async (monId, nickname) => {
          if (!activeCareer || !activeStore) return null;
          const next = setNickname(activeCareer, rosterByKey, monId, nickname);
          if (!next) return null;
          if (next !== activeCareer) {
            activeCareer = next;
            await activeStore.save(next);
          }
          return next.owned.find((mon) => mon.id === monId) ?? null;
        },
        onMenuSelect: (menuId, label) => {
          // 일요일에는 배틀과 외출을 열지 않는다 (2026-10-25: 배틀도 잠금)
          // 스토리(튜토리얼 가이드) 중에는 잠그지 않는다 — 일요일에 탐험 튜토리얼이 막히지 않게 (2026-10-26)
          if (
            !storyRunning &&
            activeCareer &&
            isHoliday(activeCareer) &&
            (HOLIDAY_BLOCKED_MENUS as readonly string[]).includes(menuId)
          ) {
            farm?.showMatchNotice(true);
            return;
          }
          // 경기일(친선전·결승) 낮/황혼에는 턴을 쓰는 하위 항목도 막는다 (2026-10-26)
          if (activeCareer && isMatchDayNow(activeCareer) && (MATCH_BLOCKED_ITEMS as readonly string[]).includes(label)) {
            farm?.showMatchNotice();
            return;
          }
          if (menuId === 'battle') void openBattleHub();
          if (menuId === 'manage' && label === '포켓몬센터') void openCenter();
          if (menuId === 'manage' && label === '목장') void openHatchery('ranch');
          if (menuId === 'manage' && label === '알 부화장') void openHatchery('eggs');
          if (menuId === 'manage' && label === '날짜 넘기기') void skipDay();
          if (menuId === 'outing' && label === '사파리존') void openSafariLobby();
          if (menuId === 'pokemon' && label === '박스') void openBoxScreen();
          if (menuId === 'pokemon' && label === '가방') void openBag();
          if (menuId === 'pokemon' && label === '포켓몬 목록') void openPokemonList();
          if (menuId === 'shop' && label === '도구') void openShop('tools');
          if (menuId === 'shop' && label === '시설') void openShop('facility');
          if (menuId === 'shop' && label === '가구') void openShop('furniture');
          if (menuId === 'outing' && label === '탐험') void openExploration();
          if (menuId === 'training' && label === '트레이닝') void openTraining();
          if (menuId === 'training' && label === '연구소') void openLab();
          if (menuId === 'outing' && label === '아르바이트') void openPartTime();
          if (menuId === 'outing' && label === '카지노') void openCasino();
        },
        // 경기일 낮/황혼: 잠긴 탭을 누르면 경기 안내 팝업 (턴을 쓰지 않는다).
        onMenuBlocked: (menuId) =>
          farm?.showMatchNotice(
            Boolean(
              activeCareer &&
                isHoliday(activeCareer) &&
                (HOLIDAY_BLOCKED_MENUS as readonly string[]).includes(menuId),
            ),
          ),
        // 목장이 다시 보일 때마다 오늘 경기 버튼/탭 잠금을 갱신하고, 월요일 뉴스를 띄운다.
        // 발동할 스토리가 있으면 그것이 먼저다 (뉴스·팝업은 스토리가 끝날 때까지 기다린다, 2026-10-25).
        onShown: () => {
          refreshMenuLocks();
          if (waterRefundNotice > 0) {
            const amount = waterRefundNotice;
            waterRefundNotice = 0;
            void import('./ui/skyDialog').then(({ alertSky }) =>
              alertSky(
                `탐험 업그레이드 '수분 보충'이 '동료 모집'으로 바뀌었습니다.\n산 만큼 ${amount.toLocaleString('ko-KR')}G를 돌려드렸습니다.`,
              ),
            );
          }
          void maybeStartStory();
          refreshMatchDay();
          scheduleWeeklyNews();
          scheduleEarlyDischargePopup();
          scheduleSponsorPopups();
        },
        // 레벨업 기술이 쌓인 포켓몬의 전구 말풍선(또는 오른쪽 전구 목록).
        onLearnMoves: (owned) => openMoveLearn(owned),
        // 진화할 수 있는 포켓몬의 별 말풍선(또는 오른쪽 별 목록).
        onEvolve: (owned) => openEvolve(owned),
        // 부상당한 포켓몬의 반창고 말풍선/오른쪽 알림 → 부상 확인 팝업
        onInjury: (owned) => openInjury(owned),
        // 지도를 끌었다 (스토리: 목장 튜토리얼 '맵을 끌어서 울타리 쪽으로')
        onPan: () => emitStory('home-pan'),
      });
      farm.setRoster(roster);
      created = true;
    } else {
      farm.setRoster(roster);
    }
    login?.dismiss();
    // 새로 만든 목장은 setRoster 가 이미 파티를 세웠다. 다시 열었거나 배틀 뒤면 새 세이브로 다시 세운다.
    if (!created) {
      farm.refreshPartners(partyMons(nextCareer, rosterByKey));
      farm.setHudState(hudStateOf(nextCareer));
      farm.setPlayerFacilities(facilityStateOf(nextCareer));
    }
    // 바닥 타일·가구 · 가축 울타리 재질 (2026-10-27)
    farm.setDecor(decorOf(nextCareer), nextCareer.player.money);
    farm.setPenFence(nextCareer.ranch?.fence);
    farm.show();
    refreshMenuLocks();
    if (created) warmHomeAssets(nextCareer, rosterByKey);
  }

  // 로딩 막 모션은 배경에서 장식을 떼어 내는 계산이 처음 한 번 있어 첫 전환이 늦지 않게 부팅 뒤 한가할 때 미리 만든다.
  window.setTimeout(() => void preloadLoadingCurtain(), 1200);

  /**
   * 화면 전환: 로딩 막(src/ui/loadingCurtain.ts)으로 덮고 work 로 화면을 바꾼다.
   * 바꾸기가 끝나면 막이 아직 덮인 채로 돌려준다 — 그래서 부른 쪽(결과 창·로비 등)이 막 뒤에서 닫히고,
   * 막은 최소 시간을 채운 뒤 혼자 걷힌다. work 가 실패하면 그 오류를 던진다(막은 걷힌다).
   */
  /** 리그 데이터(public/assets/data/leagues.json)는 친선전을 처음 열 때 한 번만 읽는다. */
  let leagueSettingsTask: Promise<import('./app/league').LeagueSettings> | null = null;
  let leagueSettingsValue: import('./app/league').LeagueSettings | null = null;
  function leagueSettings(): Promise<import('./app/league').LeagueSettings> {
    leagueSettingsTask ??= import('./app/league')
      .then((module) => module.loadLeagueSettings(ASSET_BASE))
      .then((settings) => {
        leagueSettingsValue = settings;
        return settings;
      });
    return leagueSettingsTask;
  }
  // 리그 설정 편집기에서 저장하면 다음 친선전부터 새 로스터/그림을 읽는다 (2026-10-22).
  window.addEventListener('pbl:league-settings-saved', () => {
    leagueSettingsTask = null;
    leagueSettingsValue = null;
  });

  /** 경기일 버튼 색 후보 (사용자 선택 전 기본 골드) */
  const MATCH_BUTTON_THEME = 'charcoal-gold' as const;

  /**
   * 경기일(친선전) 낮/황혼: 오른쪽 아래 경기 버튼을 띄우고 훈련·배틀·외출 탭을 잠근다.
   * 저녁/완료/비경기일에는 버튼을 숨기고 탭을 푼다.
   */
  /** 지금이 경기를 해야 하는 때인가 (친선전 낮/황혼 · 결승 준비) */
  function isMatchDayNow(career: CareerSaveV1): boolean {
    return (
      !storyRunning &&
      (Boolean(finalReady(career)) || Boolean(friendlyMatchInfo(career)) || Boolean(leagueMatchToday(career)))
    );
  }

  function refreshMatchDay(): void {
    const career = activeCareer;
    const home = farm;
    if (!career || !home) return;
    const itemLock = isMatchDayNow(career) ? '오늘은 경기가 있어 턴을 쓰는 활동을 할 수 없습니다.' : '';
    for (const label of MATCH_BLOCKED_ITEMS) home.setItemBlocked(label, itemLock);
    // 스토리 중에는 경기 버튼을 숨기고 탭 잠금도 풀어 둔다 (스토리 가이드가 입력을 따로 막는다).
    if (storyRunning) {
      home.setMenuBlocked([]);
      home.setMatchDay({ active: false, label: '', sub: '', theme: MATCH_BUTTON_THEME, onStart: () => undefined });
      return;
    }
    const final = finalReady(career);
    if (final) {
      home.setMenuBlocked(MATCH_BLOCKED_MENUS);
      home.setMatchDay({
        active: true,
        label: `${leagueName(final.league as LeagueId)} 결승`,
        sub: '5판 3선 · 결승전',
        theme: MATCH_BUTTON_THEME,
        onStart: () => void openLeagueFinal(),
      });
      return;
    }
    // 정규 리그 경기일 (여름·겨울 1·3·5·8·10·12·13일 낮·황혼, 2026-10-26: 버튼이 없어 치를 수 없던 버그)
    const leagueMatch = leagueMatchToday(career);
    if (leagueMatch) {
      home.setMenuBlocked(MATCH_BLOCKED_MENUS);
      home.setMatchDay({
        active: true,
        label: `${leagueName(leagueMatch.league as LeagueId)} ${leagueMatch.matchNo}차전`,
        sub: `3판 2선 · 승리 ${LEAGUE_WIN_GOLD.toLocaleString('ko-KR')}G`,
        theme: MATCH_BUTTON_THEME,
        onStart: () => void openLeagueMatch(),
      });
      return;
    }
    const info = friendlyMatchInfo(career);
    home.setMenuBlocked(info ? MATCH_BLOCKED_MENUS : isHoliday(career) ? HOLIDAY_BLOCKED_MENUS : []);
    home.setMatchDay({
      active: Boolean(info),
      label: info?.label ?? '',
      sub: info?.sub ?? '',
      theme: MATCH_BUTTON_THEME,
      onStart: () => void openFriendly(),
    });
  }

  function switchScreen(work: () => void | Promise<void>): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      runTransition(async () => {
        try {
          await work();
          resolve();
        } catch (error) {
          reject(error);
        }
      }).catch(() => undefined);
    });
  }

  function dayChanged(before: CareerSaveV1, after: CareerSaveV1): boolean {
    return before.player.day !== after.player.day || before.player.season !== after.player.season;
  }

  /**
   * 날짜가 바뀌었으면 검은 전환 + "봄 / 5일" 두 줄을 띄우고, 그동안 그날 CPU 리그 경기를
   * 실제 엔진으로 시뮬레이션한 뒤 work(목장 복귀 등)로 넘긴다. 날짜가 그대로면 기존 로딩 막.
   */
  async function advanceDayTransition(
    before: CareerSaveV1,
    after: CareerSaveV1,
    store: CareerStore,
    work: () => void | Promise<void>,
    loading = true,
  ): Promise<void> {
    if (!dayChanged(before, after)) {
      if (loading) await switchScreen(work);
      else await work();
      refreshMatchDay();
      scheduleEarlyDischargePopup();
      return;
    }
    const season = seasonNameOf(after.player.season);
    const day = after.player.day;
    void sound.playSfx('turn');
    let explorationReturns: ExplorationReturn[] = [];
    let hatcheryHatches: HatchedEgg[] = [];
    await runDayTransition(season, day, async () => {
      let next = after;
      try {
        const settings = await leagueSettings();
        next = ensureLeagueSeason(next, settings);
        // 치르지 못한 내 정규 리그 경기는 부전패 (2026-10-26)
        next = forfeitMissedLeagueMatches(next);
        // 예전 경기표에서 내가 쉬는 라운드는 13일(토)로 미루고, 그날이 되면 부전승 (2026-10-27)
        next = settlePlayerByes(alignPlayerBye(next));
        // 월요일(1·8일)이면 이번 주 리그·날씨·경제 뉴스, 계절 1일이면 챔피언 뉴스까지.
        // 그날 CPU 경기보다 먼저 만든다 (2026-10-27: 월요일도 경기날이 되어, 뉴스는 지난주까지의 순위로)
        next = ensureWeeklyNews(next, settings, rosterByKey);
        const leagueSeason = season === '여름' || season === '겨울';
        // 경기일은 이번 시즌 경기표 날짜 (6라운드: 1·3·5·8·10·12일, 예전 7라운드 시즌은 13일까지)
        if (leagueSeason && leagueRoundDays(next).includes(day)) {
          next = await simulateCpuDay(next, settings, day, buildCpuTeam, speciesTypes);
        }
        if (leagueSeason && day >= LEAGUE_FINAL_DAY) {
          next = ensureLeagueFinal(next, settings);
        }
        // 여름·겨울 정규 경기가 다 끝나고 결승날(14일)이 되면 브레이브 1위가 다음 챔피언이 된다.
        if (leagueSeason && day === LEAGUE_FINAL_DAY) {
          next = updateChampion(next, settings);
        }
        const grades = await loadItemGrades();
        const returned = resolveExplorations(
          next,
          grades,
          rosterByKey,
          Math.random,
          explorationEarlyReturnChance(next),
        );
        if (returned) {
          next = returned.career;
          explorationReturns = returned.results;
        }
        const hatch = hatchDueEggs(next, rosterByKey);
        next = hatch.career;
        hatcheryHatches = hatch.hatched;
        next = tickRanchProducts(next);
        // 스폰서: 새 묶음이면 지난 묶음 '부상 7회 미만'을 정산하고 새 후보·금액 (2026-10-27)
        const sponsorRoll = ensureSponsorBundle(next);
        next = sponsorRoll.career;
        queueSponsorPayouts(sponsorRoll.payouts);
      } catch (error) {
        console.warn('리그 CPU 시뮬레이션 또는 주간 뉴스를 만들지 못했습니다.', error);
      }
      activeCareer = next;
      refreshMenuLocks();
      farm?.setRanchAnimals(next.ranch?.animals ?? []);
      // 알이 부화했거나 탐험에서 돌아왔으면 목장 포켓몬을 다시 세운다 (탐험 중에는 목장에 없다, 2026-10-26)
      if (hatcheryHatches.length > 0 || explorationReturns.length > 0) farm?.refreshPartners(partyMons(next, rosterByKey));
      try {
        await store.save(next);
      } catch (error) {
        console.warn('날짜 전환 결과를 저장하지 못했습니다.', error);
      }
      await work();
      refreshMatchDay();
      // 목장이 이미 보이는 흐름(날짜 넘기기·훈련·아르바이트)은 onShown 이 다시 불리지 않아
      // '하루 시작'·목장 스토리가 뜨지 않았다 (2026-10-26) — 여기서 직접 확인한다 (스토리가 뉴스보다 먼저).
      if (farm?.isVisible()) void maybeStartStory();
      // 목장이 이미 보이는 흐름(훈련·아르바이트)에서도 월요일 뉴스가 뜨게 한다.
      scheduleWeeklyNews();
      for (const result of explorationReturns) scheduleExplorationReturn(result);
      scheduleEarlyDischargePopup();
      scheduleSponsorPopups();
      if (hatcheryHatches.length > 0) queueHatcheryHatches(hatcheryHatches);
    });
  }

  /** 세이브의 캐릭터(남주/여주) 초상화. 옛 세이브는 로그인 프로필 그림으로 돌아간다. */
  function trainerImage(career: CareerSaveV1): string | null {
    const portrait = career.player.portrait;
    if (portrait) return `${ASSET_BASE}ui/character/${portrait}-portrait.png`;
    return profile?.avatarUrl ?? null;
  }

  /** 다전제 기록(결과 + 판마다 내 출전 id) → CPU 스쿼드 조정용 기록 (내 출전 포켓몬의 지금 종) */
  function seriesHistory(career: CareerSaveV1, results: SeriesResult[], teams: string[][]): SeriesGame[] {
    return results.map((result, index) => ({
      result,
      playerSpecies: (teams[index] ?? [])
        .map((id) => career.owned.find((mon) => mon.id === id)?.speciesKey)
        .filter((key): key is string => Boolean(key)),
    }));
  }

  /** 세이브 → 목장 시설 (설치한 울타리 · 가방의 크기별 울타리 수, 2026-10-26) */
  function facilityStateOf(career: CareerSaveV1) {
    return { placed: placedFacilities(career), owned: ownedFences(career) };
  }

  /** 세이브 → 목장 위 HUD 값 (계절·년차·날·때·등급·돈). 계절 이름·년차는 계절 차례(player.season)에서 나온다. */
  function hudStateOf(career: CareerSaveV1) {
    const { player } = career;
    // 시간대 진화(이브이·루가루암 등)·가진 돈(모으령)·데리고 있는 종(타만타) 진화 판정이 지금 세이브를 보게 한다 (2026-10-26, 10-29)
    setEvolutionCareer(career, rosterByKey);
    return {
      season: seasonNameOf(player.season),
      year: yearOf(player.season),
      day: player.day,
      period: periodOf(player),
      rank: (player.rank as '주니어' | undefined) ?? '주니어',
      money: player.money,
      // 튜토리얼 날처럼 요일 대신 글자를 쓰는 날 (2026-10-25). 없으면 HUD 가 요일을 그린다
      dayLabel: player.dayLabel ?? '',
    };
  }

  /** 배속 버튼 → 즉시 적용하고 세이브에 남긴다 (다음에 켜도 유지). */
  function setBattleSpeed(speed: BattleSpeed): void {
    battleSpeed = speed;
    if (!activeCareer) return;
    const next = withUpdatedAt({
      ...activeCareer,
      player: { ...activeCareer.player, battleSpeed: speed },
    });
    activeCareer = next;
    const store = activeStore;
    // 대여 포켓몬은 스토리 배틀이 메모리에만 들고 세이브(activeCareer)에 넣지 않으므로 그대로 저장해도 된다 (2026-10-26).
    if (!store) return;
    // 연속으로 눌러도 저장 순서가 뒤집히지 않게 앞 저장이 끝난 뒤에 쓴다.
    battleSpeedSave = battleSpeedSave
      .then(() => store.save(next))
      .catch((error) => {
        console.warn('배속 설정을 저장하지 못했습니다', error);
      });
  }

  /** 세이브 개체를 배틀용 Pick 으로 (경험치·레벨이 옛 세이브면 여기서 맞춘다). */
  function pickOf(mon: OwnedPokemon): Pick {
    const entry = rosterByKey.get(mon.speciesKey);
    if (!entry) throw new Error(`${mon.speciesKey} 종족 정보를 찾지 못했습니다.`);
    const normalized = normalizeOwned(mon, entry);
    return {
      entry,
      build: buildOfOwned(entry, normalized),
      shiny: normalized.shiny,
      gender: normalized.gender,
      // 친밀도가 없는 옛 세이브 개체도 0으로 보고 메가진화 조건(200 이상)을 건너뛰지 않게 한다
      friendship: normalized.friendship ?? 0,
      injuryStages: injuryStages(normalized),
      injuryHpScale: injuryHpScale(normalized),
      ownedId: mon.id,
    };
  }

  /**
   * 이 판에서 내 포켓몬이 맞힌 급소 수로 급소 진화 조건(가라르파오리 → 창파나이트, 2026-10-29)을 적는다.
   * 판이 끝난 직후의 game 을 본다 (상대가 쓰러져도 판이 안 끝났으면 계속 쌓인 수).
   */
  function withCritEvolution(career: CareerSaveV1): CareerSaveV1 {
    const landed = new Map<string, number>();
    for (const mon of game?.teams[0] ?? []) {
      if (mon.ownedId && mon.critsLanded > 0) landed.set(mon.ownedId, (landed.get(mon.ownedId) ?? 0) + mon.critsLanded);
    }
    return landed.size > 0 ? recordCritEvolution(career, rosterByKey, landed) : career;
  }

  /**
   * 개체별 작전 저장 (2026-10-25). 포켓몬 목록과 프리배틀·타이틀매치·친선전/리그 출전 화면이 같이 쓴다.
   * 세이브에 남기므로 화면을 닫았다 열어도 유지된다.
   */
  async function saveOwnedTactics(monId: string, tactics: Tactics): Promise<CareerSaveV1> {
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) throw new Error('세이브를 찾지 못했습니다.');
    const next = setOwnedTactics(current, monId, tactics);
    activeCareer = next;
    await store.save(next);
    return next;
  }

  /**
   * 배틀 > 타이틀 매치: 지금 계절의 매치 목록(★1~5) → 상세·출전 선택 → 배틀 (src/app/titleMatch.ts).
   * [나가기]는 턴을 쓰지 않는다. 막 뒤에서 목장을 숨기고 화면을 연다.
   */
  async function openTitleMatch(): Promise<void> {
    void sound.playBgm('title-tab');
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || titleScreen || battleLobby || resultScreen || moveLearn || evolvePanel || safariLobby || inSafari || careerBattle) return;
    const [{ TitleMatchScreen }, data] = await Promise.all([import('./ui/titleMatchScreen'), import('./app/titleMatchData')]);
    const { matches } = await data.loadTitleMatches(ASSET_BASE);
    const leave = async (): Promise<void> => {
      const screen = titleScreen;
      await switchScreen(() => {
        screen?.close();
        titleScreen = null;
        home.show();
        home.setPaused(false);
        void sound.playBgm('home');
      });
    };
    const screen = new TitleMatchScreen({
      matches,
      season: seasonNameOf(current.player.season),
      career: current,
      party: partyMons(current, rosterByKey),
      byKey: rosterByKey,
      onChangeTactics: async (monId, tactics) => {
        await saveOwnedTactics(monId, tactics);
      },
      onExit: () => void leave(),
      onStart: (match, ids) => startTitleMatch(match, ids),
    });
    home.setPaused(true);
    await switchScreen(() => {
      titleScreen = screen;
      screen.show();
      home.hide();
    });
  }

  /** 타이틀 매치 시작: 내 팀은 규정대로(레벨 고정·Lv.50 보정·도구/메가 금지) 경기용 사본, 상대는 매치 팀 (AI) */
  async function startTitleMatch(match: import('./app/titleMatchData').TitleMatch, ids: string[]): Promise<void> {
    void sound.playBgm('title-battle');
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) throw new Error('세이브를 찾지 못했습니다.');
    await battleReady;
    const title = await import('./app/titleMatch');
    const selected = ids
      .map((id) => current.owned.find((mon) => mon.id === id))
      .filter((mon): mon is OwnedPokemon => Boolean(mon));
    if (selected.length !== ids.length || selected.length === 0) throw new Error('출전할 포켓몬을 찾지 못했습니다.');
    if (selected.length > match.playerCount) throw new Error(`이 매치는 최대 ${match.playerCount}마리까지 나갈 수 있습니다.`);
    for (const mon of selected) {
      const entry = rosterByKey.get(mon.speciesKey);
      const reason = entry ? title.ineligibleReason(entry, mon, match.rules) : '종족 정보 없음';
      if (reason) throw new Error(`${entry?.ko ?? mon.speciesKey}: ${reason}`);
    }
    const foes = title.enemyTeam(match, rosterByKey);
    if (foes.length === 0) throw new Error('상대 팀이 비어 있습니다.');
    // 매치에 정해 둔 배틀장이 있으면 그 맵에서 싸우고, 끝나면 원래 고른 맵으로 되돌린다 (finishTitleMatch)
    const matchMap = match.map ? mapList().find((m) => m.key === match.map) : undefined;
    if (matchMap && matchMap !== currentMap()) {
      titleMapRestore = currentMap();
      chooseMap(matchMap);
    }
    const playerTeam: TeamPick = {
      members: selected.map((mon) => pickOf(title.playerBattleOwned(mon, rosterByKey.get(mon.speciesKey)!, match.rules))),
      control: 'manual',
      autoSend: false,
      // 메가 금지면 playerBattleOwned 가 메가스톤을 뺀다
      mega: 'select',
    };
    const foeTeam: TeamPick = {
      members: foes.map((foe) => pickOf(foe.owned)),
      control: 'ai',
      autoSend: true,
      mega: 'auto',
    };
    careerBattle = true;
    try {
      await switchScreen(async () => {
        await startBattle(playerTeam, foeTeam, () => {
          void finishTitleMatch(match, foes, ids, store);
        });
        titleScreen?.close();
        titleScreen = null;
      });
    } catch (error) {
      careerBattle = false;
      if (titleMapRestore) {
        chooseMap(titleMapRestore);
        titleMapRestore = null;
      }
      throw error;
    }
  }

  /**
   * 타이틀 매치가 끝났다: 첫 클리어 승리면 골드·경험치·클리어 기록, 아니면(패배·무승부·연습 경기) 보상 없음.
   * 회복은 프리배틀과 같고, 승패와 상관없이 턴이 흐른다. 결과 창 [확인] → 목장.
   */
  async function finishTitleMatch(
    match: import('./app/titleMatchData').TitleMatch,
    foes: WildOpponent[],
    ids: string[],
    store: CareerStore,
  ): Promise<void> {
    if (resultScreen || !activeCareer) return;
    const before = activeCareer;
    const title = await import('./app/titleMatch');
    // 원래 맵으로 되돌리는 일은 결과 창을 닫고 화면이 가려진 뒤에 한다 (결과 창 뒤로 맵이 바뀌어 보이던 문제, 2026-10-26)
    const mapRestore = titleMapRestore;
    titleMapRestore = null;
    const winner = game?.winnerSide ?? null;
    const won = winner === 0;
    const outcome = title.titleOutcome(activeCareer, match, won);
    const rewarded = won && !outcome.practice;
    const result = applyBattleResult(withCritEvolution(activeCareer), rosterByKey, ids, foes, rewarded, battleExpMultiplier(activeCareer));
    let career = applyActionFatigue(result.career, ids, battleFatigueCost(activeCareer)).career;
    if (rewarded) {
      career = title.markCleared({ ...career, player: { ...career.player, money: career.player.money + outcome.gold } }, match.id);
    }
    career = advanceTime(career);
    activeCareer = career;
    farm?.setHudState(hudStateOf(career));
    farm?.refreshPartners(partyMons(career, rosterByKey));
    let saved = false;
    let saveError = '';
    try {
      await battleSpeedSave;
      await store.save(career);
      saved = true;
    } catch (error) {
      console.error('타이틀 매치 결과를 저장하지 못했습니다', error);
      saveError = error instanceof Error ? error.message : '타이틀 매치 결과를 저장하지 못했습니다.';
    }
    void sound.playSfx(result.rows.some((row) => row.afterLevel > row.beforeLevel) ? 'level-up' : won ? 'success' : 'defeat');
    if (won) void sound.playBgm('victory');
    const screen = new BattleResultScreen({
      win: won,
      draw: winner === null,
      wilds: foes,
      rows: result.rows,
      totalGain: result.totalGain,
      byKey: rosterByKey,
      saveError,
      title: { name: match.name, gold: outcome.gold, practice: outcome.practice },
      onConfirm: async () => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        if (!saved) {
          await store.save(activeCareer);
          saved = true;
        }
        const after = activeCareer;
        void sound.playBgm('home');
        await advanceDayTransition(before, after, store, () => {
          if (mapRestore) chooseMap(mapRestore);
          careerBattle = false;
          game = null;
          fx.reset();
          resultScreen = null;
          if (farm) {
            const latest = activeCareer ?? after;
            farm.refreshPartners(partyMons(latest, rosterByKey));
            farm.setHudState(hudStateOf(latest));
            farm.show();
            farm.setPaused(false);
          }
        });
      },
    });
    resultScreen = screen;
    screen.show();
  }

  /**
   * 배틀 > 친선전 (2026-10-21 E안): 봄·가을 1·2주차 토요일, 3v3 3판 2선.
   * 왼쪽 내 6마리 스쿼드 중 3마리, 오른쪽 상대 6마리(이름·레벨·타입만, 3마리 선택은 ?).
   * 승리 1,000G, 턴 1회. 레벨 -10/-5/0·퇴화·기술 제거는 src/app/friendly.ts.
   */
  async function openFriendly(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (
      !current ||
      !home ||
      !store ||
      friendlyScreen ||
      battleLobby ||
      titleScreen ||
      resultScreen ||
      moveLearn ||
      evolvePanel ||
      safariLobby ||
      inSafari ||
      careerBattle
    ) {
      return;
    }
    home.setPaused(true);
    try {
      await switchScreen(() => showFriendlyScreen());
    } catch (error) {
      home.setPaused(false);
      console.error('친선전 화면을 열지 못했습니다', error);
    }
  }

  /** 친선전 화면을 (다시) 그린다. 3판 2선 중간이면 지금 승·패를 그대로 보여 준다. */
  async function showFriendlyScreen(notice = ''): Promise<void> {
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) throw new Error('세이브를 찾지 못했습니다.');
    const [settings, friendly, screenModule] = await Promise.all([
      leagueSettings(),
      import('./app/friendly'),
      import('./ui/friendlyScreen'),
    ]);
    const career = activeCareer ?? current;
    const status = friendly.friendlyStatus(career);
    const plans = friendly.friendlySchedule(career, settings, rosterByKey);
    const plan = plans.find((item) => item.week === status.week) ?? plans[0];
    if (!plan) throw new Error('친선전 상대 로스터를 찾지 못했습니다.');
    const party = partyMons(career, rosterByKey);
    const squad = friendly.friendlySquad(career, party);
    const series = friendly.friendlySeries(career, career.player.season, status.week);
    const screen = new screenModule.FriendlyScreen({
      career,
      playerTrainer: {
        name: career.player.name || profile?.displayName || '나',
        image: trainerImage(career),
      },
      party,
      squad,
      plan,
      status,
      series: series.results,
      notice,
      byKey: rosterByKey,
      onChangeTactics: async (monId, tactics) => {
        await saveOwnedTactics(monId, tactics);
      },
      onSquadChange: async (ids) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = friendly.setFriendlySquad(activeCareer, ids);
        activeCareer = next;
        await store.save(next);
      },
      onStart: (ids) => startFriendly(plan, ids),
      onExit: () => void leaveFriendly(),
      // 기권: 남은 판을 모두 패배로 적고 친선전을 끝낸다 (2026-10-26)
      onForfeit: async () => {
        const screen = friendlyScreen;
        friendlyScreen = null;
        screen?.close();
        await finishFriendly(plan, [], [], store, true);
      },
    });
    friendlyScreen = screen;
    screen.show();
    farm?.hide();
    void sound.playBgm('league-select');
  }

  async function leaveFriendly(): Promise<void> {
    const home = farm;
    const screen = friendlyScreen;
    if (!home) return;
    await switchScreen(() => {
      screen?.close();
      friendlyScreen = null;
      home.show();
      home.setPaused(false);
      void sound.playBgm('home');
    });
  }

  /** 친선전 배틀 시작: 내 3마리는 경기용 사본(브레이브는 Lv.50 상한), 상대는 변환된 3마리. */
  async function startFriendly(plan: import('./app/friendly').FriendlyWeekPlan, ids: string[]): Promise<void> {
    void sound.playBgm('league-battle');
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) throw new Error('세이브를 찾지 못했습니다.');
    const [friendly, title] = await Promise.all([import('./app/friendly'), import('./app/titleMatch')]);
    const status = friendly.friendlyStatus(current);
    if (status.kind !== 'today') throw new Error(friendly.friendlyStatusText(status));
    const party = partyMons(current, rosterByKey);
    const squad = friendly.friendlySquad(current, party);
    if (squad.length < friendly.FRIENDLY_SQUAD_MIN) throw new Error('친선전 스쿼드를 먼저 골라 주십시오.');
    const squadIds = new Set(squad.map((mon) => mon.id));
    if (
      ids.length < friendly.FRIENDLY_TEAM_MIN ||
      ids.length > friendly.FRIENDLY_TEAM_SIZE ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !squadIds.has(id))
    ) {
      throw new Error(`친선전 스쿼드에서 ${friendly.FRIENDLY_TEAM_MIN}~${friendly.FRIENDLY_TEAM_SIZE}마리를 골라 주십시오.`);
    }
    const selected = ids
      .map((id) => current.owned.find((mon) => mon.id === id))
      .filter((mon): mon is OwnedPokemon => Boolean(mon));
    if (selected.length !== ids.length) throw new Error('출전할 포켓몬을 찾지 못했습니다.');
    // 입원·탐험중·피로 100 은 경기에 못 나간다 (화면을 우회해도 막는다, 2026-10-26)
    const unready = selected.find((mon) => !canParticipate(mon));
    if (unready) throw new Error(`${unready.nickname || rosterByKey.get(unready.speciesKey)?.ko || '포켓몬'}은(는) ${participationBlockReason(unready) ?? '행동불가'}이라 출전할 수 없습니다.`);
    // CPU 는 이전 판에서 졌으면 내 출전 포켓몬을 보고 스쿼드를 다시 고른다 (2026-10-26, 알리지 않음)
    const friendlyHistory = friendly.friendlySeries(current, current.player.season, plan.week);
    const foeMembers = cpuSeriesSquad(
      plan.members,
      friendly.friendlyBattleMembers(plan),
      seriesHistory(current, friendlyHistory.results, friendlyHistory.teams),
      rosterByKey,
    );
    const foes = friendly.friendlyFoes(plan, rosterByKey, {}, foeMembers);
    if (foes.length === 0) throw new Error('상대 팀이 비어 있습니다.');
    const playerTeam: TeamPick = {
      members: selected.map((mon) => {
        const entry = rosterByKey.get(mon.speciesKey);
        if (!entry) throw new Error('종족 정보가 없습니다.');
        return pickOf(title.playerBattleOwned(mon, entry, {}));
      }),
      control: 'manual',
      autoSend: false,
      mega: 'select',
    };
    const foeTeam: TeamPick = {
      members: foes.map((foe) => pickOf(foe.owned)),
      control: 'ai',
      autoSend: true,
      mega: 'auto',
    };
    careerBattle = true;
    try {
      await switchScreen(async () => {
        await startBattle(playerTeam, foeTeam, () => {
          void finishFriendly(plan, foes, ids, store);
        });
        friendlyScreen?.close();
        friendlyScreen = null;
      });
    } catch (error) {
      careerBattle = false;
      throw error;
    }
  }

  /**
   * 공식전 한 판을 이겼으면 그 판에 나간 포켓몬에게 경험치를 나눠 준다 (2026-10-27, 프리배틀과 같은 공식·배율).
   * 회복·친밀도·피로도는 시리즈가 끝날 때 따로 한다. 결과 창용 줄은 시리즈 key 에 쌓는다.
   */
  function grantSeriesGameExp(
    career: CareerSaveV1,
    key: string,
    won: boolean,
    ids: string[],
    foes: WildOpponent[],
  ): { career: CareerSaveV1; gain: number } {
    if (!won || ids.length === 0 || foes.length === 0) return { career, gain: 0 };
    const granted = grantBattleExp(career, rosterByKey, ids, foes, battleExpMultiplier(career));
    const before = seriesExp.get(key) ?? { rows: [], total: 0 };
    seriesExp.set(key, { rows: mergeRewardRows(before.rows, granted.rows), total: before.total + granted.totalGain });
    return { career: granted.career, gain: granted.totalGain };
  }

  /** 시리즈가 끝났을 때 결과 창에 보일 경험치 줄과 합 (꺼내면 지운다) */
  function takeSeriesExp(key: string): { rows: BattleRewardRow[]; total: number } {
    const value = seriesExp.get(key) ?? { rows: [], total: 0 };
    seriesExp.delete(key);
    return value;
  }

  /** 시리즈 중간 안내 한 줄: '1차전 승리 · 1승 0패 · 경험치 +N' */
  function seriesNotice(games: number, result: 'W' | 'L' | 'D', wins: number, losses: number, gain: number): string {
    const label = result === 'W' ? '승리' : result === 'L' ? '패배' : '무승부';
    return `${games}차전 ${label} · ${wins}승 ${losses}패${gain > 0 ? ` · 경험치 +${gain.toLocaleString()}` : ''}`;
  }

  /** 친선전 결과: 승리 1,000G·플래그, 이긴 판마다 경험치(2026-10-27), 회복, 그날 저녁까지, 결과 창 [확인] → 목장. */
  async function finishFriendly(
    plan: import('./app/friendly').FriendlyWeekPlan,
    foes: WildOpponent[],
    ids: string[],
    store: CareerStore,
    /** 출전 화면에서 기권: 시리즈가 끝날 때까지 남은 판을 모두 패배로 적는다 (2026-10-26) */
    forfeit = false,
  ): Promise<void> {
    if (resultScreen || !activeCareer) return;
    const before = activeCareer;
    const friendly = await import('./app/friendly');
    const winner = game?.winnerSide ?? null;
    const gameResult = forfeit ? 'L' : winner === 0 ? 'W' : winner === 1 ? 'L' : 'D';
    let recorded = friendly.recordFriendlyGame(
      withCritEvolution(activeCareer),
      activeCareer.player.season,
      plan.week,
      gameResult,
      ids,
    );
    for (let guard = 0; forfeit && !friendly.friendlySeriesScore(recorded.series.results).done && guard < 5; guard++) {
      recorded = friendly.recordFriendlyGame(recorded.career, recorded.career.player.season, plan.week, 'L', []);
    }
    // 이긴 판마다 경험치 (2026-10-27)
    const expKey = `f:${before.player.season}:${plan.week}`;
    const gameExp = grantSeriesGameExp(recorded.career, expKey, gameResult === 'W', ids, foes);
    recorded = { ...recorded, career: gameExp.career };
    const seriesScore = friendly.friendlySeriesScore(recorded.series.results);
    // 3판 2선이 아직 안 끝났으면 시간·피로도·보상 없이 팀 선택 화면으로 돌아간다.
    if (!seriesScore.done) {
      activeCareer = recorded.career;
      try {
        await battleSpeedSave;
        await store.save(recorded.career);
      } catch (error) {
        console.error('친선전 시리즈 중간 결과를 저장하지 못했습니다', error);
      }
      careerBattle = false;
      game = null;
      fx.reset();
      resultScreen = null;
      const notice = seriesNotice(recorded.series.results.length, gameResult, seriesScore.wins, seriesScore.losses, gameExp.gain);
      await switchScreen(() => showFriendlyScreen(notice));
      return;
    }
    const won = seriesScore.winner === 'player';
    const outcome = friendly.friendlyOutcome(recorded.career, won, recorded.career.player.season, plan.week);
    const allIds = [...new Set(recorded.series.teams.flat())];
    let career = healParty(outcome.career, rosterByKey);
    career = adjustFriendship(
      career,
      allIds,
      seriesScore.winner === 'player' ? FRIENDSHIP_WIN : seriesScore.winner === 'foe' ? -FRIENDSHIP_LOSS : 0,
    );
    career = applyActionFatigue(career, allIds, officialMatchFatigueCost()).career;
    // 친선전을 마치면 그날 저녁까지 — 낮에서 2턴, 황혼에서 1턴 (2026-10-22).
    career = advanceToEvening(career, advanceTime);
    activeCareer = career;
    const seriesGain = takeSeriesExp(expKey);
    let saved = false;
    let saveError = '';
    try {
      await battleSpeedSave;
      await store.save(career);
      saved = true;
    } catch (error) {
      console.error('친선전 결과를 저장하지 못했습니다', error);
      saveError = error instanceof Error ? error.message : '친선전 결과를 저장하지 못했습니다.';
    }
    void sound.playSfx(won ? 'success' : 'defeat');
    if (won) void sound.playBgm('victory');
    const screen = new BattleResultScreen({
      win: won,
      draw: seriesScore.winner === null,
      wilds: foes,
      rows: seriesGain.rows,
      totalGain: seriesGain.total,
      byKey: rosterByKey,
      saveError,
      friendly: { name: plan.trainer.name || '상대 트레이너', gold: outcome.gold },
      onConfirm: async () => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        if (!saved) {
          await store.save(activeCareer);
          saved = true;
        }
        const after = activeCareer;
        void sound.playBgm('home');
        await advanceDayTransition(before, after, store, () => {
          careerBattle = false;
          game = null;
          fx.reset();
          resultScreen = null;
          if (farm) {
            const latest = activeCareer ?? after;
            farm.refreshPartners(partyMons(latest, rosterByKey));
            farm.setHudState(hudStateOf(latest));
            farm.show();
            farm.setPaused(false);
          }
        });
      },
    });
    resultScreen = screen;
    screen.show();
  }

  /**
   * 운영 > 일정 (2026-10-21): 지금 계절 14일 달력 (2026-10-27).
   * 봄·가을은 친선전 2회(상대 이름), 여름·겨울은 내 리그 6라운드 + 결승.
   */
  /**
   * 예전에는 내 정규 리그 경기가 20일에 레벨 비교로 자동 처리됐고(지면 패배), 경기 버튼이 없어 직접 치를 수 없었다.
   * 그 세이브의 진 경기·치르지 못한 지난 경기를 한 번만 승리로 고친다 (2026-10-26 사용자 지시).
   * 아직 치르지 않은 결승(또는 내가 빠진 채 자동으로 끝난 결승)은 고친 순위로 다시 짠다. 다음 계절로 넘어갔으면 결승은 그대로.
   */
  async function fixAutoLeagueLosses(career: CareerSaveV1, store: CareerStore): Promise<CareerSaveV1> {
    const fixed = migrateAutoLeagueLosses(career);
    if (fixed.career === career) return career;
    let next = fixed.career;
    const final = next.league.final && next.league.final.season === next.player.season ? next.league.final : null;
    if (fixed.changed && final && next.player.day <= LEAGUE_FINAL_DAY && (!final.played || !final.playerIn)) {
      next = { ...next, league: { ...next.league, final: undefined } };
      if (next.player.day >= LEAGUE_FINAL_DAY) {
        try {
          next = ensureLeagueFinal(next, await leagueSettings());
        } catch (error) {
          console.warn('결승을 다시 짜지 못했습니다', error);
        }
      }
    }
    try {
      await store.save(next);
    } catch (error) {
      console.warn('리그 기록 보정을 저장하지 못했습니다', error);
    }
    return next;
  }

  /**
   * 설정 > 복구 코드 (2026-10-26). 코드를 넣은 그 세이브에만 적용된다.
   * - final: 예전 코드로 결승을 놓치고 날짜가 지나간 세이브를 그 리그 결승날(14일 낮)로 되돌리고 결승을 다시 짠다 (leagueFinal.ts repairMissedFinal).
   */
  async function applyRepairCode(code: string): Promise<string> {
    if (code.trim().toLowerCase() !== 'final') return '올바르지 않은 복구 코드입니다.';
    const current = activeCareer;
    const store = activeStore;
    const home = farm;
    if (!current || !store || !home) return '세이브를 찾지 못했습니다.';
    if (storyRunning || careerBattle || anyScreenOpen()) return '지금은 쓸 수 없습니다. 목장 화면에서 다시 시도해 주세요.';
    const result = repairMissedFinal(current, await leagueSettings());
    if ('reason' in result) return result.reason;
    const target = result.career.player;
    const { confirmSky } = await import('./ui/skyDialog');
    const ok = await confirmSky(
      `${yearOf(target.season)}년차 ${seasonNameOf(target.season)} ${LEAGUE_FINAL_DAY}일(결승날) 낮으로 돌아가 놓친 결승을 치릅니다.
포켓몬·돈·가방은 그대로입니다. 진행하시겠습니까?`,
      document.body,
      { yes: '예', no: '아니오' },
    );
    if (!ok) return '취소했습니다.';
    if (activeCareer !== current) return '그사이 세이브가 바뀌었습니다. 다시 시도해 주세요.';
    activeCareer = result.career;
    await store.save(result.career);
    home.setHudState(hudStateOf(result.career));
    home.refreshPartners(partyMons(result.career, rosterByKey));
    refreshMatchDay();
    refreshMenuLocks();
    return '결승날로 돌아왔습니다! 홈 오른쪽 아래 결승 버튼으로 치를 수 있습니다.';
  }

  /**
   * 불러올 때 리그 점검 (2026-10-27, 모든 세이브에 자동 — 맞는 세이브는 바뀌지 않는다):
   * - 순위표를 경기 기록에서 다시 계산한다 (승점·최근 전적이 어긋난 예전 세이브를 바로잡는다)
   * - 오늘까지의 리그 경기일 중 CPU 경기를 아직 돌리지 않은 날이 있으면 지금 돌린다
   *   (새 달력으로 옮기며 오늘이 새로 경기날이 된 세이브, 날이 바뀔 때 시뮬이 실패했던 세이브 — 이미 돈 날은 건너뛴다, 2026-10-27)
   * - 리그 시즌 결승날(14일)인데 이번 시즌 결승이 없으면 지금 만들고 챔피언도 맞춘다 (지난 시즌 결승이 남아 결승이 안 생겼던 세이브)
   */
  async function healLeague(career: CareerSaveV1, store: CareerStore): Promise<CareerSaveV1> {
    // 예전 경기표에서 내가 쉬는 라운드는 13일(토)로 미루고, 이미 지나간(또는 오늘인) 쉬는 라운드는 부전승으로 (2026-10-27)
    let next = rebuildLeagueStandings(settlePlayerByes(alignPlayerBye(career)));
    const seasonName = seasonNameOf(next.player.season);
    const leagueSeason = (seasonName === '여름' || seasonName === '겨울') && next.league.season === next.player.season;
    if (leagueSeason && next.league.fixturesByLeague) {
      const simulated = next.league.simulatedDays ?? [];
      const fixtures = Object.values(next.league.fixturesByLeague).flatMap((list) => list ?? []);
      // 안 치른 CPU 경기가 남은 날만 (다 치른 날을 다시 돌리면 순위 변동 화살표만 지워진다)
      const missing = leagueRoundDays(next).filter(
        (day) =>
          day <= next.player.day &&
          !simulated.includes(day) &&
          fixtures.some((fixture) => fixture.day === day && !fixture.played && fixture.home !== 'player' && fixture.away !== 'player'),
      );
      if (missing.length > 0) {
        try {
          const settings = await leagueSettings();
          for (const day of missing) next = await simulateCpuDay(next, settings, day, buildCpuTeam, speciesTypes);
        } catch (error) {
          console.warn('밀린 CPU 리그 경기를 돌리지 못했습니다', error);
        }
      }
    }
    const final = next.league.final && next.league.final.season === next.player.season ? next.league.final : null;
    if (leagueSeason && next.player.day >= LEAGUE_FINAL_DAY && !final && next.league.fixturesByLeague) {
      try {
        const settings = await leagueSettings();
        next = ensureLeagueFinal(next, settings);
        next = updateChampion(next, settings);
      } catch (error) {
        console.warn('결승을 만들지 못했습니다', error);
      }
    }
    if (next === career) return career;
    try {
      await store.save(next);
    } catch (error) {
      console.warn('리그 점검 결과를 저장하지 못했습니다', error);
    }
    return next;
  }

  // ---- 스폰서 (2026-10-27, src/app/sponsor.ts · src/ui/sponsorScreen.ts) ----

  function queueSponsorPayouts(payouts: SponsorPayout[]): void {
    if (payouts.length === 0) return;
    sponsorPayoutQueue = [...sponsorPayoutQueue, ...payouts];
    scheduleSponsorPopups();
  }

  /** 목장이 비어 있을 때: 지급 알림을 차례로, 그다음 강제 계약 팝업(프리시즌 마지막 날 · 업데이트 안내) */
  function scheduleSponsorPopups(): void {
    if (sponsorPopupTimer) window.clearTimeout(sponsorPopupTimer);
    sponsorPopupTimer = window.setTimeout(() => void maybeShowSponsorPopups(), 1100);
  }

  async function maybeShowSponsorPopups(): Promise<void> {
    sponsorPopupTimer = 0;
    const current = activeCareer;
    if (!current || !farm || sponsorPopupBusy) return;
    const due = sponsorPayoutQueue.length > 0 || sponsorDecisionDue(current) || leagueEntryDue(current) || rosterDue(current, inSeasonLeague(current));
    if (!due) return;
    if (!farm.isVisible() || storyBusy() || storyRunning || careerBattle || weeklyNewsScheduled || newsPopup || anyScreenOpen()) {
      sponsorPopupTimer = window.setTimeout(() => void maybeShowSponsorPopups(), 900);
      return;
    }
    sponsorPopupBusy = true;
    try {
      const { alertSky } = await import('./ui/skyDialog');
      while (sponsorPayoutQueue.length > 0) {
        const payout = sponsorPayoutQueue.shift()!;
        await alertSky(`스폰서 목표 달성!\n${payout.ko}에서 지원금 ${payout.gold.toLocaleString('ko-KR')}G를 받았습니다.`);
      }
      const latest = activeCareer;
      if (latest && sponsorDecisionDue(latest) && !anyScreenOpen()) {
        const notice = latest.sponsor?.lateAllowed
          ? '스폰서 기능이 업데이트되었습니다! 이번 정규 시즌을 함께할 스폰서를 골라 주세요.'
          : '프리시즌 마지막 날입니다. 정규 시즌을 함께할 스폰서와 계약해 주세요.';
        await openSponsor(true, notice);
      }
      // 리그 출전 등록 · 로스터 (스폰서 다음, 2026-10-27)
      await waitForSponsorScreen();
      await maybeLeagueEntry();
    } finally {
      sponsorPopupBusy = false;
    }
  }

  /** 스폰서 강제 팝업이 닫힐 때까지 기다린다 (그다음 리그 출전 등록을 묻는다) */
  async function waitForSponsorScreen(): Promise<void> {
    for (let guard = 0; sponsorScreen && guard < 6000; guard++) await new Promise((resolve) => setTimeout(resolve, 200));
  }

  /** 이번 리그 시즌 경기표에 내가 들어 있는지 */
  function inSeasonLeague(career: CareerSaveV1): boolean {
    if (career.league.season !== career.player.season) return false;
    return Object.values(career.league.fixturesByLeague ?? {}).some((list) =>
      (list ?? []).some((fixture) => fixture.home === 'player' || fixture.away === 'player'),
    );
  }

  /**
   * 리그 출전 등록 (2026-10-27, src/app/leagueEntry.ts):
   * - 프리시즌 마지막 날: '○○ 리그에 출전 등록하시겠습니까?' → 예: 로스터 6+3 고르기 / 아니오: 불참 확인
   * - 정규시즌인데 로스터가 없으면(이 기능 전 세이브·정하지 않고 넘어간 세이브) 로스터 창
   */
  async function maybeLeagueEntry(): Promise<void> {
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store || anyScreenOpen()) return;
    const { alertSky, confirmSky } = await import('./ui/skyDialog');
    if (leagueEntryDue(current)) {
      const name = leagueName(leagueOfRank(current.player.rank));
      for (;;) {
        const join = await confirmSky(`${name}에 출전 등록하시겠습니까?`, document.body, { yes: '예', no: '아니오' });
        if (join) {
          await openLeagueRoster(false, '다가올 정규시즌에 출전할 로스터와 벤치를 골라 주세요.');
          return;
        }
        const agree = await confirmSky('출전하지 않을 시 다음 정규시즌까지 리그에 참가할 수 없습니다.\n동의하십니까?', document.body, {
          yes: '예',
          no: '아니오',
        });
        if (!agree) continue;
        if (activeCareer !== current) return;
        const next = declineLeague(current);
        activeCareer = next;
        await store.save(next).catch((error) => console.warn('리그 불참을 저장하지 못했습니다', error));
        await alertSky('이번 정규시즌 리그에는 출전하지 않습니다.');
        return;
      }
    }
    if (rosterDue(current, inSeasonLeague(current))) {
      await alertSky('리그 로스터 등록이 추가되었습니다!\n이번 정규시즌에 출전할 로스터와 벤치를 골라 주세요.');
      // 지금 리그 스쿼드를 미리 채운다
      const party = partyMons(current, rosterByKey);
      await openLeagueRoster(true, '이번 정규시즌 로스터를 골라 주세요. (지금 스쿼드를 미리 넣어 두었습니다)', finalSquad(current, party));
    }
  }

  /** 리그 로스터 등록 화면 */
  async function openLeagueRoster(forced: boolean, notice: string, preset: string[] = []): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || leagueRosterScreen || anyScreenOpen()) return;
    const { LeagueRosterScreen } = await import('./ui/leagueRosterScreen');
    if (leagueRosterScreen || anyScreenOpen()) return;
    home.setPaused(true);
    const league = inSeasonLeague(current) ? playerLeague(current) : leagueOfRank(current.player.rank);
    await new Promise<void>((resolve) => {
      const screen = new LeagueRosterScreen({
        career: current,
        byKey: rosterByKey,
        leagueName: leagueName(league),
        capacity: RANK_TABLE[rankOf(current.player.rank)].ranchCapacity,
        notice,
        forced,
        onRegister: async (roster, bench) => {
          if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
          const capacity = RANK_TABLE[rankOf(activeCareer.player.rank)].ranchCapacity;
          const result = registerLeague(activeCareer, roster, bench, capacity);
          if ('error' in result) throw new Error(result.error);
          activeCareer = result.career;
          await store.save(result.career);
          home.refreshPartners(partyMons(result.career, rosterByKey));
          home.setHudState(hudStateOf(result.career));
        },
        onClose: () => {
          leagueRosterScreen = null;
          if (!careerBattle && !resultScreen) home.setPaused(false);
          resolve();
        },
      });
      if (preset.length > 0) screen.preset(preset);
      leagueRosterScreen = screen;
      screen.show();
    });
  }

  /** 정규 리그·결승에 쓸 수 있는 포켓몬: 로스터를 등록했으면 그 9마리(로스터 → 벤치 순), 아니면 목장 전체 (2026-10-27) */
  function leagueParty(career: CareerSaveV1): OwnedPokemon[] {
    const party = partyMons(career, rosterByKey);
    const ids = rosterIds(career);
    if (ids.length === 0) return party;
    return ids.map((id) => party.find((mon) => mon.id === id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
  }

  /** HUD 스폰서 아이콘 · 강제 팝업 */
  async function openSponsor(forced = false, notice = ''): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || sponsorScreen || anyScreenOpen()) return;
    // 정규 시즌에 계약한 스폰서가 없으면 안내만 (2026-10-27 사용자 지시)
    if (!canPickSponsor(current) && (current.sponsor?.contracts.length ?? 0) === 0) {
      const { alertSky } = await import('./ui/skyDialog');
      await alertSky('정규 시즌에는 계약을 할 수 없습니다.');
      return;
    }
    // 후보 로고를 미리 받아 둔다 (2026-10-27): 처음 열 때 빈 버튼이 잠깐 보이지 않게. 8장 합 100KB 안팎.
    await preloadWithin(sponsorLogoUrls(), 2000);
    const { SponsorScreen: Screen } = await import('./ui/sponsorScreen');
    if (sponsorScreen || anyScreenOpen()) return;
    home.setPaused(true);
    const save = async (next: CareerSaveV1): Promise<CareerSaveV1> => {
      activeCareer = next;
      home.setHudState(hudStateOf(next));
      await store.save(next);
      return next;
    };
    const screen = new Screen({
      career: current,
      forced,
      notice,
      onContract: async (ids) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = contractSponsors(activeCareer, ids);
        if (!next) throw new Error('지금은 계약할 수 없습니다.');
        return save(next);
      },
      onRefuse: async () => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        return save(refuseSponsors(activeCareer));
      },
      onBuySlot: async () => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = buySponsorSlot(activeCareer);
        if (!next) throw new Error('돈이 부족하거나 최대 레벨입니다.');
        return save(next);
      },
      onClose: () => {
        sponsorScreen = null;
        if (!careerBattle && !resultScreen) home.setPaused(false);
      },
    });
    sponsorScreen = screen;
    screen.show();
  }

  /** 리그 공식전 한 판을 스폰서 미션에 적는다 (배틀이 끝난 직후의 game 을 본다) */
  function sponsorGameOf(ids: string[], result: 'W' | 'L' | 'D', forfeit: boolean): SponsorGameRecord {
    const playerTypes = ids
      .map((id) => activeCareer?.owned.find((mon) => mon.id === id))
      .map((mon) => (mon ? rosterByKey.get(mon.speciesKey)?.types ?? [] : []))
      .filter((types) => types.length > 0);
    if (forfeit || !game) return { result, playerTypes: [], kos: [], seconds: Infinity };
    const kos = (game.teams[1] ?? [])
      .filter((mon) => !mon.alive && mon.lastHitBy && mon.lastHitBy.side === 0)
      .map((mon) => ({ item: Boolean(mon.lastHitBy!.build.item), mega: Boolean(mon.lastHitBy!.megaed) }));
    return { result, playerTypes, kos, seconds: game.tick / 60 };
  }

  /** 정규 리그 경기 (3판 2선) 출전 화면. 결승과 같은 화면·같은 이번 시즌 스쿼드를 쓴다. */
  async function openLeagueMatch(): Promise<void> {
    const home = farm;
    if (!home || friendlyScreen || careerBattle || resultScreen) return;
    home.setPaused(true);
    try {
      await switchScreen(() => showLeagueMatchScreen());
    } catch (error) {
      home.setPaused(false);
      console.error('리그 경기 화면을 열지 못했습니다', error);
    }
  }

  async function leagueMatchPlan(): Promise<{
    today: NonNullable<ReturnType<typeof leagueMatchToday>>;
    plan: import('./app/friendly').FriendlyWeekPlan;
  } | null> {
    const current = activeCareer;
    if (!current) return null;
    const today = leagueMatchToday(current);
    if (!today) return null;
    const settings = await leagueSettings();
    const trainer = finalTrainer(settings, today.foeId);
    if (!trainer) return null;
    const league = today.league as LeagueId;
    return { today, plan: { week: today.round, league, drop: 0, trainer, members: rosterFor(trainer, league).members } };
  }

  async function showLeagueMatchScreen(notice = ''): Promise<void> {
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) throw new Error('세이브를 찾지 못했습니다.');
    const found = await leagueMatchPlan();
    if (!found) throw new Error('오늘 치를 리그 경기가 없습니다.');
    const { today, plan } = found;
    const party = leagueParty(current); // 로스터 9마리 안에서만 (2026-10-27)
    const squad = finalSquad(current, party)
      .map((id) => party.find((mon) => mon.id === id))
      .filter((mon): mon is OwnedPokemon => Boolean(mon));
    const { FriendlyScreen } = await import('./ui/friendlyScreen');
    const title = `${leagueName(plan.league)} ${today.matchNo}차전`;
    const screen = new FriendlyScreen({
      career: current,
      playerTrainer: { name: current.player.name || '나', image: trainerImage(current) },
      party,
      squad,
      plan,
      status: { kind: 'today' as const, week: weekOf(today.day), seasonName: '리그', weekday: today.weekday },
      series: leagueSeries(current, today.round).results,
      seriesFormat: 'best-of-3',
      title,
      subtitle: '3 vs 3 · 3판 2선',
      dateLabel: `${title} · 3판 2선`,
      notice,
      byKey: rosterByKey,
      onChangeTactics: async (monId, tactics) => {
        await saveOwnedTactics(monId, tactics);
      },
      onSquadChange: async (ids) => {
        if (!activeCareer) return;
        const next = setFinalSquad(activeCareer, ids);
        activeCareer = next;
        await store.save(next);
      },
      onStart: (ids) => startLeagueMatch(plan, today.round, ids),
      onExit: () => void leaveFriendly(),
      // 기권: 남은 판을 모두 패배로 적고 경기를 끝낸다
      onForfeit: async () => {
        const opened = friendlyScreen;
        friendlyScreen = null;
        opened?.close();
        await finishLeagueMatchFlow(plan, today.round, [], [], store, true);
      },
    });
    friendlyScreen = screen;
    screen.show();
    farm?.hide();
    void sound.playBgm('league-select');
  }

  async function startLeagueMatch(plan: import('./app/friendly').FriendlyWeekPlan, round: number, ids: string[]): Promise<void> {
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) throw new Error('세이브를 찾지 못했습니다.');
    const today = leagueMatchToday(current);
    if (!today || today.round !== round) throw new Error('지금은 이 리그 경기를 치를 수 없습니다.');
    const party = leagueParty(current); // 로스터 9마리 안에서만 (2026-10-27)
    const squadIds = new Set(finalSquad(current, party));
    if (ids.length < 1 || ids.length > 3 || new Set(ids).size !== ids.length || ids.some((id) => !squadIds.has(id))) {
      throw new Error('리그 스쿼드에서 1~3마리를 골라 주십시오.');
    }
    const selected = ids
      .map((id) => current.owned.find((mon) => mon.id === id))
      .filter((mon): mon is OwnedPokemon => Boolean(mon));
    if (selected.length !== ids.length) throw new Error('출전할 포켓몬을 찾지 못했습니다.');
    const unready = selected.find((mon) => !canParticipate(mon));
    if (unready) throw new Error(`${unready.nickname || rosterByKey.get(unready.speciesKey)?.ko || '포켓몬'}은(는) ${participationBlockReason(unready) ?? '행동불가'}이라 출전할 수 없습니다.`);
    const [title, friendly] = await Promise.all([import('./app/titleMatch'), import('./app/friendly')]);
    const playerTeam: TeamPick = {
      members: selected.map((mon) => {
        const entry = rosterByKey.get(mon.speciesKey);
        if (!entry) throw new Error('종족 정보가 없습니다.');
        return pickOf(title.playerBattleOwned(mon, entry, {}));
      }),
      control: 'manual',
      autoSend: false,
      mega: 'select',
    };
    // 1판은 레벨 높은 3마리, 그 뒤로는 CPU 가 진 판마다 내 출전 포켓몬을 보고 다시 고른다
    const history = leagueSeries(current, round);
    const members = cpuSeriesSquad(
      plan.members,
      friendly.friendlyBattleMembers(plan),
      seriesHistory(current, history.results, history.teams),
      rosterByKey,
    );
    const foes = friendly.friendlyFoes(plan, rosterByKey, {}, members);
    if (foes.length === 0) throw new Error('상대 팀이 비어 있습니다.');
    void sound.playBgm('league-battle');
    const foeTeam: TeamPick = {
      members: foes.map((foe) => pickOf(foe.owned)),
      control: 'ai',
      autoSend: true,
      mega: 'auto',
    };
    careerBattle = true;
    try {
      await switchScreen(async () => {
        await startBattle(playerTeam, foeTeam, () => {
          void finishLeagueMatchFlow(plan, round, foes, ids, store);
        });
        friendlyScreen?.close();
        friendlyScreen = null;
      });
    } catch (error) {
      careerBattle = false;
      throw error;
    }
  }

  /** 정규 리그 경기 결과: 시리즈가 끝나면 순위표·승리 1,000G·회복·친밀도·피로도, 그날 저녁까지. */
  async function finishLeagueMatchFlow(
    plan: import('./app/friendly').FriendlyWeekPlan,
    round: number,
    foes: WildOpponent[],
    ids: string[],
    store: CareerStore,
    forfeit = false,
  ): Promise<void> {
    if (resultScreen || !activeCareer) return;
    const before = activeCareer;
    const friendly = await import('./app/friendly');
    const winner = game?.winnerSide ?? null;
    const gameResult = forfeit ? 'L' : winner === 0 ? 'W' : winner === 1 ? 'L' : 'D';
    let recorded = recordLeagueGame(withCritEvolution(activeCareer), round, gameResult, ids);
    for (let guard = 0; forfeit && !friendly.friendlySeriesScore(recorded.series.results).done && guard < 5; guard++) {
      recorded = recordLeagueGame(recorded.career, round, 'L', []);
    }
    // 이긴 판마다 경험치 (2026-10-27)
    const expKey = `l:${before.player.season}:${round}`;
    const gameExp = grantSeriesGameExp(recorded.career, expKey, gameResult === 'W', ids, foes);
    recorded = { ...recorded, career: gameExp.career };
    // 스폰서 미션: 이 판 기록, 시리즈가 끝났으면 2:0 완승 (2026-10-27)
    {
      const sponsorGame = recordSponsorGame(recorded.career, sponsorGameOf(ids, gameResult, forfeit));
      let sponsorCareer = sponsorGame.career;
      const payouts = [...sponsorGame.payouts];
      if (friendly.friendlySeriesScore(recorded.series.results).done) {
        const series = recordSponsorSeries(sponsorCareer, recorded.series.results);
        sponsorCareer = series.career;
        payouts.push(...series.payouts);
      }
      recorded = { ...recorded, career: sponsorCareer };
      queueSponsorPayouts(payouts);
    }
    const score = friendly.friendlySeriesScore(recorded.series.results);
    if (!score.done) {
      activeCareer = recorded.career;
      try {
        await battleSpeedSave;
        await store.save(recorded.career);
      } catch (error) {
        console.error('리그 경기 중간 결과를 저장하지 못했습니다', error);
      }
      careerBattle = false;
      game = null;
      fx.reset();
      resultScreen = null;
      const notice = seriesNotice(recorded.series.results.length, gameResult, score.wins, score.losses, gameExp.gain);
      await switchScreen(() => showLeagueMatchScreen(notice));
      return;
    }
    const won = score.winner === 'player';
    const outcome = finishLeagueMatch(recorded.career, round, plan.trainer.id, score.winner);
    const allIds = [...new Set(recorded.series.teams.flat())];
    let career = healParty(outcome.career, rosterByKey);
    career = adjustFriendship(career, allIds, won ? FRIENDSHIP_WIN : score.winner === 'foe' ? -FRIENDSHIP_LOSS : 0);
    career = applyActionFatigue(career, allIds, officialMatchFatigueCost()).career;
    // 경기를 마치면 그날 저녁까지 (친선전과 같다)
    career = advanceToEvening(career, advanceTime);
    activeCareer = career;
    const seriesGain = takeSeriesExp(expKey);
    let saved = false;
    let saveError = '';
    try {
      await battleSpeedSave;
      await store.save(career);
      saved = true;
    } catch (error) {
      console.error('리그 경기 결과를 저장하지 못했습니다', error);
      saveError = error instanceof Error ? error.message : '리그 경기 결과를 저장하지 못했습니다.';
    }
    void sound.playSfx(won ? 'success' : 'defeat');
    if (won) void sound.playBgm('victory');
    const screen = new BattleResultScreen({
      win: won,
      draw: score.winner === null,
      wilds: foes,
      rows: seriesGain.rows,
      totalGain: seriesGain.total,
      byKey: rosterByKey,
      saveError,
      friendly: { name: plan.trainer.name || '상대 트레이너', gold: outcome.gold },
      onConfirm: async () => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        if (!saved) {
          await store.save(activeCareer);
          saved = true;
        }
        const after = activeCareer;
        void sound.playBgm('home');
        await advanceDayTransition(before, after, store, () => {
          careerBattle = false;
          game = null;
          fx.reset();
          resultScreen = null;
          if (farm) {
            const latest = activeCareer ?? after;
            farm.refreshPartners(partyMons(latest, rosterByKey));
            farm.setHudState(hudStateOf(latest));
            farm.show();
            farm.setPaused(false);
          }
        });
      },
    });
    resultScreen = screen;
    screen.show();
  }

  /** 리그 결승 출전 화면 (5판 3선). */
  async function openLeagueFinal(): Promise<void> {
    await showLeagueFinalScreen('');
  }

  async function showLeagueFinalScreen(notice = ''): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || friendlyScreen || leagueAward || careerBattle) return;
    const final = finalReady(current);
    if (!final) return;
    const settings = await leagueSettings();
    const opponentId = final.home === 'player' ? final.away : final.home;
    const trainer = finalTrainer(settings, opponentId);
    const league = final.league as LeagueId;
    if (!trainer) return;
    const plan: import('./app/friendly').FriendlyWeekPlan = {
      week: WEEKS_PER_SEASON,
      league,
      drop: 0,
      trainer,
      members: rosterFor(trainer, league).members,
    };
    const party = leagueParty(current); // 로스터 9마리 안에서만 (2026-10-27)
    const squad = finalSquad(current, party)
      .map((id) => party.find((mon) => mon.id === id))
      .filter((mon): mon is import('./shared/types').OwnedPokemon => Boolean(mon));
    const { FriendlyScreen } = await import('./ui/friendlyScreen');
    const status = { kind: 'today' as const, week: WEEKS_PER_SEASON, seasonName: '결승', weekday: weekdayOf(LEAGUE_FINAL_DAY) };
    const screen = new FriendlyScreen({
      career: current,
      playerTrainer: { name: current.player.name || '나', image: trainerImage(current) },
      party,
      squad,
      plan,
      status,
      series: finalSeries(current).results,
      seriesFormat: 'best-of-5',
      title: '리그 결승',
      subtitle: '3 vs 3 · 5판 3선',
      dateLabel: '리그 결승 · 5판 3선',
      notice,
      byKey: rosterByKey,
      onChangeTactics: async (monId, tactics) => {
        await saveOwnedTactics(monId, tactics);
      },
      onSquadChange: async (ids) => {
        if (!activeCareer) return;
        const next = setFinalSquad(activeCareer, ids);
        activeCareer = next;
        await store.save(next);
      },
      onStart: (ids) => startLeagueFinal(plan, ids),
      onExit: () => leaveLeagueFinal(),
      // 기권: 남은 판을 모두 패배로 적고 결승을 끝낸다 (2026-10-26)
      onForfeit: async () => {
        const screen = friendlyScreen;
        friendlyScreen = null;
        screen?.close();
        const store = activeStore;
        if (!store) throw new Error('세이브를 찾지 못했습니다.');
        await finishLeagueFinal([], [], store, true);
      },
    });
    friendlyScreen = screen;
    home.setPaused(true);
    screen.show();
    home.hide();
    void sound.playBgm('final-select');
  }

  function leaveLeagueFinal(): void {
    const home = farm;
    const screen = friendlyScreen;
    friendlyScreen = null;
    screen?.close();
    home?.show();
    home?.setPaused(false);
    refreshMatchDay();
    void sound.playBgm('home');
  }

  async function startLeagueFinal(
    plan: import('./app/friendly').FriendlyWeekPlan,
    ids: string[],
  ): Promise<void> {
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) throw new Error('세이브를 찾지 못했습니다.');
    const final = finalReady(current);
    if (!final) throw new Error('지금은 결승전을 치를 수 없습니다.');
    const party = leagueParty(current); // 로스터 9마리 안에서만 (2026-10-27)
    const squadIds = new Set(finalSquad(current, party));
    if (ids.length < 1 || ids.length > 3 || new Set(ids).size !== ids.length || ids.some((id) => !squadIds.has(id))) {
      throw new Error('결승에 출전할 1~3마리를 골라 주십시오.');
    }
    const selected = ids
      .map((id) => current.owned.find((mon) => mon.id === id))
      .filter((mon): mon is import('./shared/types').OwnedPokemon => Boolean(mon));
    if (selected.length !== ids.length) throw new Error('출전할 포켓몬을 찾지 못했습니다.');
    const unreadyFinal = selected.find((mon) => !canParticipate(mon));
    if (unreadyFinal) throw new Error(`${unreadyFinal.nickname || rosterByKey.get(unreadyFinal.speciesKey)?.ko || '포켓몬'}은(는) ${participationBlockReason(unreadyFinal) ?? '행동불가'}이라 출전할 수 없습니다.`);
    const title = await import('./app/titleMatch');
    const playerTeam: TeamPick = {
      members: selected.map((mon) => {
        const entry = rosterByKey.get(mon.speciesKey);
        if (!entry) throw new Error('종족 정보가 없습니다.');
        return pickOf(title.playerBattleOwned(mon, entry, {}));
      }),
      control: 'manual',
      autoSend: false,
      mega: 'select',
    };
    const foes: WildOpponent[] = [];
    // 1판은 로스터 앞 3마리, 그 뒤로는 CPU 가 진 판마다 내 출전 포켓몬을 보고 다시 고른다 (2026-10-26)
    const finalHistory = finalSeries(current);
    const finalMembers = cpuSeriesSquad(
      plan.members,
      plan.members.slice(0, 3),
      seriesHistory(current, finalHistory.results, finalHistory.teams),
      rosterByKey,
    );
    for (const member of finalMembers) {
      const entry = rosterByKey.get(member.species);
      if (!entry) continue;
      const owned = enemyOwned(member, entry, {});
      foes.push({ entry, owned, level: owned.level });
    }
    if (foes.length === 0) throw new Error('결승 상대 로스터가 비어 있습니다.');
    void sound.playBgm('final-battle');
    const foeTeam: TeamPick = {
      members: foes.map((foe) => pickOf(foe.owned)),
      control: 'ai',
      autoSend: true,
      mega: 'auto',
    };
    careerBattle = true;
    try {
      await switchScreen(async () => {
        await startBattle(playerTeam, foeTeam, () => {
          void finishLeagueFinal(foes, ids, store);
        });
        friendlyScreen?.close();
        friendlyScreen = null;
      });
    } catch (error) {
      careerBattle = false;
      throw error;
    }
  }

  async function finishLeagueFinal(
    foes: WildOpponent[],
    ids: string[],
    store: CareerStore,
    /** 출전 화면에서 기권: 남은 판을 모두 패배로 (2026-10-26) */
    forfeit = false,
  ): Promise<void> {
    if (resultScreen || !activeCareer) return;
    const current = activeCareer;
    const winner = game?.winnerSide ?? null;
    const gameResult = forfeit ? 'L' : winner === 0 ? 'W' : winner === 1 ? 'L' : 'D';
    let recorded = recordFinalGame(withCritEvolution(current), gameResult, ids);
    for (let guard = 0; forfeit && !finalSeriesScore(recorded.series.results).done && guard < 7; guard++) {
      recorded = recordFinalGame(recorded.career, 'L', []);
    }
    // 이긴 판마다 경험치 (2026-10-27)
    const expKey = `x:${current.player.season}`;
    const gameExp = grantSeriesGameExp(recorded.career, expKey, gameResult === 'W', ids, foes);
    recorded = { ...recorded, career: gameExp.career };
    // 스폰서 미션: 결승의 판도 리그 공식전으로 센다 (2026-10-27)
    {
      const sponsorGame = recordSponsorGame(recorded.career, sponsorGameOf(ids, gameResult, forfeit));
      recorded = { ...recorded, career: sponsorGame.career };
      queueSponsorPayouts(sponsorGame.payouts);
    }
    // 기권은 배틀을 하지 않았으니 KO 기록을 남기지 않는다
    const withKos = forfeit ? recorded.career : recordFinalKos(recorded.career);
    const score = finalSeriesScore(recorded.series.results);
    if (!score.done) {
      activeCareer = withKos;
      try {
        await battleSpeedSave;
        await store.save(withKos);
      } catch (error) {
        console.error('결승 시리즈 중간 결과를 저장하지 못했습니다', error);
      }
      careerBattle = false;
      game = null;
      fx.reset();
      resultScreen = null;
      const notice = seriesNotice(recorded.series.results.length, gameResult, score.wins, score.losses, gameExp.gain);
      await switchScreen(() => showLeagueFinalScreen(notice));
      return;
    }
    const final = withKos.league.final;
    if (!final) return;
    const playerWon = score.winner === 'player' || (score.winner === null && score.wins > score.losses);
    const winnerId = playerWon ? 'player' : (final.home === 'player' ? final.away : final.home);
    const runnerUpId = winnerId === final.home ? final.away : final.home;
    const league = final.league as LeagueId;
    const allIds = [...new Set(recorded.series.teams.flat())];
    let career = healParty(withKos, rosterByKey);
    // 지면 친밀도가 내려간다 (2026-10-27: 예전에는 부호가 빠져 져도 올랐다)
    career = adjustFriendship(career, allIds, playerWon ? FRIENDSHIP_WIN : -FRIENDSHIP_LOSS);
    career = applyActionFatigue(career, allIds, officialMatchFatigueCost()).career;
    const prize = LEAGUE_PRIZES[league];
    const playerGain = winnerId === 'player' ? prize.win : runnerUpId === 'player' ? prize.runnerUp : 0;
    const mvpGain = winnerId === 'player' ? 5000 : 0;
    career = withUpdatedAt({
      ...career,
      player: { ...career.player, money: career.player.money + playerGain + mvpGain },
      league: {
        ...career.league,
        final: {
          ...final,
          played: true,
          winner: winnerId,
          runnerUp: runnerUpId,
        },
      },
    });
    // 리그 트로피 가구 (2026-10-27): 1·2위가 받는다. 브레이브는 1위만
    // 리그마다 한 번만 받는다 (2026-10-28 사용자) — 이미 받았으면 트로피도 '받았습니다' 안내도 없다
    const trophy = (winnerId === 'player' || (runnerUpId === 'player' && league !== 'brave')) && !hasTrophy(career, league);
    if (trophy) career = awardTrophy(career, league);
    // 병뚜껑 (2026-10-28): 1·2위
    if (winnerId === 'player' || runnerUpId === 'player') {
      const cap = leagueCapPrize(league, winnerId === 'player' ? 'win' : 'runnerUp');
      career = addInventory(career, cap.item, cap.qty);
    }
    let promotion: import('./ui/promotionPopup').PromotionData | null = null;
    const previousRank = rankOf(current.player.rank);
    if (final.playerIn) {
      career = promotePlayerRank(career, league, winnerId === 'player' && league === 'brave');
      const newRank = rankOf(career.player.rank);
      if (newRank !== previousRank) {
        promotion = {
          previousRank,
          rank: newRank,
          capacity: RANK_TABLE[newRank].ranchCapacity,
          levelCap: RANK_TABLE[newRank].levelCap,
          unlockedGroup: freeBattleUnlockedBy(newRank),
          portrait: trainerImage(career),
          champion: newRank === '챔피언',
        };
      }
    }
    // 시상식을 다 볼 때까지 세이브에 남겨 둔다 — 화면을 못 띄우면(새 배포로 파일 404 등) 다음 접속 때 다시 연다 (2026-10-30)
    career = withPendingAward(career, {
      league,
      winnerId,
      runnerUpId,
      promotion,
      ending: league === 'brave' && winnerId === 'player',
    });
    activeCareer = career;
    let saved = false;
    let saveError = '';
    try {
      await battleSpeedSave;
      await store.save(career);
      saved = true;
    } catch (error) {
      console.error('리그 결승 결과를 저장하지 못했습니다', error);
      saveError = error instanceof Error ? error.message : '리그 결승 결과를 저장하지 못했습니다.';
    }
    const settings = await leagueSettings();
    const award = buildLeagueAward(career, settings, league, winnerId, runnerUpId);
    void sound.playSfx(playerWon ? 'success' : 'defeat');
    const seriesGain = takeSeriesExp(expKey);
    const screen = new BattleResultScreen({
      win: playerWon,
      draw: score.winner === null,
      wilds: foes,
      rows: seriesGain.rows,
      totalGain: seriesGain.total,
      byKey: rosterByKey,
      saveError,
      friendly: { name: finalTeamName(career, settings, runnerUpId), gold: playerGain },
      onConfirm: async () => {
        if (!saved) {
          await store.save(activeCareer ?? career);
          saved = true;
        }
        resultScreen = null;
        careerBattle = false;
        game = null;
        fx.reset();
        if (trophy) {
          const { alertSky } = await import('./ui/skyDialog');
          await alertSky(`${leagueName(league)} 트로피를 받았습니다!
건축 모드(망치) > 가구 > 트로피에서 목장에 장식할 수 있습니다.`);
          if (activeCareer) farm?.setDecor(decorOf(activeCareer), activeCareer.player.money);
        }
        // 브레이브 리그 1위 = 엔딩 (2026-10-28): 시상식을 닫으면 엔딩 크레딧 스토리 → 마을에서 챔피언 승급 팝업
        await openLeagueAward(award, promotion, league === 'brave' && winnerId === 'player');
      },
    });
    resultScreen = screen;
    screen.show();
  }
  function recordFinalKos(career: CareerSaveV1): CareerSaveV1 {
    const key = `leagueFinalKo:${career.player.season}`;
    let counts: Record<string, number> = {};
    try {
      const raw = career.flags[key];
      if (typeof raw === 'string') counts = JSON.parse(raw) as Record<string, number>;
    } catch {
      counts = {};
    }
    for (const mon of game?.teams[1] ?? []) {
      if (mon.alive) continue;
      const species = mon.lastHitBy?.entry.key;
      if (!species) continue;
      counts[species] = (counts[species] ?? 0) + 1;
    }
    return withUpdatedAt({ ...career, flags: { ...career.flags, [key]: JSON.stringify(counts) } });
  }

  function buildLeagueAward(
    career: CareerSaveV1,
    settings: import('./app/league').LeagueSettings,
    league: LeagueId,
    winnerId: string,
    runnerUpId: string,
  ): import('./ui/leagueAwardScreen').LeagueAwardData {
    const playerEntry = (): AwardTrainer => ({
      name: career.player.name || '나',
      image: trainerImage(career),
      roster: partyMons(career, rosterByKey)
        .slice(0, 6)
        .map((mon) => rosterByKey.get(mon.speciesKey))
        .filter((entry): entry is RosterEntry => Boolean(entry)),
    });
    const trainerEntry = (id: string): AwardTrainer => {
      if (id === 'player') return playerEntry();
      const trainer = finalTrainer(settings, id);
      if (!trainer) return { name: id, image: null, roster: [] };
      const roster = rosterFor(trainer, league).members
        .slice(0, 6)
        .map((member) => rosterByKey.get(member.species))
        .filter((entry): entry is RosterEntry => Boolean(entry));
      return {
        name: trainer.name || id,
        image: trainer.image ? (/^(https?:|data:)/.test(trainer.image) ? trainer.image : `${ASSET_BASE}${trainer.image}`) : null,
        roster,
      };
    };
    const champion = trainerEntry(winnerId);
    const runnerUp = trainerEntry(runnerUpId);
    const koKey = `leagueFinalKo:${career.player.season}`;
    let kos: Record<string, number> = {};
    try {
      const raw = career.flags[koKey];
      if (typeof raw === 'string') kos = JSON.parse(raw) as Record<string, number>;
    } catch {
      kos = {};
    }
    let mvpEntry: RosterEntry | null = null;
    let mvpName = '';
    let mvpTrainer = champion.name;
    let mvpCount = 1;
    if (winnerId === 'player') {
      const party = partyMons(career, rosterByKey);
      const best = [...party].sort((a, b) => (kos[b.speciesKey] ?? 0) - (kos[a.speciesKey] ?? 0) || b.level - a.level)[0];
      if (best) {
        const entry = rosterByKey.get(best.speciesKey);
        if (entry) {
          mvpEntry = entry;
          mvpName = best.nickname || entry.ko;
          mvpCount = Math.max(1, kos[best.speciesKey] ?? 0);
        }
      }
    } else if (champion.roster.length > 0) {
      mvpEntry = champion.roster[Math.floor(Math.random() * champion.roster.length)];
      mvpName = mvpEntry.ko;
      mvpCount = 3 + Math.floor(Math.random() * 4);
    }
    if (!mvpEntry && champion.roster.length > 0) {
      mvpEntry = champion.roster[0];
      mvpName = mvpEntry.ko;
    }
    const fallbackEntry = mvpEntry ?? champion.roster[0] ?? rosterByKey.get('0001')!;
    const promotions = league === 'brave' ? [] : [champion.name, runnerUp.name];
    return {
      leagueKo: leagueName(league),
      champion,
      runnerUp,
      mvp: {
        trainerName: mvpTrainer,
        monName: mvpName || fallbackEntry.ko,
        entry: fallbackEntry,
        koCount: mvpCount,
        shiny: false,
        gender: 'none',
      },
      promotions,
      winPrize: LEAGUE_PRIZES[league].win,
      runnerPrize: LEAGUE_PRIZES[league].runnerUp,
      winItem: capPrizeLabel(leagueCapPrize(league, 'win')),
      runnerItem: capPrizeLabel(leagueCapPrize(league, 'runnerUp')),
      championIsPlayer: winnerId === 'player',
      runnerUpIsPlayer: runnerUpId === 'player',
      brave: league === 'brave',
    };
  }

  /** '은색병뚜껑' / '금색병뚜껑 3개' */
  function capPrizeLabel(cap: { item: string; qty: number }): string {
    const ko = DATA.items[cap.item]?.ko ?? cap.item;
    return cap.qty > 1 ? `${ko} ${cap.qty}개` : ko;
  }

  async function openLeagueAward(
    data: import('./ui/leagueAwardScreen').LeagueAwardData,
    promotion: import('./ui/promotionPopup').PromotionData | null = null,
    ending = false,
  ): Promise<void> {
    const home = farm;
    try {
      const { LeagueAwardScreen } = await import('./ui/leagueAwardScreen');
      const screen = new LeagueAwardScreen(data, () => {
        leagueAward = null;
        clearPendingAward();
        if (activeCareer) {
          home?.setHudState(hudStateOf(activeCareer));
          home?.refreshPartners(partyMons(activeCareer, rosterByKey));
        }
        // 엔딩: 목장이 비치지 않게 검은 막부터 덮고 스토리를 찾는다 (없으면 막을 걷고 평소대로)
        // (스토리 CSS 는 아직 안 불렸을 수 있어 모양을 직접 적는다 — 스토리 암전 막과 같은 자리)
        const veil = ending ? document.createElement('div') : null;
        if (veil) {
          veil.style.cssText = 'position:fixed;inset:0;z-index:1650;background:#000;';
          document.body.append(veil);
        }
        home?.show();
        home?.setPaused(false);
        refreshMatchDay();
        if (veil) {
          void playEndingStory(veil, promotion);
          return;
        }
        void sound.playBgm('home');
        if (promotion) void openPromotionPopup(promotion);
      });
      leagueAward = screen;
      home?.hide();
      void sound.playBgm('award');
      screen.show();
    } catch (error) {
      console.error('시상식을 열지 못했습니다', error);
      if (isChunkLoadError(error)) staleBuild = true;
      home?.show();
      home?.setPaused(false);
      void sound.playBgm('home');
      // 보상은 이미 들어갔다. 시상식은 세이브에 남은 표시(pendingLeagueAward)로 새로고침 뒤 다시 연다
      const { alertSky } = await import('./ui/skyDialog');
      await alertSky(isChunkLoadError(error) ? '새 버전이 올라와 시상식 화면을 불러오지 못했습니다.\n보상은 이미 받았습니다. 새로고침하면 시상식이 이어집니다.' : '시상식을 열지 못했습니다. 다음에 목장으로 돌아오면 다시 열립니다.');
    }
  }

  // ---- 못 본 시상식 (2026-10-30) ----
  const PENDING_AWARD = 'pendingLeagueAward';
  interface PendingAward {
    league: LeagueId;
    winnerId: string;
    runnerUpId: string;
    promotion: import('./ui/promotionPopup').PromotionData | null;
    ending: boolean;
  }
  let awardRetried = false;

  function withPendingAward(career: CareerSaveV1, pending: PendingAward): CareerSaveV1 {
    return { ...career, flags: { ...career.flags, [PENDING_AWARD]: JSON.stringify(pending) } };
  }

  function pendingAwardOf(career: CareerSaveV1): PendingAward | null {
    const raw = career.flags[PENDING_AWARD];
    if (typeof raw !== 'string') return null;
    try {
      const parsed = JSON.parse(raw) as PendingAward;
      return parsed && typeof parsed.league === 'string' && typeof parsed.winnerId === 'string' ? parsed : null;
    } catch {
      return null;
    }
  }

  /** 시상식을 다 봤다: 표시를 지우고 저장 */
  function clearPendingAward(): void {
    const career = activeCareer;
    if (!career || !(PENDING_AWARD in career.flags)) return;
    const flags = { ...career.flags };
    delete flags[PENDING_AWARD];
    activeCareer = { ...career, flags };
    void activeStore?.save(activeCareer).catch((error) => console.warn('시상식 표시를 지우지 못했습니다', error));
  }

  /** 결승 뒤 시상식을 못 봤으면(새 배포·새로고침·창 닫기) 목장이 조용할 때 다시 연다. 접속마다 한 번만 시도. 열었으면 true */
  async function resumePendingAward(): Promise<boolean> {
    const career = activeCareer;
    const pending = career ? pendingAwardOf(career) : null;
    if (!career || !pending || awardRetried) return false;
    for (let i = 0; i < 150 && !homeIdleForStory(); i++) {
      await new Promise((resolve) => window.setTimeout(resolve, 200));
    }
    if (!homeIdleForStory() || !activeCareer || !pendingAwardOf(activeCareer)) return false;
    awardRetried = true;
    const settings = await leagueSettings();
    const award = buildLeagueAward(activeCareer, settings, pending.league, pending.winnerId, pending.runnerUpId);
    farm?.setPaused(true);
    await openLeagueAward(award, pending.promotion, pending.ending);
    return true;
  }

  /**
   * 엔딩 (2026-10-28): 브레이브 리그 1위 시상식을 닫은 직후. 사건 'brave-champion' 스토리(기본: 엔딩 크레딧 →
   * chain '엔딩 뒤' 스토리 — 마을 위 챔피언 승급 팝업 → 사용자가 채우는 이야기 → 목장)를 검은 화면에서 바로 재생한다.
   * 스토리가 없거나(꺼 둠·이미 봄) 챔피언 팝업을 못 띄우고 끝나면 평소처럼 목장에서 승급 팝업을 띄운다.
   * veil = 시상식을 닫자마자 덮은 검은 막 (스토리 막이 덮인 뒤 걷는다).
   */
  async function playEndingStory(veil: HTMLElement, promotion: import('./ui/promotionPopup').PromotionData | null): Promise<void> {
    const career = activeCareer;
    const story = career && !storyRunning ? await findEventStory('brave-champion', career) : null;
    if (!story) {
      veil.remove();
      void sound.playBgm('home');
      if (promotion) void openPromotionPopup(promotion);
      return;
    }
    storyPromotionShown = '';
    await runStory(story, { startVeiled: true, onReady: () => veil.remove() });
    veil.remove();
    if (!promotion || storyPromotionShown === promotion.rank) return;
    // 엔딩 뒤에 다른 스토리가 이어 재생되면 끝날 때까지 기다렸다가 띄운다
    while (storyRunning) await new Promise((resolve) => window.setTimeout(resolve, 500));
    void openPromotionPopup(promotion);
  }

  async function openPromotionPopup(promotion: import('./ui/promotionPopup').PromotionData): Promise<void> {
    const home = farm;
    if (!home || promotionPopup) return;
    home.setPaused(true);
    try {
      const { PromotionPopup } = await import('./ui/promotionPopup');
      const popup = new PromotionPopup(promotion, () => {
        promotionPopup = null;
        home.setPaused(false);
        refreshMatchDay();
      });
      promotionPopup = popup;
      popup.show();
    } catch (error) {
      console.error('승급 팝업을 열지 못했습니다', error);
      home.setPaused(false);
    }
  }

  // ======== 스토리 (2026-10-25, 자료/계획/튜토리얼2.txt) ========
  // 스토리는 목장이 조용할 때(다른 창·팝업·로딩 막이 없을 때)만 시작하고, 재생하는 동안
  // 뉴스·탐험 귀환·알 부화·퇴원 팝업과 경기일 버튼은 기다린다. 끝나면 밀린 팝업을 순서대로 띄운다.
  // 우선순위: 스토리 > 승급 > 뉴스 > 탐험 귀환 > 알 부화 > 퇴원.

  /** 목장이 보이고 아무 창·팝업·연출도 없는지 */
  function homeIdleForStory(): boolean {
    return Boolean(
      farm &&
        farm.isVisible() &&
        !anyScreenOpen() &&
        !newsPopup &&
        !promotionPopup &&
        !injuryPopup &&
        !leagueAward &&
        !explorationReturnPopup &&
        !explorationReturnOpening &&
        !eggHatchPopup &&
        !earlyDischargePopup &&
        !arenaResult &&
        !loadingCurtainState().visible &&
        !document.querySelector('.day-transition, .sky-dialog-backdrop, .settings-overlay, .home-match-notice, .tactics-dialog'),
    );
  }

  /** 이 이름의 사건으로 발동하는 스토리 (예: 'new-game') */
  async function findEventStory(event: string, career: CareerSaveV1): Promise<StoryDef | null> {
    try {
      const data = await import('./app/story/storyData');
      const { stories } = await data.loadStories();
      return data.pickStory(stories, career, 'event', event);
    } catch (error) {
      console.warn('스토리 목록을 읽지 못했습니다.', error);
      return null;
    }
  }

  /**
   * 엔딩을 놓친 챔피언 (2026-10-29 제보: 브레이브 1위 시상식 뒤 엔딩 크레딧·후일담이 안 나옴).
   * 엔딩은 시상식을 닫는 순간 한 번만 재생되는데, 그때 실패하면(예: 게임을 켠 채 새 배포 → 크레딧 화면 파일 404,
   * 오류는 runStory 가 삼키고 목장으로) 다시 볼 길이 없었다. 브레이브 트로피를 받은 챔피언인데 엔딩 크레딧을
   * 끝낸 기록이 없으면 목장이 조용할 때 엔딩을 다시 재생한다. 실패가 되풀이되지 않게 접속마다 한 번만 시도한다.
   */
  let endingRetried = false;
  function endingMissed(career: CareerSaveV1): boolean {
    return (
      rankOf(career.player.rank) === '챔피언' &&
      hasTrophy(career, 'brave') &&
      !career.story?.done?.['ending-credits'] &&
      !career.story?.active
    );
  }

  /** 목장이 보일 때: 조건이 맞는 스토리가 있으면 목장이 조용해지길 기다렸다가 시작한다. 시작했으면 true */
  /** 새 배포로 스토리 화면 파일을 못 받았다 — 새로고침할 때까지 스토리·못 본 시상식을 다시 시도하지 않는다 (같은 안내가 되풀이되지 않게) */
  let staleBuild = false;

  async function maybeStartStory(): Promise<boolean> {
    if (staleBuild || storyRunning || storyChecking || !activeCareer || !farm) return false;
    storyChecking = true;
    let picked: StoryDef | null = null;
    try {
      // 결승 뒤 못 본 시상식이 먼저 (2026-10-30). 엔딩(브레이브 1위)은 시상식을 닫을 때 이어진다
      if (await resumePendingAward()) return true;
      if (!endingRetried && endingMissed(activeCareer) && (await findEventStory('brave-champion', activeCareer))) {
        for (let i = 0; i < 150 && !homeIdleForStory(); i++) {
          await new Promise((resolve) => window.setTimeout(resolve, 200));
        }
        if (!homeIdleForStory() || !activeCareer || !endingMissed(activeCareer)) return false;
        endingRetried = true;
        // 시상식 뒤와 같이: 검은 막을 덮고 엔딩 스토리 (승급 팝업은 '엔딩 뒤' 스토리가 띄운다)
        const veil = document.createElement('div');
        veil.style.cssText = 'position:fixed;inset:0;z-index:1650;background:#000;';
        document.body.append(veil);
        storyChecking = false;
        void playEndingStory(veil, null);
        return true;
      }
      const data = await import('./app/story/storyData');
      const { stories } = await data.loadStories();
      const pick = (): StoryDef | null => {
        const career = activeCareer;
        if (!career) return null;
        // 2026-10-26: '하루 시작' 스토리는 날이 바뀐 뒤 '처음 한 번'만 봤는데, 그때 조건(뉴스를 닫은 뒤 등)이
        // 아직 안 맞으면 그날 다시는 기회가 없었다 (봄 1일 훈련 튜토리얼이 안 뜨던 원인).
        // 이제 그날 조건이 맞는 첫 순간에 뜬다 — 목장 스토리보다 먼저. 한 번만/하루 한 번은 storyEligible 이 막는다.
        const dayStart = data.pickStory(stories, career, 'dayStart');
        return dayStart ?? data.pickStory(stories, career, 'home');
      };
      if (!pick()) return false;
      // 로딩 막·날짜 연출·다른 창이 걷힐 때까지 기다린다 (최대 30초)
      for (let i = 0; i < 150 && !homeIdleForStory(); i++) {
        await new Promise((resolve) => window.setTimeout(resolve, 200));
      }
      if (!homeIdleForStory()) return false;
      picked = pick();
    } catch (error) {
      console.warn('스토리 조건을 확인하지 못했습니다.', error);
      return false;
    } finally {
      if (!picked) storyChecking = false;
    }
    if (!picked) return false;
    void runStory(picked);
    return true;
  }

  /** 스토리 재생 (발동·이어하기·튜토리얼2 공용). 끝나면 다음 스토리 또는 밀린 팝업으로 넘어간다. */
  async function runStory(story: StoryDef, options: StoryRunOptions = {}): Promise<void> {
    let chain: { story: StoryDef; veil: HTMLElement | null } | null = null;
    storyRunning = true;
    runningStory = story;
    storyChecking = false;
    refreshMatchDay();
    // 사파리에서 볼을 다 썼거나 야생이 없으면 '사파리 끝' (늦게 구독해도 받도록 조건이 맞는 동안 계속 알린다)
    const safariPoll = window.setInterval(() => {
      const ui = safariScreen?.catchUi;
      if (!inSafari || !safariScreen || !ui || ui.isBusy) return;
      if (ui.ballsRemaining <= 0 || safariScreen.safariMonCount() === 0) emitStory('safari-done');
    }, 250);
    try {
      const [{ StoryRunner }, data] = await Promise.all([import('./ui/story/storyRunner'), import('./app/story/storyData')]);
      const characters = (await data.loadStoryCharacters()).characters;
      const runner = new StoryRunner(story, storyHost, characters, options);
      const outcome = await runner.run();
      // 새 배포로 화면 파일을 못 받아 멈췄으면 끝낸 것으로 적지 않는다 — 진행(체크포인트)이 남아 새로고침 뒤 이어진다 (2026-10-30)
      if (outcome === 'stale') {
        staleBuild = true;
        runner.handoffVeil?.remove();
        await showHomeForStory();
        const { alertSky } = await import('./ui/skyDialog');
        await alertSky(STALE_BUILD_TEXT);
        return;
      }
      // 오류로 멈췄어도 끝낸 것으로 적는다 (같은 스토리가 접속할 때마다 다시 막히지 않게)
      if (activeCareer && activeStore) {
        const done = data.finishStoryProgress(activeCareer, story.id);
        activeCareer = done;
        await activeStore.save(done).catch((error) => console.warn('스토리 완료를 저장하지 못했습니다.', error));
      }
      // chain 스텝: 다른 스토리로 이어서 (검은 화면으로 끝났으면 그 화면을 넘겨준다)
      const next = outcome !== 'error' && runner.chainTo ? data.loadStories().then((file) => file.stories.find((entry) => entry.id === runner.chainTo) ?? null) : null;
      const chainStory = next ? await next : null;
      if (chainStory) {
        chain = { story: chainStory, veil: runner.handoffVeil };
      } else {
        runner.handoffVeil?.remove();
        if (outcome === 'error' || !farm?.isVisible()) await showHomeForStory();
      }
    } catch (error) {
      console.error('스토리를 재생하지 못했습니다.', error);
      await showHomeForStory().catch(() => undefined);
      // 스토리 코드 자체를 못 받았다 (새 배포): 시작 전이라 진행은 그대로 — 새로고침하면 다시 뜬다
      if (isChunkLoadError(error)) {
        staleBuild = true;
        const { alertSky } = await import('./ui/skyDialog').catch(() => ({ alertSky: null }));
        if (alertSky) await alertSky(STALE_BUILD_TEXT);
        else window.alert(STALE_BUILD_TEXT);
      }
    } finally {
      window.clearInterval(safariPoll);
      storyRunning = false;
      runningStory = null;
      storyFrozen = false;
      storyRules = { ...DEFAULT_RULES, safariSpecies: [] };
      safariScreen?.setSafariExitLocked(false);
    }
    if (chain) {
      const { story: nextStory, veil } = chain;
      await runStory(nextStory, { startVeiled: Boolean(veil), onReady: () => veil?.remove() });
      veil?.remove();
      return;
    }
    if (farm?.isVisible()) {
      if (!anyScreenOpen()) {
        farm.setPaused(false);
        // 스토리가 튼(또는 끈) 배경음을 목장 배경음으로 되돌린다 (2026-11-05 제보: 스토리 마지막 곡이 홈에서 계속 나왔다).
        // 이어지는 스토리가 있으면 그 스토리가 다시 정한다. 이미 목장 곡이면 playBgm 이 그대로 둔다.
        void sound.playBgm('home');
      }
      refreshMatchDay();
      const chained = await maybeStartStory();
      if (!chained) {
        scheduleWeeklyNews();
        scheduleEarlyDischargePopup();
        scheduleEggHatchPopup();
        if (pendingExplorationReturn) scheduleExplorationReturn(pendingExplorationReturn);
      }
    }
  }

  /** 스토리가 목장으로 돌아갈 때 닫아도 되는 창 (턴을 쓰지 않는 창만) */
  function closeStoryScreens(): void {
    centerScreen?.close();
    battleHub?.close();
    battleLobby?.close();
    casinoLobby?.close();
    safariLobby?.close();
    hatcheryScreen?.close();
    explorationHub?.close();
    bagScreen?.close();
    boxScreen?.close();
    shopScreen?.close();
    pokemonListScreen?.close();
    scheduleScreen?.close();
    standingsScreen?.close();
    newsArchive?.close();
  }

  /** 목장을 보여 준다: 사파리면 퇴장(턴 1), 열린 창은 닫고, 목장이 없으면 연다. */
  async function showHomeForStory(): Promise<void> {
    const career = activeCareer;
    const store = activeStore;
    if (!career || !store) return;
    if (inSafari) await leaveSafari();
    closeStoryScreens();
    const latest = activeCareer ?? career;
    if (!farm) {
      await openFarm([...rosterByKey.values()], latest, store);
    } else {
      farm.refreshPartners(partyMons(latest, rosterByKey));
      farm.setHudState(hudStateOf(latest));
      farm.setRanchAnimals(latest.ranch?.animals ?? []);
      if (!farm.isVisible()) farm.show();
    }
    login?.dismiss();
    farm?.setPaused(storyFrozen);
  }

  /** 스토리 배틀이 끝난 뒤 다음 배경을 깔 때 되돌릴 원래 맵 (결과창 없는 배틀) */
  let storyBattleMapRestore: MapDef | null = null;

  /** 끝난 스토리 배틀 화면을 치운다 (결과창 없이 끝난 배틀은 다음 배경 스텝까지 화면에 남겨 둔다) */
  function clearStoryBattle(): void {
    if (game && !game.over) return;
    if (careerBattle || resultScreen) return;
    game = null;
    fx.reset();
    if (storyBattleMapRestore) {
      chooseMap(storyBattleMapRestore);
      storyBattleMapRestore = null;
    }
  }

  /**
   * 스토리 배틀 (2026-10-25, 2026-10-26 전투 튜토리얼도 이것으로).
   * - 출전: 첫 파트너 / 목장 앞 n마리 / 출전 선택 화면(VS, 대여 포켓몬 포함 — 대여는 메모리에만, 세이브에 절대 안 들어감)
   * - 상대: 스토리가 정한 팀. counterLead 면 내 1번에게 가장 유리한 타입을 먼저, leadStatusOnly 면 그 첫 포켓몬은 변화기만
   * - 배틀 중 사건: battle-switch-ready(처음 교체 가능) · battle-switched(내가 교체) · 끝나면 battle-done(win/lose/draw)
   * - 변수: @foeLead · @counter · @counterSlot (교체 실습 안내에 쓴다)
   */
  /** 스토리 배틀(내 포켓몬·몇 판 몇 선)에서 고른 스쿼드 — 같은 시리즈의 다음 판에도 그대로 쓴다 (2026-10-26) */
  let storySeriesSquad: string[] | null = null;
  /** 스토리 배틀용 레벨 고정 사본. 세이브 원본은 건드리지 않고 HP만 같은 비율로 맞춘다. */
  function battleLevelCopy(mon: OwnedPokemon, level = 50): OwnedPokemon {
    const entry = rosterByKey.get(mon.speciesKey);
    if (!entry) return mon;
    const oldMax = Math.max(1, ownedStats(entry, mon).hp);
    // exp 를 0 으로 두어야 normalizeOwned 가 옛 경험치로 레벨을 다시 올리지 않는다.
    const copy = normalizeOwned({ ...mon, level, exp: 0 }, entry);
    const newMax = Math.max(1, ownedStats(entry, copy).hp);
    copy.hp = Math.max(1, Math.min(newMax, Math.round((mon.hp / oldMax) * newMax)));
    return copy;
  }

  async function storyBattle(
    request: StoryBattleRequest,
    decorate: (career: CareerSaveV1, outcome: BattleOutcome) => CareerSaveV1,
  ): Promise<BattleOutcome> {
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) throw new Error('세이브를 찾지 못했습니다.');
    await battleReady;
    const fixedLevel = request.level50 === true;
    const [{ storyMonOwned }, { typeAdvantageScore }] = await Promise.all([
      import('./ui/story/storyRunner'),
      import('./app/tutorial'),
    ]);
    const starter = storyHost.starter(current);
    // 대여 포켓몬: 스타터와 같은 종은 빼고 앞에서부터. 세이브(activeCareer)에 넣지 않는다.
    const rentals: OwnedPokemon[] = [];
    const select = request.select;
    // 내 목장 포켓몬에서 고르는 경기 (2026-10-26, 친선전처럼)
    const fromParty = select?.source === 'party';
    // 대여 경기에서 첫 파트너도 후보에 넣는지 (끄면 대여만, 2026-10-26 전투 튜토리얼)
    const rentalWithStarter = select?.withStarter !== false;
    if (select && !fromParty) {
      const now = new Date();
      for (const key of select.rentals) {
        if (rentals.length >= select.rentalCount) break;
        const entry = rosterByKey.get(key);
        if (!entry || (rentalWithStarter && key === starter?.speciesKey) || rentals.some((mon) => mon.speciesKey === key)) continue;
        const level = fixedLevel ? 50 : Math.max(1, Math.floor(select.rentalLevel) || 5);
        const rental = level === 5 ? createStarterOwned(entry, now) : createWildOwned(entry, level, now);
        // 대여 포켓몬은 자기 타입 공격기를 하나는 갖게 한다 (2026-10-29 사용자 지시).
        // 브케인·리아코·치코리타는 Lv.5 레벨업 기술이 노말뿐이라, 레벨업 표에서 가장 먼저 배우는 자기 타입 공격기를 넣는다.
        const hasStab = rental.moves.some((id) => DATA.moves[id]?.category !== 'Status' && entry.types.includes(DATA.moves[id]?.type ?? ''));
        const stab = hasStab
          ? undefined
          : (DATA.levelup[entry.dataId ?? ''] ?? [])
              .map(([, id]) => id)
              .find((id) => DATA.moves[id] && DATA.moves[id].category !== 'Status' && entry.types.includes(DATA.moves[id].type));
        if (stab) {
          const moves = [...rental.moves];
          // 4개가 차 있으면 변화기(없으면 마지막)를 바꾼다
          const statusAt = moves.findIndex((id) => DATA.moves[id]?.category === 'Status');
          moves[moves.length < 4 ? moves.length : statusAt >= 0 ? statusAt : 3] = stab;
          rental.moves = moves;
        }
        rentals.push(rental);
      }
    }
    const rentalIds = new Set(rentals.map((mon) => mon.id));
    // 상대 팀 (counterLead 면 내 1번이 정해진 뒤 순서를 다시 정한다)
    const foeSpecs = request.team.filter((mon) => rosterByKey.has(mon.species));
    if (foeSpecs.length === 0) throw new Error('상대 포켓몬이 없습니다.');
    const arrangeFoes = (first: OwnedPokemon | undefined): WildOpponent[] => {
      const specs = [...foeSpecs];
      const firstEntry = first ? rosterByKey.get(first.speciesKey) : undefined;
      if (request.counterLead && firstEntry) {
        let best = 0;
        let bestScore = Number.NEGATIVE_INFINITY;
        specs.forEach((spec, index) => {
          const score = typeAdvantageScore(rosterByKey.get(spec.species)!, firstEntry);
          if (score > bestScore) {
            bestScore = score;
            best = index;
          }
        });
        specs.unshift(...specs.splice(best, 1));
      }
      return specs.map((spec, index) => {
        const entry = rosterByKey.get(spec.species)!;
        let mon = fixedLevel ? { ...spec, level: 50 } : spec;
        if (index === 0 && request.leadStatusOnly) {
          // 첫 포켓몬은 변화기만 (교체 실습이 안전하게) — 정해 둔 기술 중, 없으면 그 레벨에 배우는 변화기
          const learned = mon.moves.length > 0 ? mon.moves : levelUpMovesAt(entry.dataId, mon.level);
          const status = learned.filter((id) => DATA.moves[id]?.category === 'Status');
          if (status.length > 0) mon = { ...mon, moves: status.slice(0, 4) };
        }
        const owned = storyMonOwned(mon, entry);
        return { entry, owned, level: owned.level };
      });
    };
    // 출전할 포켓몬 고르기
    let picks: OwnedPokemon[];
    let closePick: (() => void) | null = null;
    if (select) {
      let pool = fromParty ? partyMons(current, rosterByKey) : [...(starter && rentalWithStarter ? [starter] : []), ...rentals];
      if (fixedLevel) pool = pool.map((mon) => battleLevelCopy(mon, 50));
      // 새 시리즈(첫 판)면 지난 스쿼드를 잊는다
      if (!request.series || request.series.results.length === 0) storySeriesSquad = null;
      const seriesSquad = (all: OwnedPokemon[]): OwnedPokemon[] =>
        (storySeriesSquad ?? []).map((id) => all.find((mon) => mon.id === id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
      if (pool.length === 0) throw new Error('출전할 포켓몬이 없습니다.');
      const previewFoes = arrangeFoes(pool[0]);
      const { FriendlyScreen } = await import('./ui/friendlyScreen');
      const opponentImage = request.opponentImage?.startsWith(ASSET_BASE)
        ? request.opponentImage.slice(ASSET_BASE.length)
        : request.opponentImage;
      const chosen = await new Promise<{ ids: string[]; close: () => void; forfeit?: boolean }>((resolve) => {
        const screen = new FriendlyScreen({
          career: current,
          playerTrainer: { name: current.player.name || '나', image: trainerImage(current) },
          party: pool,
          // 목장이 6마리 이하면 그대로, 넘으면 스쿼드(최대 6)부터 고른다 (이 배틀에만, 저장 안 함).
          // 시리즈 2판째부터는 1판 때 고른 스쿼드를 그대로 쓴다.
          squad: fromParty && pool.length > 6 ? seriesSquad(pool) : pool,
          plan: {
            week: 1,
            league: 'junior',
            drop: 0,
            trainer: {
              id: 'story-opponent',
              name: request.opponent,
              image: opponentImage ?? null,
              color: '#c9a25a',
              startLeague: 'junior',
              rosters: { junior: [], super: [], hyper: [], master: [], brave: [] },
            },
            members: previewFoes.map((foe) => ({
              species: foe.entry.key,
              level: foe.owned.level,
              nature: foe.owned.nature ?? '',
              ability: foe.owned.ability,
              moves: [...foe.owned.moves],
              item: foe.owned.item,
              ivs: foe.owned.ivs ?? null,
              evs: null,
              shiny: foe.owned.shiny,
              gender: foe.owned.gender === 'male' || foe.owned.gender === 'female' ? foe.owned.gender : null,
            })),
          },
          status: { kind: 'today', week: 1, seasonName: select.title, weekday: '' },
          // 몇 판 몇 선이면 지금까지의 결과를 보여 준다 (2026-10-26)
          series: request.series ? [...request.series.results] : [],
          ...(request.series ? { seriesGames: request.series.total } : {}),
          // 가운데 굵은 글: 출전 수 (판 수는 위 작은 글·시리즈 칸에 나온다)
          metaText: fromParty ? `최대 ${Math.max(1, Math.min(6, select.pick))}마리` : `${select.pick}마리 출전`,
          title: select.title,
          subtitle: select.subtitle,
          dateLabel: select.title,
          byKey: rosterByKey,
          onSquadChange: async (ids) => {
            if (fromParty) storySeriesSquad = [...ids];
          },
          // 대여 경기: 이 배틀에서만 쓰는 작전 (대여는 세이브가 없고, 스타터도 이 배틀에만)
          // 내 포켓몬 경기: 친선전처럼 개체 작전을 저장한다
          onChangeTactics: async (monId, tactics) => {
            const mon = pool.find((entry) => entry.id === monId);
            if (mon) mon.tactics = tactics;
            if (fromParty) await saveOwnedTactics(monId, tactics);
          },
          onStart: async (ids) => {
            resolve({ ids, close: () => screen.close() });
            // 배틀이 시작될 때까지 이 화면이 로딩을 가린다 (배틀이 서면 closePick 이 닫는다)
            await new Promise<void>((done) => {
              const timer = window.setInterval(() => {
                if (!screen.root.isConnected || (game && !game.over)) {
                  window.clearInterval(timer);
                  done();
                }
              }, 50);
            });
          },
          onExit: () => undefined,
          // 내 포켓몬 경기는 기권할 수 있다 (2026-10-26, 끄려면 select.allowForfeit = false)
          ...(fromParty && select.allowForfeit !== false
            ? {
                onForfeit: async () => {
                  resolve({ ids: [], close: () => screen.close(), forfeit: true });
                },
              }
            : {}),
          ...(fromParty
            ? {
                pickMin: Math.max(1, Math.min(6, select.pickMin ?? 1)),
                pickMax: Math.max(1, Math.min(6, select.pick)),
                noExit: true,
                singleMatch: !request.series,
              }
            : { tutorial: true }),
        });
        screen.show();
        void sound.playBgm('league-select');
        request.onShown();
      });
      if (chosen.forfeit) {
        // 기권: 배틀 없이 패배로 적고 끝낸다 (경험치·피로도·친밀도 변화 없음)
        chosen.close();
        request.setVar('@forfeit', 'yes');
        const saved = decorate(activeCareer ?? current, 'lose');
        activeCareer = saved;
        await store.save(saved).catch((error) => console.warn('기권 결과를 저장하지 못했습니다', error));
        emitStory('battle-done', 'lose');
        return 'lose';
      }
      picks = chosen.ids.map((id) => pool.find((mon) => mon.id === id)).filter((mon): mon is OwnedPokemon => Boolean(mon));
      closePick = chosen.close;
    } else {
      picks =
        request.player === 'starter'
          ? starter
            ? [starter]
            : []
          : partyMons(current, rosterByKey)
              .filter((mon) => canParticipate(mon))
              .slice(0, request.count);
    }
    if (picks.length === 0) throw new Error('출전할 포켓몬이 없습니다.');
    const ids = picks.map((mon) => mon.id);
    const savedIds = ids.filter((id) => !rentalIds.has(id));
    const foes = arrangeFoes(picks[0]);
    // 교체 실습 안내용 변수: 상대 첫 포켓몬과, 그 상대에게 가장 유리한 내 벤치
    const lead = foes[0];
    request.setVar('@foeLead', lead.entry.ko);
    const bench = picks
      .map((mon, index) => ({ mon, index, entry: rosterByKey.get(mon.speciesKey) }))
      .slice(1)
      .filter((slot) => slot.entry)
      .map((slot) => ({ ...slot, score: typeAdvantageScore(slot.entry!, lead.entry) }))
      .sort((a, b) => b.score - a.score)[0];
    request.setVar('@counter', bench ? bench.mon.nickname || bench.entry!.ko : '');
    request.setVar('@counterSlot', bench ? String(bench.index + 1) : '');
    const playerTeam: TeamPick = { members: picks.map((mon) => pickOf(mon)), control: 'manual', autoSend: false, mega: 'select' };
    const foeTeam: TeamPick = { members: foes.map((foe) => pickOf(foe.owned)), control: 'ai', autoSend: true, mega: 'auto' };
    const mapBefore = currentMap();
    const map = request.map ? mapList().find((entry) => entry.key === request.map) : undefined;
    if (map && map.key !== mapBefore.key) chooseMap(map);
    void sound.playBgm(request.bgm || 'league-battle');
    careerBattle = true;
    return new Promise<BattleOutcome>((resolve, reject) => {
      let watch = 0;
      const settle = (outcome: BattleOutcome): void => {
        emitStory('battle-done', outcome);
        resolve(outcome);
      };
      const finish = async (): Promise<void> => {
        window.clearInterval(watch);
        if (resultScreen) return;
        const winner = game?.winnerSide ?? null;
        const won = winner === 0;
        const draw = winner === null;
        const outcome: BattleOutcome = won ? 'win' : draw ? 'draw' : 'lose';
        const base = activeCareer ?? current;
        const result = applyBattleResult(
          withCritEvolution(base),
          rosterByKey,
          savedIds,
          request.exp ? foes : [],
          won,
          battleExpMultiplier(base),
          request.friendship ? (draw ? 0 : won ? FRIENDSHIP_WIN : -FRIENDSHIP_LOSS) : 0,
        );
        if (!request.noFatigue) {
          result.career = applyActionFatigue(
            result.career,
            savedIds,
            battleFatigueCost(base),
            storyRules.noInjury ? () => 1 : Math.random,
          ).career;
        }
        const saved = decorate(result.career, outcome);
        activeCareer = saved;
        let saveError = '';
        try {
          await battleSpeedSave;
          await store.save(saved);
        } catch (error) {
          saveError = error instanceof Error ? error.message : String(error);
        }
        if (!request.resultScreen) {
          // 결과창 없이: 끝난 배틀 화면은 다음 배경 스텝까지 남겨 두고(clearStoryBattle) 바로 이어 간다
          careerBattle = false;
          storyBattleMapRestore = map && map.key !== mapBefore.key ? mapBefore : null;
          settle(outcome);
          return;
        }
        void sound.playSfx(result.rows.some((row) => row.afterLevel > row.beforeLevel) ? 'level-up' : won ? 'success' : 'defeat');
        if (won) void sound.playBgm('victory');
        const screen = new BattleResultScreen({
          win: won,
          draw,
          wilds: foes,
          rows: result.rows,
          totalGain: result.totalGain,
          byKey: rosterByKey,
          saveError,
          story: { name: request.opponent },
          onConfirm: async () => {
            await switchScreen(() => {
              careerBattle = false;
              game = null;
              fx.reset();
              resultScreen = null;
              if (currentMap().key !== mapBefore.key) chooseMap(mapBefore);
            });
            settle(outcome);
          },
        });
        resultScreen = screen;
        screen.show();
      };
      const watchEvents = (): void => {
        const g = game;
        if (!g) return;
        const initial = g.fighters[0];
        let ready = false;
        let switched = false;
        // 교체 지시(battle-switched 를 기다리는 스텝)가 있는 스토리면, 그 스텝이 기다리기 시작할 때까지 내 교체를 잠근다.
        // 안 잠그면 링이 차자마자(battle-switch-ready 를 기다리는 동안은 입력을 막지 않는다) 먼저 바꿔 버려
        // 뒤의 "유리한 포켓몬으로 바꿔 보십시오" 안내와 어긋났다 (2026-11-04 튜토리얼 제보).
        const awaitsSwitch = (): boolean => (storyListeners.get('battle-switched')?.size ?? 0) > 0;
        const hasSwitchLesson = Boolean(
          runningStory?.steps.some((step) => 'until' in step && step.until?.kind === 'event' && step.until.event === 'battle-switched'),
        );
        g.switchLocked[0] = hasSwitchLesson && !awaitsSwitch();
        watch = window.setInterval(() => {
          if (!game || game !== g || g.over) {
            window.clearInterval(watch);
            return;
          }
          if (g.switchLocked[0] && awaitsSwitch()) g.switchLocked[0] = false;
          if (!ready && g.switchCooldown[0] <= 0) {
            ready = true;
            emitStory('battle-switch-ready');
          }
          if (!switched && g.fighters[0] !== initial) {
            switched = true;
            emitStory('battle-switched', g.fighters[0]?.entry.ko ?? '');
          }
        }, 80);
      };
      const begin = async (): Promise<void> => {
        await startBattle(playerTeam, foeTeam, () => void finish());
        farm?.hide();
        watchEvents();
      };
      // 출전 선택 화면이 로딩을 가리고 있으면 로딩 막 없이 시작하고 화면을 닫는다
      // (막이 대사창을 덮어 진행이 막히던 전투 튜토리얼 문제를 피한다)
      const started = closePick ? begin().then(() => closePick?.()) : switchScreen(begin);
      void started.catch((error) => {
        window.clearInterval(watch);
        careerBattle = false;
        closePick?.();
        if (currentMap().key !== mapBefore.key) chooseMap(mapBefore);
        reject(error);
      });
    });
  }

  /** 스토리 재생기가 게임에 부탁하는 일들 (src/ui/story/storyRunner.ts StoryHost) */
  const storyHost: StoryHost = {
    preview: false,
    career: () => activeCareer,
    async commit(next) {
      const before = activeCareer;
      activeCareer = next;
      if (activeStore) await activeStore.save(next);
      if (!farm) return;
      farm.setHudState(hudStateOf(next));
      farm.setRanchAnimals(next.ranch?.animals ?? []);
      // 스토리 보상 가구·울타리 (2026-10-27)
      if (before?.decor !== next.decor) farm.setDecor(decorOf(next), next.player.money);
      if (before?.inventory !== next.inventory) farm.setPlayerFacilities(facilityStateOf(next));
      // 파티가 바뀌었을 때만 다시 세운다 (보상 포켓몬 등)
      const ids = (career: CareerSaveV1 | null) =>
        (career?.party ?? []).map((id) => `${id}:${career?.owned.find((mon) => mon.id === id)?.speciesKey ?? ''}`).join(',');
      if (ids(before) !== ids(next)) farm.refreshPartners(partyMons(next, rosterByKey));
    },
    byKey: () => rosterByKey,
    playerImage: () => {
      const portrait = activeCareer?.player.portrait;
      return portrait ? `${ASSET_BASE}ui/character/${portrait}-full.png` : activeCareer ? trainerImage(activeCareer) : null;
    },
    starter: (career) =>
      career.owned.find((mon) => mon.id === String(career.flags.starterId ?? '')) ??
      career.owned.find((mon) => mon.id === career.party[0]) ??
      career.owned[0] ??
      null,
    showHome: () => showHomeForStory(),
    async closeScreens() {
      await showHomeForStory();
    },
    homeIdle: () => homeIdleForStory(),
    async mapImageUrl(key) {
      const map = mapList().find((entry) => entry.key === key);
      if (!map) return null;
      await ensureMapImage(map);
      return `${ASSET_BASE}map/${encodeURIComponent(map.key)}.png`;
    },
    assetUrl: (path) => (/^(https?:|data:|blob:)/.test(path) ? path : `${ASSET_BASE}${path}`),
    bgm: (id) => {
      if (!id) return;
      if (id === 'stop') {
        sound.stopBgm();
        return;
      }
      // 스토리 전용 배경음에 아직 파일이 없으면 침묵 대신 목장 배경음 (2026-10-25)
      void sound.filesFor('bgm', id).then((files) => {
        void sound.playBgm(files.length > 0 || !id.startsWith('story-') ? id : 'home');
      });
    },
    bgmFade: (ms) => sound.fadeOutBgm(ms),
    sfx: (id) => {
      if (id) void sound.playSfx(id);
    },
    battle: (request, decorate) => storyBattle(request, decorate),
    clearBattle: () => clearStoryBattle(),
    async dayBanner(season, text, during) {
      void sound.playSfx('turn');
      await runDayTransition(season, text, during);
    },
    async nextDay(decorate) {
      const before = activeCareer;
      const store = activeStore;
      if (!before || !store) return;
      // 지금이 낮이든 밤이든 다음 날 낮으로 (밤에서 한 턴 넘기기와 같다)
      let next = advanceTime({ ...before, player: { ...before.player, period: '밤' } });
      const player = { ...next.player };
      delete player.dayLabel;
      next = decorate(withUpdatedAt({ ...next, player }));
      activeCareer = next;
      await store.save(next);
      await advanceDayTransition(before, next, store, async () => {
        await showHomeForStory();
        if (activeCareer) farm?.setHudState(hudStateOf(activeCareer));
      }, false);
    },
    async advanceTurn(decorate) {
      const before = activeCareer;
      const store = activeStore;
      if (!before || !store) return;
      const next = decorate(advanceTime(before));
      activeCareer = next;
      await store.save(next);
      if (dayChanged(before, next)) {
        await advanceDayTransition(before, next, store, async () => {
          await showHomeForStory();
        }, false);
      } else {
        farm?.setHudState(hudStateOf(next));
        void sound.playSfx('turn');
      }
    },
    async promotion(rank, promote, decorate) {
      const career = activeCareer;
      const store = activeStore;
      if (!career || !store) return;
      const previous = rankOf(career.player.rank);
      let next = promote
        ? withUpdatedAt({ ...career, player: { ...career.player, rank, promotedAt: absoluteDay(career) } })
        : career;
      next = decorate(next);
      activeCareer = next;
      await store.save(next);
      farm?.setHudState(hudStateOf(next));
      storyPromotionShown = rank;
      const info = RANK_TABLE[rank as StoryRank];
      const { PromotionPopup } = await import('./ui/promotionPopup');
      await new Promise<void>((resolve) => {
        const popup = new PromotionPopup(
          {
            previousRank: previous === rank ? '신규' : previous,
            rank,
            capacity: info.ranchCapacity,
            levelCap: info.levelCap,
            unlockedGroup: freeBattleUnlockedBy(rank),
            portrait: trainerImage(next),
            champion: rank === '챔피언',
          },
          () => {
            promotionPopup = null;
            resolve();
          },
        );
        promotionPopup = popup;
        popup.show();
      });
    },
    setRules(rules) {
      storyRules = { ...rules, safariSpecies: [...rules.safariSpecies] };
      if (inSafari) safariScreen?.setSafariExitLocked(rules.safariExitLocked);
      // 스토리가 판돈을 내 주는 동안은 카지노 하루 1회 잠금을 풀어 둔다 (아래 casinoOpenToday)
      refreshMenuLocks();
    },
    setFrozen(frozen) {
      storyFrozen = frozen;
      if (frozen) {
        farm?.setPaused(true);
        if (inSafari) safariScreen?.setPaused(true);
      } else {
        if (farm && !anyScreenOpen()) farm.setPaused(false);
        if (inSafari) safariScreen?.setPaused(false);
      }
    },
    on(event, listener) {
      let set = storyListeners.get(event);
      if (!set) {
        set = new Set();
        storyListeners.set(event, set);
      }
      set.add(listener);
      return () => set?.delete(listener);
    },
    log: (message) => console.warn(`[스토리] ${message}`),
  };

  /** 일정 창을 여는 중 (불러오는 사이 두 번 눌러 창이 두 개 뜨고, 한쪽 [나가기]가 안 먹던 문제, 2026-10-26) */
  let scheduleOpening = false;
  async function openSchedule(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    if (
      !current ||
      !home ||
      scheduleOpening ||
      scheduleScreen ||
      friendlyScreen ||
      battleLobby ||
      titleScreen ||
      resultScreen ||
      moveLearn ||
      evolvePanel ||
      safariLobby ||
      inSafari ||
      careerBattle
    ) {
      return;
    }
    home.setPaused(true);
    scheduleOpening = true;
    try {
      // 로딩 막을 쓰지 않고 바로 팝업을 띄운다 (2026-10-22 사용자 지시).
      // 봄·가을 친선전 상대 이름만 리그 데이터가 준비돼 있으면 바로 넣고, 없으면 뒤에서 채운다.
      const schedule = await import('./app/schedule');
      const season = seasonNameOf(current.player.season);
      let plans: import('./app/friendly').FriendlyWeekPlan[] = [];
      if ((season === '봄' || season === '가을') && leagueSettingsValue) {
        const friendly = await import('./app/friendly');
        plans = friendly.friendlySchedule(current, leagueSettingsValue, rosterByKey);
      }
      const { ScheduleScreen } = await import('./ui/scheduleScreen');
      const screen: import('./ui/scheduleScreen').ScheduleScreen = new ScheduleScreen({
        career: current,
        events: schedule.seasonEvents(current, plans),
        // 누른 그 창을 닫는다 (기록된 창이 달라도 닫히게)
        onExit: () => leaveSchedule(screen),
      });
      scheduleScreen = screen;
      screen.show();
      if ((season === '봄' || season === '가을') && !leagueSettingsValue) {
        void leagueSettings()
          .then(async (settings) => {
            const friendly = await import('./app/friendly');
            const filled = friendly.friendlySchedule(current, settings, rosterByKey);
            scheduleScreen?.setEvents(schedule.seasonEvents(current, filled));
          })
          .catch((error) => console.warn('일정의 친선전 상대를 불러오지 못했습니다', error));
      }
    } catch (error) {
      home.setPaused(false);
      console.error('일정 화면을 열지 못했습니다', error);
    } finally {
      scheduleOpening = false;
    }
  }

  function leaveSchedule(screen: import('./ui/scheduleScreen').ScheduleScreen | null = scheduleScreen): void {
    const home = farm;
    if (screen === scheduleScreen) scheduleScreen = null;
    screen?.close();
    home?.setPaused(false);
  }

  /** 운영 > 순위표: 5개 리그 탭 + 승점/순위 변동/최근 5경기 (A안). */
  async function openStandings(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    if (
      !current ||
      !home ||
      standingsScreen ||
      scheduleScreen ||
      friendlyScreen ||
      battleLobby ||
      titleScreen ||
      resultScreen ||
      moveLearn ||
      evolvePanel ||
      safariLobby ||
      inSafari ||
      careerBattle
    ) {
      return;
    }
    home.setPaused(true);
    try {
      const settings = await leagueSettings();
      const { StandingsScreen } = await import('./ui/standingsScreen');
      const screen = new StandingsScreen({
        career: current,
        settings,
        playerTrainer: {
          name: current.player.name || profile?.displayName || '나',
          image: trainerImage(current),
        },
        onExit: () => leaveStandings(),
      });
      standingsScreen = screen;
      screen.show();
    } catch (error) {
      home.setPaused(false);
      console.error('순위표를 열지 못했습니다', error);
    }
  }

  function leaveStandings(): void {
    const home = farm;
    const screen = standingsScreen;
    standingsScreen = null;
    screen?.close();
    home?.setPaused(false);
  }

  /** 배틀 > 프리배틀: 스카이 로비(난이도 → 출전 선택)를 연다. */
  // ---- 주간 뉴스 · 날씨 · 경제 (2026-10-22) ----

  /** 뉴스 팝업 뒤에 다른 화면이 떠 있는지 */
  function anyScreenOpen(): boolean {
    return Boolean(
      newsPopup ||
        explorationReturnPopup ||
        explorationReturnOpening ||
        earlyDischargePopup ||
        eggHatchPopup ||
        hatcheryScreen ||
        newsArchive ||
        battleLobby ||
        battleHub ||
        centerScreen ||
        safariUpgradeDialog ||
        resultScreen ||
        moveLearn ||
        evolvePanel ||
        safariLobby ||
        inSafari ||
        careerBattle ||
        trainingScreen ||
        partTimeScreen ||
        boxScreen ||
        bagScreen ||
        shopScreen ||
        pokemonListScreen ||
        explorationHub ||
        labScreen ||
        sponsorScreen ||
        leagueRosterScreen ||
        casinoLobby ||
        arenaScreen ||
        titleScreen ||
        friendlyScreen ||
        scheduleScreen ||
        standingsScreen ||
        onlineScreen ||
        onlineVsScreen ||
        factoryScreen,
    );
  }

  /** 훈련·아르바이트가 이번 주 날씨·경제를 쓰기 전에 확실히 만들어 둔다. */
  function prepareWeeklyEffects(): void {
    if (!activeCareer) return;
    const next = ensureWeeklyEconomy(ensureWeeklyWeather(activeCareer));
    if (next === activeCareer) return;
    activeCareer = next;
    void activeStore?.save(next).catch((error) => console.warn('주간 날씨·경제를 저장하지 못했습니다.', error));
  }

  /** 탐험 귀환 팝업은 뉴스가 먼저 뜬 뒤에 보여 준다. */
  function scheduleExplorationReturn(result: ExplorationReturn): void {
    if (!explorationReturnQueue.includes(result)) explorationReturnQueue.push(result);
    pendingExplorationReturn = explorationReturnQueue[0] ?? null;
    if (explorationReturnTimer) window.clearTimeout(explorationReturnTimer);
    explorationReturnTimer = window.setTimeout(() => maybeShowExplorationReturn(), 900);
  }

  function maybeShowExplorationReturn(): void {
    explorationReturnTimer = 0;
    const result = pendingExplorationReturn;
    if (!result) return;
    // 뉴스/다른 화면이 닫히고 목장으로 돌아올 때까지 기다린다 (뉴스 우선).
    if (
      !activeCareer ||
      !activeStore ||
      !farm ||
      !farm.isVisible() ||
      storyBusy() ||
      weeklyNewsScheduled ||
      newsPopup ||
      newsArchive ||
      anyScreenOpen()
    ) {
      explorationReturnTimer = window.setTimeout(() => maybeShowExplorationReturn(), 750);
      return;
    }
    explorationReturnQueue = explorationReturnQueue.filter((entry) => entry !== result);
    pendingExplorationReturn = explorationReturnQueue[0] ?? null;
    explorationReturnOpening = true;
    const mon = activeCareer.owned.find((entry) => entry.id === result.monId);
    const entry = mon ? rosterByKey.get(mon.speciesKey) : undefined;
    const portrait = mon && entry ? portraitUrl(entry, mon.shiny, mon.gender === 'female') : null;
    const home = farm;
    home.setPaused(true);
    void import('./ui/explorationReturnPopup')
      .then(({ ExplorationReturnPopup }) => {
        if (explorationReturnPopup) {
          explorationReturnOpening = false;
          return;
        }
        const popup = new ExplorationReturnPopup({
          monName: result.monName,
          portrait,
          kind: result.kind,
          itemId: result.itemId,
          grade: result.grade,
          candyId: result.candyId,
          candyQty: result.candyQty,
          egg: result.egg,
          early: result.early,
          onClose: () => {
            explorationReturnPopup = null;
            home.setPaused(false);
            // 같은 날 돌아온 다른 탐험이 있으면 이어서
            if (pendingExplorationReturn) scheduleExplorationReturn(pendingExplorationReturn);
          },
        });
        explorationReturnPopup = popup;
        explorationReturnOpening = false;
        popup.show();
      })
      .catch((error) => {
        explorationReturnOpening = false;
        console.warn('탐험 귀환 팝업을 열지 못했습니다.', error);
        home.setPaused(false);
      });
  }

  function queueHatcheryHatches(hatches: HatchedEgg[]): void {
    if (hatches.length === 0) return;
    pendingHatcheryHatches = [...pendingHatcheryHatches, ...hatches];
    scheduleEggHatchPopup();
  }

  /** 알 부화 팝업: 뉴스·탐험 귀환·조기 퇴원이 끝난 뒤 보여 준다. */
  function scheduleEggHatchPopup(): void {
    if (pendingHatcheryHatches.length === 0 || eggHatchPopup) return;
    if (eggHatchTimer) window.clearTimeout(eggHatchTimer);
    eggHatchTimer = window.setTimeout(() => maybeShowEggHatchPopup(), 900);
  }

  function maybeShowEggHatchPopup(): void {
    eggHatchTimer = 0;
    const current = activeCareer;
    if (!current || !activeStore || pendingHatcheryHatches.length === 0) return;
    if (
      !farm ||
      !farm.isVisible() ||
      storyBusy() ||
      weeklyNewsScheduled ||
      newsPopup ||
      newsArchive ||
      (pendingExplorationReturn || explorationReturnOpening) ||
      explorationReturnPopup ||
      earlyDischargePopup ||
      (current.pendingEarlyDischarges ?? []).length > 0 ||
      (current.pendingNormalDischarges ?? []).length > 0 ||
      anyScreenOpen()
    ) {
      eggHatchTimer = window.setTimeout(() => maybeShowEggHatchPopup(), 750);
      return;
    }
    const batch = pendingHatcheryHatches;
    const mons = batch.flatMap((hatched) => {
      const mon = current.owned.find((entry) => entry.id === hatched.monId);
      if (!mon) return [];
      const entry = rosterByKey.get(mon.speciesKey);
      return [
        {
          id: mon.id,
          name: mon.nickname || entry?.ko || hatched.name,
          portrait: entry ? portraitUrl(entry, mon.shiny, mon.gender === 'female') : null,
          ivCount: hatched.ivCount,
          shiny: mon.shiny,
        },
      ];
    });
    if (mons.length === 0) {
      pendingHatcheryHatches = pendingHatcheryHatches.filter((entry) => !batch.includes(entry));
      scheduleEggHatchPopup();
      return;
    }
    const home = farm;
    home.setPaused(true);
    void import('./ui/eggHatchPopup')
      .then(({ EggHatchPopup }) => {
        if (eggHatchPopup) return;
        const popup = new EggHatchPopup({
          mons,
          onClose: () => {
            eggHatchPopup = null;
            home.setPaused(false);
            pendingHatcheryHatches = pendingHatcheryHatches.filter((entry) => !batch.includes(entry));
            scheduleEggHatchPopup();
          },
        });
        eggHatchPopup = popup;
        popup.show();
      })
      .catch((error) => {
        console.warn('알 부화 팝업을 열지 못했습니다.', error);
        home.setPaused(false);
        pendingHatcheryHatches = pendingHatcheryHatches.filter((entry) => !batch.includes(entry));
      });
  }

  /** 퇴원 팝업: 뉴스·탐험 귀환이 끝나고 목장으로 돌아오면 보여 준다. */
  function scheduleEarlyDischargePopup(): void {
    const current = activeCareer;
    if (
      !current ||
      earlyDischargePopup ||
      ((current.pendingNormalDischarges ?? []).length === 0 &&
        (current.pendingEarlyDischarges ?? []).length === 0)
    ) {
      return;
    }
    if (earlyDischargeTimer) window.clearTimeout(earlyDischargeTimer);
    earlyDischargeTimer = window.setTimeout(() => maybeShowEarlyDischargePopup(), 900);
  }

  function maybeShowEarlyDischargePopup(): void {
    earlyDischargeTimer = 0;
    const current = activeCareer;
    if (!current || !activeStore) return;
    const normal = current.pendingNormalDischarges ?? [];
    const early = current.pendingEarlyDischarges ?? [];
    const kind: 'early' | 'normal' = normal.length > 0 ? 'normal' : 'early';
    const pending = kind === 'normal' ? normal : early;
    if (pending.length === 0) return;
    if (
      !farm ||
      !farm.isVisible() ||
      storyBusy() ||
      weeklyNewsScheduled ||
      newsPopup ||
      newsArchive ||
      (pendingExplorationReturn || explorationReturnOpening) ||
      explorationReturnPopup ||
      anyScreenOpen()
    ) {
      earlyDischargeTimer = window.setTimeout(() => maybeShowEarlyDischargePopup(), 750);
      return;
    }
    const ids = [...new Set(pending)];
    const mons = ids.flatMap((id) => {
      const mon = current.owned.find((entry) => entry.id === id);
      if (!mon) return [];
      const entry = rosterByKey.get(mon.speciesKey);
      return [
        {
          id,
          name: mon.nickname || entry?.ko || '포켓몬',
          portrait: entry ? portraitUrl(entry, mon.shiny, mon.gender === 'female') : null,
        },
      ];
    });
    if (mons.length === 0) {
      void clearPendingDischarges(kind, ids);
      return;
    }
    const home = farm;
    home.setPaused(true);
    void import('./ui/earlyDischargePopup')
      .then(({ EarlyDischargePopup }) => {
        if (earlyDischargePopup) return;
        const popup = new EarlyDischargePopup({
          mons,
          kind,
          onClose: () => {
            earlyDischargePopup = null;
            home.setPaused(false);
            void clearPendingDischarges(kind, ids);
          },
        });
        earlyDischargePopup = popup;
        popup.show();
      })
      .catch((error) => {
        console.warn('조기 퇴원 팝업을 열지 못했습니다.', error);
        home.setPaused(false);
      });
  }

  async function clearPendingDischarges(kind: 'early' | 'normal', ids: string[]): Promise<void> {
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) return;
    const remove = new Set(ids);
    const pending =
      (kind === 'normal' ? current.pendingNormalDischarges : current.pendingEarlyDischarges) ?? [];
    const remaining = pending.filter((id) => !remove.has(id));
    if (remaining.length === pending.length) return;
    const next = withUpdatedAt(
      kind === 'normal'
        ? { ...current, pendingNormalDischarges: remaining }
        : { ...current, pendingEarlyDischarges: remaining },
    );
    activeCareer = next;
    try {
      await store.save(next);
    } catch (error) {
      console.warn('퇴원 알림 상태를 저장하지 못했습니다.', error);
    }
    if (
      (next.pendingNormalDischarges ?? []).length > 0 ||
      (next.pendingEarlyDischarges ?? []).length > 0
    ) {
      scheduleEarlyDischargePopup();
    }
  }

  /** 날짜 전환 뒤 목장이 보이면 잠깐 뒤에 이번 주 뉴스를 띄운다. */
  function scheduleWeeklyNews(): void {
    if (newsTimer) window.clearTimeout(newsTimer);
    weeklyNewsScheduled = true;
    newsTimer = window.setTimeout(() => {
      newsTimer = 0;
      void maybeShowWeeklyNews();
    }, 350);
  }

  async function maybeShowWeeklyNews(): Promise<void> {
    // 스토리가 재생 중이거나 고르는 중이면 끝날 때까지 미룬다 (weeklyNewsScheduled 를 그대로 두어 다른 팝업도 뉴스 뒤에 선다)
    if (storyBusy()) {
      if (newsTimer) window.clearTimeout(newsTimer);
      newsTimer = window.setTimeout(() => {
        newsTimer = 0;
        void maybeShowWeeklyNews();
      }, 600);
      return;
    }
    try {
      if (!activeCareer || !activeStore || !farm || !farm.isVisible()) return;
      if (newsPopup || newsArchive || anyScreenOpen()) return;
      const settings = await leagueSettings();
      const before = activeCareer;
      const next = ensureWeeklyNews(before, settings, rosterByKey);
      if (next !== before) {
        activeCareer = next;
        await activeStore.save(next);
      }
      if (newsPopup || newsArchive || anyScreenOpen()) return;
      const items = unseenNews(next);
      if (items.length > 0) showNewsPopup(items, '이번 주 뉴스', true);
    } catch (error) {
      console.warn('주간 뉴스를 불러오지 못했습니다.', error);
    } finally {
      weeklyNewsScheduled = false;
    }
  }

  function showNewsPopup(items: NewsItem[], kicker: string, markSeenOnClose: boolean): void {
    if (newsPopup || items.length === 0) return;
    const home = farm;
    home?.setPaused(true);
    const popup = new NewsPopup({
      items,
      kicker,
      onClose: () => {
        newsPopup = null;
        if (markSeenOnClose && activeCareer) {
          const next = markNewsSeen(activeCareer);
          activeCareer = next;
          void activeStore?.save(next).catch((error) => console.warn('뉴스 확인 상태를 저장하지 못했습니다.', error));
        }
        home?.setPaused(false);
        // 뉴스를 닫은 뒤에만 나오는 스토리가 있으면 이어서 (훈련 튜토리얼: 봄 1일 뉴스 뒤, 2026-10-26)
        if (markSeenOnClose) void maybeStartStory();
      },
    });
    newsPopup = popup;
    popup.show();
  }

  async function openNewsArchive(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    if (!current || !home || newsArchive || newsPopup || anyScreenOpen()) return;
    home.setPaused(true);
    // 운영 > 뉴스를 연 것도 이번 주 뉴스를 본 것으로 친다(닫은 뒤 팝업이 또 뜨지 않게).
    const seen = markNewsSeen(current);
    if (seen !== current) {
      activeCareer = seen;
      void activeStore?.save(seen).catch((error) => console.warn('뉴스 확인 상태를 저장하지 못했습니다.', error));
    }
    try {
      const { NewsArchive } = await import('./ui/newsArchive');
      const screen = new NewsArchive({
        career: current,
        onClose: () => {
          newsArchive = null;
          home.setPaused(false);
        },
      });
      newsArchive = screen;
      screen.show();
    } catch (error) {
      home.setPaused(false);
      console.error('뉴스 목록을 열지 못했습니다.', error);
    }
  }

  /** 배틀 버튼 → 팝업(프리배틀·타이틀매치 카드 + 업그레이드) (2026-10-23). */
  async function openBattleHub(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || battleHub || anyScreenOpen() || careerBattle) return;
    const { BattleHub } = await import('./ui/battleHub');
    const hub = new BattleHub({
      career: current,
      onSave: async (next) => {
        await store.save(next);
        activeCareer = next;
        home.setHudState(hudStateOf(next));
      },
      onFree: () => {
        battleHub = null;
        void openBattleLobby();
      },
      onTitle: () => {
        battleHub = null;
        void openTitleMatch();
      },
      onClose: () => {
        battleHub = null;
        if (!careerBattle && !resultScreen) home.setPaused(false);
      },
    });
    battleHub = hub;
    home.setPaused(true);
    hub.show();
  }

  async function openBattleLobby(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    if (!current || !home || battleLobby || resultScreen || moveLearn || evolvePanel || safariLobby || inSafari || careerBattle) return;
    const lobby = new BattleLobby({
      party: partyMons(current, rosterByKey),
      byKey: rosterByKey,
      unlockedGroups: FREE_BATTLE_GROUPS.map((group) => group.id).filter((group) => battleGroupUnlocked(current, group)),
      onChangeTactics: async (monId, tactics) => {
        await saveOwnedTactics(monId, tactics);
      },
      onStart: (tier, ids) => startFreeBattle(tier, ids),
      onClose: () => {
        battleLobby = null;
        if (!careerBattle && !resultScreen) home.setPaused(false);
      },
    });
    battleLobby = lobby;
    home.setPaused(true);
    lobby.show();
  }

  /** 로비에서 고른 파티로 프리배틀을 시작한다. 야생도 같은 수만큼 나온다. */
  async function startFreeBattle(tier: FreeBattleTier, ids: string[]): Promise<void> {
    void sound.playBgm('free-battle');
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store) throw new Error('세이브를 찾지 못했습니다.');
    // 목장이 배틀 화면보다 먼저 열렸을 수 있다 (로그인 화면에서 바로 들어온 경우).
    await battleReady;
    const selected = ids
      .map((id) => current.owned.find((mon) => mon.id === id))
      .filter((mon): mon is OwnedPokemon => Boolean(mon));
    if (selected.length !== ids.length || selected.length === 0) {
      throw new Error('출전할 포켓몬을 찾지 못했습니다.');
    }
    const wilds: WildOpponent[] = rollWildTeam([...rosterByKey.values()], selected.length, tier);
    const playerTeam: TeamPick = {
      members: selected.map((mon) => pickOf(mon)),
      control: 'manual',
      autoSend: false,
      mega: 'select',
    };
    const wildTeam: TeamPick = {
      members: wilds.map((wild) => pickOf(wild.owned)),
      control: 'ai',
      autoSend: true,
      mega: 'auto',
      // 야생은 스스로 교체하지 않는다 (사용자 지시 2026-10-21)
      noSwitch: true,
    };
    // 프리배틀 전용 맵 목록이 있으면 시작할 때마다 하나를 무작위로 고른다.
    const pickedMap = await pickFreeBattleMap();
    if (pickedMap && pickedMap.key !== currentMap().key) {
      freeBattleMapRestore = currentMap();
      chooseMap(pickedMap);
    }
    careerBattle = true;
    try {
      // 로딩 막 뒤에서 배틀을 세우고 목장을 숨긴다 (로비는 막 뒤에서 닫힌다)
      await switchScreen(async () => {
        await startBattle(playerTeam, wildTeam, () => {
          void finishFreeBattle(wilds, current, ids, store);
        });
        home.hide();
      });
    } catch (error) {
      careerBattle = false;
      if (freeBattleMapRestore) {
        chooseMap(freeBattleMapRestore);
        freeBattleMapRestore = null;
      }
      throw error;
    }
  }

  /**
   * 배틀이 끝나면 경험치·레벨업·기술 대기열을 세이브에 반영하고 결과 창을 띄운다.
   * 확인을 누르면 결과 창을 닫고 목장으로 돌아간다.
   */
  async function finishFreeBattle(
    wilds: WildOpponent[],
    snapshot: CareerSaveV1,
    ids: string[],
    store: CareerStore,
  ): Promise<void> {
    if (resultScreen) return;
    const winner = game?.winnerSide ?? null;
    const won = winner === 0;
    const draw = winner === null;
    // 배틀 중에 바꾼 배속도 activeCareer 에 들어 있으므로, 그 최신 세이브를 기준으로 보상을 계산한다.
    const result = applyBattleResult(
      withCritEvolution(activeCareer ?? snapshot),
      rosterByKey,
      ids,
      wilds,
      won,
      battleExpMultiplier(activeCareer ?? snapshot),
      draw ? 0 : won ? FRIENDSHIP_WIN : -FRIENDSHIP_LOSS,
    );
    // 배틀 참여 3마리 피로도 +10 (체력 배분 업그레이드로 감소) + 부상 판정 (행동 전 피로도 기준).
    result.career = applyActionFatigue(
      result.career,
      ids,
      battleFatigueCost(activeCareer ?? snapshot),
      // 스토리 예외 규칙: 튜토리얼 프리배틀은 부상이 절대 없다 (2026-10-25)
      storyRules.noInjury ? () => 1 : Math.random,
    ).career;
    // 배틀 한 판 = 행동 한 번: 낮 → 황혼 → 밤 → 다음 날 낮 (승패와 상관없이). 마지막 날(14일) 밤을 넘기면 다음 계절 1일.
    result.career = advanceTime(result.career);
    activeCareer = result.career;
    let saved = false;
    let saveError = '';
    try {
      // 배속 버튼으로 예약된 저장이 있으면 먼저 끝낸다 (결과 저장이 그 뒤를 잇게).
      await battleSpeedSave;
      await store.save(result.career);
      saved = true;
    } catch (error) {
      console.error('배틀 결과를 저장하지 못했습니다', error);
      saveError = error instanceof Error ? error.message : '배틀 결과를 저장하지 못했습니다.';
    }
    void sound.playSfx(result.rows.some((row) => row.afterLevel > row.beforeLevel) ? 'level-up' : won ? 'success' : 'defeat');
    if (won) void sound.playBgm('victory');
    const screen = new BattleResultScreen({
      win: won,
      draw,
      wilds,
      rows: result.rows,
      totalGain: result.totalGain,
      byKey: rosterByKey,
      saveError,
      onConfirm: async () => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        // 처음 저장이 실패했으면 여기서 다시 시도한다. 성공한 뒤에는 클라우드 재전송으로 막지 않는다.
        if (!saved) {
          await store.save(activeCareer);
          saved = true;
        }
        // 날짜가 바뀌었으면 전환 연출 + CPU 리그 시뮬, 아니면 기존 로딩 막 뒤에서 목장 복귀
        // 원래 맵으로 되돌리기는 막이 덮인 뒤에 (결과 창 뒤로 맵이 바뀌어 보이던 문제, 2026-10-26)
        const mapRestore = freeBattleMapRestore;
        freeBattleMapRestore = null;
        const after = activeCareer;
        void sound.playBgm('home');
        await advanceDayTransition(snapshot, after, store, () => {
          if (mapRestore) chooseMap(mapRestore);
          careerBattle = false;
          game = null;
          fx.reset();
          resultScreen = null;
          if (farm) {
            const latest = activeCareer ?? after;
            farm.refreshPartners(partyMons(latest, rosterByKey));
            farm.setHudState(hudStateOf(latest));
            farm.show();
            farm.setPaused(false);
          }
        });
        emitStory('free-battle-done', won ? 'win' : draw ? 'draw' : 'lose');
      },
    });
    resultScreen = screen;
    screen.show();
  }

  /** 레벨업 기술이 쌓인 포켓몬의 전구 말풍선 → 기술 배우기/교체 창. */
  function openMoveLearn(owned: OwnedPokemon): void {
    const currentCareer = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!currentCareer || !home || !store || moveLearn || evolvePanel || safariLobby || inSafari || battleLobby || resultScreen || careerBattle) return;
    const entry = rosterByKey.get(owned.speciesKey);
    const current = currentCareer.owned.find((mon) => mon.id === owned.id);
    if (!entry || !current) return;
    const normalized = normalizeOwned(current, entry);
    if ((normalized.pendingMoves ?? []).length === 0) return;
    const panel = new MoveLearnPanel({
      mon: normalized,
      entry,
      onLearn: async (moveId, replaceIndex) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = learnPendingMove(activeCareer, rosterByKey, owned.id, moveId, replaceIndex);
        if (next !== activeCareer) {
          await store.save(next);
          activeCareer = next;
        }
        const updated = activeCareer.owned.find((mon) => mon.id === owned.id);
        if (!updated) throw new Error('포켓몬을 찾지 못했습니다.');
        const refreshed = normalizeOwned(updated, entry);
        home.updateOwned(refreshed);
        return refreshed;
      },
      onDiscard: async (moveId) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = discardPendingMove(activeCareer, owned.id, moveId);
        if (next !== activeCareer) {
          await store.save(next);
          activeCareer = next;
        }
        const updated = activeCareer.owned.find((mon) => mon.id === owned.id);
        if (!updated) throw new Error('포켓몬을 찾지 못했습니다.');
        const refreshed = normalizeOwned(updated, entry);
        home.updateOwned(refreshed);
        return refreshed;
      },
      onClose: (later) => {
        moveLearn = null;
        if (!careerBattle) home.setPaused(false);
        // '나중에': 전구 말풍선을 내리고 오른쪽 전구 목록에만 남긴다.
        if (later) void snoozeAndRefresh(owned.id, 'learn');
      },
    });
    moveLearn = panel;
    home.setPaused(true);
    panel.show();
  }

  /**
   * 외출 > 사파리존: 맵 목록 창(가격 오름차순, 해금·입장). 입장하면 사파리 화면으로 가고, [퇴장]할 때 턴을 한 번 쓴다.
   * 야생 10마리는 들어갈 때마다 새로 뽑는다 (src/app/safari.ts). [퇴장]하면 목장으로 돌아온다.
   */
  async function openSafariUpgrade(): Promise<void> {
    if (!activeCareer || !activeStore || safariUpgradeDialog) return;
    const { UpgradeDialog } = await import('./ui/upgradeDialog');
    const levels = () => ({
      balls: safariLevel(activeCareer!, 'balls'),
      ballTier: safariLevel(activeCareer!, 'ballTier'),
      habitat: safariLevel(activeCareer!, 'habitat'),
      friendly: safariLevel(activeCareer!, 'friendly'),
    });
    const dialog = new UpgradeDialog({
      title: '사파리존 업그레이드',
      categories: SAFARI_UPGRADE_CATEGORIES,
      levels: levels(),
      money: activeCareer.player.money,
      onBuy: async (id) => {
        if (!activeCareer || !activeStore) return null;
        const next = buySafariUpgrade(activeCareer, id as SafariUpgradeId);
        if (!next) return null;
        activeCareer = next;
        farm?.setHudState(hudStateOf(next));
        await activeStore.save(next);
        safariLobby?.setCareer(next);
        return { levels: levels(), money: next.player.money };
      },
      onClose: () => {
        safariUpgradeDialog = null;
      },
    });
    safariUpgradeDialog = dialog;
    dialog.show();
  }

  async function openSafariLobby(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || battleLobby || resultScreen || moveLearn || evolvePanel || safariLobby || inSafari || careerBattle) {
      return;
    }
    home.setPaused(true);
    let maps: SafariMap[];
    let Lobby: typeof import('./ui/safariLobby').SafariLobby;
    try {
      [maps, { SafariLobby: Lobby }] = await Promise.all([loadSafariMaps(), import('./ui/safariLobby')]);
    } catch (error) {
      console.error('사파리존을 열지 못했습니다', error);
      home.setPaused(false);
      return;
    }
    const lobby = new Lobby({
      maps,
      career: activeCareer ?? current,
      onUnlock: async (map) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = unlockSafari(activeCareer, map);
        if (!next) throw new Error('돈이 모자라거나 이미 열린 맵입니다.');
        await store.save(next);
        activeCareer = next;
        home.setHudState(hudStateOf(next));
        return next;
      },
      onEnter: async (map) => {
        await enterSafari(map);
      },
      onUpgrade: () => void openSafariUpgrade(),
      onClose: () => {
        safariLobby = null;
        if (!inSafari) home.setPaused(false);
      },
    });
    safariLobby = lobby;
    lobby.show();
  }

  /**
   * 사파리 맵에 들어간다: 야생 10마리 → 목장을 숨기고 사파리 화면.
   * 시간은 아직 흐르지 않는다 — 낮에 들어가면 안에서도 낮 조명이다. 턴은 [퇴장]할 때 쓴다 (leaveSafari).
   */
  async function enterSafari(map: SafariMap): Promise<void> {
    const home = farm;
    const store = activeStore;
    if (!activeCareer || !home || !store) throw new Error('세이브를 찾지 못했습니다.');
    // 스토리 예외 규칙: 들어갈 수 있는 맵이 정해져 있으면 다른 맵은 열지 않는다
    if (storyRules.safariMap && map.id !== storyRules.safariMap) return;
    const now = activeCareer;
    const roster = [...rosterByKey.values()];
    // 스토리 예외 규칙: 출현 종 고정 (튜토리얼 이브이·파치리스·귀뚤뚜기·우파·총어). 수치는 기본 사파리처럼 무작위
    const mons = storyRules.safariSpecies.length > 0
      ? rollSafariFixed(rosterByKey, storyRules.safariSpecies, now.player.rank)
      : rollSafariMons(roster, map, now.player.rank, safariSpawnCount(now));
    if (!safariScreen) {
      const { DevHomeScreen: Screen } = await import('./ui/devHomeScreen');
      await loadCatchRules();
      safariScreen = new Screen({
        mode: 'safari',
        onExit: () => void leaveSafari(),
        // 이미 도감에 있는 종은 정보창 이름 옆에 몬스터볼 (2026-11-08)
        isCaught: (speciesKey) => (activeCareer ? caughtSpecies(activeCareer).has(speciesKey) : false),
        safariConfig: {
          ballType: safariBallType(now),
          ballCount: safariBallCount(now),
          fleeReduction: safariFleeReduction(now),
        },
        // 잡았다: 목장(등급별 수용량) 또는 박스에 넣고 바로 저장한다
        onCaught: async (owned) => {
          const entry = rosterByKey.get(owned.speciesKey);
          if (!activeCareer || !entry) throw new Error('세이브를 찾지 못했습니다.');
          const result = addCaught(activeCareer, owned, entry);
          activeCareer = result.career;
          try {
            await activeStore?.save(result.career);
          } catch (error) {
            console.error('잡은 포켓몬을 저장하지 못했습니다', error);
          }
          return result.place;
        },
      });
      safariScreen.setRoster(roster);
    }
    const screen = safariScreen;
    // 업그레이드는 들어갈 때마다 새로 읽는다 (화면을 다시 쓰므로 만들 때 한 번만 넣으면 새로고침 전까지 옛 수치였다)
    screen.catchUi?.configure({
      ballType: safariBallType(now),
      ballCount: safariBallCount(now),
      fleeReduction: safariFleeReduction(now),
    });
    // 로딩 막 뒤에서 목장을 숨기고 사파리를 세운다 (맵 목록 창은 막 뒤에서 닫힌다)
    await switchScreen(() => {
      safariLobby = null;
      inSafari = true;
      home.hide();
      screen.enterSafari({ key: map.id, image: safariMapImage(map) }, mons.map((mon) => mon.owned), periodOf(now.player));
      // 스토리 예외 규칙: 첫 포획 확정 · 퇴장 잠금 (enterSafari 가 퇴장 잠금을 풀었으므로 그 뒤에 건다)
      if (screen.catchUi) screen.catchUi.forceNextCatch = storyRules.safariFirstCatch;
      screen.setSafariExitLocked(storyRules.safariExitLocked);
      screen.show();
    });
    void sound.playBgm('safari');
    if (mons.some((mon) => mon.owned.shiny)) void sound.playSfx('shiny');
  }

  /**
   * [퇴장]: 턴을 한 번 쓰고(낮 → 황혼 …, 사용자 결정 2026-10-20: 들어갔다 나오는 한 번 = 1턴, 나올 때 넘어간다)
   * 저장한 뒤 사파리 화면을 숨기고 목장으로. 목장 HUD·조명은 넘어간 때를 보여 준다.
   * (사파리 안에서 창을 닫으면 턴은 쓰이지 않는다.)
   */
  async function leaveSafari(): Promise<void> {
    if (!inSafari) return;
    inSafari = false;
    void sound.playBgm('home');
    const showFarm = (): void => {
      safariScreen?.hide();
      if (farm && activeCareer) {
        farm.setHudState(hudStateOf(activeCareer));
        // 사파리에서 잡은 포켓몬이 목장에 서도록 다시 세운다
        farm.refreshPartners(partyMons(activeCareer, rosterByKey));
        farm.show();
      }
    };
    if (activeCareer && activeStore) {
      const before = activeCareer;
      const next = advanceTime(activeCareer);
      activeCareer = next;
      try {
        await activeStore.save(next);
      } catch (error) {
        console.error('사파리 퇴장 시간을 저장하지 못했습니다', error);
      }
      // 날짜가 넘어갔으면 전환 연출 + 그날 CPU 리그 경기, 아니면 기존 로딩 막
      await advanceDayTransition(before, next, activeStore, showFarm);
      return;
    }
    // 로딩 막 뒤에서 사파리를 숨기고 목장을 다시 세운다
    await switchScreen(showFarm);
  }

  /**
   * 포켓몬 > 박스: 목장(왼쪽 줄)과 박스(6×5, 차면 늘어남)를 오가며 끌어 옮긴다. 옮길 때마다 저장하고,
   * 닫으면 목장 포켓몬을 새 목록으로 다시 세운다 (src/ui/boxScreen.ts, 규칙 src/app/boxStorage.ts).
   */
  async function openBoxScreen(): Promise<void> {
    const home = farm;
    const store = activeStore;
    if (!activeCareer || !home || !store || boxScreen || trainingScreen || partTimeScreen || battleLobby || resultScreen || moveLearn || evolvePanel || safariLobby || inSafari || careerBattle) {
      return;
    }
    const { BoxScreen: Screen } = await import('./ui/boxScreen');
    home.setPaused(true);
    const screen = new Screen({
      career: activeCareer,
      byKey: rosterByKey,
      onChange: async (next) => {
        await store.save(next);
        activeCareer = next;
      },
      onClose: (next) => {
        boxScreen = null;
        activeCareer = next;
        home.refreshPartners(partyMons(next, rosterByKey));
        home.setPaused(false);
      },
    });
    boxScreen = screen;
    await screen.show();
  }

  /** 도감 (2026-10-29): 모든 포켓몬을 도감 번호순으로, 잡아 본 것 표시·검색·타입·진화 조건. 보기만 하는 화면 */
  let dexOpen = false;
  async function openDex(): Promise<void> {
    const home = farm;
    const store = activeStore;
    const current = activeCareer;
    if (!current || !home || dexOpen) return;
    dexOpen = true;
    try {
      const { DexScreen } = await import('./ui/dexScreen');
      // 저장된 기록(놓아주거나 진화해 지금은 없는 포켓몬 포함) + 지금 가진 것
      const saved = await store?.load(0).catch(() => null);
      const caught = new Set(withLowerStages([...(saved?.dex ?? []), ...caughtSpecies(current)]));
      home.setPaused(true);
      const screen = new DexScreen({
        byKey: rosterByKey,
        caught,
        onClose: () => {
          dexOpen = false;
          home.setPaused(false);
        },
      });
      screen.show();
    } catch (error) {
      dexOpen = false;
      console.error('도감을 열지 못했습니다', error);
    }
  }

  // ---- 온라인 리그 (2026-10-30, 홈 HUD 도감 밑 아이콘 · src/app/onlineLeague.ts · src/ui/onlineLeagueScreen.ts) ----
  // 턴·피로도·부상·경험치를 쓰지 않는다. 로스터는 서버에 올린 사본(Lv.50)으로 싸우고, 세이브에는 시리즈 진행·보상 표시·로스터 id 만 남긴다.

  /** 브레이브 트레이너(챔피언 포함)부터. 그 전에는 HUD 아이콘이 흑백 */
  function onlineLeagueReached(career: CareerSaveV1 | null): boolean {
    return Boolean(career) && RANKS.indexOf(rankOf(career!.player.rank)) >= RANKS.indexOf('브레이브');
  }

  /** 온라인 리그 화면을 연다. 브레이브 트레이너 전·게스트면 안내만 띄운다. */
  async function openOnlineLeague(notice = '', initialTab: 'challenge' | 'friendly' = 'challenge'): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || onlineScreen || onlineOpening || anyScreenOpen()) return;
    onlineOpening = true;
    try {
      const [ol, rules, screenModule, avatar, friendlyModule] = await Promise.all([
        import('./app/onlineLeague'),
        import('./app/onlineLeagueRules'),
        import('./ui/onlineLeagueScreen'),
        import('./ui/avatarPicker'),
        import('./app/friendlyLeague'),
      ]);
      const fake = ol.fakeOnlineLeague();
      const lock = ol.onlineLeagueLock(current, fake ? fake.signedIn : Boolean(profile));
      const api = ol.onlineLeagueApi();
      const friendlyApi = friendlyModule.friendlyLeagueApi();
      if (lock || !api || !friendlyApi) {
        const { alertSky } = await import('./ui/skyDialog');
        await alertSky(lock ?? '지금은 온라인 리그 서버에 연결할 수 없습니다.', document.body);
        return;
      }
      // 매칭 3순위 CPU: 미리 넣은 가상 플레이어 30명 (data/online_cpu.json, scripts/online-cpu.cjs)
      const [data, special, emotions, cpus] = await Promise.all([
        rules.loadOnlineLeague(ASSET_BASE),
        rules.loadSpecialSpecies(ASSET_BASE),
        avatar.loadPortraitEmotions(),
        ol.loadOnlineCpus(ASSET_BASE),
      ]);
      home.setPaused(true);
      const screen = new screenModule.OnlineLeagueScreen({
        api,
        career: () => activeCareer ?? current,
        byKey: rosterByKey,
        config: (season) => rules.seasonConfigFor(data, season),
        special,
        emotions,
        cpus,
        playerName: current.player.name || profile?.displayName || '트레이너',
        notice,
        initialTab,
        friendlyApi,
        onRosterSaved: async (ids, season) => {
          if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
          activeCareer = ol.withOnlineRoster(activeCareer, season, ids);
          await store.save(activeCareer);
        },
        onOpenSeries: async (match, team) => {
          screen.close();
          await showOnlineVs(match, team);
        },
        onOpenFriendlySeries: async (series, team) => {
          screen.close();
          await showFriendlyVs(series, team);
        },
        onFriendlySeriesChange: async (series) => {
          if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
          activeCareer = friendlyModule.withFriendlySeries(activeCareer, series);
          await store.save(activeCareer);
        },
        onClaim: (claim, config) => claimOnlineReward(claim, config),
        onRewardFix: (minGames) => applyOnlineRewardFixes(api, minGames),
        onClose: () => {
          onlineScreen = null;
          if (!careerBattle) home.setPaused(false);
        },
      });
      onlineScreen = screen;
      await screen.show();
    } catch (error) {
      console.error('온라인 리그를 열지 못했습니다', error);
      if (!onlineScreen) home.setPaused(false);
    } finally {
      onlineOpening = false;
    }
  }

  // ---- 배틀팩토리 (2026-10-31, 온라인 리그 아래 HUD 아이콘) ----
  const FACTORY_BGM = 'final-select/96. Battle_ _Champion Cup _ Switching Pokémon_.mp3';
  async function openFactory(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || factoryScreen || factoryOpening || anyScreenOpen()) return;
    factoryOpening = true;
    try {
      const [screenModule, apiModule, domain] = await Promise.all([
        import('./ui/factoryScreen'),
        import('./app/factoryApi'),
        import('./app/factory'),
      ]);
      const api = apiModule.factoryApi();
      home.setPaused(true);
      home.hide();
      const screen = new screenModule.FactoryScreen({
        career: () => activeCareer ?? current,
        byKey: rosterByKey,
        roster: [...rosterByKey.values()],
        api,
        signedIn: Boolean(profile) || Boolean(apiModule.fakeFactoryApi()),
        playerName: current.player.name || profile?.displayName || '트레이너',
        playerImage: trainerImage(current),
        onSave: async (state) => {
          if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
          const next = domain.withFactory(activeCareer, state);
          activeCareer = next;
          await store.save(next);
        },
        onBattle: (team, opponent, streak) => startFactoryBattle(team, opponent, streak),
        onExit: () => {
          factoryScreen?.close();
          factoryScreen = null;
          home.show();
          if (!careerBattle) home.setPaused(false);
          void sound.playBgm('home');
        },
      });
      factoryScreen = screen;
      screen.show();
      void sound.playBgm(FACTORY_BGM);
    } catch (error) {
      console.error('배틀팩토리를 열지 못했습니다', error);
      home.setPaused(false);
    } finally {
      factoryOpening = false;
    }
  }

  /** 게스트 세이브를 구글 계정으로 옮긴 직후 최고 연승·최종 3마리를 랭킹에 올린다. */
  async function syncFactoryBestToServer(): Promise<void> {
    const current = activeCareer;
    if (!current) return;
    try {
      const [domain, apiModule] = await Promise.all([import('./app/factory'), import('./app/factoryApi')]);
      const state = domain.factoryOf(current);
      if (state.best <= 0) return;
      const api = apiModule.factoryApi();
      if (!api) return;
      const remote = await api.status();
      if (!remote.record || state.best > remote.record.best) {
        await api.importBest(
          current.player.name || profile?.displayName || '트레이너',
          state.best,
          state.bestAt ?? new Date().toISOString(),
          state.bestTeam ?? [],
        );
      }
    } catch (error) {
      console.warn('배틀팩토리 기록을 서버에 올리지 못했습니다', error);
    }
  }
  /** 배틀팩토리 한 판. 결과만 돌려주고 세이브·연승·교체는 FactoryScreen 이 맡는다. */
  async function startFactoryBattle(
    team: OwnedPokemon[],
    opponent: OwnedPokemon[],
    streak: number,
  ): Promise<'W' | 'L' | 'D'> {
    await battleReady;
    // 연승 구간별 배틀장: 이 게임의 '주니어 리그' 맵이 몬스터볼 리그 배경이다 (2026-10-31).
    const mapKey =
      streak >= 50
        ? '브레이브 리그'
        : streak >= 40
          ? '마스터 리그'
          : streak >= 30
            ? '하이퍼 리그'
            : streak >= 20
              ? '슈퍼 리그'
              : streak >= 10
                ? '주니어 리그'
                : '기본';
    const targetMap = mapList().find((map) => map.key === mapKey);
    const mapBefore = currentMap();
    factoryMapRestore = targetMap && targetMap.key !== mapBefore.key ? mapBefore : null;
    if (targetMap) chooseMap(targetMap);
    const foes: WildOpponent[] = [];
    for (const mon of opponent) {
      const entry = rosterByKey.get(mon.speciesKey);
      if (!entry) throw new Error('상대 포켓몬 정보를 찾지 못했습니다.');
      foes.push({ entry, owned: normalizeOwned(mon, entry), level: mon.level });
    }
    if (team.length !== 3 || foes.length !== 3) throw new Error('배틀팩토리 출전 팀이 올바르지 않습니다.');
    const playerTeam: TeamPick = {
      members: team.map((mon) => pickOf(mon)),
      control: 'manual',
      autoSend: false,
      mega: 'auto',
    };
    const foeTeam: TeamPick = {
      members: foes.map((foe) => pickOf(foe.owned)),
      control: 'ai',
      autoSend: true,
      mega: 'auto',
    };
    careerBattle = true;
    return await new Promise<'W' | 'L' | 'D'>((resolve, reject) => {
      void switchScreen(async () => {
        try {
          await startBattle(playerTeam, foeTeam, () => {
            const winner = game?.winnerSide ?? null;
            const result: 'W' | 'L' | 'D' = winner === 0 ? 'W' : winner === 1 ? 'L' : 'D';
            careerBattle = false;
            game = null;
            fx.reset();
            resultScreen = null;
            if (factoryMapRestore) {
              const restore = factoryMapRestore;
              factoryMapRestore = null;
              chooseMap(restore);
            }
            resolve(result);
          });
        } catch (error) {
          careerBattle = false;
          if (factoryMapRestore) {
            const restore = factoryMapRestore;
            factoryMapRestore = null;
            chooseMap(restore);
          }
          reject(error);
        }
      });
    });
  }
  /** 로스터 사본 한 마리 → 경기용 개체 (Lv.50 고정, 별명·전술 그대로) */
  function onlineOwned(
    member: import('./app/onlineLeague').OnlineMember,
    title: typeof import('./app/titleMatch'),
  ): WildOpponent | null {
    const entry = rosterByKey.get(member.species);
    if (!entry) return null;
    const owned = title.enemyOwned(member, entry, { fixedLevel: 50 });
    if (member.tactics) owned.tactics = member.tactics;
    if (member.nickname) owned.nickname = member.nickname;
    return { entry, owned, level: owned.level };
  }

  /**
   * 온라인 리그 시리즈 VS 창 (2026-10-30 사용자: 게임에서 쓰던 VS 창 그대로). 친선전·리그와 같은 friendlyScreen 에
   * 내 로스터 사본 6마리(Lv.50)와 상대 로스터 6마리를 넣는다. 판마다 3마리 → startOnlineGame. [나가기]는 시리즈를 둔 채 온라인 리그 화면으로.
   */
  async function showOnlineVs(
    match: import('./app/onlineLeague').OnlineMatch,
    team: import('./app/onlineLeague').OnlineMember[],
    notice = '',
  ): Promise<void> {
    const current = activeCareer;
    const home = farm;
    if (!current || !home) return;
    const [ol, title, { FriendlyScreen }] = await Promise.all([import('./app/onlineLeague'), import('./app/titleMatch'), import('./ui/friendlyScreen')]);
    // 로스터 사본 → 이 창에서만 쓰는 개체 (id → 사본). 작전은 이 시리즈에서만 바꾼다
    const byId = new Map<string, import('./app/onlineLeague').OnlineMember>();
    const mine: OwnedPokemon[] = [];
    for (const member of team) {
      const one = onlineOwned(member, title);
      if (!one) continue;
      byId.set(one.owned.id, member);
      mine.push(one.owned);
    }
    const state = ol.readSeries(current, match.id);
    // 상대는 실제 플레이어든 CPU든 플레이어처럼 보인다 (2026-10-30 사용자: 플레이어 CPU 는 무작위 이름·프로필)
    const image = null;
    home.setPaused(true);
    const screen = new FriendlyScreen({
      career: current,
      playerTrainer: { name: current.player.name || profile?.displayName || '나', image: trainerImage(current) },
      party: mine,
      squad: mine,
      plan: {
        week: 1,
        league: 'brave',
        drop: 0,
        trainer: {
          id: 'online-opponent',
          name: match.defenderName,
          image,
          color: '#2f7fd8',
          startLeague: 'brave',
          rosters: { junior: [], super: [], hyper: [], master: [], brave: [] },
        },
        members: match.defenderTeam,
      },
      status: { kind: 'today', week: 1, seasonName: '온라인 리그', weekday: '' },
      series: state.games.map((g) => g.result),
      seriesFormat: 'best-of-3',
      title: '온라인 리그',
      subtitle: `3판 2선승 · 양측 Lv.50 · ${match.defenderRating}점`,
      dateLabel: `온라인 리그 시즌 ${match.season}`,
      metaText: `${ol.ONLINE_PICK}마리 출전`,
      notice,
      pickMin: ol.ONLINE_PICK,
      pickMax: ol.ONLINE_PICK,
      byKey: rosterByKey,
      onSquadChange: async () => undefined,
      onChangeTactics: async (monId, tactics) => {
        const member = byId.get(monId);
        if (member) member.tactics = tactics;
        const mon = mine.find((m) => m.id === monId);
        if (mon) mon.tactics = tactics;
      },
      onStart: async (ids) => {
        const picks = ids.map((id) => byId.get(id)).filter((m): m is import('./app/onlineLeague').OnlineMember => Boolean(m));
        await startOnlineGame(match, picks, team);
      },
      onExit: () => {
        void switchScreen(async () => {
          screen.close();
          onlineVsScreen = null;
          home.show();
          home.setPaused(false);
          void sound.playBgm('home');
          await openOnlineLeague('시리즈는 시작 뒤 60분 안에 끝내야 합니다. [이어하기]로 돌아올 수 있습니다.');
        });
      },
      onForfeit: async () => {
        await forfeitOnlineSeries(match);
      },
    });
    onlineVsScreen = screen;
    await switchScreen(() => {
      screen.show();
      home.hide();
    });
    void sound.playBgm('league-select');
  }

  // ---- 친선전 (온라인 리그와 별도 로컬 시리즈) ----

  async function showFriendlyVs(
    series: import('./app/friendlyLeague').FriendlySeriesState,
    team: import('./app/onlineLeague').OnlineMember[],
    notice = '',
  ): Promise<void> {
    const current = activeCareer;
    const home = farm;
    if (!current || !home) return;
    const [friendly, title, { FriendlyScreen }] = await Promise.all([
      import('./app/friendlyLeague'),
      import('./app/titleMatch'),
      import('./ui/friendlyScreen'),
    ]);
    const byId = new Map<string, import('./app/onlineLeague').OnlineMember>();
    const mine: OwnedPokemon[] = [];
    for (const member of team) {
      const one = onlineOwned(member, title);
      if (!one) continue;
      byId.set(one.owned.id, member);
      mine.push(one.owned);
    }
    home.setPaused(true);
    const screen = new FriendlyScreen({
      career: current,
      playerTrainer: { name: current.player.name || profile?.displayName || '나', image: trainerImage(current) },
      party: mine,
      squad: mine,
      plan: {
        week: 1,
        league: 'brave',
        drop: 0,
        trainer: {
          id: 'friendly-opponent',
          name: series.opponent.name,
          image: null,
          color: '#f4c64e',
          startLeague: 'brave',
          rosters: { junior: [], super: [], hyper: [], master: [], brave: [] },
        },
        members: series.opponent.team,
      },
      status: { kind: 'today', week: 1, seasonName: '친선전', weekday: '' },
      series: series.games.map((game) => game.result),
      seriesFormat: 'best-of-3',
      title: '친선전',
      subtitle: '3판 2선승 · 랭킹 없음 · 양측 Lv.50',
      dateLabel: '친선전 · 친선 로스터',
      metaText: `${friendly.FRIENDLY_PICK}마리 출전`,
      notice,
      pickMin: friendly.FRIENDLY_PICK,
      pickMax: friendly.FRIENDLY_PICK,
      byKey: rosterByKey,
      onSquadChange: async () => undefined,
      onChangeTactics: async (monId, tactics) => {
        const member = byId.get(monId);
        if (member) member.tactics = tactics;
        const mon = mine.find((one) => one.id === monId);
        if (mon) mon.tactics = tactics;
      },
      onStart: async (ids) => {
        const picks = ids
          .map((id) => byId.get(id))
          .filter((member): member is import('./app/onlineLeague').OnlineMember => Boolean(member));
        if (picks.length !== friendly.FRIENDLY_PICK) return;
        await startFriendlyGame(series, picks, team);
      },
      onExit: () => {
        void switchScreen(async () => {
          screen.close();
          friendlyVsScreen = null;
          home.show();
          home.setPaused(false);
          void sound.playBgm('home');
          await openOnlineLeague('친선 시리즈를 이어할 수 있습니다.', 'friendly');
        });
      },
      onForfeit: async () => {
        await forfeitFriendlySeries(series);
      },
    });
    friendlyVsScreen = screen;
    await switchScreen(() => {
      screen.show();
      home.hide();
    });
    void sound.playBgm('league-select');
  }

  async function forfeitFriendlySeries(_series: import('./app/friendlyLeague').FriendlySeriesState): Promise<void> {
    const { confirmSky } = await import('./ui/skyDialog');
    const current = activeCareer;
    const store = activeStore;
    const home = farm;
    if (!current || !store || !home) return;
    if (!(await confirmSky('친선 시리즈를 기권할까요? 온라인 리그 점수에는 영향이 없습니다.', document.body, { yes: '기권', no: '계속' }))) return;
    const friendly = await import('./app/friendlyLeague');
    activeCareer = friendly.withFriendlySeries(current, null);
    await store.save(activeCareer).catch(() => undefined);
    friendlyVsScreen?.close();
    friendlyVsScreen = null;
    careerBattle = false;
    home.show();
    home.setPaused(false);
    void sound.playBgm('home');
    await openOnlineLeague('친선 시리즈를 기권했습니다.', 'friendly');
  }

  async function startFriendlyGame(
    series: import('./app/friendlyLeague').FriendlySeriesState,
    picks: import('./app/onlineLeague').OnlineMember[],
    team: import('./app/onlineLeague').OnlineMember[],
  ): Promise<void> {
    const store = activeStore;
    if (!activeCareer || !store) throw new Error('세이브를 찾지 못했습니다.');
    await battleReady;
    const [friendly, title, squadModule] = await Promise.all([
      import('./app/friendlyLeague'),
      import('./app/titleMatch'),
      import('./app/cpuSeriesSquad'),
    ]);
    const mine = picks.map((member) => onlineOwned(member, title)).filter((member): member is WildOpponent => member !== null);
    if (mine.length !== friendly.FRIENDLY_PICK) throw new Error('출전할 포켓몬을 찾지 못했습니다.');
    const roster = series.opponent.team;
    const initial = squadModule.counterSquad(roster, team.map((member) => member.species), rosterByKey, friendly.FRIENDLY_PICK) ?? roster.slice(0, friendly.FRIENDLY_PICK);
    const foeMembers = cpuSeriesSquad(roster, initial, series.games, rosterByKey);
    const foes = foeMembers.map((member) => onlineOwned(member, title)).filter((member): member is WildOpponent => member !== null);
    if (foes.length === 0) throw new Error('상대 팀이 비어 있습니다.');
    void sound.playBgm('league-battle');
    const playerTeam: TeamPick = { members: mine.map((member) => pickOf(member.owned)), control: 'manual', autoSend: false, mega: 'select' };
    const foeTeam: TeamPick = { members: foes.map((foe) => pickOf(foe.owned)), control: 'ai', autoSend: true, mega: 'auto' };
    careerBattle = true;
    try {
      await switchScreen(async () => {
        await startBattle(playerTeam, foeTeam, () => {
          void finishFriendlyGame(series, picks, team, foes, store);
        });
        friendlyVsScreen?.close();
        friendlyVsScreen = null;
      });
    } catch (error) {
      careerBattle = false;
      throw error;
    }
  }

  async function finishFriendlyGame(
    series: import('./app/friendlyLeague').FriendlySeriesState,
    picks: import('./app/onlineLeague').OnlineMember[],
    team: import('./app/onlineLeague').OnlineMember[],
    _foes: WildOpponent[],
    store: CareerStore,
  ): Promise<void> {
    if (resultScreen || !activeCareer) return;
    const friendly = await import('./app/friendlyLeague');
    const winner = game?.winnerSide ?? null;
    const gameResult: 'W' | 'L' | 'D' = winner === 0 ? 'W' : winner === 1 ? 'L' : 'D';
    const next: import('./app/friendlyLeague').FriendlySeriesState = {
      ...series,
      games: [...series.games, { result: gameResult, playerSpecies: picks.map((member) => member.species) }],
    };
    const done = friendly.friendlySeriesWinner(next);
    const score = friendly.friendlySeriesScore(next);
    const cleanup = (): void => {
      careerBattle = false;
      game = null;
      fx.reset();
      resultScreen = null;
    };
    if (!done) {
      activeCareer = friendly.withFriendlySeries(activeCareer, next);
      await store.save(activeCareer).catch(() => undefined);
      cleanup();
      await showFriendlyVs(next, team, `친선전 ${score.wins}승 ${score.losses}패 · 다음 판`);
      return;
    }
    activeCareer = friendly.withFriendlySeries(activeCareer, null);
    await store.save(activeCareer).catch(() => undefined);
    cleanup();
    const home = farm;
    home?.show();
    home?.setPaused(false);
    void sound.playBgm('home');
    const text = done === 'W' ? `친선전 승리! ${score.wins}-${score.losses}` : `친선전 패배 ${score.wins}-${score.losses}`;
    void sound.playSfx(done === 'W' ? 'success' : 'defeat');
    const { alertSky } = await import('./ui/skyDialog');
    await alertSky(`${text}\n순위·점수·전적에는 반영되지 않습니다.`, document.body, { label: '확인' });
    await openOnlineLeague(`${text} · 친선전`, 'friendly');
  }
  /** 온라인 리그 시리즈 한 판: 내 3마리(로스터 사본) vs 상대 로스터에서 AI 가 고른 3마리 */
  async function startOnlineGame(
    match: import('./app/onlineLeague').OnlineMatch,
    picks: import('./app/onlineLeague').OnlineMember[],
    team: import('./app/onlineLeague').OnlineMember[],
  ): Promise<void> {
    const current = activeCareer;
    const store = activeStore;
    if (!current || !store) throw new Error('세이브를 찾지 못했습니다.');
    await battleReady;
    const [ol, title, squadModule] = await Promise.all([import('./app/onlineLeague'), import('./app/titleMatch'), import('./app/cpuSeriesSquad')]);
    const mine = picks.map((member) => onlineOwned(member, title)).filter((m): m is WildOpponent => m !== null);
    if (mine.length !== ol.ONLINE_PICK) throw new Error('출전할 포켓몬을 찾지 못했습니다.');
    // 상대 AI 는 내 로스터 6마리(서로 공개)를 보고 첫 3마리를 고르고, 진 판 뒤에는 내가 낸 3마리를 보고 다시 고른다
    const state = ol.readSeries(current, match.id);
    const roster = match.defenderTeam;
    const initial = squadModule.counterSquad(roster, team.map((m) => m.species), rosterByKey, ol.ONLINE_PICK) ?? roster.slice(0, ol.ONLINE_PICK);
    const foeMembers = cpuSeriesSquad(roster, initial, state.games, rosterByKey);
    const foes = foeMembers.map((member) => onlineOwned(member, title)).filter((m): m is WildOpponent => m !== null);
    if (foes.length === 0) throw new Error('상대 팀이 비어 있습니다.');
    void sound.playBgm('league-battle');
    const playerTeam: TeamPick = { members: mine.map((m) => pickOf(m.owned)), control: 'manual', autoSend: false, mega: 'select' };
    const foeTeam: TeamPick = { members: foes.map((f) => pickOf(f.owned)), control: 'ai', autoSend: true, mega: 'auto' };
    careerBattle = true;
    try {
      await switchScreen(async () => {
        await startBattle(playerTeam, foeTeam, () => {
          void finishOnlineGame(match, picks, team, foes, store);
        });
        onlineVsScreen?.close();
        onlineVsScreen = null;
      });
    } catch (error) {
      careerBattle = false;
      throw error;
    }
  }

  /** 판이 끝났다: 2선승이 안 났으면 VS 창으로, 났으면 서버에 결과를 올리고 결과 창 → 온라인 리그 화면 */
  async function finishOnlineGame(
    match: import('./app/onlineLeague').OnlineMatch,
    picks: import('./app/onlineLeague').OnlineMember[],
    team: import('./app/onlineLeague').OnlineMember[],
    foes: WildOpponent[],
    store: CareerStore,
  ): Promise<void> {
    if (resultScreen || !activeCareer) return;
    const ol = await import('./app/onlineLeague');
    const winner = game?.winnerSide ?? null;
    const gameResult: 'W' | 'L' | 'D' = winner === 0 ? 'W' : winner === 1 ? 'L' : 'D';
    const state = ol.readSeries(activeCareer, match.id);
    state.games.push({ result: gameResult, playerSpecies: picks.map((m) => m.species) });
    const done = ol.seriesWinner(state);
    const score = ol.seriesScore(state);
    const cleanup = (): void => {
      careerBattle = false;
      game = null;
      fx.reset();
      resultScreen = null;
    };
    if (!done) {
      activeCareer = ol.withSeries(activeCareer, state);
      try {
        await battleSpeedSave;
        await store.save(activeCareer);
      } catch (error) {
        console.error('온라인 리그 시리즈 중간 결과를 저장하지 못했습니다', error);
      }
      cleanup();
      const notice = seriesNotice(state.games.length, gameResult, score.wins, score.losses, 0);
      await showOnlineVs(match, team, notice);
      return;
    }
    let finish: import('./app/onlineLeague').OnlineFinish | null = null;
    let saveError = '';
    try {
      const api = ol.onlineLeagueApi();
      if (!api) throw new Error('온라인 리그 서버에 연결할 수 없습니다.');
      finish = await api.finish(match.id, done, `${score.wins}-${score.losses}`);
    } catch (error) {
      console.error('온라인 리그 결과를 올리지 못했습니다', error);
      saveError = error instanceof Error ? error.message : '온라인 리그 결과를 올리지 못했습니다.';
    }
    activeCareer = ol.withSeries(activeCareer, null);
    try {
      await battleSpeedSave;
      await store.save(activeCareer);
    } catch (error) {
      console.error('온라인 리그 결과를 세이브에 적지 못했습니다', error);
    }
    const won = done === 'W';
    void sound.playSfx(won ? 'success' : 'defeat');
    if (won) void sound.playBgm('victory');
    const scoreText = `${score.wins}-${score.losses}`;
    const screen = new BattleResultScreen({
      win: won,
      draw: false,
      wilds: foes,
      rows: [],
      totalGain: 0,
      byKey: rosterByKey,
      saveError,
      online: { name: match.defenderName, score: scoreText, delta: finish?.delta ?? null, rating: finish?.rating ?? null },
      onConfirm: async () => {
        void sound.playBgm('home');
        const notice = finish
          ? `시리즈 ${won ? '승리' : '패배'} ${scoreText} · 점수 ${finish.delta >= 0 ? '+' : ''}${finish.delta} → ${finish.rating}점`
          : saveError;
        await switchScreen(async () => {
          cleanup();
          farm?.show();
          await openOnlineLeague(notice);
        });
      },
    });
    resultScreen = screen;
    screen.show();
  }

  /** 시리즈 기권: 남은 판을 모두 패배로 (서버에는 패배로 올린다) */
  async function forfeitOnlineSeries(match: import('./app/onlineLeague').OnlineMatch): Promise<void> {
    const store = activeStore;
    if (!activeCareer || !store) throw new Error('세이브를 찾지 못했습니다.');
    const ol = await import('./app/onlineLeague');
    const score = ol.seriesScore(ol.readSeries(activeCareer, match.id));
    let notice = '';
    try {
      const api = ol.onlineLeagueApi();
      if (!api) throw new Error('온라인 리그 서버에 연결할 수 없습니다.');
      const finish = await api.finish(match.id, 'L', `${Math.min(score.wins, 1)}-2`);
      notice = `기권했습니다 · 점수 ${finish.delta >= 0 ? '+' : ''}${finish.delta} → ${finish.rating}점`;
    } catch (error) {
      notice = error instanceof Error ? error.message : '기권을 올리지 못했습니다.';
    }
    activeCareer = ol.withSeries(activeCareer, null);
    await store.save(activeCareer);
    const vs = onlineVsScreen;
    await switchScreen(async () => {
      vs?.close();
      onlineVsScreen = null;
      farm?.show();
      farm?.setPaused(false);
      void sound.playBgm('home');
      await openOnlineLeague(notice);
    });
  }

  /** 지난 시즌 보상을 세이브에 준다 (한 번만: flags onlineReward:<시즌>). 받은 내용 안내 글을 돌려준다 */
  async function claimOnlineReward(
    claim: import('./app/onlineLeague').OnlineClaim,
    config: import('./app/onlineLeagueRules').OnlineSeasonConfig,
  ): Promise<string> {
    const store = activeStore;
    if (!activeCareer || !store) throw new Error('세이브를 찾지 못했습니다.');
    const [rules, { addDecorOwned }, { furnitureDef }] = await Promise.all([
      import('./app/onlineLeagueRules'),
      import('./app/decor'),
      import('./app/furnitureCatalog'),
    ]);
    const { rewardMoneyFlag } = await import('./app/onlineLeague');
    let career: CareerSaveV1 = { ...activeCareer, flags: { ...activeCareer.flags, [`onlineReward:${claim.season}`]: true } };
    const head = `지난 온라인 리그 시즌 (${claim.season}) 결과\n${claim.rank ? `${claim.rank}위 / ${claim.players}명` : '순위 없음'} · ${claim.rating ?? 1000}점 · 도전 ${claim.games}번`;
    const bracket = claim.eligible ? rules.rewardFor({ rank: claim.rank, rating: claim.rating }, config) : null;
    const parts: string[] = [];
    if (bracket) {
      if (bracket.money > 0) {
        career = { ...career, player: { ...career.player, money: career.player.money + bracket.money } };
        parts.push(`${bracket.money.toLocaleString('ko-KR')}G`);
      }
      for (const item of bracket.items) {
        if (!DATA.items[item.id]) continue;
        career = addInventory(career, item.id, item.qty);
        parts.push(`${DATA.items[item.id].ko} ×${item.qty}`);
      }
      // 가구·트로피는 여러 개 (2026-10-30)
      for (const entry of bracket.furniture) {
        const furniture = furnitureDef(entry.id);
        if (!furniture) continue;
        career = addDecorOwned(career, furniture.id, entry.qty);
        parts.push(`${furniture.name}${entry.qty > 1 ? ` ×${entry.qty}` : ''} (건축 모드 보관함)`);
      }
    }
    // 실제 준 돈을 남긴다 — 나중에 보상표가 잘못된 것을 알았을 때 누가 얼마 받았는지 가린다 (2026-11-02)
    career = { ...career, flags: { ...career.flags, [rewardMoneyFlag(claim.season)]: bracket?.money ?? 0 } };
    activeCareer = career;
    farm?.setHudState(hudStateOf(career));
    await store.save(career);
    if (!claim.eligible) return `${head}\n시즌 보상은 도전을 정해진 횟수 이상 해야 받을 수 있습니다.`;
    if (!bracket || parts.length === 0) return `${head}\n받을 보상 구간이 없습니다.`;
    return `${head}\n[${rules.bracketLabel(bracket)}] 보상: ${parts.join(', ')}`;
  }

  /**
   * 잘못 준 지난 시즌 보상의 차액 (2026-11-02, onlineLeague.ts ONLINE_REWARD_FIXES).
   * 이 세이브가 그 시즌 보상을 예전 보상표로 받았고(받은 돈 기록 없음), 서버 기록의 순위가 맞을 때만 한 번 준다.
   */
  async function applyOnlineRewardFixes(api: import('./app/onlineLeague').OnlineLeagueApi, minGames: number): Promise<string[]> {
    const store = activeStore;
    if (!activeCareer || !store) return [];
    const ol = await import('./app/onlineLeague');
    const texts: string[] = [];
    for (const fix of ol.rewardFixesToCheck(activeCareer)) {
      const record = await api.claimRecord(fix.season);
      if (!activeCareer || !ol.rewardFixesToCheck(activeCareer).some((f) => f.id === fix.id)) continue;
      if (!ol.rewardFixApplies(fix, record, minGames)) continue;
      const career: CareerSaveV1 = {
        ...activeCareer,
        player: { ...activeCareer.player, money: activeCareer.player.money + fix.money },
        flags: { ...activeCareer.flags, [ol.rewardFixFlag(fix)]: true },
      };
      activeCareer = career;
      farm?.setHudState(hudStateOf(career));
      await store.save(career);
      texts.push(`지난 온라인 리그 시즌 (${fix.season}) 보상 보정\n${fix.reason}\n${fix.money.toLocaleString('ko-KR')}G를 받았습니다.`);
    }
    return texts;
  }

  /** 포켓몬 목록: 목장 포켓몬 능력치·즐겨찾기·도구 전달. */
  async function openPokemonList(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || pokemonListScreen || anyScreenOpen()) return;
    const { PokemonListScreen: Screen } = await import('./ui/pokemonListScreen');
    home.setPaused(true);
    const screen = new Screen({
      career: current,
      byKey: rosterByKey,
      onToggleFavorite: async (monId) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = toggleFavorite(activeCareer, monId);
        activeCareer = next;
        home.refreshPartners(partyMons(next, rosterByKey));
        await store.save(next);
        return next;
      },
      onEquip: async (itemId, monId) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = equipInventoryItem(activeCareer, itemId, monId);
        if (!next) throw new Error('도구를 건네지 못했습니다.');
        activeCareer = next;
        home.refreshPartners(partyMons(next, rosterByKey));
        await store.save(next);
        return next;
      },
      onUnequip: async (monId) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = unequipItem(activeCareer, monId);
        if (!next) throw new Error('지닌 도구가 없습니다.');
        activeCareer = next;
        home.refreshPartners(partyMons(next, rosterByKey));
        await store.save(next);
        return next;
      },
      onChangeMoves: async (monId, moves, pp) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = setOwnedMoves(activeCareer, rosterByKey, monId, moves, pp);
        activeCareer = next;
        await store.save(next);
        return next;
      },
      onChangeTactics: async (monId, tactics) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = setOwnedTactics(activeCareer, monId, tactics);
        activeCareer = next;
        await store.save(next);
        return next;
      },
      onRename: async (monId, nickname) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = setNickname(activeCareer, rosterByKey, monId, nickname);
        if (!next) throw new Error('포켓몬을 찾지 못했습니다.');
        if (next === activeCareer) return next;
        activeCareer = next;
        home.refreshPartners(partyMons(next, rosterByKey));
        await store.save(next);
        return next;
      },
      // [노력치 재분배] (2026-10-30): 턴·돈을 쓰지 않는다
      onChangeEvs: async (monId, evs) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const mon = activeCareer.owned.find((row) => row.id === monId);
        const entry = mon ? rosterByKey.get(mon.speciesKey) : undefined;
        if (!entry) throw new Error('포켓몬을 찾지 못했습니다.');
        const { redistributeEvs } = await import('./app/training');
        const next = redistributeEvs(activeCareer, monId, evs, entry);
        if (!next) throw new Error('노력치를 이렇게 나눌 수 없습니다.');
        activeCareer = next;
        await store.save(next);
        return next;
      },
      // [▲][▼] 순서 바꾸기 (2026-10-31): 목장 순서 = 모든 메뉴에서 포켓몬을 고르는 순서. 턴·돈을 쓰지 않는다
      onReorder: async (monId, step) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = moveInRanch(activeCareer, monId, step);
        if (!next) throw new Error('더 옮길 수 없습니다.');
        activeCareer = next;
        home.refreshPartners(partyMons(next, rosterByKey));
        await store.save(next);
        return next;
      },
      onClose: () => {
        pokemonListScreen = null;
        if (!careerBattle && !resultScreen) home.setPaused(false);
      },
    });
    pokemonListScreen = screen;
    screen.show();
  }

  /** 훈련 > 연구소: 돈을 내고 목장 포켓몬의 특성·성격을 무작위로 바꾼다 (턴을 쓰지 않는다, src/app/lab.ts) */
  async function openLab(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || labScreen || anyScreenOpen()) return;
    const [{ LabScreen: Screen }, lab] = await Promise.all([import('./ui/labScreen'), import('./app/lab')]);
    if (labScreen || anyScreenOpen()) return;
    home.setPaused(true);
    const screen = new Screen({
      career: current,
      byKey: rosterByKey,
      onUse: async (service, monId, stat) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const result = lab.useLab(activeCareer, service, monId, rosterByKey, Math.random, stat);
        if (!result) throw new Error('돈이 부족하거나 바꿀 수 없는 포켓몬입니다.');
        activeCareer = result.career;
        home.setHudState(hudStateOf(result.career));
        home.refreshPartners(partyMons(result.career, rosterByKey));
        await store.save(result.career);
        return result;
      },
      onClose: () => {
        labScreen = null;
        if (!careerBattle && !resultScreen) home.setPaused(false);
      },
    });
    labScreen = screen;
    screen.show();
  }

  /** 탐험: 외출 > 탐험. 한 번에 하나, 날짜가 바뀌면 귀환. */
  async function openExploration(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || explorationHub || anyScreenOpen()) return;
    if (!canSendMoreExploration(current)) {
      const { confirmSky } = await import('./ui/skyDialog');
      await confirmSky(
        '탐험 중인 포켓몬이 돌아와야 다시 보낼 수 있습니다.',
        document.body,
        { yes: '확인', no: '닫기' },
      );
      return;
    }
    const { ExplorationHub: Screen } = await import('./ui/explorationHub');
    home.setPaused(true);
    const hub = new Screen({
      career: current,
      byKey: rosterByKey,
      onSend: async (kind, monId) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const sent = sendExploration(activeCareer, monId, kind);
        if (!sent) throw new Error('지금은 탐험을 보낼 수 없습니다.');
        // 탐험을 한 번이라도 보냈다는 표시 (탐험 튜토리얼 분기, 2026-10-26)
        const next = sent.flags.exploredOnce ? sent : { ...sent, flags: { ...sent.flags, exploredOnce: true } };
        activeCareer = next;
        home.refreshPartners(partyMons(next, rosterByKey));
        await store.save(next);
        refreshMenuLocks();
        emitStory('exploration-sent', kind);
        return next;
      },
      onSave: async (career) => {
        activeCareer = career;
        home.setHudState(hudStateOf(career));
        await store.save(career);
      },
      onClose: () => {
        explorationHub = null;
        refreshMenuLocks();
        if (!careerBattle && !resultScreen) home.setPaused(false);
      },
    });
    explorationHub = hub;
    hub.show();
  }

  /**
   * 운영 > 날짜 넘기기 (2026-10-26): 아무것도 하지 않고 다음 날 낮으로.
   * 남은 턴을 하나씩 넘겨(입원 턴 등이 평소처럼 흐른다) 날짜 전환·CPU 리그·뉴스까지 평소대로 처리한다.
   */
  let skippingDay = false;
  async function skipDay(): Promise<void> {
    const before = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!before || !home || !store || skippingDay || anyScreenOpen() || storyRunning) return;
    skippingDay = true;
    home.setPaused(true);
    try {
      const { confirmSky } = await import('./ui/skyDialog');
      const yes = await confirmSky('아무것도 하지 않고 하루를 넘깁니다.\n진행하시겠습니까?', document.body, { yes: '예', no: '아니오' });
      const current = activeCareer;
      if (!yes || !current) {
        home.setPaused(false);
        return;
      }
      let next = current;
      for (let turn = 0; turn < 4 && !dayChanged(current, next); turn++) next = advanceTime(next);
      activeCareer = next;
      await store.save(next);
      await advanceDayTransition(current, next, store, () => {
        const latest = activeCareer ?? next;
        home.setHudState(hudStateOf(latest));
        home.refreshPartners(partyMons(latest, rosterByKey));
        home.setPaused(false);
      }, false);
    } catch (error) {
      console.error('날짜를 넘기지 못했습니다', error);
      home.setPaused(false);
    } finally {
      skippingDay = false;
    }
  }

  /** 하위 메뉴 잠금: 탐험중이면 '탐험'(흐리게, 누르면 안내), 오늘 카지노를 이용했으면 '카지노'(흑백, 못 누름) */
  function refreshMenuLocks(): void {
    farm?.setOnlineLeagueLocked(!onlineLeagueReached(activeCareer));
    farm?.setItemBlocked(
      '탐험',
      activeCareer && !canSendMoreExploration(activeCareer) ? '탐험 중인 포켓몬이 돌아오면 다시 보낼 수 있습니다.' : '',
    );
    // 2026-10-26: 카지노는 하루 한 번 — 이용한 날은 칸 자체를 흑백으로 잠근다 (다음 날 풀린다)
    farm?.setItemDisabled(
      '카지노',
      activeCareer && !casinoOpenToday(activeCareer) ? '카지노는 하루에 한 번만 이용할 수 있습니다. 내일 다시 오세요.' : '',
    );
  }

  /**
   * 오늘 카지노를 쓸 수 있는지. 스토리가 판돈을 내 주는 동안(튜토리얼 오로라, 스토리 예외 규칙 arenaSponsor)은 하루 1회 잠금을 따지지 않는다
   * (2026-10-29 제보: 튜토리얼 투기장에서 [예측 시작] 뒤 새로고침하면 '오늘 이용함'만 남은 채 '카지노' 체크포인트부터 다시 시작해
   * 잠긴 카지노에 들어가라는 안내에서 영영 막혔다 — 튜토리얼 날은 날짜도 안 넘어간다).
   */
  function casinoOpenToday(career: CareerSaveV1): boolean {
    return storyRules.arenaSponsor > 0 || canPlayCasinoToday(career.player);
  }

  /** 가방: 보유 아이템 확인·판매(상점가 반값). */
  async function openBag(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || bagScreen || shopScreen || anyScreenOpen()) return;
    const [{ BagScreen: Screen }, prices, grades] = await Promise.all([
      import('./ui/bagScreen'),
      loadItemPrices(),
      loadItemGrades(),
    ]);
    home.setPaused(true);
    const screen = new Screen({
      career: current,
      prices,
      grades,
      byKey: rosterByKey,
      onSell: async (id) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = sellInventoryItem(activeCareer, id, prices[id] ?? 0);
        if (!next) throw new Error('판매할 수 없습니다.');
        activeCareer = next;
        home.setHudState(hudStateOf(next));
        if (isFacilityItem(id)) home.setPlayerFacilities(facilityStateOf(next));
        await store.save(next);
        return next;
      },
      onEquip: async (id, monId) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = equipInventoryItem(activeCareer, id, monId);
        if (!next) throw new Error('지니게 할 수 없습니다.');
        activeCareer = next;
        home.refreshPartners(partyMons(next, rosterByKey));
        await store.save(next);
        return next;
      },
      onUseItem: async (id, monId, moveId, replaceIndex) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        if (!isConsumable(id)) throw new Error('사용할 수 없는 아이템입니다.');
        const next = useConsumable(activeCareer, id, rosterByKey, monId, moveId, replaceIndex);
        if (!next) throw new Error('지금은 사용할 수 없습니다.');
        activeCareer = next;
        home.refreshPartners(partyMons(next, rosterByKey));
        await store.save(next);
        return next;
      },
      onClose: () => {
        bagScreen = null;
        if (!careerBattle && !resultScreen) home.setPaused(false);
      },
    });
    bagScreen = screen;
    screen.show();
  }

  /** 상점: 도구(배틀/진화/나무열매/메가스톤) 또는 시설(울타리) 구매. */
  async function openShop(section: 'tools' | 'facility' | 'furniture' = 'tools'): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || shopScreen || bagScreen || anyScreenOpen()) return;
    const [{ ShopScreen: Screen }, prices, grades] = await Promise.all([
      import('./ui/shopScreen'),
      loadItemPrices(),
      loadItemGrades(),
    ]);
    home.setPaused(true);
    const screen = new Screen({
      career: current,
      prices,
      grades,
      section,
      onBuy: async (id) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const next = buyInventoryItem(activeCareer, id, prices[id] ?? 0);
        if (!next) throw new Error('돈이 부족하거나 판매하지 않는 아이템입니다.');
        activeCareer = next;
        home.setHudState(hudStateOf(next));
        if (isFacilityItem(id)) home.setPlayerFacilities(facilityStateOf(next));
        await store.save(next);
        return next;
      },
      // 가구·바닥 타일 → 건축 모드 보관함 (2026-10-27)
      onBuyDecor: async (key, count) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const result = key.startsWith('floor:') ? buyFloorTiles(activeCareer, key.slice(6), count) : buyDecor(activeCareer, key, count);
        if ('error' in result) throw new Error(result.error);
        activeCareer = result.career;
        home.setHudState(hudStateOf(result.career));
        home.setDecor(decorOf(result.career), result.career.player.money);
        await store.save(result.career);
        return result.career;
      },
      onClose: () => {
        shopScreen = null;
        if (!careerBattle && !resultScreen) home.setPaused(false);
      },
    });
    shopScreen = screen;
    screen.show();
  }

  /**
   * 훈련: 목장 포켓몬 하나가 샌드백을 치고 받은 노력치를 나눠 넣는다 (src/ui/trainingScreen.ts, 규칙 src/app/training.ts).
   * [완료]에서 노력치를 저장하고, 결과 창을 [닫기]로 닫을 때 턴을 한 번 넘긴다. 시작 전에 그만두면 턴은 그대로.
   */
  async function openTraining(): Promise<void> {
    const home = farm;
    const store = activeStore;
    if (!activeCareer || !home || !store || trainingScreen || partTimeScreen || boxScreen || battleLobby || resultScreen || moveLearn || evolvePanel || safariLobby || inSafari || careerBattle) {
      return;
    }
    prepareWeeklyEffects();
    const { TrainingScreen: Screen } = await import('./ui/trainingScreen');
    if (trainingScreen) return;
    home.setPaused(true);
    const screen = new Screen({
      career: activeCareer,
      byKey: rosterByKey,
      onSave: async (next) => {
        activeCareer = next;
        // 업그레이드를 사면 오른쪽 위 HUD 돈도 바로 바꾼다 (2026-10-26: 사기 전 돈으로 남던 문제)
        home.setHudState(hudStateOf(next));
        await store.save(next);
      },
      onClose: (outcome) => {
        trainingScreen = null;
        void sound.playBgm('home');
        if (outcome && activeCareer) {
          const before = activeCareer;
          const next = advanceTime(activeCareer);
          activeCareer = next;
          void (async () => {
            try {
              await store.save(next);
            } catch (error) {
              console.error('훈련 뒤 시간을 저장하지 못했습니다', error);
            }
            await advanceDayTransition(
              before,
              next,
              store,
              () => {
                const latest = activeCareer ?? next;
                home.setHudState(hudStateOf(latest));
                home.refreshPartners(partyMons(latest, rosterByKey));
                home.setPaused(false);
              },
              false,
            );
          })();
          return;
        }
        home.setPaused(false);
      },
    });
    trainingScreen = screen;
    screen.show();
  }

  /** 운영 > 포켓몬센터: 회복·입원 + 업그레이드 (무료·턴 없음). */
  /** 센터 회복 1턴: 시간을 넘기고, 날짜가 바뀌면 다른 행동처럼 전환·CPU 리그·뉴스까지 처리한다. */
  async function advanceCenterHeal(healed: CareerSaveV1): Promise<CareerSaveV1 | null> {
    const before = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!before || !home || !store) return null;
    // 스토리 예외 규칙: 튜토리얼 회복은 턴을 쓰지 않는다 (2026-10-25)
    if (storyRules.healNoTurn) {
      activeCareer = healed;
      home.setHudState(hudStateOf(healed));
      home.refreshPartners(partyMons(healed, rosterByKey));
      await store.save(healed);
      emitStory('heal-done');
      return healed;
    }
    const next = advanceTime(healed);
    activeCareer = next;
    home.setHudState(hudStateOf(next));
    home.refreshPartners(partyMons(next, rosterByKey));
    await store.save(next);
    scheduleEarlyDischargePopup();
    emitStory('heal-done');
    if (before.player.day === next.player.day && before.player.season === next.player.season) return next;
    centerScreen?.close();
    centerScreen = null;
    await advanceDayTransition(before, next, store, () => {
      home.show();
      home.setPaused(false);
    });
    return null;
  }

  async function openCenter(): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || centerScreen || anyScreenOpen()) return;
    home.setPaused(true);
    try {
      const { CenterScreen } = await import('./ui/centerScreen');
      const screen = new CenterScreen({
        career: current,
        byKey: rosterByKey,
        onSave: async (next) => {
          activeCareer = next;
          home.setHudState(hudStateOf(next));
          home.refreshPartners(partyMons(next, rosterByKey));
          await store.save(next);
        },
        onHealTurn: (next) => advanceCenterHeal(next),
        onClose: () => {
          centerScreen = null;
          home.setPaused(false);
        },
      });
      centerScreen = screen;
      screen.show();
    } catch (error) {
      home.setPaused(false);
      console.error('포켓몬센터를 열지 못했습니다.', error);
    }
  }

  /** 운영 > 목장 / 알 부화장 (2026-10-25 분리). 각 화면은 자기 탭만 연다. */
  async function openHatchery(tab: 'ranch' | 'eggs' = 'ranch'): Promise<void> {
    const current = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!current || !home || !store || hatcheryScreen || anyScreenOpen()) return;
    home.setPaused(true);
    try {
      const { HatcheryScreen } = await import('./ui/hatcheryScreen');
      const screen = new HatcheryScreen({
        career: current,
        byKey: rosterByKey,
        tab,
        onSave: async (next) => {
          activeCareer = next;
          home.setHudState(hudStateOf(next));
          home.setRanchAnimals(next.ranch?.animals ?? []);
          home.setPenFence(next.ranch?.fence);
          await store.save(next);
        },
        onClose: () => {
          hatcheryScreen = null;
          home.setPaused(false);
        },
      });
      hatcheryScreen = screen;
      screen.show();
    } catch (error) {
      home.setPaused(false);
      console.error('알 부화장을 열지 못했습니다.', error);
    }
  }

  /**
   * 외출 > 아르바이트: 알바 → 포켓몬을 고르고 5초 일한다 (src/ui/partTimeScreen.ts, 규칙 src/app/partTime.ts).
   * 결과 창을 [닫기]로 닫을 때 번 돈을 넣고 턴을 한 번 넘긴다. 시작 전에 그만두면 아무 일도 없다.
   */
  async function openPartTime(): Promise<void> {
    const home = farm;
    const store = activeStore;
    if (!activeCareer || !home || !store || partTimeScreen || trainingScreen || boxScreen || battleLobby || resultScreen || moveLearn || evolvePanel || safariLobby || inSafari || careerBattle) {
      return;
    }
    prepareWeeklyEffects();
    const [{ PartTimeScreen: Screen }, { applyPartTime }] = await Promise.all([import('./ui/partTimeScreen'), import('./app/partTime')]);
    if (partTimeScreen) return;
    home.setPaused(true);
    const screen = new Screen({
      career: activeCareer,
      byKey: rosterByKey,
      onSave: async (next) => {
        activeCareer = next;
        home.setHudState(hudStateOf(next));
        await store.save(next);
      },
      onClose: (outcome) => {
        partTimeScreen = null;
        void sound.playBgm('home');
        if (outcome && activeCareer) {
          const before = activeCareer;
          let next = applyPartTime(activeCareer, outcome.roll.money);
          next = applyActionFatigue(next, [outcome.monId], partTimeFatigueCost(next), storyRules.noInjury ? () => 1 : Math.random).career;
          next = advanceTime(next);
          activeCareer = next;
          void (async () => {
            try {
              await store.save(next);
            } catch (error) {
              console.error('아르바이트 결과를 저장하지 못했습니다', error);
            }
            await advanceDayTransition(
              before,
              next,
              store,
              () => {
                const latest = activeCareer ?? next;
                home.setHudState(hudStateOf(latest));
                home.refreshPartners(partyMons(latest, rosterByKey));
                home.setPaused(false);
              },
              false,
            );
          })();
          return;
        }
        home.setPaused(false);
      },
    });
    partTimeScreen = screen;
    screen.show();
  }

  /**
   * 외출 > 카지노 (2026-10-21, 규칙 src/app/casino.ts): 판에서 지하 투기장을 고르면 막 뒤에서 투기장 화면으로.
   * 턴은 흐르지 않고 하루 1회 — [예측 시작]에서 판돈을 빼고 오늘 횟수를 쓴 세이브를 먼저 저장한다.
   * 배틀은 AI 대 AI(왼쪽 레드·오른쪽 블루)로 관전하고, 끝나면 결과 창 → 정산 저장 → 목장.
   */
  async function openCasino(): Promise<void> {
    const home = farm;
    const store = activeStore;
    if (!activeCareer || !home || !store || casinoLobby || arenaScreen || partTimeScreen || trainingScreen || boxScreen || battleLobby || resultScreen || moveLearn || evolvePanel || safariLobby || inSafari || careerBattle) {
      return;
    }
    const { CasinoLobby: Lobby } = await import('./ui/casinoLobby');
    if (casinoLobby) return;
    home.setPaused(true);
    const lobby = new Lobby({
      canPlay: casinoOpenToday(activeCareer),
      onArena: () => {
        casinoLobby = null;
        void openArena().catch((error) => {
          console.error('지하 투기장을 열지 못했습니다', error);
          home.setPaused(false);
        });
      },
      onClose: () => {
        casinoLobby = null;
        home.setPaused(false);
      },
    });
    casinoLobby = lobby;
    lobby.show();
  }

  /** 지하 투기장: 레드·블루를 뽑아 막 뒤에서 예측 화면을 연다. [나가기]는 횟수를 쓰지 않는다. */
  async function openArena(): Promise<void> {
    void sound.playBgm('arena');
    const home = farm;
    const store = activeStore;
    if (!activeCareer || !home || !store) return;
    const [{ ArenaScreen: Screen }, casino] = await Promise.all([import('./ui/arenaScreen'), import('./app/casino')]);
    const [red, blue] = casino.rollArenaPair([...rosterByKey.values()]);
    const odds = casino.arenaOdds(red, blue);
    // 스토리 예외 규칙: 판돈을 대신 내 준다 (튜토리얼 오로라). 화면에는 그 돈을 가진 것처럼 보이게 한다
    const sponsor = storyRules.arenaSponsor > 0 ? { amount: storyRules.arenaSponsor, name: storyRules.arenaSponsorName || '친구' } : null;
    const leave = async (): Promise<void> => {
      const screen = arenaScreen;
      await switchScreen(() => {
        screen?.close();
        arenaScreen = null;
        home.show();
        home.setPaused(false);
        void sound.playBgm('home');
      });
    };
    const screen = new Screen({
      red,
      blue,
      odds,
      player: sponsor ? { ...activeCareer.player, money: sponsor.amount } : activeCareer.player,
      onExit: () => void leave(),
      onStart: async (pick, bet) => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        if (!sponsor && !casino.canPlayToday(activeCareer.player)) throw new Error('오늘은 이미 참여했습니다.');
        // 판돈을 빼고 오늘 횟수를 쓴 세이브를 먼저 저장한다 (관전 중에 꺼도 횟수는 쓴 것)
        // 대신 내 주는 판이면 판돈만큼 먼저 받은 셈으로 쳐서 가진 돈은 그대로, 오늘 횟수만 쓴다
        const beforeBet = activeCareer;
        const started = sponsor
          ? casino.startBet({ ...activeCareer, player: { ...activeCareer.player, money: activeCareer.player.money + bet } }, bet)
          : casino.startBet(activeCareer, bet);
        await store.save(started);
        activeCareer = started;
        refreshMenuLocks();
        // 배틀을 세우지 못하면(그림 받기 실패 등) 판돈과 오늘 횟수를 돌려준다 (2026-10-26)
        const refund = async (): Promise<void> => {
          if (activeCareer !== started) return;
          activeCareer = beforeBet;
          await store.save(beforeBet).catch(() => undefined);
        };
        await battleReady;
        careerBattle = true;
        void sound.playBgm('arena-battle');
        const side = (mon: typeof red): TeamPick => ({ members: [pickOf(mon.owned)], control: 'ai', autoSend: true, mega: 'auto' });
        try {
          await switchScreen(async () => {
            // 항복하면 내가 건 쪽이 진다 (레드 = 왼쪽 0, 블루 = 오른쪽 1)
            arenaPickSide = pick === 'red' ? 0 : 1;
            await startBattle(side(red), side(blue), () => void finishArena(pick, bet, odds, sponsor?.name ?? ''));
            screen.close();
            arenaScreen = null;
          });
        } catch (error) {
          careerBattle = false;
          await refund();
          void sound.playBgm('arena');
          throw new Error(`배틀을 준비하지 못해 판돈을 돌려드렸습니다. 다시 시도해 주세요. (${error instanceof Error ? error.message : String(error)})`);
        }
      },
    });
    await switchScreen(() => {
      arenaScreen = screen;
      screen.show();
      home.hide();
    });
  }

  /** 투기장 배틀이 끝났다: 정산(적중 = 판돈 × 배당, 무승부 = 판돈 반환) 저장 → 결과 창 → 목장 (턴은 그대로) */
  async function finishArena(
    pick: 'red' | 'blue',
    bet: number,
    odds: import('./app/casino').ArenaOdds,
    /** 판돈을 대신 내 준 사람 (스토리). 있으면 지거나 비겨도 잃지 않고, 비기면 판돈은 그 사람에게 돌아간다 */
    sponsor = '',
  ): Promise<void> {
    if (arenaResult) return;
    arenaPickSide = null;
    const casino = await import('./app/casino');
    const { showArenaResult } = await import('./ui/casinoLobby');
    const store = activeStore;
    const winnerSide = game?.winnerSide ?? null;
    const winner = winnerSide === 0 ? 'red' : winnerSide === 1 ? 'blue' : null;
    const rawPaid = casino.payout(pick, winner, bet, odds);
    const paid = sponsor && winner !== pick ? 0 : rawPaid;
    let saveError = '';
    if (activeCareer && paid > 0) {
      activeCareer = casino.settleBet(activeCareer, paid);
      try {
        await battleSpeedSave;
        await store?.save(activeCareer);
      } catch (error) {
        saveError = error instanceof Error ? error.message : String(error);
      }
    }
    arenaResult = showArenaResult({
      winner,
      pick,
      bet,
      paid,
      saveError,
      sponsor: sponsor || undefined,
      onConfirm: async () => {
        const after = activeCareer;
        void sound.playBgm('home');
        await switchScreen(() => {
          careerBattle = false;
          game = null;
          fx.reset();
          arenaResult = null;
          if (farm && after) {
            farm.setHudState(hudStateOf(after));
            farm.show();
            farm.setPaused(false);
          }
        });
        // 스토리: 결과창을 닫고 목장에 돌아온 뒤 (적중 win / 빗나감 lose / 무승부 draw)
        emitStory('arena-done', winner === null ? 'draw' : winner === pick ? 'win' : 'lose');
      },
    });
  }

  /** 알림에서 '나중에'를 눌렀다: 세이브에 적고 그 포켓몬의 말풍선을 고친다. */
  async function snoozeAndRefresh(monId: string, kind: PokemonNoticeKind): Promise<void> {
    const store = activeStore;
    if (!activeCareer || !store) return;
    const next = snoozeNotice(activeCareer, monId, kind);
    if (next === activeCareer) return;
    activeCareer = next;
    const updated = next.owned.find((mon) => mon.id === monId);
    const entry = updated ? rosterByKey.get(updated.speciesKey) : undefined;
    if (updated && farm) farm.updateOwned(normalizeOwned(updated, entry));
    try {
      await store.save(next);
    } catch (error) {
      console.warn('알림 상태를 저장하지 못했습니다', error);
    }
  }

  /** 부상당한 포켓몬의 반창고 말풍선/오른쪽 알림 → 부상 확인 팝업. */
  function openInjury(owned: OwnedPokemon): void {
    const currentCareer = activeCareer;
    const home = farm;
    if (!currentCareer || !home || injuryPopup) return;
    const current = currentCareer.owned.find((mon) => mon.id === owned.id);
    const entry = current ? rosterByKey.get(current.speciesKey) : undefined;
    if (!current || !entry) return;
    const mon = normalizeOwned(current, entry);
    void sound.playSfx('injury');
    void import('./ui/injuryPopup')
      .then(({ InjuryPopup }) => {
        if (injuryPopup) return;
        const popup = new InjuryPopup({
          mon,
          entry,
          onClose: () => {
            injuryPopup = null;
            home.setPaused(false);
            void snoozeAndRefresh(mon.id, 'injury');
          },
        });
        injuryPopup = popup;
        home.setPaused(true);
        popup.show();
      })
      .catch((error) => console.warn('부상 팝업을 열지 못했습니다.', error));
  }

  /** 진화할 수 있는 포켓몬의 별 말풍선 → 진화 창 (진화시킨다 / 나중에). */
  function openEvolve(owned: OwnedPokemon): void {
    const currentCareer = activeCareer;
    const home = farm;
    const store = activeStore;
    if (!currentCareer || !home || !store || moveLearn || evolvePanel || safariLobby || inSafari || battleLobby || resultScreen || careerBattle) return;
    const current = currentCareer.owned.find((mon) => mon.id === owned.id);
    const from = current ? rosterByKey.get(current.speciesKey) : undefined;
    if (!current || !from) return;
    const normalized = normalizeOwned(current, from);
    const to = evolutionTarget(from, normalized, rosterByKey);
    if (!to) return;
    let evolved = false;
    let extra: OwnedPokemon | undefined;
    const panel = new EvolvePanel({
      mon: normalized,
      from,
      to,
      onEvolve: async () => {
        if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
        const result = evolveOwned(activeCareer, rosterByKey, owned.id);
        if (!result) throw new Error('지금은 진화할 수 없습니다.');
        await store.save(result.career);
        activeCareer = result.career;
        evolved = true;
        extra = result.extra;
        return result.mon;
      },
      onClose: (later) => {
        evolvePanel = null;
        if (!careerBattle) home.setPaused(false);
        // 진화했으면 종(그림)이 바뀌었으므로 그 포켓몬만 같은 자리에 다시 세운다.
        const after = evolved ? activeCareer?.owned.find((mon) => mon.id === owned.id) : undefined;
        if (after) home.replaceOwned(normalizeOwned(after, rosterByKey.get(after.speciesKey)));
        // 토중몬 → 아이스크로 껍질몬도 생겼으면 목장에 세우고 알린다 (2026-10-29)
        if (extra && activeCareer) {
          home.refreshPartners(partyMons(activeCareer, rosterByKey));
          void import('./ui/skyDialog').then(({ alertSky }) => alertSky('빈칸에 껍질몬이 나타났다!'));
        }
        // '나중에': 별 말풍선을 내리고 오른쪽 별 목록에만 남긴다.
        if (later) void snoozeAndRefresh(owned.id, 'evolve');
      },
    });
    evolvePanel = panel;
    home.setPaused(true);
    panel.show();
  }

  /**
   * 게스트/로그인 뒤 게임에 들어간다. 파트너를 이미 골랐으면 바로 목장, 처음이면 '어떤 파트너를 고를까?'.
   * 파트너를 받으면 첫 세이브를 남기고 그 포켓몬과 함께 목장으로 간다.
   */
  let entering = false;
  /**
   * 설정 > [구글 계정으로 세이브 이전] (게스트만, 2026-10-29). 지금 세이브를 저장해 두고 '이전 중' 표시를 남긴 뒤
   * 구글 로그인으로 떠난다. 돌아오면 로그인 화면이 바로 이어 가고 onSignedIn 이 옮긴다 (ui/guestTransferFlow.ts).
   */
  async function startGuestTransfer(store: CareerStore): Promise<void> {
    const current = activeCareer;
    if (!current || profile || isMovedGuest(current)) return;
    const { alertSky, confirmSky } = await import('./ui/skyDialog');
    const ok = await confirmSky(
      `구글 로그인 뒤 이 세이브를 구글 계정으로 옮겨요.

${describeCareer(current)}

계정에 이미 세이브가 있으면 어느 쪽으로 할지 고를 수 있어요.`,
      document.body,
      { yes: '구글로 로그인', no: '취소' },
    );
    if (!ok) return;
    try {
      await store.save(current);
      markGuestTransfer(current.saveId);
      await auth.signInWithGoogle();
      // 성공하면 구글 페이지로 떠나므로 보통 여기까지 오지 않는다
    } catch (error) {
      clearGuestTransfer();
      await alertSky(error instanceof Error ? error.message : '구글 로그인을 시작하지 못했어요.');
    }
  }

  async function enterGame(): Promise<void> {
    const store = careerStore;
    if (!store || entering) return;
    entering = true;
    try {
      const [, roster] = await gameReady;
      let save = null;
      try {
        save = await store.load(0);
      } catch (error) {
        console.warn('세이브를 읽지 못했습니다', error);
      }
      // 2026-10-23: 0일(튜토리얼 일요일) 세이브는 1일로 옮긴다 — 첫날부터 외출이 막히던 문제.
      // 단, 튜토리얼2(스토리)가 만든 '봄 0일 · 튜토리얼' 날은 그대로 둔다 (이어하기, 2026-10-25).
      if (save && save.player.day === 0 && !save.player.dayLabel && !save.story?.active) {
        save = { ...save, player: { ...save.player, day: 1 } };
        await store.save(save).catch(() => undefined);
      }
      if (save) {
        const withRanch = ensureRanchDefaults(save);
        if (withRanch !== save) {
          save = withRanch;
          await store.save(save).catch(() => undefined);
        }
      }
      // 배틀팩토리 전투 중 앱이 꺼졌으면 앱을 다시 켠 즉시 타임아웃 기록을 남긴다.
      // 단, 배포로 빌드가 바뀐 경우는 배포 안전장치를 위해 남겨 두고 배틀팩토리에서 같은 전투를 다시 연다.
      if (save?.factory?.run?.phase === 'battle') {
        // 이 정리는 실패해도 게임 진입을 막지 않는다. 특히 배포 직후 옛 청크를 못 받는 경우가 있다.
        try {
          const { endFactoryRun, factoryOf, withFactory } = await import('./app/factory');
          const script = document.querySelector<HTMLScriptElement>('script[type="module"]');
          const stamp = script?.src || location.href;
          const run = save.factory.run;
          if (!run.battleBuild || run.battleBuild === stamp) {
            const ended = endFactoryRun(factoryOf(save), run, 'timeout');
            save = withFactory(save, ended.state);
            await store.save(save).catch((error) => console.warn('배틀팩토리 타임아웃 기록을 저장하지 못했습니다', error));
          }
        } catch (error) {
          console.warn('배틀팩토리 타임아웃 정리를 건너뜁니다', error);
        }
      }
      // 전투 튜토리얼(시험) 도중에 껐으면 시험을 처음부터 다시 한다 (2026-10-25 사용자 결정).
      // tutorialStarted 는 새로 시작한 세이브에만 있어서, 튜토리얼이 생기기 전의 옛 세이브는 끌려가지 않는다.
      // 2026-10-29: 시험 스토리(tutorial-exam)가 진행 중으로 남아 있어도 체크포인트 이어하기 대신 처음부터 한다.
      // 시험 배틀은 기다리지 않는 배틀(교체 실습)이라, 배틀이 '끝냄'으로 저장된 뒤 끊기면(예: VS 화면 도중 새 배포)
      // 이어하기가 배틀을 건너뛰고 '교체 가능' 사건만 영영 기다리며 멈췄다. 대여는 세이브에 없으니 다시 해도 잃는 것이 없다.
      // 다른 스토리(마을 등)가 진행 중이면 아래 이어하기가 그 체크포인트부터 다시 재생한다.
      const examActive = save?.story?.active?.id === 'tutorial-exam';
      if (
        save &&
        hasChosenStarter(save) &&
        save.flags.tutorialStarted &&
        !save.flags.tutorialDone &&
        (!save.story?.active || examActive) &&
        !save.story?.done?.['tutorial-exam']
      ) {
        // 남은 진행 표시(끝낸 스텝 포함)를 지운다 — 시험 스토리는 새로 시작할 때 진행을 처음부터 다시 적는다
        if (examActive) {
          save = withUpdatedAt({ ...save, story: { ...save.story!, active: null } });
          await store.save(save).catch(() => undefined);
        }
        rosterByKey = new Map(roster.map((entry) => [entry.key, entry]));
        activeCareer = save;
        activeStore = store;
        const veil = blackVeil('is-on');
        login?.dismiss();
        await startExamStory(roster, store, veil);
        return;
      }
      if (save && hasChosenStarter(save)) {
        // 진행 중이던 스토리(튜토리얼2 등)가 있으면 목장을 연 뒤 그 체크포인트부터 다시 재생한다 (2026-10-25)
        const active = save.story?.active ?? null;
        const resume = active ? await findStoryById(active.id) : null;
        // 이어할 스토리가 있으면 목장이 잠깐 비치지 않게 검은 막을 먼저 덮는다 (스토리 막이 덮이면 걷는다)
        let preVeil: HTMLElement | null = null;
        if (active && resume) {
          storyRunning = true;
          preVeil = blackVeil('is-on');
        }
        // ① 로그인 → 목장: 로딩 막 뒤에서 (로그인과 같은 배경이라 이음매 없이 넘어간다)
        await switchScreen(() => openFarm(roster, save!, store));
        if (active && resume) {
          await runStory(resume, {
            checkpoint: active.checkpoint || undefined,
            vars: active.vars,
            doneSteps: active.doneSteps ?? [],
            startVeiled: true,
            onReady: () => preVeil?.remove(),
          });
          preVeil?.remove();
        } else if (active && activeCareer) {
          // 스토리가 지워졌으면 진행 표시만 지운다
          const cleared = withUpdatedAt({ ...activeCareer, story: { ...activeCareer.story, active: null } });
          activeCareer = cleared;
          await store.save(cleared).catch(() => undefined);
        }
        return;
      }
      // 2026-10-23: 스타팅 전에 남주/여주를 고른다. 고른 캐릭터가 프로필 초상화가 된다.
      const { CharacterSelectScreen } = await import('./ui/characterSelectScreen');
      const characterScreen = new CharacterSelectScreen({
        defaultName: profile?.displayName ?? '',
        onDone: async (character, playerName) => {
          // 이름 확인 뒤 스타팅 화면을 부르는 동안 로그인 화면이 비치지 않게 로딩 막을 먼저 덮는다.
          await switchScreen(async () => {
            characterScreen.close();
            const starters = await loadStarters();
            const byKey = new Map(roster.map((entry) => [entry.key, entry]));
            const starterEntries = [...starters.starters.flat(), ...BRAVE_STARTERS, ...ORIGINAL_EXTRA]
              .map((key) => byKey.get(key))
              .filter((entry): entry is RosterEntry => Boolean(entry));
            await preloadWithin([...startingCardUrls(), ...starterEntries.map((entry) => portraitUrl(entry))], 8000);
            const screen = new StarterScreen({
              starters,
              roster,
              onDone: async (partner) => {
                const created = createStarterCareer(playerName || '게스트', partner, new Date(), character);
                // 시험을 시작했다는 표시: 도중에 끄면 다음 접속 때 시험부터 다시 (2026-10-25)
                const next = withUpdatedAt({
                  ...created,
                  flags: { ...created.flags, tutorialStarted: true, starterId: created.party[0] ?? '' },
                });
                await store.save(next);
                // 새 세이브가 만들어졌으니 세이브 초기화 표시를 지운다 (게스트 로컬 저장 포함).
                clearSaveReset();
                // 스타터 화면을 닫고, 목장은 열지 않은 채 전투 튜토리얼로 넘어간다 (2026-10-25 사용자 지시).
                // 페이드아웃으로 덮은 짧은 사이에 화면을 바꿔 잡다한 화면(선택 화면 등)이 비치지 않게 한다.
                const veil = blackVeil('is-fast');
                await new Promise((resolve) => setTimeout(resolve, 80));
                veil.classList.add('is-on');
                await new Promise((resolve) => setTimeout(resolve, 240));
                // 페이드가 덜 끝났어도 화면을 바꾸기 전에 완전히 검게 한다
                veil.style.transition = 'none';
                veil.style.opacity = '1';
                rosterByKey = new Map(roster.map((entry) => [entry.key, entry]));
                activeCareer = next;
                activeStore = store;
                login?.dismiss();
                screen.close();
                await startExamStory(roster, store, veil);
              },
            });
          });
        },
      });
    } catch (error) {
      entering = false;
      console.error('게임에 들어가지 못했습니다', error);
      // 무한 로딩으로 남지 않게 로딩 막과 로그인 버튼을 풀고 안내한다.
      login?.release();
      hideBootLoading();
      void import('./ui/skyDialog')
        .then(({ alertSky }) =>
          alertSky(
            '게임을 불러오지 못했습니다.\n세이브는 그대로 있으니 새로고침 후 다시 시도해 주세요.\n계속되면 게스트 세이브를 내보낸 뒤 관리자에게 알려 주세요.',
          ),
        )
        .catch(() => undefined);
    }
  }

  /**
   * 화면을 바꾸는 동안 덮는 검은 막. CSS 를 못 읽었어도 덮이도록 꼭 필요한 모양은 인라인으로 준다
   * (2026-10-26: 스타터 → 시험 사이에 막이 투명해 개발 배틀 시뮬레이터 화면이 비치던 문제).
   */
  function blackVeil(state: 'is-on' | 'is-fast'): HTMLElement {
    const veil = document.createElement('div');
    veil.className = `tutorial-fade ${state}`;
    Object.assign(veil.style, { position: 'fixed', inset: '0', zIndex: '1600', background: '#000', pointerEvents: 'none' });
    document.body.append(veil);
    return veil;
  }

  /** 스토리 목록에서 id 로 찾기 (이어하기) */
  /**
   * 챔피언 설정의 [엔딩 크레딧 다시 보기].
   * 엔딩 스토리 전체(뒤의 배틀·보상)가 아니라 credits 스텝만 잘라서 재생하고 홈으로 돌아간다 (2026-11-01 사용자).
   */
  async function replayEndingCredits(): Promise<void> {
    const career = activeCareer;
    if (!career || storyRunning || rankOf(career.player.rank) !== '챔피언') return;
    const story = await findStoryById('ending-credits');
    const credits = story?.steps.find((step) => step.kind === 'credits');
    if (!story || !credits) {
      const { alertSky } = await import('./ui/skyDialog');
      await alertSky('엔딩 크레딧 스토리를 찾지 못했습니다.');
      return;
    }
    // 보상·배틀·후일담이 붙은 원본 스토리를 쓰지 않고, 크레딧 스텝 하나만 재생한다.
    const replay: StoryDef = {
      ...story,
      id: 'ending-credits-replay',
      title: '엔딩 크레딧',
      enabled: true,
      repeat: 'repeat',
      trigger: { timing: 'manual' },
      steps: [credits],
    };
    void runStory(replay);
  }
  async function findStoryById(id: string): Promise<StoryDef | null> {
    try {
      const data = await import('./app/story/storyData');
      const { stories } = await data.loadStories();
      return stories.find((story) => story.id === id) ?? null;
    } catch {
      return null;
    }
  }

  /**
   * 전투 튜토리얼(시험) = 스토리 'tutorial-exam' (2026-10-26, 발동: event 'new-game').
   * 끝나면 그 스토리의 chain 스텝이 튜토리얼2(마을)로 이어 간다. veil 은 스타터 화면에서 덮어 둔 검은 막.
   * 스토리가 없거나 오류로 멈추면 시험을 끝낸 것으로 적고 반드시 목장을 연다 (화면이 멈추지 않게).
   */
  async function startExamStory(roster: RosterEntry[], store: CareerStore, veil: HTMLElement | null): Promise<void> {
    const current = activeCareer;
    if (!current) return;
    const exam = await findEventStory('new-game', current);
    if (exam) {
      await runStory(exam, { startVeiled: true, onReady: () => veil?.remove() });
      veil?.remove();
      // 스토리가 tutorialDone 을 적지 못하고 끝났으면(오류 등) 여기서 적는다
      const after = activeCareer;
      if (after && !after.flags.tutorialDone) {
        const fixed = withUpdatedAt({ ...after, flags: { ...after.flags, tutorialDone: true } });
        activeCareer = fixed;
        await store.save(fixed).catch(() => undefined);
      }
      return;
    }
    console.warn('시험 스토리(tutorial-exam)를 찾지 못해 목장으로 갑니다.');
    const fixed = withUpdatedAt({ ...current, flags: { ...current.flags, tutorialDone: true } });
    activeCareer = fixed;
    await store.save(fixed).catch(() => undefined);
    await switchScreen(() => openFarm(roster, fixed, store)).catch(() => undefined);
    veil?.remove();
  }

  /** 개발 서버 전용 스토리 생성기 (2026-10-25, src/ui/story/storyEditor.ts). 로그인 화면 위에 띄운다. */
  let storyEditor: import('./ui/story/storyEditor').StoryEditor | null = null;
  async function openStoryEditor(): Promise<void> {
    if (!import.meta.env.DEV) return;
    if (storyEditor) {
      storyEditor.show();
      return;
    }
    const [, roster] = await gameReady;
    const { StoryEditor } = await import('./ui/story/storyEditor');
    storyEditor = new StoryEditor({ roster, maps: () => mapList().map((map) => map.key) });
    storyEditor.show();
  }

  async function openDevHome(): Promise<void> {
    if (!devScreen.home) {
      const { DevHomeScreen: Screen } = await import('./ui/devHomeScreen');
      devScreen.home = new Screen();
      if (devRoster.length > 0) devScreen.home.setRoster(devRoster);
    }
    devScreen.home.show();
    clearDevHomePending();
  }
  /**
   * 끊김 (2026-10-29 동시 실행 방지): 이 화면은 더 저장하지 않고 [새로고침] 만 보인다. 지금 상태는 백업 칸에 남긴다.
   * - 다른 기기(창)가 이 세이브로 들어옴 (playSession)
   * - 그 사이 다른 기기(창)가 저장했거나 다른 세이브로 바꿈 — 게스트 세이브 이전·초기화 (cloudSave push)
   * - 다른 탭에서 이 게스트 세이브를 구글 계정으로 옮김 (GuestCareerStore)
   */
  function disconnect(message: string): void {
    stopSaving();
    const store = careerStore;
    const current = activeCareer;
    // 저장을 멈춘 뒤라 각 저장소가 백업 칸에만 쓴다
    if (store && current) void store.save(current).catch(() => undefined);
    sound.suspendAll();
    showDisconnected(message);
  }
  /**
   * 로그인이 풀려 서버에 못 올림 (2026-11-05 Supabase 장애 뒤 세션을 잃은 기기). 한 페이지에 한 번만 묻는다.
   * 진행은 계정 로컬 캐시에 계속 저장된다. [다시 로그인]: 지금 상태를 로컬에 저장하고 로그아웃 → 로그인 화면.
   * 다시 로그인하면 sync 가 더 최근인 이 기기 세이브를 서버에 올린다 (그 사이 다른 기기가 저장했으면 백업 칸에 둔다).
   */
  let signedOutAsked = false;
  function askSignInAgain(): void {
    if (signedOutAsked) return;
    signedOutAsked = true;
    void (async () => {
      const { confirmSky } = await import('./ui/skyDialog');
      const again = await confirmSky(
        '로그인이 만료되어 서버에 저장하지 못했어요.\n진행은 이 기기에 저장되고 있어요. 다시 로그인하면 서버에 올라가요.',
        document.body,
        { yes: '다시 로그인', no: '나중에' },
      );
      if (!again) return;
      const store = careerStore;
      const current = activeCareer;
      if (store && current) await store.save(current).catch((error) => console.warn('로그아웃 전 저장 실패', error));
      setLoginNotice('다시 로그인하면 이 기기의 진행을 서버에 올려요.');
      await auth.signOut().catch(() => undefined);
      window.location.reload();
    })();
  }
  setKickedHandler(() =>
    disconnect('다른 기기(창)에서 접속해 이 화면의 연결이 끊겼습니다.\n[새로고침]을 누르면 다시 접속할 수 있어요.'),
  );
  /**
   * 들어가기 전에 이 세이브를 다른 기기(창)에서 실행 중인지 보고, 그렇다면 '끊고 접속할까요?' 묻는다 (2026-10-29, playSession).
   * 들어가면 true. 한 번 들어간 뒤(또는 묻는 중) 다시 부르면 false — [이어하기] 를 두 번 눌러도 한 번만 들어간다.
   */
  let claimState: 'idle' | 'asking' | 'done' = 'idle';
  async function claimEntry(key: string, userId: string | null): Promise<boolean> {
    if (claimState !== 'idle') return false;
    claimState = 'asking';
    let ok = true;
    try {
      ok = await claimPlay(key, userId, async () => {
        const { confirmSky } = await import('./ui/skyDialog');
        return confirmSky(
          '다른 기기(창)에서 이미 실행 중입니다. 끊고 접속할까요?\n(그쪽에서 저장하지 않은 진행은 사라져요)',
          document.body,
          { yes: '끊고 접속', no: '취소' },
        );
      });
    } catch (error) {
      // 확인을 못 하면 그냥 들어간다 (그 사이 다른 곳의 저장은 저장 번호 확인이 막는다)
      console.warn('다른 기기(창) 실행 확인을 하지 못했습니다', error);
    }
    claimState = ok ? 'done' : 'idle';
    return ok;
  }
  /** 게스트 세이브 이전을 한 번만 돌린다 (로그인 화면이 잠그지만, 평소 입장이 같이 돌면 옮긴 세이브를 덮어쓸 수 있어 한 번 더 막는다) */
  let transferStarted = false;
  const login = shouldShowLogin()
    ? new LoginScreen({
        auth,
        onGuest: () => {
          void claimEntry('guest', null).then((ok) => {
            if (!ok) return;
            profile = null;
            syncedCareer = null;
            const guestStore = new GuestCareerStore(guestDbName());
            guestStore.onMovedElsewhere = () =>
              disconnect('다른 탭(창)에서 이 게스트 세이브를 구글 계정으로 옮겼어요.\n[새로고침]을 눌러 주세요.');
            careerStore = guestStore;
            void enterGame();
          });
        },
        onSignedIn: (next) => {
          if (transferStarted) return;
          // 설정 > [구글 계정으로 세이브 이전] 에서 로그인하고 돌아왔으면 먼저 옮긴다 (2026-10-29, ui/guestTransferFlow.ts).
          // 취소·실패면 로그아웃하고 로그인 화면으로 돌아가 게스트로 이어 한다 (게스트 세이브는 그대로).
          const pending = readGuestTransfer();
          if (pending) {
            transferStarted = true;
            clearGuestTransfer();
          }
          void (async () => {
            // 이전 확인창은 부팅 로딩이 걷힌 뒤에 띄운다 (가려진 채 Enter 로 눌리지 않게)
            if (pending) await bootLoadingHidden();
            // 다른 기기(창)에서 이 계정으로 실행 중이면 묻는다. 동기화보다 먼저 — 그쪽을 멈춘 뒤 최신 세이브를 받는다
            if (!(await claimEntry(`acct:${next.id}`, next.id))) {
              if (pending) {
                setLoginNotice('세이브 이전을 취소했어요. 게스트 세이브는 그대로예요.');
                await auth.signOut().catch(() => undefined);
                window.location.reload();
              } else {
                login?.release();
              }
              return;
            }
            profile = next;
            const local = new LocalCareerStore(accountDbName(next.id));
            const remote = new SupabaseCareerStore();
            const synced = new SyncedCareerStore(local, remote, accountDbName(next.id));
            synced.onReplaced = () =>
              disconnect('다른 기기(창)에서 이 세이브를 저장해 이 화면의 연결이 끊겼습니다.\n[새로고침]을 누르면 최신 세이브로 이어 해요.');
            synced.onSignedOut = askSignInAgain;
            syncedCareer = synced;
            careerStore = synced;
            if (pending) {
              const result = await import('./ui/guestTransferFlow')
                .then(({ runGuestTransfer }) => runGuestTransfer({ pending, profile: next, synced, remote }))
                .catch((error) => {
                  console.warn('세이브 이전 화면을 열지 못했습니다', error);
                  return 'cancel' as const;
                });
              if (result === 'account') {
                await enterGame();
                await syncFactoryBestToServer();
                return;
              }
              setLoginNotice('세이브 이전을 취소했어요. 게스트 세이브는 그대로예요.');
              await auth.signOut().catch(() => undefined);
              window.location.reload();
              return;
            }
            // 로그인 직후 로컬/클라우드 세이브를 맞춘다. 실패해도 로컬로 플레이는 계속된다.
            // 동기화가 끝난 뒤에 세이브를 읽어 첫 시작인지 본다 (실패해도 로컬 세이브로 들어간다).
            await synced.sync().catch((error) => console.warn('세이브 동기화 실패', error));
            await enterGame();
          })();
        },
        // DEV 메뉴는 개발 서버에서만 만든다. 배틀은 기존 선택/배틀 화면을 그대로 쓰고,
        // 홈 UI는 로그인 지도와 별개의 편집 화면을 연다.
        dev: import.meta.env.DEV
          ? {
              onBattle: () => {},
              onStory: () => {
                void openStoryEditor().catch((error) => console.error('스토리 생성기를 열지 못했습니다', error));
              },
              onHome: () => {
                // DEV 홈 청크를 불러오는 동안 뒤의 선택 화면(남색)이 비치지 않도록
                // 같은 지도 배경을 먼저 띄운다. 홈 UI가 뜨면 이 배경은 지운다.
                showDevHomePending();
                void openDevHome().catch((error) => {
                  clearDevHomePending();
                  console.error('홈 UI 개발 화면을 열지 못했습니다', error);
                });
              },
            }
          : undefined,
      })
    : null;
  /** 로그인/게스트 저장소의 로컬·클라우드 세이브를 맞춘다 (개발 콘솔·다음 화면에서 쓴다). */
  async function syncCareer() {
    return syncedCareer ? syncedCareer.sync() : null;
  }

  const canvas = document.getElementById('game') as HTMLCanvasElement;
  // 맵 목록(맵 그림까지)과 포켓몬 목록·기술 데이터를 함께 받아 온다. 맵이 정해진 다음에야
  // 배경을 까는 렌더러와 카메라(맵 크기·맵별 확대 비율을 쓴다)를 만들 수 있다.
  const [, roster] = await gameReady;
  setBootStatus('화면을 준비하는 중…', '거의 다 됐어요.');
  // DEV 홈 UI는 로스터가 준비된 뒤부터 목록을 채운다 (먼저 열었으면 이때 채워진다).
  devRoster = roster;
  devScreen.home?.setRoster(roster);
  // 메가스톤 -> 메가진화한 모습 (스톤 92개 중 이 게임에 그 모습이 있는 것만)
  const megaForms = await loadMegaForms();
  // 폼 체인지 모습 (2026-10-28, src/game/forms.ts)
  setFormData(await loadFormChanges());
  preloadVfx();
  // 발밑의 진영 링도 미리 받아 둔다 (배틀이 시작되자마자 보이도록).
  preloadRings();
  // 교체 연출(볼에서 나오기·볼로 들어가기)의 볼·섬광·레이저 그림도 미리 받아 둔다
  // (첫 교체 때 불러오기를 시작하면 그 연출이 통째로 건너뛰어진다).
  preloadSwapFx();
  // 메가진화 연출(빛 띠·흰 구체·무지개 마크·금빛 섬광이 한 장에 합쳐진 시트)도 같은 까닭으로 미리 받아 둔다.
  preloadMegaFx();
  const renderer = new Renderer(canvas, currentMap());
  // 배틀 카메라: 두 포켓몬을 함께 비추면서, 붙어 있으면 그 맵의 확대 비율(기본은 맵 세로의 70% = 1.43배)로
  // 당기고 멀어지면 둘 다 화면에 남을 때까지 물러난다 (render/camera.ts). 기술시연 창은 자기 카메라를 쓴다.
  const camera = new BattleCamera();
  // 화면 양옆의 팀 줄. 직접 조작하는 쪽은 아이콘을 필드(캔버스)로 끌어다 놓아 교체한다.
  const teamBar = new TeamBar(
    [document.getElementById('team-left')!, document.getElementById('team-right')!],
    canvas,
  );
  // 배틀 HUD (hud07): 필드 위쪽 좌/우 이름·레벨·HP 판, 가운데 남은 시간, 판 아래 타입·몬스터볼 (ui/battleHud.ts)
  // 배틀 UI v2 컬러 테마 (자료/ui/brave_ui_v2_1920x1080). 양옆 교체 줄에 고른 테마를
  // 무대에 CSS 변수로 입힌다 (개발자 모드 'UI 테마' 탭에서 바꾼다).
  const stage = document.getElementById('stage')!;
  applyBraveTheme(stage, 'side', savedBraveTheme('side'));
  const battleHud = new BattleHud(document.getElementById('field')!);
  // 아래 중앙의 배속 버튼 (타이머 그림 박스). 누를 때마다 1 → 1.5 → 2 → 2.5배.
  const speedBox = new BattleSpeedBox(document.getElementById('field')!, {
    getSpeed: () => battleSpeed,
    onChange: setBattleSpeed,
  });
  // 기술 패널: 화면 아래 좌/우에 기술 칸과 PP 를 얹는다 (ui/movePanel.ts)
  const movePanel = new MovePanel(document.getElementById('field')!);
  // 배틀 우측 상단 항복 (2026-10-24): 오른쪽 HUD/사이드바와 겹치지 않게 화면 끝에 작게 둔다.
  const surrenderButton = document.createElement('button');
  surrenderButton.type = 'button';
  surrenderButton.className = 'battle-surrender';
  surrenderButton.textContent = '항복';
  surrenderButton.hidden = true;
  document.getElementById('field')!.append(surrenderButton);
  let surrenderAbort: AbortController | null = null;
  const askSurrender = async (): Promise<void> => {
    if (!game || game.over || surrenderAbort) return;
    const { confirmSky } = await import('./ui/skyDialog');
    const controller = new AbortController();
    surrenderAbort = controller;
    // 지하 투기장은 양쪽 모두 AI 이고 내가 건 쪽이 '내 편'이다: 항복하면 건 쪽이 진다(판돈을 잃는다)
    const loser = arenaPickSide ?? 0;
    const yes = await confirmSky(
      arenaPickSide !== null
        ? `항복하면 예측한 ${arenaPickSide === 0 ? '레드' : '블루'} 팀이 진 것으로 처리되어 판돈을 잃습니다.\n정말로 항복하시겠습니까?`
        : '정말로 항복하시겠습니까?',
      document.body,
      { yes: '예', no: '아니오' },
      controller.signal,
    );
    if (surrenderAbort === controller) surrenderAbort = null;
    if (yes && game && !game.over) {
      game.surrender(loser);
      surrenderButton.hidden = true;
    }
  };
  surrenderButton.addEventListener('click', () => void askSurrender());

  // 기술 패널 가운데 위의 메가진화 아이콘 (필드 칸에 얹는다)
  const megaButton = new MegaButton(document.getElementById('field')!);
  const demo = new MoveDemo(currentMap());

  let game: Game | null = null;
  let debug = false;
  /**
   * 히트스톱: 이 시각(performance.now)까지는 판정을 멈추고 연출만 흐르게 한다.
   * 킷은 임팩트·급소 때 게임 루프를 멈추라고 권한다 (fx.js 의 hitstop).
   */
  let hitstopUntil = 0;

  /**
   * 배틀 연출(fx): 기술명 팝업 · 데미지 숫자 · 랭크 화살표 · 기절 임팩트 (ui/battleFx.ts).
   * 자리는 월드 좌표로 넘기고, 이 클래스가 카메라를 되짚어 필드 칸의 CSS px 로 옮긴다.
   * 캔버스에 얹는 것(임팩트·흔들림)은 frame() 으로 꺼내 renderer 에 넘긴다.
   */
  const fx = new BattleFX(document.getElementById('field')!, {
    view: { width: VIEW_W, height: VIEW_H },
    // 선택 화면 뒤(배틀 없음)에는 연출도 없다: 카메라를 주지 않으면 월드 전체가 한 화면인 것으로 본다.
    camera: () => (game ? camera : null),
    assetBase: 'assets/hud/1x/',
    onHitstop: (ms) => {
      hitstopUntil = performance.now() + ms;
    },
  });

  function backToSelect(): void {
    careerBattle = false;
    game = null;
    // 배틀 화면을 떠나므로 연출(이름표·글자)도 남기지 않는다.
    fx.reset();
    select.show();
  }

  /**
   * 배틀장(맵)을 고른다: 배경 그림·기억해 둔 맵·선택 화면의 표시까지 한자리에서 바꾼다.
   * 선택 화면에서 게임 시작 밑의 배틀장 한 칸(고르는 창)과 개발자 모드 '맵' 탭이 함께 쓴다.
   * 그림은 부팅 때 전부 받아 두지 않으므로, 고른 맵의 그림만 뒤에서 받아 온다
   * (renderer 는 같은 맵 객체를 들고 있어 그림이 도착하면 다음 프레임부터 보인다).
   * 다음 배틀은 이 맵에서 시작한다.
   */
  function chooseMap(map: MapDef): void {
    useMap(map);
    renderer.setMap(map);
    select.refreshMaps();
    void ensureMapImage(map);
  }

  /** 메가스톤 대신 배우고 있으면 메가진화하는 기술 (mega.json 에 이 키로 모습이 있다). 화룡점정 = 메가레쿠쟈 */
  const MEGA_MOVES = ['dragonascent'];

  /**
   * 이 포켓몬이 지닌 메가스톤이 이 포켓몬의 것이면(레쿠쟈는 화룡점정을 배우고 있으면),
   * 메가진화한 모습의 스프라이트까지 불러온다.
   */
  async function megaOf(pick: Pick, headless = false): Promise<MegaLook | null> {
    // 세이브에서 온 개체는 친밀도 200 이상이어야 메가진화할 수 있다.
    // (개발용 선택 화면 픽은 friendship 이 없어 예전처럼 허용)
    if (pick.friendship !== undefined && !canMegaWithFriendship(pick.friendship)) return null;
    const stone = pick.build.item ? megaForms[pick.build.item] : undefined;
    // 레쿠쟈는 메가스톤 없이 화룡점정을 배우고 있으면 메가진화한다 (원작, 2026-11-02). mega.json 의 그 항목 키가 기술 id 다.
    // 지닌 도구는 무엇이든 된다. 한 경기에 한 번(megaUsed)·친밀도 200 은 다른 메가진화와 같다.
    const byMove = MEGA_MOVES.filter((id) => pick.build.moves.includes(id)).map((id) => megaForms[id]);
    const form = [stone, ...byMove].find((candidate) => candidate?.fromKey === pick.entry.key);
    if (!form) return null;
    // 이로치·성별은 메가진화한 모습에도 물려준다. 그 모습에 그런 그림이 없으면 로더가
    // 알아서 있는 그림(일반판·기본 그림)을 쓴다. 헤드리스는 그림 없이 메타만 읽는다.
    const sprites = await (headless ? loadHeadlessSpriteSet : loadSpriteSet)(
      form.form,
      pick.shiny,
      pick.gender === 'female',
    );
    return { entry: form.form, sprites };
  }

  /**
   * 지닌 도구로 정해지는 모습 (폼 체인지 2단계, 2026-10-28): 자시안 녹슨검 · 자마젠타 녹슨방패 · 기라티나 백금옥/큰백금옥 ·
   * 디아루가 큰금강옥 · 펄기아 큰백옥 · 오거폰 가면 · 아르세우스·실버디 플레이트 · 게노세크트 카세트.
   * 그 모습의 종족값·타입으로 나오고, 지금 특성을 그 모습이 가질 수 없으면(오리진 기라티나 → 부유, 가면 오거폰) 그 모습의 첫 특성을 쓴다.
   */
  function withHeldItemForm(pick: Pick): Pick {
    const def = heldItemForm(pick.entry.key, pick.build.item);
    if (!def) return pick;
    const ability = def.form.abilities.some((entry) => entry.id === pick.build.ability)
      ? pick.build.ability
      : (def.form.abilities[0]?.id ?? pick.build.ability);
    return { ...pick, entry: def.form, build: { ...pick.build, base: baseStatsOf(def.form), ability } };
  }

  /** 특성이 배틀 중에 바꿀 모습들의 그림을 미리 불러온다 (폼 체인지 1단계). 이로치·성별은 물려준다 */
  async function formLooksOf(pick: Pick, headless = false): Promise<Record<string, MegaLook>> {
    const looks: Record<string, MegaLook> = {};
    for (const def of abilityForms(pick.entry.key, pick.build)) {
      looks[def.id] = {
        entry: def.form,
        sprites: await (headless ? loadHeadlessSpriteSet : loadSpriteSet)(def.form, pick.shiny, pick.gender === 'female'),
      };
    }
    return looks;
  }

  /** 팀 전원의 스프라이트를 불러와 배틀에 넘길 꼴로 만든다. 포켓몬 하나만 넘기면 한 마리짜리 팀으로 친다. */
  async function loadTeam(side: Pick | TeamPick, headless = false): Promise<TeamSetup> {
    const team: TeamPick =
      'members' in side ? side : { members: [side], control: 'ai', autoSend: true, mega: 'auto' };
    const members = await Promise.all(
      team.members.map(async (raw) => {
        // 지닌 도구로 정해지는 모습이면 처음부터 그 모습으로 나온다 (폼 체인지 2단계, 2026-10-28)
        const pick = withHeldItemForm(raw);
        return {
          ...pick,
          // 암컷 그림이 따로 있는 포켓몬은 그 그림을 불러온다 (없으면 수컷과 같은 그림이 온다).
          sprites: await (headless ? loadHeadlessSpriteSet : loadSpriteSet)(
            pick.entry,
            pick.shiny,
            pick.gender === 'female',
          ),
          mega: await megaOf(pick, headless),
          forms: await formLooksOf(pick, headless),
        };
      }),
    );
    return { members, control: team.control, autoSend: team.autoSend, mega: team.mega, noSwitch: team.noSwitch };
  }

  /** 종족 키 -> 타입. CPU가 상대 6마리 타입을 보고 3마리를 고를 때 쓴다. */
  function speciesTypes(species: string): readonly string[] {
    return rosterByKey.get(species)?.types ?? [];
  }

  /** CPU 리그 시뮬용: 상대 3마리를 그림 없이 AnimData 메타만 붙인 TeamSetup 으로 (라인업별 캐시). */
  async function buildCpuTeam(
    league: LeagueId,
    trainerId: string,
    members: LeagueMember[],
  ): Promise<TeamSetup> {
    const key = `${league}:${trainerId}:${members.map((member) => member.species).join(',')}`;
    const cached = cpuTeamCache.get(key);
    if (cached) return cached;
    // 리그 설정에 이 게임에 없는 종이 섞여 있어도 그 마리만 빼고 경기를 진행한다.
    const picks = members.flatMap((member) => {
      const entry = rosterByKey.get(member.species);
      if (!entry) {
        console.warn(`상대 ${member.species} 종족 정보를 찾지 못해 이번 라인업에서 뺍니다.`);
        return [];
      }
      return [pickOf(enemyOwned(member, entry, {}))];
    });
    if (picks.length === 0) throw new Error(`상대 ${trainerId} 의 출전 포켓몬이 없습니다.`);
    const team: TeamPick = { members: picks, control: 'ai', autoSend: true, mega: 'auto' };
    // CPU 끼리 시뮬은 화면에 그리지 않는다. PNG·그림자 픽셀 측정을 건너뛰고 메타만 쓴다.
    const setup = await loadTeam(team, true);
    cpuTeamCache.set(key, setup);
    return setup;
  }

  /** 양쪽 팀이 지닌 도구 id 를 모은다 (배틀 화면에 아이콘이 바로 보이도록 미리 불러 두려고). */
  function itemsOf(side: Pick | TeamPick): string[] {
    const picks = 'members' in side ? side.members : [side];
    return picks.map((pick) => pick.build.item).filter((id): id is string => id !== null);
  }

  async function startBattle(
    left: Pick | TeamPick,
    right: Pick | TeamPick,
    onFinish: () => void = backToSelect,
  ): Promise<void> {
    preloadItemIcons([...itemsOf(left), ...itemsOf(right)]);
    // 몰아 둔 클라우드 저장을 배틀 전에 올려 둔다 (기다리지 않는다, 2026-11-03)
    void syncedCareer?.flush();
    // 고른 맵의 그림이 아직 오는 중이면, 배틀이 시작되기 전에 마저 받는다 (빈 배경으로 시작하지 않게).
    await ensureMapImage(currentMap());
    game = new Game(
      await Promise.all([loadTeam(left), loadTeam(right)]),
      onFinish,
      false,
      (pokemon) => void sound.playCry(pokemon.entry.dataId ?? pokemon.entry.key),
      (move) => void sound.playMoveSfx(move.type, move.category),
      (kind) => void sound.playSfx(kind === 'release' ? 'ball-open' : 'ball-return'),
    );
    game.debug = debug;
    // 이 배틀의 연출(fx)을 붙인다. 배틀 안의 사건(피해·랭크·상태이상·기절)이 여기로 흘러 들어간다.
    game.fx = fx;
    fx.reset();
    // 시작 자리에서 밀려 들어오지 않게, 카메라도 곧바로 제자리에 맞춘다.
    camera.snap(game);
    demo.close();
    select.hide();
  }

  // 개발자 모드는 개발 서버로 실행했을 때만 있다. 빌드본에는 코드도 들어가지 않는다.
  let devTools: DevTools | null = null;
  /** 개발자 모드를 열거나 닫는다 (버튼 또는 F2). */
  async function toggleDevTools(): Promise<void> {
    if (devTools?.isOpen) {
      devTools.close();
      return;
    }
    if (!devTools) {
      const { DevTools } = await import('./ui/devTools');
      devTools = new DevTools({
        onDemo: (move) => {
          const [user, target] = select.picks();
          void demo.open(user, target, move);
        },
        // 개발자 모드 '맵' 탭에서 맵을 고르면 바로 그 맵으로 바뀐다 (배경·선택 화면까지).
        onPickMap: chooseMap,
        roster: () => roster,
      });
    }
    devTools.open();
  }

  const select = new SelectScreen(
    roster,
    megaForms,
    startBattle,
    (user, target, move) => {
      void demo.open(user, target, move);
    },
    chooseMap,
    import.meta.env.DEV ? () => void toggleDevTools() : undefined,
  );
  // 선택 화면까지 준비됐다. 게스트를 먼저 눌렀으면 이때 로그인 화면이 걷힌다.
  login?.markReady();
  hideBootLoading();
  // 목장이 먼저 열려 있었어도 이제 프리배틀을 시작할 수 있다.
  battleReadyHolder.resolve?.();

  // 개발 중 콘솔에서 상태를 들여다보거나 수동으로 진행시키기 위한 훅
  if (import.meta.env.DEV) {
    // 특성을 새로 구현하고 설명(abilityText.ts)을 빠뜨렸으면 알린다.
    const untold = Object.keys(ABILITIES).filter((id) => !ABILITY_TEXT[id]);
    if (untold.length > 0) console.warn(`설명이 없는 특성: ${untold.join(', ')}`);
    Object.assign(window, {
      __pbl: {
        roster,
        /** 배틀 UI v2 테마 바꾸기 (area: 'side' 교체 줄). save 가 참이면(기본) 다음 실행에도 기억한다 */
        setBraveTheme: (area: BraveArea, id: string, save = true) => applyBraveTheme(stage, area, id, save),
        braveThemes: Object.keys(BRAVE_THEMES),
        renderer,
        camera,
        fx,
        startBattle,
        /** 메가진화 판정 확인용 (세이브 개체 → 메가 모습, 친밀도 200 미만이면 null) */
        megaOfOwned: (mon: OwnedPokemon) => megaOf(pickOf(mon), true),
        demo,
        select,
        auth,
        login,
        get devHome() {
          return devScreen.home;
        },
        get careerStore() {
          return careerStore;
        },
        get syncedCareer() {
          return syncedCareer;
        },
        syncCareer,
        get profile() {
          return profile;
        },
        data: DATA,
        stats: STATS,
        // 개발자 모드에서 바꾼 피해량·상태연출 (검증용 probe 가 읽는다)
        damage: { defs: DAMAGE_DEFS, value: damageValue },
        ailmentFx: { all: ailmentFxSettings, setting: ailmentFxSetting },
        defaultBuild,
        hitInfo,
        maps: mapList(),
        chooseMap,
        // 경험치·야생 출현 규칙 (검증 probe 가 직접 확인한다)
        exp: {
          data: EXP,
          maxLevel: EXP_LEVEL_MAX,
          expForLevel,
          levelForExp,
          expProgress,
          wildEligible,
        },
        freeBattle: {
          tiers: FREE_BATTLE_TIERS,
          rollWildTeam,
          battleExpReward,
          applyBattleResult,
          learnPendingMove,
          discardPendingMove,
        },
        /** 리그 CPU 시뮬 (probe 전용): 지금 세이브에 시즌 픽스처를 만들고 그날 CPU 경기를 돌린다 */
        league: {
          simulateDay: async (day: number, options?: { format?: 'best-of-3' | 'single' }) => {
            if (!activeCareer) throw new Error('세이브를 찾지 못했습니다.');
            const settings = await leagueSettings();
            const next = await simulateCpuDay(
              ensureLeagueSeason(activeCareer, settings),
              settings,
              day,
              buildCpuTeam,
              speciesTypes,
              options?.format ?? 'single',
            );
            activeCareer = next;
            await activeStore?.save(next);
            farm?.setHudState(hudStateOf(next));
            farm?.refreshPartners(partyMons(next, rosterByKey));
            return next;
          },
        },
        get career() {
          return activeCareer;
        },
        get battleSpeed() {
          return battleSpeed;
        },
        get farm() {
          return farm;
        },
        /** 온라인 리그 화면 (probe, 2026-10-30) */
        get online() {
          return onlineScreen;
        },
        get safari() {
          return safariScreen;
        },
        get box() {
          return boxScreen;
        },
        get training() {
          return trainingScreen;
        },
        get partTime() {
          return partTimeScreen;
        },
        get casino() {
          return casinoLobby;
        },
        get arena() {
          return arenaScreen;
        },
        /** 스토리 상태 (probe 전용, 2026-10-25) */
        /** 엔딩 (probe 전용, 2026-10-28): 브레이브 1위 시상식을 닫은 직후처럼 엔딩 스토리를 재생한다 */
        playEnding: async () => {
          const career = activeCareer;
          if (!career) throw new Error('세이브를 찾지 못했습니다.');
          const veil = document.createElement('div');
          veil.style.cssText = 'position:fixed;inset:0;z-index:1650;background:#000;';
          document.body.append(veil);
          const rank = rankOf(career.player.rank);
          await playEndingStory(veil, {
            previousRank: '브레이브',
            rank,
            capacity: RANK_TABLE[rank].ranchCapacity,
            levelCap: RANK_TABLE[rank].levelCap,
            unlockedGroup: freeBattleUnlockedBy(rank),
            portrait: trainerImage(career),
            champion: rank === '챔피언',
          });
        },
        get story() {
          return { running: storyRunning, checking: storyChecking, frozen: storyFrozen, rules: storyRules };
        },
        /** 개발자 모드 (개발 서버에서만, 리그 설정 probe 가 쓴다) */
        get devTools() {
          return devTools;
        },
        toggleDevTools: () => toggleDevTools(),
        /** 화면 전환 로딩 막 (probe 가 덮임·걷힘을 본다) */
        curtain: { state: loadingCurtainState, run: runTransition },
        get map() {
          return currentMap();
        },
        get game() {
          return game;
        },
        field: FIELD,
      },
    });
  }

  // 버튼 클릭 효과음 (2026-10-23): 음원이 없으면 조용히 넘어간다.
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('button')) void sound.playSfx('click');
    },
    true,
  );

  // 모바일 홈 버튼·앱 전환: 백그라운드에서는 게임 소리를 전부 멈춘다 (2026-10-24).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sound.suspendAll();
    else sound.resumeAll();
  });
  window.addEventListener('pagehide', () => sound.suspendAll());
  window.addEventListener('pageshow', () => sound.resumeAll());

  // Tab 키로 버튼이 선택/포커스되는 것을 막는다. 글자 입력칸에서는 정상 동작 (2026-10-23 사용자 지시).
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Tab') return;
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const active = document.activeElement;
      if (active instanceof HTMLElement) active.blur();
    },
    true,
  );

  window.addEventListener('keydown', (event) => {
    if (event.code === 'F1') {
      event.preventDefault();
      debug = !debug;
      if (game) game.debug = debug;
    }
    // F2: 개발자 모드 (개발 서버로 실행했을 때, 배틀 중이 아닐 때만)
    if (event.code === 'F2' && import.meta.env.DEV && !game) {
      event.preventDefault();
      void toggleDevTools();
    }
    // F3: 배틀 카메라의 자동 줌아웃 (개발 서버로 실행했을 때만).
    // 꺼 두면 둘이 멀어져도 확대한 채로 있어서, 화면 밖으로 나간 쪽을 가장자리 화살표로 알린다.
    if (event.code === 'F3' && import.meta.env.DEV) {
      event.preventDefault();
      camera.autoZoomOut = !camera.autoZoomOut;
      // 켠 채인지 끈 채인지 알림으로 보여 준다 (알림은 카메라를 따라가지 않는다).
      if (game) {
        game.notice(
          `카메라 자동 줌아웃 ${camera.autoZoomOut ? '켬' : '끔 · F3 으로 다시 켭니다'}`,
          camera.autoZoomOut ? '#9fe6a0' : '#ffd27f',
        );
      }
    }
    if (!game) return;
    if (event.code === 'KeyR') {
      // 프리배틀 도중에는 실수로 처음부터 다시 시작하지 않게 막는다.
      if (careerBattle) return;
      game.reset();
      // 다시 시작하면 포켓몬이 시작 자리로 돌아가므로 카메라도 같이 돌아간다.
      camera.snap(game);
    }
    if (event.code === 'Escape') {
      // 프리배틀은 결과 확인으로만 끝난다 (선택 화면으로 돌아가지 않는다).
      if (careerBattle) return;
      backToSelect();
    }
    // 교체: 왼쪽은 1~6, 오른쪽은 Shift+1~6 (직접 조작하는 쪽만). 옆줄의 아이콘을 끌어다 놓아도 된다 (ui/teamBar.ts).
    const digit = /^Digit([1-6])$/.exec(event.code);
    // 튜토리얼 설명·스토리 대사 중에는 교체를 예약하지 않는다 (2026-10-25 수정)
    if (digit && !event.repeat && !storyFrozen) {
      const side = event.shiftKey ? 1 : 0;
      // 직접 조작은 기술 시전 중에도 교체할 수 있다 (2026-10-22 사용자 지시).
      if (game.isManual(side)) game.requestSwitch(side, Number(digit[1]) - 1, true);
    }
  });


  // 로직은 60Hz 고정 스텝, 렌더는 화면 주사율에 맞춘다.
  let last = performance.now();
  let accumulator = 0;
  function frame(now: number): void {
    // 카메라가 프레임 사이의 시간만큼 부드럽게 따라가도록, 지난 프레임과의 간격을 넘긴다.
    const dt = now - last;
    last = now;
    // 히트스톱(fx): 멈춰 있는 동안에는 밀린 시간을 버린다. 그래야 멈춘 뒤에 한꺼번에 몰아 진행하지 않는다.
    // 연출(임팩트·글자·흔들림)은 게임 틱과 무관하게 스스로 흐르므로 계속 보인다.
    if (now < hitstopUntil) {
      accumulator = 0;
    } else if (storyFrozen) {
      // 전투 튜토리얼 설명·교체 실습, 스토리 대사·선택지가 떠 있는 동안 시간을 멈춘다 (2026-10-25).
      accumulator = 0;
    } else {
      // 배속: 게임 로직에 흘려보내는 시간을 배로 늘린다 (렌더·카메라는 실제 시간 그대로).
      accumulator += dt * battleSpeed;
      const maxSteps = Math.ceil(MAX_STEPS_PER_FRAME * battleSpeed);
      let steps = 0;
      while (game && accumulator >= TICK_MS && steps < maxSteps) {
        game.step();
        accumulator -= TICK_MS;
        steps++;
      }
      if (!game || steps === maxSteps) accumulator = 0;
    }
    // 배틀 중에만 카메라를 넘긴다 (선택 화면 뒤는 배경만 그리므로 맵 전체가 보인다).
    renderer.draw(game, game ? camera.update(game, dt) : undefined, fx.frame());
    teamBar.update(game);
    movePanel.update(game);
    megaButton.update(game);
    if (game?.over && surrenderAbort) {
      surrenderAbort.abort();
      surrenderAbort = null;
    }
    surrenderButton.hidden = storyRules.noSurrender || !game || game.over;
    battleHud.update(game);
    speedBox.update(game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main().catch((error) => {
  console.error(error);
  bootLoadingFailed(error);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<pre style="position:fixed;top:0;left:0;margin:16px;color:#fff">${String(error)}</pre>`,
  );
});



















