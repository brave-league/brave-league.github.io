// 개발 서버 전용 '홈 UI' 편집 화면.
// 로그인 후 보이는 지도 화면과 별개로, 지도 위에 포켓몬을 풀어 놓고 위치를 잡아 보는 화면이다.
// 여기서 만든 배치는 로그인 세이브와 섞이지 않도록 별도 localStorage 키에만 저장한다.
// (커리어 데이터가 아니라 개발용 배치 메모이므로 localStorage 를 쓴다.)
//
// 목장 지도는 4320×1320 세계(2026-10-20 새 그림, 계절별 4장, HUD 의 계절을 따른다), 사파리는 4320×2640 (homeCamera.ts 의 MapLayout).
// 포켓몬은 가운데 땅(layout.field) 안만 다니고
// 밖(나무 숲)은 배틀처럼 벽이다. 화면(1280×720)은 카메라(homeCamera.ts)로
// 그 일부를 본다: 휠 = 커서 기준 줌, 빈 땅 드래그 = 시점 이동, 포켓몬 드래그 = 포켓몬 이동,
// 포켓몬을 들고 화면 가장자리로 가면 지도가 그쪽으로 흐른다. WASD/방향키 이동, +/− 줌, Space = 처음 시점.
// - 배경은 화면 크기 <canvas> 에 보이는 부분만 그린다 (큰 그림을 통째로 합성 층으로 두지 않아 선명하고 가볍다).
// - 포켓몬은 4320×2640 '세계 층' div 안에 세계 좌표(px)로 놓고, 층 하나를 transform 으로 움직인다.
// - 왼쪽 '설치' 판으로 목장(울타리 + 바닥, homeFacilities.ts)을 격자에 맞춰 놓고 철거한다. 울타리는 벽이라
//   안의 포켓몬은 안에서만, 밖의 포켓몬은 목장에 못 들어간다 (손으로 들어 옮기면 넘길 수 있다).

import { portraitUrl, type RosterEntry } from '../assets/roster';
import { loadSpriteSet, type Anim, type AnimName, type SpriteSet } from '../assets/spriteSet';
import { SPRITE_SCALE, VIEW_H, VIEW_W } from '../config';
import { bubbleNotice, activeNotices, evolutionTarget } from '../app/evolution';
import { HomeAlerts, type HomeExploring } from './homeAlerts';
import { SafariCatchUi, type SafariCatchConfig } from './safariCatchUi';
import { josa } from './battleFx';
import { mountHomeLightFilters } from './homeLight';
import { currentMap } from '../game/maps';
import { dirFromVector } from '../game/pokemon';
import { ASSET_BASE } from '../assets/roster';
import { appScale, el } from './dom';
import { alertSky, useSkyArt } from './skyDialog';
import { FARM_LAYOUT, HOME_DEFAULT_ZOOM, HomeCamera, SAFARI_LAYOUT, type HomeView, type MapLayout, type Point } from './homeCamera';
import { animalSpotPoint, loadHomeLayout, normalizeHomeLayout, saveHomeLayout, snapGridSpot, type HomeLayoutSettings, type HomeRect } from './homeLayout';
import { RANKS, rankOf, type Rank } from '../app/ranks';
import { ranchKindOf } from '../app/ranch';
import { itemIconEl } from '../assets/itemIcon';
import { HomeBuildPanel, type BuildMode, type BuildSelection } from './homeBuildPanel';
import { PlayerBuildPanel, type PlayerBuildAction } from './playerBuildPanel';
import { HomeMenu } from './homeMenu';
import { SettingsPopup } from './settingsPopup';
import {
  canPlace,
  cellForCenter,
  clampToField,
  constrainInside,
  constrainOutside,
  contains,
  createFacilityParts,
  createFloorPart,
  facilityRect,
  FACILITY_SIZES,
  FENCE_MATERIALS,
  GRID,
  GRID_COLS,
  GRID_ROWS,
  fenceUrl,
  floorUrl,
  homeOf,
  maskFloorToFence,
  monZIndex,
  settle,
  type Facility,
  type FacilityParts,
  type FacilitySize,
  type FenceId,
} from './homeFacilities';
import { SEASON_MAP_IMAGE, seasonMapUrl } from './mapBackground';
import { HomeDecor, inObstacle, pushOutOfRects, type DecorPick, type DecorTool } from './homeDecor';
import type { DecorGrid } from '../app/decor';
import { POBRE_SIZE, PobreHud, type PobreHudState, type PobrePeriod, type PobreSeason } from './pobreHud';
import { createDevOwned } from '../app/career';
import type { DecorState, OwnedPokemon, PlacedFacility, PokemonNoticeKind, RanchAnimal, RanchAnimalKind } from '../shared/types';
import { MonInfoPanel } from './monInfoPanel';
import { PobreHudSettings } from './pobreHudSettings';
import './devHomeScreen.css';

/** 지도에 풀어 놓은 포켓몬 한 마리. x·y 는 세계(4320×2640) px. */
interface DevHomeMon {
  id: string;
  key: string;
  x: number;
  y: number;
  /** 개체 정보 (개체값·성격·특성·기술 …). 개발 홈은 불러올 때 랜덤으로 만들고, 목장은 세이브의 것 */
  owned?: OwnedPokemon;
}

/** 입원 중이거나 피로도 100(행동불가)이라 목장에서 걷지 않고 쉬는지 (2026-10-26) */
function isResting(mon: DevHomeMon): boolean {
  const owned = mon.owned;
  return Boolean(owned && ((owned.hospitalTurns ?? 0) > 0 || (owned.fatigue ?? 0) >= 100));
}

/** 포켓몬을 누르고 뗄 때 '클릭'으로 보는 한계: 움직인 거리(화면 px)와 누른 시간 */
const CLICK_MOVE = 6;
const CLICK_MS = 350;

/** 한 종족의 배틀 스프라이트 묶음과 홈 화면 배율 (여러 마리가 같은 자료를 공유한다). */
interface MonSpriteData {
  set: SpriteSet;
  scale: number;
}

interface RanchAnimState {
  img: HTMLImageElement;
  anim: Anim;
  scale: number;
  tick: number;
  frame: number;
}

/** 화면 위 한 마리의 산책·대기 상태. 저장되는 값이 아니라 매번 다시 만든다. */
interface MonMotion {
  mon: DevHomeMon;
  el: HTMLElement;
  artEl: HTMLElement;
  data: MonSpriteData | null;
  idleImg: HTMLImageElement | null;
  walkImg: HTMLImageElement | null;
  hurtImg: HTMLImageElement | null;
  /** 쓰러짐/잠 모션 (입원·피로 100 으로 쉬는 동안, 2026-10-26) */
  faintImg: HTMLImageElement | null;
  animName: AnimName | null;
  anim: Anim | null;
  /** 배틀과 같은 틱(1/60초) 단위 재생 위치. */
  animTick: number;
  slowTick: number;
  tickClock: number;
  frame: number;
  /** 0=아래, 1=오른쪽 아래, ... 7=왼쪽 아래 (배틀 DIR_VECTORS 순서). */
  dir: number;
  paintedAnim: AnimName | null;
  paintedFrame: number;
  paintedRow: number;
  mode: 'idle' | 'walk';
  targetX: number;
  targetY: number;
  /** 세계 px/초 */
  speed: number;
  idleUntil: number;
  dragging: boolean;
  /** 이번 산책을 시작할 때 있던 목장 (안쪽에서만 걷는다). 밖이면 null */
  walkHome: Facility | null;
  /** 스프라이트 로드가 일시적으로 실패했을 때 다시 시도한 횟수 */
  spriteRetries: number;
  spriteRetryTimer: number;
}

/**
 * 배치 저장 (세계 px). 처음 한 번 예전 저장을 옮겨 온다:
 * v2 = 3840×2160 지도 시절 세계 px (숲 둘레가 생기며 240px 씩 밀린다), v1 = 화면 백분율.
 */
const STORAGE_KEY = 'pbl-dev-home-v3';
const V2_STORAGE_KEY = 'pbl-dev-home-v2';
const LEGACY_STORAGE_KEY = 'pbl-dev-home-v1';
/** v2(3840×2160 지도) → v3(4320×2640 지도) 로 옮길 때 더하는 값 = 숲 둘레 두께 */
const V2_OFFSET = { x: FARM_LAYOUT.field.left, y: FARM_LAYOUT.field.top };
/** 마지막으로 보던 시점 (지도 크기가 바뀌어 v2 부터 새로 잡는다) */
const VIEW_KEY = 'pbl-dev-home-view-v2';
/** 플레이어 목장에서 드래그해 정한 포켓몬 위치 (개체 id 별, 기기 로컬). */
const PLAYER_POSITION_KEY = 'pbl-player-home-positions-v1';
/** 게임 화면 크기 (index.html 의 body) */
const SCREEN_W = 1280;
const SCREEN_H = 720;
/**
 * 세계 px ÷ 화면 px (기본 줌일 때). 포켓몬 크기·걸음은 '기본 시점에서 화면에 보이는 크기'가 예전과 같도록
 * 화면 기준 값에 이것을 곱해 세계 값으로 쓴다 (1.5).
 */
const WORLD_PER_SCREEN = 1 / HOME_DEFAULT_ZOOM;
/** 포켓몬을 들고 이 거리(화면 px) 안으로 가면 지도가 그쪽으로 흐른다 */
const EDGE_ZONE = 60;
/** 가장자리 자동 이동·키보드 이동 빠르기 (화면 px/초) */
const EDGE_SPEED = 700;
const KEY_PAN_SPEED = 800;
/** 이만큼(화면 px) 움직여야 지도 드래그로 본다 (클릭 떨림 무시) */
const PAN_THRESHOLD = 4;
/** 휠 한 칸(deltaY 100)당 줌 배율 */
const WHEEL_STEP = 1.2;
/** 계절 → 지도 그림 (자료/ui/home ui 의 *_3840x2160.png 를 copy-assets 가 옮겨 둔다) */
const SEASON_IMAGE: Record<PobreSeason, string> = SEASON_MAP_IMAGE;
const SEASON_FADE_MS = 450;
const TICK_MS = 1000 / 60;
/**
 * 지도 위 포켓몬의 걸음 배율. 게임 화면은 1280×720 기준으로 그리지만, 산책 반경·속도는 1920×1080 기준일 때
 * 화면 대비 움직임이 가장 보기 좋아서 그 비율(1280/1920)로 줄여 둔다. UI(버튼·목록)는 영향을 받지 않는다.
 */
const HOME_MON_RATIO = 1280 / 1920;
/** 배틀 무대(1280×720)에서 필드 칸의 너비. index.html 의 #stage 열 `100fr 1080fr 100fr` 가운데 칸. */
const BATTLE_FIELD_WIDTH = 1080;

/**
 * 배틀 화면에서 스프라이트 1픽셀이 1280×720 화면에서 차지하는 크기 (그림별 meta.scale 은 빼고).
 * 배틀은 모든 포켓몬을 SPRITE_SCALE 로 키우고, 두 포켓몬이 붙어 있을 때 카메라가
 * `VIEW_H / (맵 높이 × viewFraction)` 배로 당기며, 캔버스(VIEW_W)를 필드 칸 너비로 줄여 그린다.
 * 홈 화면도 같은 값을 모든 포켓몬에 써서, 종족끼리의 크기 차이가 배틀과 똑같이 보이게 한다 (지금 맵들은 약 2.55).
 */
function battleSpriteScreenScale(): number {
  const map = currentMap();
  const nearZoom = VIEW_H / (map.height * map.viewFraction);
  return SPRITE_SCALE * nearZoom * (BATTLE_FIELD_WIDTH / VIEW_W);
}

function isDevHomeMon(value: unknown): value is DevHomeMon {
  if (typeof value !== 'object' || value === null) return false;
  const mon = value as Partial<DevHomeMon>;
  return (
    typeof mon.id === 'string' &&
    typeof mon.key === 'string' &&
    typeof mon.x === 'number' &&
    Number.isFinite(mon.x) &&
    typeof mon.y === 'number' &&
    Number.isFinite(mon.y)
  );
}


/** 들고 있는 포켓몬은 다른 무엇보다 앞에 */
const DRAG_Z = 100000;
/** 철거 되돌리기 알림이 떠 있는 시간 */
const UNDO_MS = 5000;

/**
 * 화면 모드. dev = 개발 서버의 홈 UI 편집 화면(지금까지와 같음), player = 플레이어 목장:
 * 개발용 UI(DEV 막대·포켓몬 불러오기·설치·HUD 톱니·휴지통)를 숨기고, 개발용 배치(localStorage)는 읽지도 쓰지도 않는다.
 * 세이브 파티의 포켓몬(partners)만 세우고, 왼쪽 위에 '세이브 초기화 후 타이틀로', 오른쪽 아래에 경기일 친선전 버튼을 둔다.
 */
/** 경기일 버튼·안내 팝업 색 후보 (2026-10-22). brave2 sidebar 색 변형 3개를 추천 후보로 쓴다. */
export type HomeMatchTheme = 'charcoal-gold' | 'blue-red' | 'coral-cyan';

/** 색 후보 → brave2 sidebar 폴더 */
const MATCH_SIDEBAR: Record<HomeMatchTheme, string> = {
  'charcoal-gold': '02_charcoal_gold',
  'blue-red': '04_blue_red',
  'coral-cyan': '03_coral_cyan',
};

export interface HomeMatchState {
  active: boolean;
  label: string;
  sub: string;
  theme?: HomeMatchTheme;
  onStart: () => void;
}

/** 플레이어 목장 시설: 설치해 둔 것(세이브)과 가방의 크기별 울타리 수 (2026-10-26) */
export interface PlayerFacilityState {
  placed: PlacedFacility[];
  owned: Record<FacilitySize, number>;
}

/** 건축 모드에서 플레이어가 한 일 (main.ts 가 세이브에 반영한다) */
export type PlayerFacilityChange =
  | { kind: 'place'; facility: PlacedFacility }
  | { kind: 'remove'; id: string }
  | { kind: 'move'; id: string; col: number; row: number };

export interface DevHomeOptions {
  /**
   * safari = 사파리존 화면: 플레이어 목장처럼 개발용 UI·저장이 없고, 지도는 사파리 맵 그림,
   * 처음 시점은 1920×1080 이 보이는 줌(가장 크게 본 값)이고 휠로는 축소만 된다(홈과 같은 줌 범위),
   * 빈 땅 끌기로 시점 이동, 포켓몬은 끌어 옮길 수 없고 클릭하면 정보창.
   * 스카이 메뉴·HUD·알림·말풍선·초기화 버튼 대신 오른쪽 위 [퇴장] (onExit).
   */
  mode?: 'dev' | 'player' | 'safari';
  /** player: 지도에 세울 포켓몬 (세이브 파티의 소유 포켓몬, 파티 순서) */
  partners?: OwnedPokemon[];
  /** player: 위 HUD 에 보일 값 (세이브의 계절·날·때·등급·돈) */
  hudState?: Partial<PobreHudState>;
  /** player: 설정 > [타이틀로] (세이브는 유지) */
  onTitle?: () => void | Promise<void>;
  /** player: 설정 > [세이브 초기화] 두 번 동의 후 */
  onReset?: () => void | Promise<void>;
  /** player: 설정 > 복구 코드 (2026-10-26). 결과 문구를 돌려준다 */
  onRepairCode?: (code: string) => Promise<string>;
  /** player: 설정 > [구글 계정으로 세이브 이전] — 게스트일 때만 넘긴다 (2026-10-29) */
  onTransferToGoogle?: () => void | Promise<void>;
  /** player: 설정 > 엔딩 크레딧 다시 보기 (챔피언만 활성) */
  canReplayEnding?: () => boolean;
  onReplayEnding?: () => void | Promise<void>;
  /** 홈 스카이 메뉴의 하위 항목을 골랐을 때 ('외출' → '배틀' 등) */
  onMenuSelect?: (menuId: string, label: string) => void;
  /** player: 설정 톱니바퀴 아래 가방 아이콘을 눌렀을 때 */
  onOpenBag?: () => void;
  /** player: 가방 밑 도감 아이콘 (2026-10-29) */
  onOpenDex?: () => void;
  /** player: 도감 밑 온라인 리그 아이콘 (2026-10-30). 잠금(흑백)은 setOnlineLeagueLocked */
  onOpenOnlineLeague?: () => void;
  /** player: HUD 왼쪽 일정 아이콘을 눌렀을 때 */
  onOpenSchedule?: () => void;
  /** player: HUD 왼쪽 순위표 아이콘 (2026-10-27, 운영 탭에서 옮김) */
  onOpenStandings?: () => void;
  /** player: HUD 왼쪽 뉴스 아이콘 (2026-10-27, 운영 탭에서 옮김) */
  onOpenNews?: () => void;
  /** player: HUD 왼쪽 스폰서 아이콘 (뉴스 왼쪽, 2026-10-27) */
  onOpenSponsor?: () => void;
  /** player: HUD 스폰서 옆 배틀팩토리 (2026-10-31) */
  onOpenFactory?: () => void;
  /** player: 정보창 [이름바꾸기] → 저장하고 바뀐 개체를 돌려준다 (2026-10-29). 없으면 버튼을 그리지 않는다 */
  onRenameMon?: (monId: string, nickname: string | null) => Promise<OwnedPokemon | null>;
  /** 경기일 낮/황혼에 잠긴 탭을 눌렀을 때 (친선전 안내 팝업) */
  onMenuBlocked?: (menuId: string) => void;
  /** 목장이 다시 보일 때마다 (경기일 버튼·메뉴 잠금 갱신) */
  onShown?: () => void;
  /** player: 레벨업 기술이 쌓인 포켓몬의 전구 말풍선(또는 오른쪽 전구 목록)을 눌렀을 때 */
  onLearnMoves?: (mon: OwnedPokemon) => void;
  /** player: 진화할 수 있는 포켓몬의 별 말풍선(또는 오른쪽 별 목록)을 눌렀을 때 */
  onEvolve?: (mon: OwnedPokemon) => void;
  /** player: 부상당한 포켓몬의 반창고 말풍선/목록을 눌렀을 때 */
  onInjury?: (mon: OwnedPokemon) => void;
  /** safari: [퇴장]을 눌렀을 때 */
  onExit?: () => void;
  /** 지도를 끌어 시점을 옮겼을 때 (스토리 '맵을 끌어 보세요' 안내, 2026-10-25) */
  onPan?: () => void;
  /** safari: 볼 종류·개수·도주 확률 보정 (사파리 업그레이드) */
  safariConfig?: SafariCatchConfig;
  /** safari: 포켓몬을 잡았을 때 (세이브에 넣고 목장/박스 중 어디로 갔는지 돌려준다) */
  onCaught?: (owned: OwnedPokemon) => Promise<'ranch' | 'box'>;
  /** safari: 이 종이 도감에 있는가 (정보창 이름 옆 몬스터볼, 2026-11-08) */
  isCaught?: (speciesKey: string) => boolean;
  ranchAnimals?: RanchAnimal[];
  onCollectRanchProduct?: (productId: string) => Promise<RanchAnimal[] | null>;
  homeLayout?: HomeLayoutSettings;
  rank?: string;
  /**
   * player: 지금 탐험 나간 포켓몬과 남은 일수 (2026-10-26). 목장 지도에는 세우지 않고,
   * 오른쪽 알림 줄에 초상화 아이콘으로 보인다 (누르면 '탐험중입니다. 남은 일수' 팝업).
   */
  exploringOf?: () => Array<{ owned: OwnedPokemon; daysLeft: number }>;
  /** player: 플레이어가 산·설치한 울타리 (2026-10-26) */
  playerFacilities?: PlayerFacilityState;
  /**
   * player: 건축 모드(왼쪽 위 망치)에서 설치·이동·철거했을 때. 세이브에 반영하고 새 상태를 돌려준다 (null = 못 함).
   * 있을 때만 망치가 생긴다.
   */
  onFacilityChange?: (change: PlayerFacilityChange) => PlayerFacilityState | null;
  /** 목장 꾸미기 (2026-10-27): 바닥·가구 클릭 한 번을 세이브에 반영하고 새 상태(또는 못 한 까닭)를 돌려준다 */
  onDecorChange?: (pick: DecorPick, grid: DecorGrid) => { decor: DecorState; money: number } | { error: string };
}

/** HUD 왼쪽 바로가기 아이콘 칸 폭·사이 (devHomeScreen.css .home-hud-shortcut 과 같게) */
const HUD_SHORTCUT_W = 66;
const HUD_SHORTCUT_GAP = 6;

/** 때 → 조명 이름 (CSS 선택자에 한글을 쓰지 않으려고) */
const PERIOD_LIGHT: Record<PobrePeriod, string> = { 낮: 'day', 황혼: 'dusk', 밤: 'night' };

/**
 * 사파리 야생을 세울 자리: 사파리 땅(SAFARI_LAYOUT.field) 안 무작위, 가장자리 바위에 붙지 않게 안쪽으로 조금 들이고
 * 이미 세운 포켓몬과 너무 붙지 않게 몇 번 다시 뽑는다.
 */
function safariSpot(placed: Point[]): Point {
  const pad = 160;
  const field = SAFARI_LAYOUT.field;
  let best: Point = { x: SAFARI_LAYOUT.world.width / 2, y: SAFARI_LAYOUT.world.height / 2 };
  let bestGap = -1;
  for (let tries = 0; tries < 24; tries++) {
    const spot = {
      x: field.left + pad + Math.random() * (field.right - field.left - pad * 2),
      y: field.top + pad + Math.random() * (field.bottom - field.top - pad * 2),
    };
    const gap = placed.length === 0 ? Infinity : Math.min(...placed.map((p) => Math.hypot(p.x - spot.x, p.y - spot.y)));
    if (gap > bestGap) {
      best = spot;
      bestGap = gap;
    }
    if (gap >= 320) break;
  }
  return best;
}

function seasonImageUrl(season: PobreSeason): string {
  return seasonMapUrl(season);
}

export class DevHomeScreen {
  private readonly root: HTMLElement;
  private readonly layer: HTMLElement;
  /** 포켓몬 층을 담는 4320×2640 세계 층 (카메라 transform 하나로 움직인다) */
  private readonly world: HTMLElement;
  private readonly bgCanvas: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  /** 지도 배치 (목장: 4320×1320·세로 고정 / 사파리: 4320×2640) */
  private readonly layout: MapLayout;
  private readonly camera: HomeCamera;
  /** 지금 계절 그림과, 바뀌는 중이면 사라지는 앞 그림 */
  /** 지금 지도 그림. key 는 계절 이름 또는 사파리 맵 id */
  private bgImage: { key: string; img: HTMLImageElement } | null = null;
  private bgFade: { img: HTMLImageElement; start: number } | null = null;
  private bgWanted: string | null = null;
  private bgDrawnKey = '';
  /** 빈 땅 드래그(시점 이동) 상태 */
  private pan: {
    pointerId: number;
    button: number;
    start: Point;
    last: Point;
    lastTime: number;
    moved: boolean;
    vx: number;
    vy: number;
  } | null = null;
  /** 지도 위 손가락들 (화면 좌표). 두 손가락이면 집어서 확대·축소 (모바일 대응 2026-10-21, 휠 대신) */
  private readonly touches = new Map<number, Point>();
  private pinch: { dist: number; mid: Point } | null = null;
  /** 포켓몬을 들고 있을 때 마지막 포인터 (화면 좌표). 가장자리 자동 이동에 쓴다. */
  private dragPointer: Point | null = null;
  private readonly heldKeys = new Set<string>();
  /** 설치된 목장과 그 DOM 조각 */
  private facilities: Facility[] = [];
  private readonly facilityParts = new Map<string, FacilityParts>();
  private readonly facilityLayer: HTMLElement;
  private readonly buildPanel: HomeBuildPanel;
  private readonly buildButton: HTMLButtonElement;
  /** 'none' = 평소, 'build' = 미리보기를 따라 클릭으로 설치, 'floor' = 클릭한 목장의 바닥 바꾸기, 'remove' = 클릭으로 철거 */
  private buildMode: 'none' | BuildMode | 'decor' = 'none';
  private movingFacilityId: string | null = null;
  /** 플레이어 건축 모드 (망치) — 플레이어 목장에서 onFacilityChange 가 있을 때만 */
  private playerBuild: PlayerBuildPanel | null = null;
  private hammerButton: HTMLButtonElement | null = null;
  private playerBuildAction: PlayerBuildAction | null = null;
  /** 플레이어가 놓은 시설 id (등급별로 미리 깔린 울타리는 옮기거나 철거할 수 없다) */
  private readonly playerFacilityIds = new Set<string>();
  private onFacilityChange?: (change: PlayerFacilityChange) => PlayerFacilityState | null;
  private onDecorChange?: (pick: DecorPick, grid: DecorGrid) => { decor: DecorState; money: number } | { error: string };
  /** 바닥 타일·가구 (플레이어 목장만, 2026-10-27) */
  private decorView: HomeDecor | null = null;
  /** 가축 대형 울타리 재질 (null = 기본) */
  private penFence: FenceId | null = null;
  private exploringOf?: () => Array<{ owned: OwnedPokemon; daysLeft: number }>;
  private readonly ghost: HTMLElement;
  private readonly ghostFloor: HTMLImageElement;
  private readonly ghostFence: HTMLImageElement;
  private readonly highlight: HTMLElement;
  private readonly toast: HTMLElement;
  private toastTimer = 0;
  private undoFacility: Facility | null = null;
  /** 마지막 포인터 (게임 화면 좌표). 시점이 움직여도 미리보기를 커서 아래에 다시 맞춘다. */
  private lastPointer: Point | null = null;
  private readonly badge: HTMLElement;
  private readonly picker: HTMLElement;
  private readonly list: HTMLElement;
  private readonly search: HTMLInputElement;
  private readonly openButton: HTMLButtonElement;
  private readonly trash: HTMLElement;
  private readonly count: HTMLElement;
  private roster: RosterEntry[] = [];
  private readonly byKey = new Map<string, RosterEntry>();
  private readonly artCache = new Map<string, Promise<MonSpriteData | null>>();
  private readonly motions = new Map<string, MonMotion>();
  private mons: DevHomeMon[] = [];
  /** 포켓몬 드래그: 포인터 아래 세계 점에서 포켓몬 중심까지 (세계 px) */
  private drag: { id: string; el: HTMLElement; dx: number; dy: number; trashRect: DOMRect } | null = null;
  private searchTimer = 0;
  private seq = 0;
  private raf = 0;
  private lastFrameTime = 0;
  private saveClock = 0;

  /** 플레이어 목장 모드인지 (DevHomeOptions) */
  private readonly player: boolean;
  /** player: 세울 포켓몬. 로스터가 오면 한 번만 세운다. */
  private pendingPartners: OwnedPokemon[];
  /** 로비·결과·기술 배우기 창이 떠 있는 동안 목장 입력을 막는다 (배경 산책은 그대로). */
  private paused = false;
  private readonly onMenuSelect?: (menuId: string, label: string) => void;
  private readonly onOpenBag?: () => void;
  private readonly onOpenDex?: () => void;
  private readonly onOpenOnlineLeague?: () => void;
  private onlineLeagueButton: HTMLButtonElement | null = null;
  private readonly onOpenSchedule?: () => void;
  private readonly onOpenStandings?: () => void;
  private readonly onOpenNews?: () => void;
  private readonly onOpenSponsor?: () => void;
  private readonly onOpenFactory?: () => void;
  private readonly onRenameMon?: (monId: string, nickname: string | null) => Promise<OwnedPokemon | null>;
  private readonly onMenuBlocked?: (menuId: string) => void;
  private readonly onShown?: () => void;
  private readonly menu?: HomeMenu;
  /** player: HUD 왼쪽 일정 바로가기 (가방은 CSS 고정 자리) */
  /** HUD 왼쪽 바로가기: HUD 쪽부터 일정 · 순위표 · 뉴스 (2026-10-27) */
  private hudShortcuts: HTMLButtonElement[] = [];
  private matchButton: HTMLButtonElement | null = null;
  private matchLabel: HTMLElement | null = null;
  private matchSub: HTMLElement | null = null;
  private matchStart: (() => void) | null = null;
  private matchTheme: HomeMatchTheme = 'charcoal-gold';
  private matchSidebar: HTMLImageElement | null = null;
  private noticeOpen = false;
  private readonly onLearnMoves?: (mon: OwnedPokemon) => void;
  private readonly onEvolve?: (mon: OwnedPokemon) => void;
  private readonly onInjury?: (mon: OwnedPokemon) => void;
  private readonly onPan?: () => void;
  /** 정보창 (포켓몬 클릭 → 오른쪽 아래) */
  private readonly info: MonInfoPanel;
  /** 우측 상단 HUD (계절·년차·날·때·등급·돈) */
  private hud!: PobreHud;
  /** 사파리존 화면 (player 와 함께 참: 개발용 UI·저장 없음) */
  private readonly safari: boolean;
  /** safari: 아래 [몬스터볼] [먹이] [돌] 메뉴·끌어 던지기·포획 연출 (src/ui/safariCatchUi.ts) */
  catchUi: SafariCatchUi | null = null;
  /** 사파리 [퇴장] 버튼 (포획 상호작용 중 잠금) */
  private safariExitButton: HTMLButtonElement | null = null;
  /** player: 오른쪽 세로 알림 아이콘 (별·전구) */
  private alerts: HomeAlerts | null = null;
  /** 정보창에 보이는 포켓몬 id */
  private selectedId: string | null = null;
  private ranchAnimals: RanchAnimal[] = [];
  private ranchLayer: HTMLElement | null = null;
  private ranchDock: HTMLElement | null = null;
  private ranchBubbleLayer: HTMLElement | null = null;
  private readonly ranchBubbleObservers: ResizeObserver[] = [];
  private ranchBusy = false;
  private ranchAnims: RanchAnimState[] = [];
  private readonly onCollectRanchProduct?: (productId: string) => Promise<RanchAnimal[] | null>;
  private homeLayout!: HomeLayoutSettings;
  private homeRank: Rank = '주니어';
  private editHomeMode: 'none' | 'range' | 'spots' | 'structure' = 'none';
  private rangeBox: HTMLElement | null = null;
  private editMarkers: HTMLElement | null = null;
  private rankPicker: HTMLElement | null = null;
  private rangeDrag: { kind: 'left' | 'right'; start: Point; rect: HomeRect } | null = null;
  private spotDrag: { kind: RanchAnimalKind; slot: number } | null = null;
  /** 포켓몬을 누른 순간 (클릭 판정) */
  private pressStart: { id: string; x: number; y: number; at: number } | null = null;

  constructor(options: DevHomeOptions = {}) {
    this.safari = options.mode === 'safari';
    this.homeLayout = normalizeHomeLayout(options.homeLayout ?? loadHomeLayout());
    this.homeRank = rankOf(options.rank);
    const homeRange = this.homeLayout.ranges[this.homeRank];
    this.layout = this.safari
      ? SAFARI_LAYOUT
      : {
          ...FARM_LAYOUT,
          field: { ...homeRange },
          cameraBounds: { ...homeRange },
        };
    this.camera = new HomeCamera(SCREEN_W, SCREEN_H, this.layout);
    this.player = options.mode === 'player' || this.safari;
    this.exploringOf = options.exploringOf;
    this.pendingPartners = this.player ? this.visiblePartners(options.partners ?? []) : [];
    this.onMenuSelect = options.onMenuSelect;
    this.onOpenBag = options.onOpenBag;
    this.onOpenDex = options.onOpenDex;
    this.onOpenOnlineLeague = options.onOpenOnlineLeague;
    this.onOpenSchedule = options.onOpenSchedule;
    this.onOpenStandings = options.onOpenStandings;
    this.onOpenNews = options.onOpenNews;
    this.onOpenSponsor = options.onOpenSponsor;
    this.onOpenFactory = options.onOpenFactory;
    this.onRenameMon = options.onRenameMon;
    this.onMenuBlocked = options.onMenuBlocked;
    this.onShown = options.onShown;
    this.onLearnMoves = options.onLearnMoves;
    this.onEvolve = options.onEvolve;
    this.onInjury = options.onInjury;
    this.onPan = options.onPan;
    this.ranchAnimals = [...(options.ranchAnimals ?? [])];
    this.onCollectRanchProduct = options.onCollectRanchProduct;
    this.root = document.createElement('div');
    // 사파리 화면은 목장과 동시에 있으므로 id 를 따로 둔다 (probe·코드가 #dev-home-screen 으로 목장을 찾는다).
    this.root.id = this.safari ? 'safari-screen' : 'dev-home-screen';
    this.root.className = this.safari
      ? 'dev-home-screen is-player is-safari'
      : this.player
        ? 'dev-home-screen is-player'
        : 'dev-home-screen';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', this.safari ? '사파리존' : this.player ? '목장' : '홈 UI 개발');
    this.root.innerHTML = `
      <canvas class="dev-home-bg" data-dev-home-bg aria-hidden="true"></canvas>
      <div class="home-light-veil" aria-hidden="true"></div>
      <div class="dev-home-bar">
        <div class="dev-home-badge" data-dev-home-badge>DEV · 홈 UI 개발중</div>
        <button class="dev-home-exit" type="button" data-dev-home-exit>나가기</button>
        <button class="dev-home-load" type="button" data-dev-home="open-picker" aria-expanded="false">
          포켓몬 불러오기
        </button>
        <button class="dev-home-load dev-home-build-open" type="button" data-dev-home="open-build" aria-expanded="false">
          설치
        </button>
        <button class="dev-home-load" type="button" data-dev-home="edit-range">목장 범위설정</button>
        <button class="dev-home-load" type="button" data-dev-home="edit-spots">목장동물 설치범위</button>
        <button class="dev-home-load" type="button" data-dev-home="edit-structure">영구 구조물 설치</button>
        <button class="dev-home-load" type="button" data-dev-home="save-camera">기본 카메라</button>
      </div>
      <div class="dev-home-world" data-dev-home-world>
        <div class="home-facilities" data-home-facilities></div>
        <div class="home-ranch-animals" data-home-ranch-animals></div>
        <div class="dev-home-layer" data-dev-home-layer></div>
        <div class="home-ranch-bubbles-layer" data-home-ranch-bubbles></div>
        <div class="home-facility-ghost" data-home-ghost hidden>
          <img class="home-ghost-floor" alt="" draggable="false" />
          <img class="home-ghost-fence" alt="" draggable="false" />
        </div>
        <div class="home-facility-highlight" data-home-highlight hidden></div>
        <div class="home-edit-range" data-home-edit-range hidden>
          <span class="home-edit-handle" data-range-handle="left"></span>
          <span class="home-edit-handle" data-range-handle="right"></span>
          <span class="home-edit-range-label">목장 범위</span>
        </div>
        <div class="home-edit-markers" data-home-edit-markers hidden></div>
        
      </div>
      <div class="home-ranch-dock" data-home-ranch-dock hidden></div>
      <div class="home-edit-rank-picker" data-home-edit-rank hidden></div>
      <div class="home-toast" data-home-toast hidden>
        <span data-home-toast-text></span>
        <button type="button" data-home-undo>되돌리기</button>
      </div>
      <section class="dev-home-picker" data-dev-home-picker hidden aria-label="포켓몬 목록">
        <header class="dev-home-picker-head">
          <div class="dev-home-picker-title">
            <h2>포켓몬 불러오기</h2>
            <p>목록에서 고르면 지도에 풀려납니다.</p>
          </div>
          <button class="dev-home-close" type="button" data-dev-home="close-picker" aria-label="목록 닫기">×</button>
        </header>
        <input
          class="dev-home-search"
          type="search"
          placeholder="이름 또는 번호로 찾기"
          aria-label="포켓몬 검색"
          autocomplete="off"
          spellcheck="false"
        />
        <div class="dev-home-list" data-dev-home-list></div>
        <footer class="dev-home-picker-foot">
          <span data-dev-home-count>지도에 0마리</span>
          <span>끌어서 옮기고, 휴지통에 버리면 사라집니다.</span>
        </footer>
      </section>
      <div class="dev-home-trash" data-dev-home-trash role="img" aria-label="포켓몬을 여기에 끌어다 놓으면 사라집니다">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 3h6l1 2h4v2H4V5h4l1-2z" fill="currentColor" />
          <path d="M6 8h12l-1 12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 8zm3 2v9h2v-9H9zm4 0v9h2v-9h-2z" fill="currentColor" />
        </svg>
      </div>
    `;
    document.body.append(this.root);

    const bg = this.root.querySelector<HTMLCanvasElement>('[data-dev-home-bg]');
    const world = this.root.querySelector<HTMLElement>('[data-dev-home-world]');
    const layer = this.root.querySelector<HTMLElement>('[data-dev-home-layer]');
    const badge = this.root.querySelector<HTMLElement>('[data-dev-home-badge]');
    const picker = this.root.querySelector<HTMLElement>('[data-dev-home-picker]');
    const list = this.root.querySelector<HTMLElement>('[data-dev-home-list]');
    const search = this.root.querySelector<HTMLInputElement>('.dev-home-search');
    const openButton = this.root.querySelector<HTMLButtonElement>('[data-dev-home="open-picker"]');
    const closeButton = this.root.querySelector<HTMLButtonElement>('[data-dev-home="close-picker"]');
    const trash = this.root.querySelector<HTMLElement>('[data-dev-home-trash]');
    const count = this.root.querySelector<HTMLElement>('[data-dev-home-count]');
    const exit = this.root.querySelector<HTMLButtonElement>('[data-dev-home-exit]');
    if (
      !bg ||
      !world ||
      !layer ||
      !badge ||
      !picker ||
      !list ||
      !search ||
      !openButton ||
      !closeButton ||
      !trash ||
      !count ||
      !exit
    ) {
      throw new Error('홈 UI 개발 화면 DOM 을 만들지 못했습니다');
    }
    const bgCtx = bg.getContext('2d');
    if (!bgCtx) throw new Error('홈 지도 캔버스를 만들지 못했습니다');
    this.bgCanvas = bg;
    this.bgCtx = bgCtx;
    this.world = world;
    world.style.width = `${this.layout.world.width}px`;
    world.style.height = `${this.layout.world.height}px`;
    // 우측 상단 HUD(계절·일·시간대·등급·돈)와 그 밑의 설정 톱니바퀴. 계절이 바뀌면 지도 그림도 바뀐다.
    // 때별 조명 필터(SVG 색 행렬)를 먼저 붙여 둔다 (CSS 가 url(#home-light-…) 로 건다).
    mountHomeLightFilters(this.root);
    const hud = new PobreHud();
    this.hud = hud;
    // 계절이 바뀌면 지도 그림을, 때(낮·황혼·밤)가 바뀌면 지도 조명을 바꾼다.
    hud.onChange = (state) => {
      // 사파리는 계절 지도 대신 사파리 맵 그림을 쓴다 (HUD 는 숨긴다).
      if (!this.safari) this.setSeason(state.season);
      this.setPeriodLight(state.period);
    };
    this.root.append(hud.el);
    // HUD 수치 조절 톱니는 개발용이라 플레이어 목장에는 만들지 않는다.
    if (!this.player) new PobreHudSettings(hud, this.root);
    // 플레이어 목장: 설정 톱니바퀴 아래 가방, HUD 왼쪽 일정 바로가기.
    // 개발 홈은 커리어 세이브가 없어 열 대상이 없으므로 콜백이 있을 때만 만든다.
    if (this.player && !this.safari && (this.onOpenBag || this.onOpenSchedule || this.onOpenStandings || this.onOpenNews || this.onOpenSponsor || this.onOpenFactory)) {
      this.createHudShortcuts();
    }
    // 플레이어 목장: HUD 는 세이브 값 (첫 시작은 봄 0일 · 낮 · 주니어 · 500G)
    if (this.player && options.hudState) hud.setState(options.hudState);
    // 왼쪽 아래 스카이 메뉴 (포켓몬 / 운영 / 일정 / 상점 / 외출). 사파리에는 없다.
    if (!this.safari) {
      this.menu = new HomeMenu(this.root, this.onMenuSelect, this.onMenuBlocked);
      this.setSeason(hud.getState().season);
    }
    this.setPeriodLight(hud.getState().period);
    this.layer = layer;
    const q = <T extends HTMLElement>(selector: string): T => {
      const found = this.root.querySelector<T>(selector);
      if (!found) throw new Error(`홈 UI ${selector} 를 만들지 못했습니다`);
      return found;
    };
    this.facilityLayer = q('[data-home-facilities]');
    this.ranchLayer = q('[data-home-ranch-animals]');
    this.ranchBubbleLayer = q('[data-home-ranch-bubbles]');
    this.ranchDock = q('[data-home-ranch-dock]');
    this.rangeBox = q('[data-home-edit-range]');
    this.editMarkers = q('[data-home-edit-markers]');
    this.rankPicker = q('[data-home-edit-rank]');
    this.setupRangeEditor();
    this.ghost = q('[data-home-ghost]');
    this.ghostFloor = q<HTMLImageElement>('.home-ghost-floor');
    this.ghostFence = q<HTMLImageElement>('.home-ghost-fence');
    this.highlight = q('[data-home-highlight]');
    this.toast = q('[data-home-toast]');
    this.buildButton = q<HTMLButtonElement>('[data-dev-home="open-build"]');
    this.buildPanel = new HomeBuildPanel(
      (selection, mode) => this.setBuildMode(mode, selection),
      () => this.setBuildOpen(false),
    );
    this.root.append(this.buildPanel.el);
    this.root.querySelector<HTMLButtonElement>('[data-dev-home="save-camera"]')?.addEventListener('click', () => this.saveDefaultCamera());
    this.buildButton.addEventListener('click', () => this.setBuildOpen(this.buildPanel.el.hidden));
    const editButtons: Array<[string, 'range' | 'spots' | 'structure']> = [
      ['edit-range', 'range'],
      ['edit-spots', 'spots'],
      ['edit-structure', 'structure'],
    ];
    for (const [name, mode] of editButtons) {
      const button = this.root.querySelector<HTMLButtonElement>(`[data-dev-home="${name}"]`);
      button?.addEventListener('click', () => this.setHomeEditMode(this.editHomeMode === mode ? 'none' : mode));
    }
    q('[data-home-undo]').addEventListener('click', () => this.undoRemove());
    this.badge = badge;
    this.picker = picker;
    this.list = list;
    this.search = search;
    this.openButton = openButton;
    this.trash = trash;
    this.count = count;

    openButton.addEventListener('click', () => this.setPickerOpen(this.picker.hidden));
    closeButton.addEventListener('click', () => this.setPickerOpen(false));
    // 개발 화면을 닫고 로그인 화면으로 돌아간다 (로그인 화면은 새로 만드는 편이 확실하다).
    exit.addEventListener('click', () => {
      this.hide();
      window.location.reload();
    });
    this.search.addEventListener('input', () => {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => this.renderList(), 120);
    });
    // 1083마리 목록은 버튼마다 리스너를 붙이지 않고 한 곳에서 받는다.
    this.list.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('.dev-home-pick');
      const key = button?.dataset.key;
      if (key) this.addMon(key);
    });

    // 플레이어 목장은 개발용 배치(시설·포켓몬·시점)를 쓰지 않는다: 빈 목장, 처음 시점.
    // 사파리존에는 영구 설치 가구를 절대 두지 않는다 (2026-10-24).
    this.facilities = this.safari ? [] : [...this.homeLayout.structures];
    if (this.player && !this.safari && options.onFacilityChange) {
      this.onFacilityChange = options.onFacilityChange;
      this.onDecorChange = options.onDecorChange;
      this.createPlayerBuild();
      this.applyPlayerFacilities(options.playerFacilities ?? { placed: [], owned: { s: 0, m: 0, l: 0 } });
    }
    this.renderFacilities();
    if (this.player) {
      if (this.safari) this.camera.reset();
      else this.camera.setView({ x: this.homeLayout.defaultCamera.x, y: this.homeLayout.defaultCamera.y });
    } else this.load();
    this.updateCount();
    if (this.safari) {
      // 오른쪽 위 [퇴장] → 목장으로 (main.ts 가 이 화면을 숨기고 목장을 다시 보인다)
      const leave = document.createElement('button');
      leave.type = 'button';
      leave.className = 'sky-button home-safari-exit';
      leave.dataset.safariExit = '';
      leave.textContent = '퇴장';
      useSkyArt(leave);
      leave.addEventListener('pointerdown', (event) => event.stopPropagation());
      this.safariExitButton = leave;
      leave.addEventListener('click', () => options.onExit?.());
      this.root.append(leave);
      // 포획: 아래 메뉴에서 아이템을 끌어 포켓몬에게 놓는다. 화면의 지도·포켓몬을 만지는 길만 넘긴다.
      this.catchUi = new SafariCatchUi({
        root: this.root,
        world: world,
        camera: () => ({ x: this.camera.x, y: this.camera.y, zoom: this.camera.zoom }),
        clientToWorld: (clientX, clientY) => this.camera.screenToWorld(this.toScreen({ clientX, clientY })),
        monAt: (clientX, clientY) => {
          const hit = document
            .elementsFromPoint(clientX, clientY)
            .map((node) => node.closest<HTMLElement>('.dev-home-mon'))
            .find((node) => node && this.root.contains(node));
          return hit?.dataset.id ?? null;
        },
        mon: (id) => {
          const mon = this.mons.find((item) => item.id === id);
          const motion = this.motions.get(id);
          const entry = mon ? this.byKey.get(mon.key) : undefined;
          if (!mon || !motion || !entry || !mon.owned) return null;
          const height = parseFloat(motion.el.style.height) || 60;
          const x = parseFloat(motion.el.style.left) || mon.x;
          const y = parseFloat(motion.el.style.top) || mon.y;
          return { owned: mon.owned, entry, x, y, top: y - height * 0.42, el: motion.el };
        },
        hold: (id, on) => {
          const motion = this.motions.get(id);
          if (!motion) return;
          motion.mode = 'idle';
          motion.targetX = motion.mon.x;
          motion.targetY = motion.mon.y;
          motion.idleUntil = on ? Infinity : performance.now() + 400 + Math.random() * 800;
          this.switchAnim(motion, 'Idle');
        },
        setBusy: (on) => {
          this.setPaused(on);
          this.setSafariExitBlocked(on);
        },
        removeMon: (id) => {
          if (this.selectedId === id) this.closeInfo();
          this.removeMon(id);
        },
        onCaught: (owned) => options.onCaught?.(owned) ?? Promise.resolve('ranch'),
      }, options.safariConfig);
    } else if (this.player) {
      // 왼쪽 위 톱니바퀴 → 설정 팝업 (2026-10-23)
      const settings = document.createElement('button');
      settings.type = 'button';
      settings.className = 'home-settings';
      settings.dataset.homeSettings = '';
      settings.setAttribute('aria-label', '설정');
      const gear = document.createElement('img');
      gear.src = `${ASSET_BASE}ui/home/gear.png`;
      gear.alt = '';
      gear.draggable = false;
      settings.append(gear);
      settings.addEventListener('click', () => {
        if (document.querySelector('.settings-overlay')) return;
        const popup = new SettingsPopup({
          onTitle: options.onTitle,
          onReset: options.onReset,
          onRepairCode: options.onRepairCode,
          onTransferToGoogle: options.onTransferToGoogle,
          canReplayEnding: options.canReplayEnding?.() ?? false,
          onReplayEnding: options.onReplayEnding,
        });
        popup.show();
      });
      this.root.append(settings);
      this.buildMatchButton();
      this.alerts = new HomeAlerts(
        this.root,
        (kind, owned) => this.openNotice(kind, owned),
        (exploring) => this.showExploring(exploring),
      );
    }

    // 정보: 포켓몬 클릭(끌기·길게 누르기 제외) → 오른쪽 아래 정보창
    // 정보창 [이름바꾸기] (2026-10-29, 목장 플레이어 화면만)
    this.info = new MonInfoPanel(this.root, {
      ...(this.onRenameMon ? { onRename: (mon: OwnedPokemon) => void this.renameMon(mon.id) } : {}),
      ...(this.safari && options.isCaught ? { inDex: (mon: OwnedPokemon) => options.isCaught!(mon.speciesKey) } : {}),
    });

    // 빈 땅(세계 층) 드래그 = 시점 이동, 휠 = 커서 기준 줌. 포켓몬·버튼·판 위는 각자 처리한다.
    world.addEventListener('pointerdown', (event) => this.startPan(event));
    world.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
    // 오른쪽 버튼 드래그로도 옮기므로 메뉴는 띄우지 않는다.
    world.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('keydown', (event) => this.onKey(event, true));
    window.addEventListener('keyup', (event) => this.onKey(event, false));
    window.addEventListener('blur', () => this.heldKeys.clear());
    window.addEventListener('pointermove', (event) => this.onPointerMove(event));
    window.addEventListener('pointerup', (event) => this.onPointerUp(event));
    window.addEventListener('pointercancel', (event) => this.onPointerUp(event));
  }

  /** 로스터가 준비되면 저장해 둔 배치와 목록을 그린다. 준비 전에 열렸으면 이때 채워진다. */
  setRoster(roster: RosterEntry[]): void {
    this.roster = roster;
    this.byKey.clear();
    for (const entry of roster) this.byKey.set(entry.key, entry);
    // 로스터에서 사라진 개체(자료 갱신 등)는 배치에서도 지운다.
    const before = this.mons.length;
    this.mons = this.mons.filter((mon) => this.byKey.has(mon.key));
    if (this.mons.length !== before) this.save();
    // 플레이어 목장: 세이브 파티의 포켓몬을 처음 시점 화면 안 빈자리에 세운다.
    for (const owned of this.pendingPartners.splice(0)) this.addMon(owned.speciesKey, owned);
    // 개발 홈: 개체 정보가 없는 (예전에 저장된) 포켓몬은 지금 랜덤으로 만들어 채운다.
    if (!this.player) {
      let filled = false;
      for (const mon of this.mons) {
        const entry = this.byKey.get(mon.key);
        if (!mon.owned && entry) {
          mon.owned = createDevOwned(entry);
          filled = true;
        }
      }
      if (filled) this.save();
    }
    if (!this.root.hidden) {
      this.renderMons();
      if (!this.picker.hidden) this.renderList();
    }
    this.updateCount();
    this.refreshAlerts();
  }

  isVisible(): boolean {
    return this.root.isConnected && !this.root.hidden;
  }

  show(): void {
    // 로비·결과 창을 닫고 돌아왔을 때 입력이 잠긴 채로 남지 않게 한다.
    this.paused = false;
    // 지도 그림은 뒤의 map-screen 한 겹만 쓴다. 이 루트는 투명하게 두어 큰 배경 레이어를 줄인다.
    // CSS 로딩/브라우저 차이로 fixed 크기가 줄어들어도 게임 화면(body, 1280×720)을 꽉 채우게 inline 으로도 고정한다.
    this.root.style.position = 'fixed';
    this.root.style.inset = '0';
    this.root.style.width = '100%';
    this.root.style.height = '100%';
    this.root.style.zIndex = '950';
    // 지도 그림은 별도 <img> 레이어가 그린다 (클릭/포커스 때 배경이 같이 리페인트되지 않게).
    // 바탕 초록은 CSS .dev-home-screen::before 가 칠한다 (루트 배경색은 아이패드 상태 표시줄 띠 색이 되므로 비운다).
    this.root.hidden = false;
    // 지도 레이어가 리페인트 중 잠깐 빠져도 body 의 남색(#0b1530)이 드러나지 않게 게임 화면을 초록으로 칠한다.
    // (화면 바깥 html 은 검은 띠 그대로 둔다.)
    // body 배경색이 아니라 body::before 의 --game-bg 로 칠한다 (아이패드 상태 표시줄 띠가 초록이 되지 않게, index.html)
    document.body.style.setProperty('--game-bg', '#6cbf3a');
    document.body.classList.add('dev-home-open');
    if (this.byKey.size > 0) this.renderMons();
    this.renderRanch();
    this.renderHomeEdit();
    this.updateCount();
    this.applyCamera();
    this.startMotion();
    this.onShown?.();
  }

  hide(): void {
    this.paused = true;
    this.stopMotion();
    this.save();
    this.root.hidden = true;
    this.setPickerOpen(false);
    this.setBuildOpen(false);
    document.body.classList.remove('dev-home-open');
    document.body.style.removeProperty('--game-bg');
  }

  /**
   * 로비·결과·기술 배우기 창이 떠 있는 동안 목장 입력을 막는다.
   * 배경의 산책 애니메이션은 그대로 흐르고, 키보드·휠·드래그만 받지 않는다.
   */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.heldKeys.clear();
      this.closeInfo();
    }
  }

  /** 경기일 낮/황혼: 훈련·배틀·외출 탭 잠금/해제. */
  setMenuBlocked(ids: readonly string[]): void {
    this.menu?.setBlocked(ids);
  }

  /** 오늘 경기 버튼: 활성·라벨·색. 비활성이면 숨긴다. */
  setMatchDay(state: HomeMatchState): void {
    if (!this.matchButton) return;
    this.matchTheme = state.theme ?? 'charcoal-gold';
    this.matchButton.dataset.theme = this.matchTheme;
    if (this.matchSidebar) {
      this.matchSidebar.src = `${ASSET_BASE}ui/brave2/${MATCH_SIDEBAR[this.matchTheme]}/sidebar_left.png`;
    }
    this.matchButton.hidden = !state.active;
    if (this.matchLabel) this.matchLabel.textContent = state.label;
    if (this.matchSub) this.matchSub.textContent = state.sub;
    this.matchStart = state.active ? state.onStart : null;
  }

  /** 잠긴 탭을 눌렀을 때: 경기를 먼저 하라는 두꺼운 팝업. 턴을 쓰지 않는다. */
  showMatchNotice(holiday = false): void {
    if (this.noticeOpen || !this.player) return;
    this.noticeOpen = true;
    // 색 후보는 버튼의 data-theme 을 따른다 (probe가 바꿔 볼 수 있게).
    this.matchTheme = (this.matchButton?.dataset.theme as HomeMatchTheme | undefined) ?? this.matchTheme;
    this.setPaused(true);
    const overlay = document.createElement('div');
    overlay.className = 'home-match-notice';
    overlay.dataset.holiday = holiday ? 'true' : 'false';
    overlay.addEventListener('pointerdown', (event) => event.stopPropagation());
    const panel = document.createElement('div');
    panel.className = 'home-match-notice-panel';
    panel.dataset.theme = this.matchTheme;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    const kicker = document.createElement('p');
    kicker.className = 'home-match-notice-kicker';
    kicker.textContent = holiday ? 'HOLIDAY' : 'MATCH DAY';
    const title = document.createElement('h2');
    title.className = 'home-match-notice-title';
    title.textContent = holiday ? '일요일에는 배틀과 외출을 할 수 없습니다!' : '경기를 먼저 진행해야 합니다!';
    const text = document.createElement('p');
    text.className = 'home-match-notice-text';
    text.textContent = holiday
      ? '일요일에는 배틀과 외출을 할 수 없습니다. 다른 날 이용해 주십시오.'
      : '오른쪽 아래 친선전 버튼을 눌러 오늘 경기를 먼저 끝내 주십시오.';
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'home-match-notice-ok';
    ok.textContent = '확인';
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const close = () => {
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      this.noticeOpen = false;
      this.setPaused(false);
    };
    ok.addEventListener('click', close);
    overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
    window.addEventListener('keydown', onKey, true);
    panel.append(kicker, title, text, ok);
    overlay.append(panel);
    this.root.append(overlay);
    ok.focus({ preventScroll: true });
  }

  private buildMatchButton(): void {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'home-match';
    button.hidden = true;
    button.dataset.theme = this.matchTheme;
    button.setAttribute('aria-label', '오늘 경기');
    const sidebar = document.createElement('img');
    sidebar.className = 'home-match-sidebar';
    sidebar.src = `${ASSET_BASE}ui/brave2/${MATCH_SIDEBAR[this.matchTheme]}/sidebar_left.png`;
    sidebar.alt = '';
    sidebar.draggable = false;
    // 스카이 말판 없이 sidebar 위에 바로 얹는 큼지막한 글자 (2026-10-22 사용자 지시).
    const copy = document.createElement('span');
    copy.className = 'home-match-copy';
    const kicker = document.createElement('span');
    kicker.className = 'home-match-kicker';
    kicker.textContent = 'MATCH DAY';
    const label = document.createElement('strong');
    label.className = 'home-match-label';
    label.textContent = '친선전';
    const sub = document.createElement('span');
    sub.className = 'home-match-sub';
    copy.append(kicker, label, sub);
    button.append(sidebar, copy);
    button.addEventListener('click', () => { this.matchStart?.(); });
    this.root.append(button);
    this.matchButton = button;
    this.matchLabel = label;
    this.matchSub = sub;
    this.matchSidebar = sidebar;
  }

  /**
   * 플레이어 목장의 파티를 새 세이브 내용으로 다시 세운다 (배틀·기술 습득 뒤).
   * 카메라 시점은 그대로 두고, 포켓몬만 새 자리에 다시 놓는다.
   */
  refreshPartners(partners: OwnedPokemon[]): void {
    if (!this.player) return;
    this.closeInfo();
    if (!this.safari) this.savePlayerPositions();
    this.mons = [];
    this.motions.clear();
    this.layer.replaceChildren();
    for (const owned of this.visiblePartners(partners)) this.addMon(owned.speciesKey, owned);
    this.refreshAlerts();
  }

  /** 탐험 나간 포켓몬은 목장 지도에 세우지 않는다 (2026-10-26) */
  private visiblePartners(partners: OwnedPokemon[]): OwnedPokemon[] {
    const away = new Set((this.exploringOf?.() ?? []).map((entry) => entry.owned.id));
    return away.size > 0 ? partners.filter((owned) => !away.has(owned.id)) : partners;
  }

  /** 탐험 중 아이콘을 누르면: 'ㅇㅇ'은 탐험중입니다. 남은 일수: n */
  private showExploring(exploring: HomeExploring): void {
    const name = exploring.owned.nickname || exploring.entry.ko;
    const face = document.createElement('img');
    face.className = 'home-explore-face';
    face.src = portraitUrl(exploring.entry, exploring.owned.shiny, exploring.owned.gender === 'female');
    face.alt = '';
    void alertSky(`'${name}'${josa(name, '은는').slice(name.length)} 탐험중입니다.\n남은 일수: ${exploring.daysLeft}`, document.body, { icon: face });
  }

  /**
   * 사파리존에 들어간다: 그 맵 그림·지금 때의 조명으로 바꾸고, 시점을 가운데 기본 줌으로 되돌린 뒤
   * 야생을 땅(layout.field) 안 무작위 자리에 세운다. 같은 화면을 맵마다 다시 쓴다(창 리스너가 쌓이지 않게).
   */
  enterSafari(area: { key: string; image: string }, mons: OwnedPokemon[], period: PobrePeriod): void {
    if (!this.safari) return;
    this.closeInfo();
    this.catchUi?.reset();
    this.setSafariExitBlocked(false);
    this.mons = [];
    this.motions.clear();
    this.layer.replaceChildren();
    // 맵이 바뀌면 이전 맵에서 겹쳐 바뀌지 않게 그림을 비운다 (받는 동안은 어두운 바탕).
    if (this.bgImage?.key !== area.key) {
      this.bgImage = null;
      this.bgFade = null;
    }
    this.setBackground(area.key, area.image);
    this.hud.setState({ period });
    this.camera.reset();
    this.applyCamera();
    const placed: Point[] = [];
    for (const owned of mons) {
      const spot = safariSpot(placed);
      placed.push(spot);
      this.addMon(owned.speciesKey, owned, spot);
    }
  }

  /** 홈 바로가기 아이콘 (2026-10-25, 사용자 지시).
   *  - 가방: 왼쪽 위 설정 톱니바퀴 아래 10px (CSS .home-hud-bag).
   *  - 일정: HUD 왼쪽에 두고, 달력의 흰 부분에 '일정'을 얹는다.
   */
  private createHudShortcuts(): void {
    if (this.onOpenBag) {
      const bag = document.createElement('button');
      bag.type = 'button';
      bag.className = 'home-hud-bag';
      bag.dataset.homeHudBag = '';
      bag.setAttribute('aria-label', '가방 열기');
      const image = document.createElement('img');
      image.src = `${ASSET_BASE}ui/home/backpack2.webp`;
      image.alt = '';
      image.draggable = false;
      // 그림 밑 글자: HUD 바로가기(일정·순위표·뉴스·스폰서)와 같은 도트 글씨 (2026-10-29 사용자)
      const label = document.createElement('span');
      label.className = 'home-hud-shortcut-label';
      label.textContent = '가방';
      bag.append(image, label);
      // 지도 드래그·포켓몬 클릭으로 번지지 않게 막는다.
      bag.addEventListener('pointerdown', (event) => event.stopPropagation());
      bag.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.onOpenBag?.();
      });
      this.root.append(bag);
    }
    // 도감 (2026-10-29 사용자): 가방 바로 밑, 같은 크기·같은 글자
    if (this.onOpenDex) {
      const dex = document.createElement('button');
      dex.type = 'button';
      dex.className = 'home-hud-bag home-hud-dex';
      dex.dataset.homeHudDex = '';
      dex.setAttribute('aria-label', '도감 열기');
      const image = document.createElement('img');
      image.src = `${ASSET_BASE}ui/home/dex.webp`;
      image.alt = '';
      image.draggable = false;
      const label = document.createElement('span');
      label.className = 'home-hud-shortcut-label';
      label.textContent = '도감';
      dex.append(image, label);
      dex.addEventListener('pointerdown', (event) => event.stopPropagation());
      dex.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.onOpenDex?.();
      });
      this.root.append(dex);
    }
    // 온라인 리그 (2026-10-30 사용자): 도감 바로 밑, 같은 크기·같은 글자. 브레이브 트레이너 전에는 흑백(눌러도 안내만, main 이 정한다)
    if (this.onOpenOnlineLeague) {
      const online = document.createElement('button');
      online.type = 'button';
      online.className = 'home-hud-bag home-hud-online';
      online.dataset.homeHudOnline = '';
      online.setAttribute('aria-label', '온라인 리그 열기');
      const image = document.createElement('img');
      image.src = `${ASSET_BASE}ui/home/online_league.webp`;
      image.alt = '';
      image.draggable = false;
      const label = document.createElement('span');
      label.className = 'home-hud-shortcut-label';
      label.textContent = '온라인 리그';
      online.append(image, label);
      online.addEventListener('pointerdown', (event) => event.stopPropagation());
      online.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.onOpenOnlineLeague?.();
      });
      this.onlineLeagueButton = online;
      this.root.append(online);
    }
    // 배틀팩토리 (2026-10-31 사용자): 온라인 리그 바로 밑, 같은 크기·같은 간격.
    if (this.onOpenFactory) {
      const factory = document.createElement('button');
      factory.type = 'button';
      factory.className = 'home-hud-bag home-hud-factory';
      factory.dataset.homeHudFactory = '';
      factory.setAttribute('aria-label', '배틀팩토리 열기');
      const image = document.createElement('img');
      image.src = `${ASSET_BASE}ui/home/factory.webp`;
      image.alt = '';
      image.draggable = false;
      const label = document.createElement('span');
      label.className = 'home-hud-shortcut-label';
      label.textContent = '배틀팩토리';
      factory.append(image, label);
      factory.addEventListener('pointerdown', (event) => event.stopPropagation());
      factory.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.onOpenFactory?.();
      });
      this.root.append(factory);
    }
    // HUD 왼쪽 바로가기 (2026-10-27): HUD 쪽부터 일정 · 순위표 · 뉴스. 글자는 그림 바로 밑에 두꺼운 도트 글씨(테두리)로.
    // 일정의 data-home-hud-calendar 는 스토리 가이드가 가리키므로 그대로 둔다.
    const shortcuts: Array<[string, string, string, string, (() => void) | undefined]> = [
      ['calendar', 'calander.webp', '일정', '일정 열기', this.onOpenSchedule],
      ['standings', 'standings.webp', '순위표', '순위표 열기', this.onOpenStandings],
      ['news', 'news.webp', '뉴스', '뉴스 열기', this.onOpenNews],
      ['sponsor', 'sponsor.webp', '스폰서', '스폰서 열기', this.onOpenSponsor],
    ];
    for (const [kind, image, label, aria, open] of shortcuts) {
      if (!open) continue;
      this.hudShortcuts.push(this.hudShortcut(kind, image, label, aria, open));
    }
    this.placeHudCalendar();
  }

  /** HUD 왼쪽 바로가기 아이콘 하나 (그림 + 바로 밑 글자) */
  private hudShortcut(kind: string, image: string, label: string, aria: string, open: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `home-hud-shortcut home-hud-${kind}`;
    button.dataset[`homeHud${kind[0].toUpperCase()}${kind.slice(1)}`] = '';
    button.setAttribute('aria-label', aria);
    const img = document.createElement('img');
    img.src = `${ASSET_BASE}ui/home/${image}`;
    img.alt = '';
    img.draggable = false;
    const text = document.createElement('span');
    text.className = 'home-hud-shortcut-label';
    text.textContent = label;
    button.append(img, text);
    // 지도 드래그·포켓몬 클릭으로 번지지 않게 막는다.
    button.addEventListener('pointerdown', (event) => event.stopPropagation());
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      open();
    });
    this.root.append(button);
    return button;
  }

  /** HUD 의 자리·배율이 바뀌어도 바로가기 아이콘이 따라가게 한다: HUD 바로 왼쪽부터 일정 · 순위표 · 뉴스 */
  private placeHudCalendar(): void {
    const { right, top, scale } = this.hud.getLayout();
    let edge = right + POBRE_SIZE.width * scale + 8;
    for (const button of this.hudShortcuts) {
      button.style.right = `${edge}px`;
      button.style.top = `${top + 4}px`;
      edge += HUD_SHORTCUT_W + HUD_SHORTCUT_GAP;
    }
  }

  /** 세이브가 바뀐 뒤(배틀로 시간이 흐른 뒤 등) HUD 값을 고친다. 계절·때가 바뀌면 지도 그림·조명도 따라간다. */
  setHudState(patch: Partial<PobreHudState>): void {
    this.hud.setState(patch);
    // 승급(등급이 바뀜)하면 목장 땅도 그 등급 범위로 넓힌다 (2026-10-26: 처음 만들 때 등급에 묶여 그대로였다)
    if (patch.rank && this.player && !this.safari) this.applyPlayerRank(rankOf(patch.rank));
    // 날이 바뀌면 탐험 남은 일수도 바뀐다
    this.refreshAlerts();
  }

  setItemBlocked(label: string, reason: string): void {
    this.menu?.setItemBlocked(label, reason);
  }

  /** 온라인 리그 아이콘 흑백 (브레이브 트레이너 전, 2026-10-30). 눌리기는 한다 (안내를 띄운다) */
  setOnlineLeagueLocked(locked: boolean): void {
    this.onlineLeagueButton?.classList.toggle('is-locked', locked);
  }

  /** 하위 항목을 흑백으로 잠근다 (오늘 이용한 카지노, 2026-10-26) */
  setItemDisabled(label: string, reason: string): void {
    this.menu?.setItemDisabled(label, reason);
  }

  setRanchAnimals(animals: RanchAnimal[]): void {
    this.ranchAnimals = [...animals];
    this.renderRanch();
  }

  /**
   * 지도 조명: 루트의 data-period 로 CSS(devHomeScreen.css '때별 조명')가 지도·시설·포켓몬 그림에 색을 입힌다.
   * 말풍선·HUD·메뉴는 조명을 받지 않는다.
   */
  private setSafariExitBlocked(blocked: boolean): void {
    this.safariExitBusy = blocked;
    const button = this.safariExitButton;
    if (!button) return;
    const off = blocked || this.safariExitLocked;
    button.disabled = off;
    button.classList.toggle('is-blocked', off);
    button.setAttribute('aria-disabled', String(off));
  }

  /** 포획 중이라 [퇴장]을 잠갔는지 */
  private safariExitBusy = false;
  /** 스토리가 [퇴장]을 잠갔는지 (튜토리얼: 볼을 다 쓸 때까지, 2026-10-25) */
  private safariExitLocked = false;

  /** 스토리 예외 규칙: [퇴장]을 흑백으로 잠근다 */
  setSafariExitLocked(locked: boolean): void {
    this.safariExitLocked = locked;
    this.setSafariExitBlocked(this.safariExitBusy);
  }

  /** 사파리에 남은 야생 수 (스토리가 '포획이 끝났는지' 볼 때) */
  safariMonCount(): number {
    return this.safari ? this.mons.length : 0;
  }

  private setPeriodLight(period: PobrePeriod): void {
    this.root.dataset.period = PERIOD_LIGHT[period];
  }

  /**
   * 진화처럼 종이 바뀐 개체를 같은 자리에 다시 세운다 (다른 포켓몬은 그대로 둔다).
   * 그 개체가 목장에 없으면 아무것도 하지 않는다.
   */
  replaceOwned(owned: OwnedPokemon): void {
    const old = this.mons.find((item) => item.id === owned.id);
    const entry = this.byKey.get(owned.speciesKey);
    if (!old || !entry) return;
    if (this.selectedId === owned.id) this.closeInfo();
    const index = this.mons.indexOf(old);
    this.motions.delete(old.id);
    this.layer.querySelector<HTMLElement>(`[data-id="${old.id}"]`)?.remove();
    const mon: DevHomeMon = { id: owned.id, key: owned.speciesKey, x: old.x, y: old.y, owned };
    this.mons[index] = mon;
    this.mountMon(mon, entry);
  }

  /** 한 개체의 세이브 내용(경험치·기술·대기 기술)이 바뀌었을 때 말풍선을 갱신한다. */
  updateOwned(owned: OwnedPokemon): void {
    const mon = this.mons.find((item) => item.id === owned.id);
    if (!mon) return;
    mon.owned = owned;
    const motion = this.motions.get(owned.id);
    if (motion) this.updateBubble(motion);
    if (this.selectedId === owned.id) this.closeInfo();
  }

  /**
   * 머리 위 말풍선을 다시 만든다 (플레이어 목장만). 한 마리에 하나만 뜬다:
   * '나중에'를 누르지 않은 알림 중 가장 늦게 생긴 것 (src/app/evolution.ts bubbleNotice).
   * - 별: 진화할 수 있다 (누르면 진화 창).
   * - 전구: 레벨업으로 배운 기술이 남아 있다 (누르면 기술 배우기/교체 창).
   * 말풍선은 지도 확대·축소와 상관없이 화면에서 늘 같은 크기다
   * (devHomeScreen.css 의 .home-bubbles 가 --home-zoom 의 역수로 되돌린다).
   */
  private updateBubble(motion: MonMotion): void {
    motion.el.querySelector('.home-bubbles')?.remove();
    this.refreshAlerts();
    if (!this.player || this.safari) return;
    const owned = motion.mon.owned;
    if (!owned) return;
    const entry = this.byKey.get(motion.mon.key);
    const kind = bubbleNotice(entry, owned, this.byKey);
    if (!kind) return;

    const group = document.createElement('div');
    group.className = 'home-bubbles';
    group.style.setProperty('--bubble-frame', `url("${ASSET_BASE}ui/icons/speech-bubble.webp")`);
    // 말풍선을 누를 때 포켓몬 끌기가 시작되지 않게 한다.
    group.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    const bubble = document.createElement('button');
    bubble.type = 'button';
    bubble.className = `home-bubble home-${kind}-bubble`;
    const pending = owned.pendingMoves ?? [];
    bubble.setAttribute(
      'aria-label',
      kind === 'evolve'
        ? `${entry?.ko ?? '포켓몬'}이(가) 진화할 수 있습니다`
        : kind === 'injury'
          ? `${entry?.ko ?? '포켓몬'}이(가) 부상당했습니다`
          : `새 기술 ${pending.length}개를 배울 수 있습니다`,
    );
    const img = document.createElement('img');
    img.className = 'home-bubble-icon';
    img.alt = '';
    img.draggable = false;
    img.src = `${ASSET_BASE}ui/icons/${kind === 'evolve' ? 'star' : kind === 'injury' ? 'bandage' : 'lightbulb'}.webp`;
    bubble.append(img);
    if (kind === 'learn') {
      const count = document.createElement('span');
      count.className = 'home-learn-count';
      count.textContent = pending.length > 9 ? '9+' : String(pending.length);
      bubble.append(count);
    }
    bubble.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.openNotice(kind, motion.mon.owned!);
    });
    group.append(bubble);
    motion.el.append(group);
    // 그림 높이에 맞춰 머리 위에 둔다 (포켓몬 크기가 종마다 다르다).
    const artHeight = motion.artEl.offsetHeight || 104;
    group.style.bottom = `calc(50% + ${Math.round(artHeight / 2 + 4)}px)`;
  }

  /** 말풍선·오른쪽 목록에서 알림을 연다. */
  private openNotice(kind: PokemonNoticeKind, owned: OwnedPokemon): void {
    if (kind === 'evolve') this.onEvolve?.(owned);
    else if (kind === 'injury') this.onInjury?.(owned);
    else this.onLearnMoves?.(owned);
  }

  /** 오른쪽 세로 알림 아이콘을 지금 목장 포켓몬 기준으로 고친다. */
  private refreshAlerts(): void {
    if (!this.alerts || this.byKey.size === 0) return;
    this.alerts.setExploring(
      (this.exploringOf?.() ?? []).flatMap((away) => {
        const entry = this.byKey.get(away.owned.speciesKey);
        return entry ? [{ owned: away.owned, entry, daysLeft: away.daysLeft }] : [];
      }),
    );
    const items = [];
    for (const mon of this.mons) {
      const owned = mon.owned;
      const entry = this.byKey.get(mon.key);
      if (!owned || !entry) continue;
      for (const kind of activeNotices(entry, owned, this.byKey)) {
        items.push({
          kind,
          owned,
          entry,
          target: kind === 'evolve' ? evolutionTarget(entry, owned, this.byKey) : null,
          snoozed: Boolean(owned.notices?.[kind]?.snoozed),
        });
      }
    }
    this.alerts.update(items);
  }

  private setPickerOpen(open: boolean): void {
    if (open) this.setBuildOpen(false);
    this.picker.hidden = !open;
    this.openButton.setAttribute('aria-expanded', String(open));
    if (!open) return;
    if (this.byKey.size === 0) {
      this.list.innerHTML = '<p class="dev-home-loading">포켓몬 목록을 불러오는 중입니다…</p>';
    } else {
      this.renderList();
    }
    this.search.focus({ preventScroll: true });
  }

  private renderList(): void {
    if (this.byKey.size === 0) return;
    const query = this.search.value.trim().toLowerCase();
    const matches = query
      ? this.roster.filter(
          (entry) =>
            entry.ko.toLowerCase().includes(query) ||
            entry.en.toLowerCase().includes(query) ||
            entry.no.includes(query) ||
            entry.key.includes(query),
        )
      : this.roster;
    const fragment = document.createDocumentFragment();
    for (const entry of matches) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dev-home-pick';
      button.dataset.key = entry.key;
      button.title = `${entry.ko} · ${entry.en}`;
      const img = document.createElement('img');
      // 1083마리 목록이 한꺼번에 받지 않도록 loading/decoding 을 src 보다 먼저 정한다.
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = '';
      img.draggable = false;
      img.src = portraitUrl(entry);
      const name = document.createElement('span');
      name.className = 'dev-home-pick-name';
      name.textContent = entry.ko;
      const no = document.createElement('span');
      no.className = 'dev-home-pick-no';
      no.textContent = `No.${entry.no}`;
      button.append(img, name, no);
      fragment.append(button);
    }
    if (matches.length === 0) {
      this.list.innerHTML = '<p class="dev-home-loading">해당하는 포켓몬이 없습니다.</p>';
    } else {
      this.list.replaceChildren(fragment);
    }
    this.list.scrollTop = 0;
  }

  /** 지도 위에 한 마리 추가한다. 겹치지 않게 여러 번 자리를 뽑아 본다. */
  private addMon(key: string, owned?: OwnedPokemon, at?: Point): void {
    const entry = this.byKey.get(key);
    if (!entry) return;
    const saved = this.player && !this.safari && owned ? this.savedPlayerPosition(owned.id) : null;
    const savedSpot = saved
      ? { x: this.clampX(saved.x), y: this.clampY(saved.y) }
      : null;
    const spot = at ?? savedSpot ?? this.nextSpot();
    this.seq += 1;
    const mon: DevHomeMon = {
      id: owned?.id ?? `${Date.now().toString(36)}-${this.seq.toString(36)}`,
      key,
      x: spot.x,
      y: spot.y,
      // 개발 홈에서 불러오는 포켓몬: Lv.50 · 나머지 랜덤 (app/career.ts createDevOwned)
      owned: owned ?? createDevOwned(entry),
    };
    if (savedSpot) {
      const settled = settle(mon, this.facilities);
      mon.x = settled.x;
      mon.y = settled.y;
    }
    this.mons.push(mon);
    this.mountMon(mon, entry);
    this.save();
    this.updateCount();
  }

  /** 지금 보이는 화면 안, UI 를 피한 빈 자리 (세계 px). */
  private nextSpot(): { x: number; y: number } {
    // 위쪽 버튼 줄·우측 상단 HUD·우측 하단 휴지통을 피한다. 목록 판(왼쪽)이 열려 있으면 그 오른쪽에 놓는다.
    const minX = this.picker.hidden ? 0.1 : 0.45;
    const randomSpot = (): { x: number; y: number } => {
      const world = this.camera.screenToWorld({
        x: SCREEN_W * (minX + Math.random() * (0.75 - minX)),
        y: SCREEN_H * (0.22 + Math.random() * 0.62),
      });
      return { x: this.clampX(world.x), y: this.clampY(world.y) };
    };
    // 목장 안·울타리 위는 피한다 (새 포켓몬은 밖에 풀어 놓는다).
    const free = (spot: Point): boolean => {
      const outside = constrainOutside(spot, this.facilities, this.layout.field);
      return outside.x === spot.x && outside.y === spot.y;
    };
    for (let attempt = 0; attempt < 40; attempt++) {
      const spot = randomSpot();
      if (free(spot) && this.mons.every((mon) => Math.hypot(mon.x - spot.x, mon.y - spot.y) > 90)) return spot;
    }
    return constrainOutside(randomSpot(), this.facilities, this.layout.field);
  }

  /** 저장된 한 마리를 화면에 붙이고 산책 상태를 만든다. */
  private mountMon(mon: DevHomeMon, entry: RosterEntry): void {
    const el = document.createElement('div');
    el.className = 'dev-home-mon';
    el.dataset.id = mon.id;
    el.dataset.key = mon.key;
    el.title = `${entry.ko} · 끌어서 옮기기`;
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `${entry.ko} (끌어서 옮기기)`);
    el.style.left = `${mon.x}px`;
    el.style.top = `${mon.y}px`;
    el.style.zIndex = String(monZIndex(mon.y));
    // 초상화는 목록에만 쓰고, 지도 위에서는 알파가 있는 Idle/Walk 시트를 잘라 쓴다.
    const art = document.createElement('div');
    art.className = 'dev-home-mon-art';
    el.append(art);
    el.addEventListener('pointerdown', (event) => this.startDrag(event, mon, el));
    this.layer.append(el);

    const motion: MonMotion = {
      mon,
      el,
      artEl: art,
      data: null,
      idleImg: null,
      walkImg: null,
      hurtImg: null,
      faintImg: null,
      animName: null,
      anim: null,
      animTick: 0,
      slowTick: 0,
      tickClock: 0,
      frame: 0,
      dir: 0,
      paintedAnim: null,
      paintedFrame: -1,
      paintedRow: -1,
      mode: 'idle',
      targetX: mon.x,
      targetY: mon.y,
      speed: 0,
      idleUntil: performance.now() + 400 + Math.random() * 2400,
      dragging: false,
      walkHome: null,
      spriteRetries: 0,
      spriteRetryTimer: 0,
    };
    this.motions.set(mon.id, motion);
    this.updateBubble(motion);
    void this.attachArt(motion, entry);
  }

  /**
   * 배틀 시뮬레이터와 같은 SpriteSet 을 읽는다. 실패하면 초상화 한 장으로 대체한다.
   * 개체의 색(이로치)·성별(암컷 그림이 따로 있는 종)에 맞는 그림을 쓴다 (사파리 이로치 1/512, 2026-10-20).
   */
  private loadMonSprite(entry: RosterEntry, shiny = false, female = false): Promise<MonSpriteData | null> {
    const cacheKey = `${entry.key}|${shiny ? 's' : ''}|${female ? 'f' : ''}`;
    const cached = this.artCache.get(cacheKey);
    if (cached) return cached;
    const task = (async (): Promise<MonSpriteData | null> => {
      let lastError: unknown = null;
      // 사파리처럼 여러 마리를 한꺼번에 세울 때 이미지 요청이 일시적으로 끊기는 경우가 있다.
      // 한 번 실패를 영구 초상화로 굳히지 않고 잠깐 쉬었다 다시 읽는다 (2026-10-25).
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const set = await loadSpriteSet(entry, shiny, female);
          const idle = set.anims.Idle;
          // 종족마다 다른 배율을 고르지 않는다. 배틀과 같은 배율이어야 큰 포켓몬은 크게, 작은 포켓몬은 작게 보인다.
          // 세계 px 로 그리므로 WORLD_PER_SCREEN 을 곱해, 기본 시점에서 화면에 보이는 크기가 배틀과 같게 한다.
          return { set, scale: battleSpriteScreenScale() * (idle.meta.scale || 1) * WORLD_PER_SCREEN };
        } catch (error) {
          lastError = error;
          if (attempt < 2) await new Promise((resolve) => window.setTimeout(resolve, 220 + attempt * 280));
        }
      }
      console.warn(`스프라이트를 불러오지 못해 초상화로 표시합니다: ${entry.key}`, lastError);
      return null;
    })();
    this.artCache.set(cacheKey, task);
    void task.then((data) => {
      if (!data) this.artCache.delete(cacheKey);
    });
    return task;
  }

  private makeAnimImage(anim: Anim): HTMLImageElement {
    const img = document.createElement('img');
    img.className = 'dev-home-mon-sheet';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.src = anim.image.src;
    return img;
  }

  /** Idle/Walk/Hurt 이미지를 미리 만들어 두고, 지금 모션만 보이게 한다. */
  private async attachArt(motion: MonMotion, entry: RosterEntry): Promise<void> {
    const owned = motion.mon.owned;
    const shiny = Boolean(owned?.shiny);
    const female = owned?.gender === 'female';
    const data = await this.loadMonSprite(entry, shiny, female);
    if (!motion.el.isConnected) return;
    if (!data) {
      this.applyPortraitFallback(motion.artEl, entry, shiny, female);
      this.updateBubble(motion);
      if (motion.spriteRetries < 2) {
        motion.spriteRetries += 1;
        motion.spriteRetryTimer = window.setTimeout(() => {
          motion.spriteRetryTimer = 0;
          if (motion.el.isConnected && !motion.data) void this.attachArt(motion, entry);
        }, 900 * motion.spriteRetries);
      }
      return;
    }
    if (motion.spriteRetryTimer) {
      window.clearTimeout(motion.spriteRetryTimer);
      motion.spriteRetryTimer = 0;
    }
    motion.data = data;
    const idleImg = this.makeAnimImage(data.set.anims.Idle);
    const walkImg = this.makeAnimImage(data.set.anims.Walk);
    const hurtImg = this.makeAnimImage(data.set.anims.Hurt);
    const faintImg = this.makeAnimImage(data.set.anims.Faint);
    motion.idleImg = idleImg;
    motion.walkImg = walkImg;
    motion.hurtImg = hurtImg;
    motion.faintImg = faintImg;
    motion.artEl.classList.remove('is-fallback');
    motion.artEl.removeAttribute('aria-hidden');
    motion.artEl.style.backgroundImage = '';
    motion.artEl.style.backgroundSize = '';
    motion.artEl.style.backgroundPosition = '';
    motion.artEl.style.backgroundRepeat = '';
    motion.artEl.replaceChildren(walkImg, idleImg, hurtImg, faintImg);
    motion.animName = null;
    const name: AnimName = motion.dragging ? 'Hurt' : isResting(motion.mon) ? 'Faint' : motion.mode === 'walk' ? 'Walk' : 'Idle';
    this.switchAnim(motion, name);
    this.paint(motion, true);
    this.updateBubble(motion);
  }

  private applyPortraitFallback(art: HTMLElement, entry: RosterEntry, shiny = false, female = false): void {
    art.classList.add('is-fallback');
    art.style.width = '100%';
    art.style.height = '100%';
    art.style.backgroundImage = `url("${portraitUrl(entry, shiny, female)}")`;
    art.style.backgroundSize = 'contain';
    art.style.backgroundPosition = 'center';
    art.style.backgroundRepeat = 'no-repeat';
    art.setAttribute('aria-hidden', 'true');
  }

  /** 배틀의 play() 와 같다: 모션이 바뀔 때만 틱을 0으로 되돌린다. */
  private switchAnim(motion: MonMotion, name: AnimName): void {
    if (motion.animName === name) return;
    motion.animName = name;
    if (!motion.data) return;
    const anim = motion.data.set.anims[name];
    if (!anim) return;
    motion.anim = anim;
    motion.animTick = 0;
    motion.slowTick = 0;
    motion.tickClock = 0;
    motion.frame = 0;
    motion.paintedAnim = null;
    motion.paintedFrame = -1;
    motion.paintedRow = -1;
  }

  /** 배틀의 setAnimTick 과 같은 프레임 계산. */
  private setAnimFrame(motion: MonMotion): void {
    const anim = motion.anim;
    if (!anim) return;
    const { frameStarts } = anim.meta;
    let frame = frameStarts.length - 1;
    while (frame > 0 && frameStarts[frame] > motion.animTick) frame--;
    motion.frame = Math.max(0, frame);
    motion.paintedFrame = -1;
  }

  /** 배틀과 같은 60틱 기준으로 모션을 진행한다. */
  private advanceAnim(motion: MonMotion, dt: number): void {
    if (!motion.anim) return;
    motion.tickClock += dt;
    while (motion.tickClock >= TICK_MS) {
      motion.tickClock -= TICK_MS;
      this.advanceTick(motion);
    }
  }

  private advanceTick(motion: MonMotion): void {
    const anim = motion.anim;
    if (!anim) return;
    const kind = anim.procedural;
    // 그림을 빌려 쓰는 Idle·Hurt 는 배틀과 똑같이 세 틱에 한 번만 흘려보낸다.
    if (kind === 'idle' || kind === 'hurt') {
      motion.slowTick = (motion.slowTick + 1) % 3;
      if (motion.slowTick !== 0) return;
    }
    const total = Math.max(1, anim.meta.totalTicks);
    const next = motion.animTick + 1;
    // 쉬는 모션: 잠(Sleep)은 계속 숨쉬듯 되풀이, 쓰러짐(Faint)은 한 번 재생하고 마지막 칸(누운 채)에 멈춘다
    if (motion.animName === 'Faint' && next >= total && motion.data?.set.faintStyle !== 'loop') {
      motion.animTick = total - 1;
    } else {
      motion.animTick = next >= total ? 0 : next;
    }
    this.setAnimFrame(motion);
  }

  /** 배틀의 motionPose 와 같은 절차적 흔들기 (빌려 쓴 Idle 의 호흡, 드래그 중 피격). */
  private motionPose(motion: MonMotion): { dx: number; dy: number; rotate: number } {
    const anim = motion.anim;
    if (!anim) return { dx: 0, dy: 0, rotate: 0 };
    const unit = Math.max(1 / (anim.meta.scale || 1), anim.meta.frameHeight * 0.02);
    if (motion.dragging) {
      const shake = Math.sin(motion.animTick * 0.9) * unit * 0.8;
      return { dx: shake, dy: 0, rotate: shake * 0.3 };
    }
    if (anim.procedural === 'idle') {
      const cycle = (motion.animTick / Math.max(1, anim.meta.totalTicks)) * Math.PI * 4;
      return { dx: 0, dy: -Math.abs(Math.sin(cycle)) * unit, rotate: 0 };
    }
    return { dx: 0, dy: 0, rotate: 0 };
  }

  /**
   * 지금 프레임만 보이게 시트를 잘라 낸다. Idle/Walk/Hurt 이미지는 미리 만들어 두고
   * display 만 바꾸므로 전환 때 다시 내려받지 않는다.
   */
  private paint(motion: MonMotion, force = false): void {
    const data = motion.data;
    const anim = motion.anim;
    if (!data || !anim || !motion.idleImg || !motion.walkImg || !motion.hurtImg || !motion.faintImg) return;
    const active =
      motion.animName === 'Hurt'
        ? motion.hurtImg
        : motion.animName === 'Faint'
          ? motion.faintImg
          : motion.animName === 'Walk'
            ? motion.walkImg
            : motion.idleImg;
    // 잡혀 있는 동안은 정면(0행) 피격, 평소에는 이동 방향 행.
    const row = motion.dragging ? 0 : motion.dir < anim.rows ? motion.dir : 0;
    const frame = motion.frame;

    if (force || motion.paintedAnim !== motion.animName) {
      for (const img of [motion.idleImg, motion.walkImg, motion.hurtImg, motion.faintImg]) {
        img.style.display = img === active ? 'block' : 'none';
      }
      active.style.width = `${anim.image.naturalWidth * data.scale}px`;
      active.style.height = `${anim.image.naturalHeight * data.scale}px`;
      const width = anim.meta.frameWidth * data.scale;
      const height = anim.meta.frameHeight * data.scale;
      motion.artEl.style.width = `${width}px`;
      motion.artEl.style.height = `${height}px`;
      motion.el.style.width = `${width}px`;
      motion.el.style.height = `${height}px`;
      motion.paintedAnim = motion.animName;
      motion.paintedFrame = -1;
      motion.paintedRow = -1;
    }
    if (force || motion.paintedFrame !== frame || motion.paintedRow !== row) {
      active.style.transform = `translate(${-frame * anim.meta.frameWidth * data.scale}px, ${-row * anim.meta.frameHeight * data.scale}px)`;
      motion.paintedFrame = frame;
      motion.paintedRow = row;
    }
    const pose = this.motionPose(motion);
    motion.el.style.transform =
      `translate(-50%, -50%) translate(${pose.dx * data.scale}px, ${pose.dy * data.scale}px) rotate(${pose.rotate}deg)`;
  }

  private startMotion(): void {
    if (this.raf) return;
    this.saveClock = 0;
    this.lastFrameTime = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(60, Math.max(0, now - this.lastFrameTime));
      this.lastFrameTime = now;
      this.stepCamera(dt);
      this.stepMotions(dt, now);
      this.stepRanchAnimations(dt);
      this.drawBackground(now);
      this.raf = window.requestAnimationFrame(tick);
    };
    this.raf = window.requestAnimationFrame(tick);
  }

  /** 이동 가능한 땅(layout.field) 안으로 붙잡는다 — 밖은 벽 (배틀의 Pokemon.clampToField 와 같다). */
  private clampX(value: number): number {
    return Math.min(this.layout.field.right, Math.max(this.layout.field.left, value));
  }

  private clampY(value: number): number {
    return Math.min(this.layout.field.bottom, Math.max(this.layout.field.top, value));
  }

  private stopMotion(): void {
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private stepMotions(dt: number, now: number): void {
    for (const motion of this.motions.values()) this.stepMon(motion, dt, now);
    this.saveClock += dt;
    if (this.saveClock >= 3000) {
      this.saveClock = 0;
      this.save();
    }
  }

  private stepMon(motion: MonMotion, dt: number, now: number): void {
    if (motion.dragging) {
      // 잡고 있는 동안: 정면 Hurt 모션 + 흔들기. 위치는 포인터가 직접 옮긴다.
      this.advanceAnim(motion, dt);
      this.paint(motion);
      return;
    }
    // 입원 중이거나 피로도 100(행동불가)이면 걷지 않고 제자리에서 잠/쓰러짐 모션 (2026-10-26)
    if (isResting(motion.mon)) {
      if (motion.mode !== 'idle') {
        motion.mode = 'idle';
        motion.targetX = motion.mon.x;
        motion.targetY = motion.mon.y;
        this.save();
      }
      this.switchAnim(motion, 'Faint');
      this.advanceAnim(motion, dt);
      this.paint(motion);
      return;
    }
    // 다 나았으면 일어나서 잠깐 쉬었다가 다시 걷는다
    if (motion.animName === 'Faint') this.startIdle(motion, now);
    if (motion.mode === 'idle') {
      if (now >= motion.idleUntil) this.startWalk(motion);
    } else {
      const dx = motion.targetX - motion.mon.x;
      const dy = motion.targetY - motion.mon.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 3) {
        this.startIdle(motion, now);
      } else {
        const step = Math.min(distance, (motion.speed * dt) / 1000);
        const wanted = { x: motion.mon.x + (dx / distance) * step, y: motion.mon.y + (dy / distance) * step };
        // 울타리·땅 끝은 벽: 속한 목장 안쪽 / 목장 밖으로 붙잡고, 막혔으면 그 자리에서 쉰다.
        let next = motion.walkHome
          ? constrainInside(wanted, motion.walkHome)
          : constrainOutside(wanted, this.facilities, this.layout.field);
        // 가구는 벽: 들어가려 하면 그 자리에 선다 (2026-10-27)
        if (this.decorView && inObstacle(next, this.decorView.obstacles())) next = { x: motion.mon.x, y: motion.mon.y };
        motion.mon.x = next.x;
        motion.mon.y = next.y;
        this.placeMonEl(motion.el, next.x, next.y);
        const dir = dirFromVector(dx, dy);
        if (dir !== motion.dir) {
          motion.dir = dir;
          motion.paintedRow = -1;
        }
        if (Math.hypot(next.x - wanted.x, next.y - wanted.y) > 0.5) this.startIdle(motion, now);
      }
    }
    this.advanceAnim(motion, dt);
    this.paint(motion);
  }

  private startWalk(motion: MonMotion): void {
    // 반경·속도는 예전 화면 px 값에 WORLD_PER_SCREEN 을 곱해, 기본 시점에서 예전과 같은 움직임으로 보이게 한다.
    const radius = (80 + Math.random() * 240) * HOME_MON_RATIO * WORLD_PER_SCREEN;
    const angle = Math.random() * Math.PI * 2;
    // 지금 있는 목장 안이면 그 안쪽에서만, 밖이면 목장을 피한 땅 위로 목표를 잡는다.
    motion.walkHome = homeOf(motion.mon, this.facilities);
    const wanted = { x: motion.mon.x + Math.cos(angle) * radius, y: motion.mon.y + Math.sin(angle) * radius };
    const target = motion.walkHome
      ? constrainInside(wanted, motion.walkHome)
      : constrainOutside(wanted, this.facilities, this.layout.field);
    motion.targetX = target.x;
    motion.targetY = target.y;
    motion.speed = (10 + Math.random() * 10) * HOME_MON_RATIO * WORLD_PER_SCREEN;
    motion.mode = 'walk';
    this.switchAnim(motion, 'Walk');
  }

  private startIdle(motion: MonMotion, now: number): void {
    motion.mode = 'idle';
    motion.targetX = motion.mon.x;
    motion.targetY = motion.mon.y;
    const extra = Math.random() < 0.2 ? 3000 : 0;
    motion.idleUntil = now + 1200 + Math.random() * 2300 + extra;
    this.switchAnim(motion, 'Idle');
    this.save();
  }

  private setHomeEditMode(mode: 'none' | 'range' | 'spots' | 'structure'): void {
    if (this.player || this.safari) return;
    if (mode === 'structure') {
      this.editHomeMode = 'none';
      this.renderHomeEdit();
      this.setBuildOpen(true);
      this.root.querySelector('[data-dev-home="edit-structure"]')?.classList.add('is-active');
      return;
    }
    this.editHomeMode = mode;
    if (mode !== 'none') this.setBuildOpen(false);
    for (const name of ['edit-range', 'edit-spots', 'edit-structure']) {
      this.root.querySelector(`[data-dev-home="${name}"]`)?.classList.remove('is-active');
    }
    if (mode !== 'none') this.root.querySelector(`[data-dev-home="edit-${mode}"]`)?.classList.add('is-active');
    this.renderHomeEdit();
  }

  private renderHomeEdit(): void {
    const range = this.rangeBox;
    const markers = this.editMarkers;
    if (!range || !markers) return;
    const rect = this.homeLayout.ranges[this.homeRank];
    range.hidden = this.editHomeMode !== 'range';
    markers.hidden = this.editHomeMode !== 'spots';
    range.style.left = `${rect.left}px`;
    range.style.top = `${rect.top}px`;
    range.style.width = `${rect.right - rect.left}px`;
    range.style.height = `${rect.bottom - rect.top}px`;
    const label = range.querySelector('.home-edit-range-label');
    if (label) label.textContent = `${this.homeRank} 목장 범위 · 좌우 점으로 조절`;
    markers.replaceChildren();
    if (this.editHomeMode === 'spots') {
      const grid = el('div', 'home-edit-grid');
      grid.style.left = `${rect.left}px`;
      grid.style.top = `${rect.top}px`;
      grid.style.width = `${rect.right - rect.left}px`;
      grid.style.height = `${rect.bottom - rect.top}px`;
      markers.append(grid);
      for (const kind of ['miltank', 'mareep', 'porygon'] as const) {
        const def = ranchKindOf(kind);
        this.homeLayout.spots[kind].forEach((spot, slot) => {
          const marker = el('div', 'home-edit-marker is-animal', `${def.ko} ${slot + 1}`);
          marker.dataset.kind = kind;
          marker.dataset.slot = String(slot);
          const point = animalSpotPoint(rect, spot);
          marker.style.left = `${point.x}px`;
          marker.style.top = `${point.y - GRID / 2}px`;
          marker.addEventListener('pointerdown', (event) => this.startSpotDrag(event, kind, slot));
          markers.append(marker);
        });
      }
      grid.style.setProperty('--home-grid-size', `${GRID}px`);
    }
    this.renderRankPicker();
  }

  private renderRankPicker(): void {
    const picker = this.rankPicker;
    if (!picker) return;
    picker.hidden = this.editHomeMode !== 'range';
    picker.replaceChildren();
    if (picker.hidden) return;
    for (const rank of RANKS) {
      const button = el('button', `home-edit-rank${rank === this.homeRank ? ' is-active' : ''}`, rank);
      button.type = 'button';
      button.dataset.rank = rank;
      button.addEventListener('click', () => this.setHomeRank(rank));
      picker.append(button);
    }
  }

  /**
   * 플레이어 목장의 등급이 바뀌었을 때: 다닐 수 있는 땅·시점 범위를 새 등급 범위로 바꾸고,
   * 목장 동물 자리와 포켓몬을 새 땅에 맞춘다 (땅 밖이면 안으로 들인다).
   */
  private applyPlayerRank(rank: Rank): void {
    if (this.homeRank === rank) return;
    this.homeRank = rank;
    const rect = this.homeLayout.ranges[rank];
    this.layout.field = { ...rect };
    this.layout.cameraBounds = { ...rect };
    this.camera.setView({});
    this.applyCamera();
    for (const mon of this.mons) {
      const inside = clampToField(mon, this.layout.field);
      mon.x = inside.x;
      mon.y = inside.y;
    }
    this.renderRanch();
    this.settleMons();
  }

  private setHomeRank(rank: Rank): void {
    if (this.homeRank === rank) return;
    this.homeRank = rank;
    const rect = this.homeLayout.ranges[rank];
    this.layout.field = { ...rect };
    this.layout.cameraBounds = { ...rect };
    this.camera.setView({});
    this.renderHomeEdit();
  }

  private startSpotDrag(event: PointerEvent, kind: RanchAnimalKind, slot: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.spotDrag = { kind, slot };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const move = (moveEvent: PointerEvent): void => {
      if (!this.spotDrag) return;
      const world = this.camera.screenToWorld(this.toScreen(moveEvent));
      this.homeLayout.spots[this.spotDrag.kind][this.spotDrag.slot] = snapGridSpot(
        this.homeLayout.ranges[this.homeRank],
        world.x,
        world.y,
      );
      this.renderHomeEdit();
    };
    const up = (): void => {
      this.spotDrag = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      this.saveHomeLayoutSettings();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  private setupRangeEditor(): void {
    const box = this.rangeBox;
    if (!box) return;
    box.addEventListener('pointerdown', (event) => {
      const target = event.target as HTMLElement;
      const handle = target.dataset.rangeHandle;
      if (handle !== 'left' && handle !== 'right') return;
      event.preventDefault();
      event.stopPropagation();
      const start = this.camera.screenToWorld(this.toScreen(event));
      this.rangeDrag = { kind: handle, start, rect: { ...this.homeLayout.ranges[this.homeRank] } };
      box.setPointerCapture(event.pointerId);
    });
    box.addEventListener('pointermove', (event) => {
      if (!this.rangeDrag || !this.editHomeMode) return;
      const world = this.camera.screenToWorld(this.toScreen(event));
      const dx = world.x - this.rangeDrag.start.x;
      const r = this.rangeDrag.rect;
      const minW = GRID * 3;
      const next = { ...r };
      if (this.rangeDrag.kind === 'left') next.left = Math.min(r.right - minW, Math.max(0, r.left + dx));
      else next.right = Math.max(r.left + minW, Math.min(this.layout.world.width, r.right + dx));
      next.top = FARM_LAYOUT.field.top;
      next.bottom = FARM_LAYOUT.field.bottom;
      this.homeLayout.ranges[this.homeRank] = next;
      this.layout.field = { ...next };
      this.layout.cameraBounds = { ...next };
      this.camera.setView({});
      this.renderHomeEdit();
    });
    box.addEventListener('pointerup', () => {
      if (!this.rangeDrag) return;
      this.rangeDrag = null;
      this.saveHomeLayoutSettings();
    });
    box.addEventListener('pointercancel', () => {
      this.rangeDrag = null;
    });
  }

  /** 지금 보이는 카메라 중심을 홈에 들어올 때의 기본 위치로 저장한다. */
  private saveDefaultCamera(): void {
    if (this.player || this.safari) return;
    const view = this.camera.view();
    this.homeLayout.defaultCamera = { x: view.x, y: view.y };
    this.saveHomeLayoutSettings();
    this.showInfo('현재 카메라 위치를 홈 기본 위치로 저장했습니다.');
  }

  private showInfo(message: string): void {
    this.undoFacility = null;
    const undo = this.toast.querySelector<HTMLElement>('[data-home-undo]');
    if (undo) undo.hidden = true;
    const text = this.toast.querySelector<HTMLElement>('[data-home-toast-text]');
    if (text) text.textContent = message;
    this.toast.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.hidden = true;
    }, 2200);
  }

  private saveHomeLayoutSettings(): void {
    saveHomeLayout(this.homeLayout);
  }

  private renderRanch(): void {
    const layer = this.ranchLayer;
    const dock = this.ranchDock;
    const bubbleLayer = this.ranchBubbleLayer;
    if (!layer || !dock || !bubbleLayer) return;
    layer.replaceChildren();
    bubbleLayer.replaceChildren();
    for (const observer of this.ranchBubbleObservers) observer.disconnect();
    this.ranchBubbleObservers.length = 0;
    this.ranchAnims = [];
    for (const animal of this.ranchAnimals) {
      const def = ranchKindOf(animal.kind);
      const cell = this.homeLayout.spots[animal.kind]?.[animal.slot];
      if (!cell) continue;
      const spot = animalSpotPoint(this.homeLayout.ranges[this.homeRank], cell);
      const node = el('div', 'home-ranch-animal');
      node.dataset.kind = animal.kind;
      node.dataset.slot = String(animal.slot);
      node.style.left = `${spot.x}px`;
      node.style.top = `${spot.y}px`;
      const entry = this.byKey.get(def.no);
      if (entry) {
        void this.loadMonSprite(entry).then((data) => {
          if (!node.isConnected || !data) {
            if (node.isConnected) node.prepend(this.ranchFallback(def.no));
            return;
          }
          const anim = data.set.anims.Idle;
          if (!anim) {
            node.prepend(this.ranchFallback(def.no));
            return;
          }
          const art = el('div', 'home-ranch-art');
          const sheet = document.createElement('img');
          sheet.className = 'home-ranch-sheet';
          sheet.src = anim.image.src;
          sheet.alt = '';
          sheet.draggable = false;
          art.append(sheet);
          const state: RanchAnimState = { img: sheet, anim, scale: data.scale, tick: 0, frame: -1 };
          this.ranchAnims.push(state);
          this.paintRanch(state);
          node.prepend(art);
        });
      } else {
        node.prepend(this.ranchFallback(def.no));
      }
      layer.append(node);
      if (animal.ready) {
        const bubble = this.ranchProductBubble(def);
        bubble.classList.add('is-ranch-portal');
        const place = (): void => {
          if (!bubble.isConnected) return;
          const height = node.offsetHeight || 104;
          bubble.style.left = `${spot.x}px`;
          bubble.style.top = `${spot.y - height + 26}px`;
          bubble.style.bottom = 'auto';
        };
        bubbleLayer.append(bubble);
        place();
        const observer = new ResizeObserver(place);
        observer.observe(node);
        this.ranchBubbleObservers.push(observer);
      }
    }
    this.renderRanchDock(dock);
  }

  private ranchProductBubble(def: ReturnType<typeof ranchKindOf>): HTMLElement {
    const group = el('div', 'home-bubbles home-ranch-bubbles');
    group.style.setProperty('--bubble-frame', `url("${ASSET_BASE}ui/icons/speech-bubble.webp")`);
    group.style.bottom = 'calc(100% - 26px)';
    group.addEventListener('pointerdown', (event) => event.stopPropagation());
    const bubble = el('button', 'home-bubble home-ranch-product-bubble');
    bubble.type = 'button';
    bubble.dataset.product = def.productId;
    bubble.setAttribute('aria-label', `${def.productKo} 받기`);
    const icon = itemIconEl(def.productId);
    icon.classList.add('home-bubble-icon');
    icon.alt = '';
    icon.draggable = false;
    bubble.append(icon);
    bubble.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      void this.collectRanchProduct(def.productId);
    });
    group.append(bubble);
    return group;
  }

  private renderRanchDock(dock: HTMLElement): void {
    dock.replaceChildren();
    const counts = new Map<string, { productId: string; productKo: string; count: number }>();
    for (const animal of this.ranchAnimals) {
      if (!animal.ready) continue;
      const def = ranchKindOf(animal.kind);
      const row = counts.get(def.productId) ?? { productId: def.productId, productKo: def.productKo, count: 0 };
      row.count += 1;
      counts.set(def.productId, row);
    }
    dock.hidden = counts.size === 0;
    for (const row of counts.values()) {
      const button = el('button', 'home-ranch-product');
      button.type = 'button';
      button.dataset.product = row.productId;
      button.dataset.tip = `${row.productKo} ${row.count}개 받기`;
      button.setAttribute('aria-label', `${row.productKo} ${row.count}개 받기`);
      const icon = itemIconEl(row.productId);
      icon.draggable = false;
      button.append(icon, el('span', 'home-ranch-product-count', `×${row.count}`));
      button.addEventListener('click', () => void this.collectRanchProduct(row.productId));
      dock.append(button);
    }
  }

  private async collectRanchProduct(productId: string): Promise<void> {
    if (this.ranchBusy || !this.onCollectRanchProduct) return;
    this.ranchBusy = true;
    try {
      const next = await this.onCollectRanchProduct(productId);
      if (next) this.setRanchAnimals(next);
    } finally {
      this.ranchBusy = false;
    }
  }

  private ranchFallback(no: string): HTMLImageElement {
    const img = document.createElement('img');
    img.src = `${ASSET_BASE}box/regular/${no}.png`;
    img.alt = '';
    img.draggable = false;
    img.style.width = '102px';
    img.style.height = 'auto';
    img.style.imageRendering = 'pixelated';
    return img;
  }

  private paintRanch(state: RanchAnimState): void {
    const art = state.img.parentElement;
    if (!art) return;
    const { frameWidth, frameHeight } = state.anim.meta;
    const width = frameWidth * state.scale;
    const height = frameHeight * state.scale;
    art.style.width = `${width}px`;
    art.style.height = `${height}px`;
    state.img.style.width = `${state.anim.image.naturalWidth * state.scale}px`;
    state.img.style.height = `${state.anim.image.naturalHeight * state.scale}px`;
    state.img.style.transform = `translate(${-state.frame * width}px, 0)`;
  }

  private stepRanchAnimations(dt: number): void {
    const ticks = dt / (1000 / 60);
    for (const state of this.ranchAnims) {
      const total = Math.max(1, state.anim.meta.totalTicks);
      state.tick = (state.tick + ticks) % total;
      const starts = state.anim.meta.frameStarts;
      let frame = starts.length - 1;
      while (frame > 0 && starts[frame] > state.tick) frame--;
      if (frame === state.frame) continue;
      state.frame = Math.max(0, frame);
      this.paintRanch(state);
    }
  }

  private renderMons(): void {
    // 목장 조각은 따로(home-facilities) 있으므로 이 층에는 포켓몬만 있다.
    this.layer.replaceChildren();
    this.motions.clear();
    for (const mon of this.mons) {
      const entry = this.byKey.get(mon.key);
      if (entry) this.mountMon(mon, entry);
    }
  }

  private startDrag(event: PointerEvent, mon: DevHomeMon, el: HTMLElement): void {
    if (this.paused) return;
    if (event.button !== 0) return;
    event.preventDefault();
    this.pressStart = { id: mon.id, x: event.clientX, y: event.clientY, at: performance.now() };
    this.camera.stopInertia();
    // 사파리: 야생은 끌어 옮길 수 없다. 누른 자리만 기억해 두고, 떼면 클릭인지만 본다 (onPointerUp).
    if (this.safari) return;
    const pointer = this.toScreen(event);
    const world = this.camera.screenToWorld(pointer);
    this.dragPointer = pointer;
    this.drag = {
      id: mon.id,
      el,
      dx: mon.x - world.x,
      dy: mon.y - world.y,
      // 드래그 중에는 휴지통 위치가 바뀌지 않으므로 한 번만 읽는다.
      trashRect: this.trash.getBoundingClientRect(),
    };
    const motion = this.motions.get(mon.id);
    if (motion) {
      motion.dragging = true;
      motion.mode = 'idle';
      this.switchAnim(motion, 'Hurt');
    }
    el.classList.add('is-dragging');
    el.style.zIndex = String(DRAG_Z);
    this.setTrashHover(event.clientX, event.clientY, this.drag.trashRect);
  }

  private onPointerMove(event: PointerEvent): void {
    if (this.touches.has(event.pointerId)) {
      this.touches.set(event.pointerId, this.toScreen(event));
      if (this.pinch) {
        event.preventDefault();
        this.movePinch();
        return;
      }
    }
    if (!this.root.hidden) {
      this.lastPointer = this.toScreen(event);
      if (this.buildMode !== 'none') this.updateBuildHover();
    }
    if (this.pan && event.pointerId === this.pan.pointerId) {
      this.movePan(event);
      return;
    }
    const drag = this.drag;
    if (!drag) return;
    event.preventDefault();
    this.dragPointer = this.toScreen(event);
    this.placeDragged();
    this.setTrashHover(event.clientX, event.clientY, drag.trashRect);
  }

  /** 들고 있는 포켓몬을 마지막 포인터 아래 세계 점으로 옮긴다 (지도가 흘러도 손에 붙어 있게). */
  private placeDragged(): void {
    const drag = this.drag;
    if (!drag || !this.dragPointer) return;
    const world = this.camera.screenToWorld(this.dragPointer);
    // 손으로 들고 있을 때는 울타리를 넘을 수 있다 (땅 끝만 벽). 놓을 때 settle() 로 안/밖을 정한다.
    const x = this.clampX(world.x + drag.dx);
    const y = this.clampY(world.y + drag.dy);
    const mon = this.mons.find((item) => item.id === drag.id);
    if (mon) {
      mon.x = x;
      mon.y = y;
    }
    drag.el.style.left = `${x}px`;
    drag.el.style.top = `${y}px`;
  }

  private onPointerUp(event: PointerEvent): void {
    if (this.touches.delete(event.pointerId) && this.pinch) {
      // 한 손가락이라도 떼면 집기를 끝낸다 (남은 손가락으로 시점이 튀지 않게 시점 이동도 새로 시작하지 않는다)
      if (this.touches.size < 2) {
        this.pinch = null;
        this.save();
      }
      return;
    }
    if (this.pan && event.pointerId === this.pan.pointerId) {
      this.endPan();
      return;
    }
    // 사파리: 끌기 없이 클릭 판정만 (startDrag 가 pressStart 만 남긴다)
    if (this.safari && this.pressStart && !this.drag) {
      const press = this.pressStart;
      this.pressStart = null;
      const clicked =
        Math.hypot(event.clientX - press.x, event.clientY - press.y) <= CLICK_MOVE * appScale() &&
        performance.now() - press.at <= CLICK_MS;
      if (clicked) this.selectMon(press.id);
      return;
    }
    const drag = this.drag;
    if (!drag) return;
    this.dragPointer = null;
    // 거의 움직이지 않고 금방 뗐으면 '클릭': 바로 정보창 (아래에서 제자리에 놓은 뒤). 끌거나 길게 누르면 열지 않는다
    const press = this.pressStart;
    this.pressStart = null;
    const clicked =
      press !== null &&
      press.id === drag.id &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) <= CLICK_MOVE * appScale() &&
      performance.now() - press.at <= CLICK_MS;
    const overTrash = this.isOverTrash(event.clientX, event.clientY, drag.trashRect);
    this.drag = null;
    drag.el.classList.remove('is-dragging');
    this.trash.classList.remove('is-over');
    if (overTrash) {
      this.removeMon(drag.id);
      return;
    }
    // 놓은 자리: 목장 안쪽이면 그 목장으로, 울타리 위면 가까운 쪽(안/밖)으로, 밖이면 목장을 피해서.
    const dropped = this.mons.find((item) => item.id === drag.id);
    if (dropped) {
      const spot = settle(dropped, this.facilities);
      dropped.x = spot.x;
      dropped.y = spot.y;
      this.placeMonEl(drag.el, spot.x, spot.y);
    } else {
      drag.el.style.zIndex = String(monZIndex(parseFloat(drag.el.style.top) || 0));
    }
    const motion = this.motions.get(drag.id);
    if (motion) {
      motion.dragging = false;
      motion.targetX = motion.mon.x;
      motion.targetY = motion.mon.y;
      motion.mode = 'idle';
      motion.idleUntil = performance.now() + 600 + Math.random() * 1200;
      this.switchAnim(motion, 'Idle');
    }
    this.save();
    if (clicked) this.selectMon(drag.id);
  }

  // ── 정보: 포켓몬 클릭 → 바로 오른쪽 아래 정보창 (2026-10-21, 머리 위 [정보] 버튼은 없앰) ──────────────

  /** 이 포켓몬의 정보창을 연다 (열려 있으면 이 포켓몬으로 바꾼다). */
  private selectMon(id: string): void {
    this.selectedId = id;
    this.openInfo();
  }

  /** 정보창을 닫는다 (지도의 다른 곳을 누르거나 Esc) */
  private closeInfo(): void {
    this.selectedId = null;
    this.info.close();
  }

  /** 별명을 묻고(nicknameDialog) 저장한 뒤 정보창을 다시 그린다 */
  async renameMon(id: string): Promise<void> {
    const mon = this.mons.find((item) => item.id === id);
    const entry = mon ? this.byKey.get(mon.key) : undefined;
    if (!mon?.owned || !entry || !this.onRenameMon) return;
    const { promptNickname } = await import('./nicknameDialog');
    const answer = await promptNickname(mon.owned.nickname, entry.ko);
    if (answer === undefined) return;
    try {
      const updated = await this.onRenameMon(id, answer);
      if (updated) mon.owned = updated;
    } catch (error) {
      console.error('별명을 저장하지 못했습니다', error);
    }
    if (this.selectedId === id) this.openInfo();
  }

  private openInfo(): void {
    const mon = this.mons.find((item) => item.id === this.selectedId);
    const entry = mon ? this.byKey.get(mon.key) : undefined;
    if (!mon || !entry) return;
    if (!mon.owned) mon.owned = createDevOwned(entry);
    this.info.open(entry, mon.owned);
  }

  private removeMon(id: string): void {
    if (this.selectedId === id) this.closeInfo();
    this.mons = this.mons.filter((mon) => mon.id !== id);
    this.motions.delete(id);
    this.layer.querySelector<HTMLElement>(`[data-id="${id}"]`)?.remove();
    this.save();
    this.updateCount();
  }

  private setTrashHover(clientX: number, clientY: number, rect: DOMRect): void {
    this.trash.classList.toggle('is-over', this.isOverTrash(clientX, clientY, rect));
  }

  private isOverTrash(clientX: number, clientY: number, rect: DOMRect): boolean {
    // 플레이어 목장에는 휴지통이 없다 (파트너를 버릴 수 없다).
    if (this.player) return false;
    const pad = 10;
    return (
      clientX >= rect.left - pad &&
      clientX <= rect.right + pad &&
      clientY >= rect.top - pad &&
      clientY <= rect.bottom + pad
    );
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        this.mons = Array.isArray(parsed)
          ? parsed.filter(isDevHomeMon).map((mon) => ({ ...mon, x: this.clampX(mon.x), y: this.clampY(mon.y) }))
          : [];
      } else {
        this.mons = this.loadV2() ?? this.loadLegacy();
      }
    } catch {
      this.mons = [];
    }
    // 목장이 생기거나 사라졌어도 울타리 위에 서 있지 않게 자리를 맞춘다.
    this.mons = this.mons.map((mon) => ({ ...mon, ...settle(mon, this.facilities) }));
    try {
      const view = JSON.parse(window.localStorage.getItem(VIEW_KEY) ?? 'null') as Partial<HomeView> | null;
      if (view) this.camera.setView(view);
      else this.camera.reset();
    } catch {
      this.camera.reset();
    }
  }

  /** v2(3840×2160 지도) 배치를 숲 둘레만큼 밀어 옮긴다. 없으면 null. (v2 는 지우지 않는다) */
  private loadV2(): DevHomeMon[] | null {
    const raw = window.localStorage.getItem(V2_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(isDevHomeMon).map((mon) => ({
      id: mon.id,
      key: mon.key,
      x: this.clampX(mon.x + V2_OFFSET.x),
      y: this.clampY(mon.y + V2_OFFSET.y),
    }));
  }

  /**
   * v1(화면 백분율) 배치를 세계 px 로 옮긴다. 예전 화면 = 기본 시점(지도 가운데 1920×1080)이라고 보고 그 안에 놓는다.
   * 옮긴 뒤에는 v3 으로만 저장한다 (v1 은 지우지 않는다).
   */
  private loadLegacy(): DevHomeMon[] {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const viewW = SCREEN_W * WORLD_PER_SCREEN;
    const viewH = SCREEN_H * WORLD_PER_SCREEN;
    return parsed.filter(isDevHomeMon).map((mon) => ({
      id: mon.id,
      key: mon.key,
      x: this.clampX(this.layout.world.width / 2 + ((mon.x - 50) / 100) * viewW),
      y: this.clampY(this.layout.world.height / 2 + ((mon.y - 50) / 100) * viewH),
    }));
  }

  private save(): void {
    // 플레이어 목장은 개발용 배치에 쓰지 않는다 (포켓몬은 세이브 파티에서 온다).
    // 다만 드래그로 정한 위치는 다른 화면에 다녀와도 유지되도록 기기 로컬에 남긴다.
    if (this.player) {
      if (!this.safari) this.savePlayerPositions();
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.mons));
      window.localStorage.setItem(VIEW_KEY, JSON.stringify(this.camera.view()));
    } catch {
      // 개발용 배치 저장 실패는 화면 동작을 막지 않는다 (사생활 보호 모드 등).
    }
  }

  private savedPlayerPosition(id: string): Point | null {
    try {
      const raw = window.localStorage.getItem(PLAYER_POSITION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const value = parsed[id];
      if (!value || typeof value !== 'object') return null;
      const point = value as { x?: unknown; y?: unknown };
      if (typeof point.x !== 'number' || typeof point.y !== 'number') return null;
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
      return { x: point.x, y: point.y };
    } catch {
      return null;
    }
  }

  private savePlayerPositions(): void {
    try {
      const raw = window.localStorage.getItem(PLAYER_POSITION_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      const stored =
        parsed && typeof parsed === 'object' ? (parsed as Record<string, { x: number; y: number }>) : {};
      for (const mon of this.mons) {
        stored[mon.id] = { x: Math.round(mon.x), y: Math.round(mon.y) };
      }
      window.localStorage.setItem(PLAYER_POSITION_KEY, JSON.stringify(stored));
    } catch {
      // 사생활 보호 모드 등 저장할 수 없는 환경에서는 이번 화면 위치만 쓴다.
    }
  }

  // ── 카메라 ─────────────────────────────────────────────────────────

  /** 창 좌표(clientX/Y) → 게임 화면(1280×720) 좌표. 창 배율·검은 띠를 뺀다. */
  private toScreen(event: { clientX: number; clientY: number }): Point {
    const rect = this.root.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * SCREEN_W,
      y: ((event.clientY - rect.top) / rect.height) * SCREEN_H,
    };
  }

  private applyCamera(): void {
    this.world.style.transform = this.camera.transform();
    this.root.dataset.zoom = this.camera.zoom.toFixed(4);
    // 머리 위 말풍선이 확대·축소와 상관없이 같은 크기로 보이도록 (devHomeScreen.css .home-bubbles).
    this.root.style.setProperty('--home-zoom', String(this.camera.zoom));
  }

  /** 카메라 한 프레임: 줌 보간·관성, 키보드 이동, 포켓몬을 들고 가장자리에 있을 때 자동 이동. */
  private stepCamera(dt: number): void {
    let moved = this.camera.step(dt);
    let kx = 0;
    let ky = 0;
    if (this.heldKeys.has('left')) kx -= 1;
    if (this.heldKeys.has('right')) kx += 1;
    if (this.heldKeys.has('up')) ky -= 1;
    if (this.heldKeys.has('down')) ky += 1;
    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      this.camera.panBy((-kx / len) * KEY_PAN_SPEED * (dt / 1000), (-ky / len) * KEY_PAN_SPEED * (dt / 1000));
      moved = true;
    }
    if (this.drag && this.dragPointer) {
      const p = this.dragPointer;
      // 가장자리 EDGE_ZONE 안으로 들어간 만큼(0~1) 그쪽으로 흐른다.
      const edge = (pos: number, size: number): number =>
        pos < EDGE_ZONE ? -(1 - pos / EDGE_ZONE) : pos > size - EDGE_ZONE ? 1 - (size - pos) / EDGE_ZONE : 0;
      const ex = edge(p.x, SCREEN_W);
      const ey = edge(p.y, SCREEN_H);
      if (ex !== 0 || ey !== 0) {
        const before = this.camera.view();
        this.camera.panBy(-ex * EDGE_SPEED * (dt / 1000), -ey * EDGE_SPEED * (dt / 1000));
        const after = this.camera.view();
        if (before.x !== after.x || before.y !== after.y) moved = true;
      }
    }
    if (moved) {
      this.applyCamera();
      // 지도가 흐르는 동안에도 들고 있는 포켓몬은 손에 붙어 있다.
      if (this.drag) this.placeDragged();
      if (this.buildMode !== 'none') this.updateBuildHover();
    }
  }

  private startPan(event: PointerEvent): void {
    if (this.paused) return;
    // 포켓몬 위를 누르면 포켓몬 드래그(mountMon 의 리스너)가 맡는다.
    if ((event.target as HTMLElement).closest('.dev-home-mon')) return;
    // 두 번째 손가락이 닿으면 시점 이동을 멈추고 집어서 확대·축소로 바꾼다
    if (event.pointerType === 'touch') {
      this.touches.set(event.pointerId, this.toScreen(event));
      if (this.touches.size === 2 && !this.drag) {
        event.preventDefault();
        this.pan = null;
        this.root.classList.remove('is-panning');
        this.camera.stopInertia();
        this.pinch = this.pinchState();
        return;
      }
    }
    // 지도의 다른 곳을 누르면 정보창을 닫는다.
    this.closeInfo();
    if (this.pan || this.drag) return;
    event.preventDefault();
    // 설치/철거 중 오른쪽 클릭 = 끝내기.
    if (event.button === 2 && this.buildMode !== 'none') {
      this.leaveBuildAction();
      return;
    }
    this.camera.stopInertia();
    const p = this.toScreen(event);
    this.pan = {
      pointerId: event.pointerId,
      button: event.button,
      start: p,
      last: p,
      lastTime: performance.now(),
      moved: false,
      vx: 0,
      vy: 0,
    };
  }

  /** 두 손가락 사이 거리와 가운데 (화면 좌표) */
  private pinchState(): { dist: number; mid: Point } {
    const [a, b] = [...this.touches.values()];
    return { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }

  /** 집기: 손가락 사이가 벌어진 만큼 가운데를 기준으로 확대하고, 가운데가 움직인 만큼 시점을 옮긴다 */
  private movePinch(): void {
    const before = this.pinch;
    if (!before || this.touches.size < 2) return;
    const now = this.pinchState();
    this.camera.panBy(now.mid.x - before.mid.x, now.mid.y - before.mid.y);
    this.camera.zoomAt(now.mid, now.dist / before.dist);
    this.applyCamera();
    this.pinch = now;
  }

  private movePan(event: PointerEvent): void {
    const pan = this.pan;
    if (!pan) return;
    event.preventDefault();
    const p = this.toScreen(event);
    if (!pan.moved) {
      if (Math.hypot(p.x - pan.start.x, p.y - pan.start.y) < PAN_THRESHOLD) return;
      pan.moved = true;
      this.root.classList.add('is-panning');
    }
    const now = performance.now();
    const dt = Math.max(1, now - pan.lastTime);
    const dx = p.x - pan.last.x;
    const dy = p.y - pan.last.y;
    // 놓을 때의 관성 속도: 최근 움직임을 부드럽게 섞는다 (화면 px/ms).
    pan.vx = pan.vx * 0.6 + (dx / dt) * 0.4;
    pan.vy = pan.vy * 0.6 + (dy / dt) * 0.4;
    pan.last = p;
    pan.lastTime = now;
    this.camera.panBy(dx, dy);
    this.applyCamera();
  }

  private endPan(): void {
    const pan = this.pan;
    this.pan = null;
    this.root.classList.remove('is-panning');
    // 멈췄다가 놓으면(마지막 움직임이 오래 전이면) 관성을 주지 않는다.
    if (pan?.moved && performance.now() - pan.lastTime < 80) this.camera.fling(pan.vx, pan.vy);
    // 움직이지 않은 왼쪽 클릭 = 설치/철거 (드래그는 시점 이동).
    if (pan && !pan.moved && pan.button === 0 && this.buildMode !== 'none') this.buildClick(pan.start);
    if (pan?.moved) this.onPan?.();
    this.save();
  }

  private onWheel(event: WheelEvent): void {
    if (this.paused) return;
    event.preventDefault();
    let delta = event.deltaY;
    if (event.deltaMode === 1) delta *= 33; // 줄 단위(파이어폭스)
    else if (event.deltaMode === 2) delta *= SCREEN_H; // 쪽 단위
    // 트랙패드 핀치(ctrl+wheel)는 작은 값이 자주 오므로 더 민감하게.
    const exponent = event.ctrlKey ? -delta / 40 : -delta / 100;
    const factor = Math.pow(WHEEL_STEP, Math.max(-3, Math.min(3, exponent)));
    if (factor !== 1) this.camera.zoomAt(this.toScreen(event), factor);
  }

  private onKey(event: KeyboardEvent, down: boolean): void {
    if (this.root.hidden || this.paused) return;
    // 창(window)에서 온 이벤트는 요소가 아니라 closest 가 없다.
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, select, textarea, [contenteditable="true"]')) return;
    // Esc: 정보창을 닫는다 (설치 모드가 아닐 때)
    if (down && event.code === 'Escape' && this.buildMode === 'none' && this.selectedId) {
      this.closeInfo();
      return;
    }
    const dirs: Record<string, string> = {
      KeyW: 'up',
      ArrowUp: 'up',
      KeyS: 'down',
      ArrowDown: 'down',
      KeyA: 'left',
      ArrowLeft: 'left',
      KeyD: 'right',
      ArrowRight: 'right',
    };
    const dir = dirs[event.code];
    if (dir) {
      event.preventDefault();
      if (down) {
        this.camera.stopInertia();
        this.heldKeys.add(dir);
      } else {
        this.heldKeys.delete(dir);
      }
      return;
    }
    if (!down) return;
    if (event.code === 'Escape' && this.buildMode !== 'none') {
      event.preventDefault();
      this.leaveBuildAction();
      return;
    }
    // 플레이어 건축 판이 떠 있으면 Esc = 건축 모드 끝
    if (event.code === 'Escape' && this.playerBuild?.open) {
      event.preventDefault();
      this.setBuildOpen(false);
      return;
    }
    const center = { x: SCREEN_W / 2, y: SCREEN_H / 2 };
    if (event.code === 'Equal' || event.code === 'NumpadAdd') {
      event.preventDefault();
      this.camera.zoomAt(center, WHEEL_STEP);
    } else if (event.code === 'Minus' || event.code === 'NumpadSubtract') {
      event.preventDefault();
      this.camera.zoomAt(center, 1 / WHEEL_STEP);
    } else if ((event.code === 'Space' && !target?.closest('button')) || event.code === 'Home') {
      event.preventDefault();
      this.camera.reset();
      this.applyCamera();
      this.save();
    }
  }

  // ── 목장 설치/철거 ─────────────────────────────────────────────────

  /** 포켓몬 요소를 세계 좌표에 놓고, 세로 위치로 앞뒤(z)를 맞춘다. */
  private placeMonEl(el: HTMLElement, x: number, y: number): void {
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.zIndex = String(monZIndex(y));
  }

  private renderFacilities(): void {
    this.facilityLayer.replaceChildren();
    this.facilityParts.clear();
    for (const facility of this.facilities) this.mountFacility(facility);
  }

  private mountFacility(facility: Facility): void {
    const parts = createFacilityParts(facility);
    this.facilityParts.set(facility.id, parts);
    for (const part of [parts.floor, parts.back, parts.front]) if (part) this.facilityLayer.append(part);
  }

  // ── 플레이어 건축 모드 (망치, 2026-10-26) ───────────────────────────
  // 판에서 설치/이동/철거를 고르면 판은 숨고 위쪽 띠만 남는다 (땅을 가리지 않게).
  // 우클릭·Esc·띠의 [돌아가기] = 판으로. 판의 [닫기]·Esc = 건축 모드 끝.

  /** 왼쪽 위 톱니바퀴 아래 망치(가방은 그 아래로 내린다)와 건축 판 */
  private createPlayerBuild(): void {
    const panel = new PlayerBuildPanel({
      onAction: (action) => this.startBuildAction(action),
      onClose: () => this.setBuildOpen(false),
      onBack: () => this.leaveBuildAction(),
      onDecorTool: (tool) => this.startDecorTool(tool),
      onDecorBuy: (key) => this.decorBuy(key),
    });
    this.playerBuild = panel;
    this.decorView = new HomeDecor(this.world);
    const hammer = document.createElement('button');
    hammer.type = 'button';
    hammer.className = 'home-hammer';
    hammer.dataset.homeHammer = '';
    hammer.title = '건축 모드';
    hammer.setAttribute('aria-label', '건축 모드');
    hammer.setAttribute('aria-expanded', 'false');
    const image = document.createElement('img');
    image.src = `${ASSET_BASE}ui/home/hammer.webp`;
    image.alt = '';
    image.draggable = false;
    // 그림 밑 글자: HUD 바로가기와 같은 도트 글씨 (2026-10-29 사용자)
    const label = document.createElement('span');
    label.className = 'home-hud-shortcut-label';
    label.textContent = '건축모드';
    hammer.append(image, label);
    // 지도 드래그·포켓몬 클릭으로 번지지 않게 막는다.
    hammer.addEventListener('pointerdown', (event) => event.stopPropagation());
    hammer.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.setBuildOpen(!panel.open && this.playerBuildAction === null);
    });
    this.hammerButton = hammer;
    this.root.classList.add('has-hammer');
    this.root.append(hammer, panel.el, panel.bar);
  }

  /** 세이브의 시설로 지도 위 시설을 다시 짠다: 등급별 기본 울타리 + 플레이어가 놓은 것 */
  private applyPlayerFacilities(state: PlayerFacilityState): void {
    const presets = this.homeLayout.structures.map((facility) => (this.penFence ? { ...facility, fence: this.penFence } : facility));
    const presetIds = new Set(presets.map((facility) => facility.id));
    const placed: Facility[] = state.placed
      .filter((entry) => !presetIds.has(entry.id))
      .map((entry) => ({ id: entry.id, size: entry.size, fence: entry.fence as FenceId, floor: null, col: entry.col, row: entry.row }));
    this.facilities = [...presets, ...placed];
    this.setPlayerState(state);
  }

  private setPlayerState(state: PlayerFacilityState): void {
    this.playerFacilityIds.clear();
    for (const entry of state.placed) this.playerFacilityIds.add(entry.id);
    this.playerBuild?.setState(state.owned, state.placed.length);
  }

  /** main.ts: 가축 대형 울타리(개발자가 깐 기본 울타리) 재질 — 운영 > 목장 [울타리변경] (2026-10-27) */
  setPenFence(fence: string | undefined): void {
    if (!this.playerBuild) return;
    const presets = new Map(this.homeLayout.structures.map((facility) => [facility.id, facility]));
    const material = FENCE_MATERIALS.some((m) => m.id === fence) ? (fence as FenceId) : null;
    this.penFence = material;
    this.facilities = this.facilities.map((facility) => {
      const preset = presets.get(facility.id);
      return preset ? { ...facility, fence: material ?? preset.fence } : facility;
    });
    this.renderFacilities();
  }

  /** main.ts: 세이브의 꾸미기(바닥·가구·보관함)와 가진 돈 (2026-10-27) */
  setDecor(state: DecorState, money: number): void {
    if (!this.decorView) return;
    this.decorView.setState(state);
    this.playerBuild?.setDecor(state, money);
    this.settleMons();
  }

  /** 울타리 칸 사각형 (꾸미기 규칙이 쓴다) */
  private decorGrid(): DecorGrid {
    return {
      cols: GRID_COLS,
      rows: GRID_ROWS,
      fences: this.facilities.map((f) => ({ col: f.col, row: f.row, w: FACILITY_SIZES[f.size].cells, h: FACILITY_SIZES[f.size].cells })),
    };
  }

  /** 울타리를 놓을 수 있는가: 다른 울타리와 겹치지 않고, 가구를 띠로 덮지 않는다 (바닥 타일 위는 괜찮다, 2026-10-31) */
  private fenceFits(candidate: Pick<Facility, 'size' | 'col' | 'row'>, others: readonly Facility[]): boolean {
    if (!canPlace(candidate, others)) return false;
    const cells = FACILITY_SIZES[candidate.size].cells;
    return !this.decorView?.blocksFence({ col: candidate.col, row: candidate.row, w: cells, h: cells });
  }

  private startDecorTool(tool: DecorTool): void {
    if (!this.playerBuild || !this.decorView) return;
    this.playerBuildAction = null;
    this.movingFacilityId = null;
    this.decorView.setTool(tool);
    this.setBuildMode('decor');
    this.refreshDecorBar();
  }

  private refreshDecorBar(notice = ''): void {
    const tool = this.decorView?.activeTool;
    const panel = this.playerBuild;
    if (!tool || !panel) return;
    const back = '우클릭·Esc';
    const holding = this.decorView?.isHolding ?? false;
    const text =
      tool.kind === 'place'
        ? `가구 놓기 · 칸 클릭 · ${back}`
        : tool.kind === 'paint'
          ? `바닥 깔기 · 칸 클릭 · ${back}`
          : tool.kind === 'erase'
            ? `걷을 바닥 칸 클릭 (보관함으로) · ${back}`
            : tool.kind === 'move'
              ? holding ? '옮길 자리를 클릭 · 우클릭 = 집기 취소' : `옮길 가구를 클릭 · ${back}`
              : tool.kind === 'move-floor'
                ? holding ? '옮길 칸을 클릭 · 우클릭 = 집기 취소' : `옮길 바닥 타일을 클릭 · ${back}`
                : `철거할 가구 클릭 (보관함으로) · ${back}`;
    panel.showBar(notice ? `${notice} · ${text}` : text);
  }

  /** 건축 판 [구매]: 가구 id 또는 'floor:<테마>' 한 개를 보관함으로 */
  private decorBuy(key: string): void {
    if (!this.onDecorChange || !this.decorView) return;
    const result = this.onDecorChange({ kind: 'buy', key, count: 1 }, this.decorGrid());
    if ('error' in result) {
      this.playerBuild?.setNotice(result.error);
      return;
    }
    this.decorView.setState(result.decor);
    this.playerBuild?.setDecor(result.decor, result.money);
  }

  private decorClick(world: Point): void {
    const pick = this.decorView?.pick(world);
    if (!pick) {
      // [이동]에서 집어 들었을 때
      this.refreshDecorBar();
      this.updateBuildHover();
      return;
    }
    if (!this.onDecorChange) return;
    const result = this.onDecorChange(pick, this.decorGrid());
    if ('error' in result) {
      this.refreshDecorBar(result.error);
      return;
    }
    this.decorView!.setState(result.decor);
    this.decorView!.dropHolding();
    this.playerBuild?.setDecor(result.decor, result.money);
    this.settleMons();
    this.refreshDecorBar();
    this.updateBuildHover();
  }

  /**
   * main.ts: 상점에서 사거나 가방에서 판 뒤처럼 세이브의 시설이 바뀌었을 때.
   * 하던 설치/이동/철거는 판으로 돌린다.
   */
  setPlayerFacilities(state: PlayerFacilityState): void {
    if (!this.playerBuild) return;
    this.applyPlayerFacilities(state);
    this.renderFacilities();
    this.settleMons();
    if (this.playerBuildAction) this.leaveBuildAction();
  }

  private startBuildAction(action: PlayerBuildAction): void {
    const panel = this.playerBuild;
    if (!panel) return;
    const selection = panel.getSelection();
    if (action === 'build' && panel.ownedOf(selection.size) <= 0) {
      panel.setNotice('가방에 이 크기 울타리가 없습니다. 상점 > 시설에서 사 주세요.');
      return;
    }
    if (action !== 'build' && this.playerFacilityIds.size === 0) {
      panel.setNotice('직접 설치한 시설이 없습니다.');
      return;
    }
    this.playerBuildAction = action;
    this.movingFacilityId = null;
    this.setBuildMode(action, { ...selection, floor: null });
    this.refreshBuildBar();
  }

  /** 하던 일을 그만두고 판으로 돌아간다 (플레이어). 개발 홈은 설치 판을 닫는다. */
  private leaveBuildAction(): void {
    if (!this.playerBuild) {
      this.setBuildOpen(false);
      return;
    }
    // 바닥·가구 도구를 쓰는 중이면 판으로
    if (this.decorView?.isHolding) {
      this.decorView.dropHolding();
      this.refreshDecorBar();
      this.updateBuildHover();
      return;
    }
    if (this.decorView?.activeTool) {
      this.decorView.setTool(null);
      this.setBuildMode('none');
      this.playerBuild.showPanel();
      return;
    }
    // 옮길 시설을 집은 채라면 먼저 내려놓기만 취소한다.
    if (this.playerBuildAction === 'move' && this.movingFacilityId) {
      this.movingFacilityId = null;
      this.refreshBuildBar();
      this.updateBuildHover();
      return;
    }
    this.playerBuildAction = null;
    this.movingFacilityId = null;
    this.setBuildMode('none');
    this.playerBuild.showPanel();
  }

  private refreshBuildBar(): void {
    const panel = this.playerBuild;
    const action = this.playerBuildAction;
    if (!panel || !action) return;
    const back = '우클릭·Esc';
    if (action === 'build') {
      const { size } = panel.getSelection();
      const name = { s: '소형', m: '중형', l: '대형' }[size];
      panel.showBar(`${name} 울타리 설치 · 빈 땅 클릭 · 남은 ${panel.ownedOf(size)}개 · ${back}`);
    } else if (action === 'move') {
      panel.showBar(
        this.movingFacilityId ? `옮길 자리를 클릭 · 우클릭 = 집기 취소` : `옮길 시설을 클릭 · ${back}`,
      );
    } else {
      panel.showBar(`철거할 시설을 클릭 (가방으로 돌아갑니다) · ${back}`);
    }
  }

  private playerPlace(facility: Facility): void {
    const panel = this.playerBuild;
    if (!panel || panel.ownedOf(facility.size) <= 0) return;
    const state = this.onFacilityChange?.({
      kind: 'place',
      facility: { id: facility.id, size: facility.size, fence: facility.fence, col: facility.col, row: facility.row },
    });
    if (!state) return;
    this.setPlayerState(state);
    this.addFacility(facility);
    // 다 썼으면 판으로 돌아간다.
    if (panel.ownedOf(facility.size) <= 0) {
      panel.setNotice('가진 울타리를 모두 설치했습니다.');
      this.leaveBuildAction();
      return;
    }
    this.refreshBuildBar();
    this.updateBuildHover();
  }

  private playerRemove(facility: Facility): void {
    const state = this.onFacilityChange?.({ kind: 'remove', id: facility.id });
    if (!state) return;
    this.setPlayerState(state);
    this.removeFacility(facility);
    this.settleMons();
    if (this.playerFacilityIds.size === 0) {
      this.leaveBuildAction();
      return;
    }
    this.updateBuildHover();
  }

  /** 설치 판 열기/닫기. 열면 설치 모드, 닫으면 평소로. 포켓몬 목록 판과는 하나만 열린다. */
  private setBuildOpen(open: boolean): void {
    if (this.playerBuild) {
      // 플레이어: 판만 열고, 설치/이동/철거는 판에서 고른 뒤에 시작한다.
      if (open) this.closeInfo();
      this.playerBuildAction = null;
      this.movingFacilityId = null;
      this.decorView?.setTool(null);
      if (open) this.playerBuild.showPanel();
      else this.playerBuild.hideAll();
      this.hammerButton?.classList.toggle('is-active', open);
      this.hammerButton?.setAttribute('aria-expanded', String(open));
      this.setBuildMode('none');
      return;
    }
    if (open && !this.picker.hidden) this.setPickerOpen(false);
    this.buildPanel.el.hidden = !open;
    this.buildButton.setAttribute('aria-expanded', String(open));
    if (open) this.setBuildMode(this.buildPanel.getMode(), this.buildPanel.getSelection());
    else this.setBuildMode('none');
  }

  private setBuildMode(mode: 'none' | BuildMode | 'decor', selection?: BuildSelection): void {
    this.buildMode = mode;
    this.root.classList.toggle('is-building', mode === 'build');
    this.root.classList.toggle('is-removing', mode === 'remove');
    this.root.classList.toggle('is-flooring', mode === 'floor');
    this.root.classList.toggle('is-decorating', mode === 'decor');
    // 바닥 변경은 노란 강조, 철거는 빨간 강조 (같은 요소)
    this.highlight.classList.toggle('is-floor', mode === 'floor');
    if (mode === 'build' && selection) {
      this.ghostFence.src = fenceUrl(selection.fence, selection.size);
      this.ghostFloor.hidden = !selection.floor;
      if (selection.floor) this.ghostFloor.src = floorUrl(selection.floor, selection.size);
      // 미리보기 바닥도 실제와 같이 울타리 모양으로 자른다.
      maskFloorToFence(this.ghostFloor, selection.fence, selection.size);
    }
    this.updateBuildHover();
  }

  /** 미리보기(설치) 또는 철거 강조(철거)를 커서 아래로 맞춘다. */
  private updateBuildHover(): void {
    const pointer = this.lastPointer;
    const world = pointer ? this.camera.screenToWorld(pointer) : null;
    const overUi = pointer ? this.pointerOverUi(pointer) : true;
    if (this.buildMode === 'decor') {
      this.ghost.hidden = true;
      this.highlight.hidden = true;
      this.decorView?.hover(world && !overUi ? world : null, this.decorGrid());
      return;
    }
    this.decorView?.hover(null, this.decorGrid());
    const moving = this.buildMode === 'move'
      ? this.facilities.find((facility) => facility.id === this.movingFacilityId) ?? null
      : null;
    if (moving && world && !overUi) {
      const candidate = { ...moving, ...cellForCenter(world, moving.size) };
      const rect = facilityRect(candidate);
      this.ghost.hidden = false;
      this.ghost.style.left = `${rect.left}px`;
      this.ghost.style.top = `${rect.top}px`;
      this.ghost.style.width = `${rect.right - rect.left}px`;
      this.ghost.style.height = `${rect.bottom - rect.top}px`;
      this.ghostFloor.hidden = !moving.floor;
      this.ghostFence.src = fenceUrl(moving.fence, moving.size);
      if (moving.floor) {
        this.ghostFloor.src = floorUrl(moving.floor, moving.size);
        maskFloorToFence(this.ghostFloor, moving.fence, moving.size);
      }
      const ok = this.fenceFits(candidate, this.facilities.filter((facility) => facility.id !== moving.id));
      this.ghost.classList.toggle('is-ok', ok);
      this.ghost.classList.toggle('is-bad', !ok);
      this.ghost.dataset.col = String(candidate.col);
      this.ghost.dataset.row = String(candidate.row);
    } else if (this.buildMode === 'build' && world && !overUi) {
      const candidate = this.buildCandidate(world);
      const rect = facilityRect(candidate);
      this.ghost.hidden = false;
      this.ghost.style.left = `${rect.left}px`;
      this.ghost.style.top = `${rect.top}px`;
      this.ghost.style.width = `${rect.right - rect.left}px`;
      this.ghost.style.height = `${rect.bottom - rect.top}px`;
      const ok = this.fenceFits(candidate, this.facilities);
      this.ghost.classList.toggle('is-ok', ok);
      this.ghost.classList.toggle('is-bad', !ok);
      this.ghost.dataset.col = String(candidate.col);
      this.ghost.dataset.row = String(candidate.row);
    } else {
      this.ghost.hidden = true;
    }
    const picking = this.buildMode === 'remove' || this.buildMode === 'floor' || (this.buildMode === 'move' && !moving);
    const target = picking && world && !overUi ? this.facilityAt(world) : null;
    this.highlight.hidden = !target;
    if (target) {
      const rect = facilityRect(target);
      this.highlight.style.left = `${rect.left}px`;
      this.highlight.style.top = `${rect.top}px`;
      this.highlight.style.width = `${rect.right - rect.left}px`;
      this.highlight.style.height = `${rect.bottom - rect.top}px`;
      this.highlight.dataset.facility = target.id;
    }
  }

  /** 커서가 지도 위에 떠 있는 UI(판·버튼·HUD 톱니바퀴·휴지통) 위인가 */
  private pointerOverUi(pointer: Point): boolean {
    const rect = this.root.getBoundingClientRect();
    const k = rect.width / SCREEN_W;
    const hit = document.elementFromPoint(rect.left + pointer.x * k, rect.top + pointer.y * k);
    return Boolean(hit && !this.world.contains(hit) && hit !== this.bgCanvas && hit !== this.root);
  }

  private buildCandidate(world: Point): Facility {
    const selection = this.playerBuild ? { ...this.playerBuild.getSelection(), floor: null } : this.buildPanel.getSelection();
    return { id: '', ...selection, ...cellForCenter(world, selection.size) };
  }

  private facilityAt(world: Point): Facility | null {
    // 플레이어는 자기가 놓은 것만 옮기거나 철거한다.
    return (
      this.facilities.find(
        (f) => (!this.playerBuild || this.playerFacilityIds.has(f.id)) && contains(facilityRect(f), world),
      ) ?? null
    );
  }

  /** 설치/철거 모드에서 빈 땅을 (드래그 없이) 클릭했을 때 */
  private buildClick(screen: Point): void {
    if (this.pointerOverUi(screen)) return;
    const world = this.camera.screenToWorld(screen);
    if (this.buildMode === 'decor') {
      this.decorClick(world);
      return;
    }
    if (this.buildMode === 'move') {
      const source = this.facilities.find((facility) => facility.id === this.movingFacilityId);
      if (!source) {
        const target = this.facilityAt(world);
        if (target) {
          this.movingFacilityId = target.id;
          this.refreshBuildBar();
          this.updateBuildHover();
        }
        return;
      }
      const candidate = { ...source, ...cellForCenter(world, source.size) };
      if (!this.fenceFits(candidate, this.facilities.filter((facility) => facility.id !== source.id))) return;
      if (this.playerBuild) {
        const state = this.onFacilityChange?.({ kind: 'move', id: source.id, col: candidate.col, row: candidate.row });
        if (!state) return;
        this.setPlayerState(state);
      }
      this.facilities = this.facilities.map((facility) =>
        facility.id === source.id ? { ...facility, col: candidate.col, row: candidate.row } : facility,
      );
      this.movingFacilityId = null;
      this.renderFacilities();
      this.persistStructures();
      if (this.playerBuild) this.settleMons();
      this.refreshBuildBar();
      this.updateBuildHover();
      return;
    }
    if (this.buildMode === 'build') {
      const candidate = this.buildCandidate(world);
      if (!this.fenceFits(candidate, this.facilities)) return;
      this.seq += 1;
      if (this.playerBuild) {
        this.playerPlace({ ...candidate, id: `p-${Date.now().toString(36)}-${this.seq.toString(36)}` });
        return;
      }
      this.addFacility({ ...candidate, id: `f-${Date.now().toString(36)}-${this.seq.toString(36)}` });
    } else if (this.buildMode === 'remove') {
      const target = this.facilityAt(world);
      if (target && this.playerBuild) {
        this.playerRemove(target);
        return;
      }
      if (target) this.removeFacility(target);
    } else if (this.buildMode === 'floor') {
      const target = this.facilityAt(world);
      if (target) this.setFacilityFloor(target, this.buildPanel.getSelection().floor);
    }
    this.updateBuildHover();
  }

  /** 설치한 구조물을 플레이어 목장에도 남는 영구 구조물로 저장한다. */
  private persistStructures(): void {
    // 플레이어 목장은 개발용 배치(home_layout)를 절대 고치지 않는다 — 플레이어 시설은 세이브(onFacilityChange)로 간다.
    if (this.player) return;
    this.homeLayout.structures = [...this.facilities];
    saveHomeLayout(this.homeLayout);
  }

  private addFacility(facility: Facility): void {
    this.facilities.push(facility);
    this.mountFacility(facility);
    this.persistStructures();
    this.settleMons();
  }

  private removeFacility(facility: Facility): void {
    this.facilities = this.facilities.filter((f) => f.id !== facility.id);
    const parts = this.facilityParts.get(facility.id);
    for (const part of parts ? [parts.floor, parts.back, parts.front] : []) part?.remove();
    this.facilityParts.delete(facility.id);
    this.persistStructures();
    // 없어진 목장 안에 있던 포켓몬은 그 자리에서 그대로 밖의 포켓몬이 된다.
    for (const motion of this.motions.values()) if (motion.walkHome?.id === facility.id) motion.walkHome = null;
    // 플레이어는 철거하면 가방으로 돌아가므로 되돌리기 알림이 없다.
    if (!this.player) this.showUndo(facility);
  }

  /** 놓아 둔 목장의 바닥만 바꾼다 ('없음' 이면 바닥을 걷어 낸다). 울타리·자리·포켓몬은 그대로. */
  private setFacilityFloor(facility: Facility, floor: Facility['floor']): void {
    if (facility.floor === floor) return;
    facility.floor = floor;
    const parts = this.facilityParts.get(facility.id);
    if (parts) {
      parts.floor?.remove();
      parts.floor = createFloorPart(facility);
      // 바닥은 z 1 이라 층 안 순서와 상관없이 맨 아래에 그려진다.
      if (parts.floor) this.facilityLayer.prepend(parts.floor);
    }
    this.persistStructures();
  }

  /** 철거 알림 (5초 동안 되돌리기) */
  private showUndo(facility: Facility): void {
    this.undoFacility = facility;
    const text = this.toast.querySelector('[data-home-toast-text]');
    if (text) text.textContent = '목장을 철거했습니다';
    this.toast.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.hidden = true;
      this.undoFacility = null;
    }, UNDO_MS);
  }

  private undoRemove(): void {
    const facility = this.undoFacility;
    this.toast.hidden = true;
    this.undoFacility = null;
    window.clearTimeout(this.toastTimer);
    // 그사이 같은 자리에 다른 목장을 놓았으면 되돌릴 수 없다.
    if (facility && canPlace(facility, this.facilities)) this.addFacility(facility);
    this.updateBuildHover();
  }

  /** 목장이 새로 생긴 뒤 모든 포켓몬의 자리를 맞춘다 (울타리 위에 있던 포켓몬은 가까운 안/밖으로). */
  private settleMons(): void {
    const obstacles = this.decorView?.obstacles() ?? [];
    for (const mon of this.mons) {
      let spot = settle(mon, this.facilities);
      // 가구 위에 서 있게 되면 옆으로 비킨다 (2026-10-27)
      if (obstacles.length > 0 && inObstacle(spot, obstacles)) spot = settle(pushOutOfRects(spot, obstacles, this.layout.field), this.facilities);
      mon.x = spot.x;
      mon.y = spot.y;
      const motion = this.motions.get(mon.id);
      if (!motion) continue;
      this.placeMonEl(motion.el, spot.x, spot.y);
      motion.walkHome = homeOf(spot, this.facilities);
      motion.targetX = spot.x;
      motion.targetY = spot.y;
      if (!motion.dragging) motion.mode = 'idle';
    }
    this.save();
  }

  // ── 계절 지도 그림 ─────────────────────────────────────────────────

  /** HUD 의 계절에 맞춰 지도 그림을 바꾼다. 새 그림을 다 받은 뒤 짧게 겹쳐 바꾼다. */
  private setSeason(season: PobreSeason): void {
    this.setBackground(season, seasonImageUrl(season), () => {
      this.bgCanvas.dataset.season = SEASON_IMAGE[season];
    }, (first) => {
      if (!first) return;
      // 첫 그림이 뜨면 나머지 계절도 미리 받아 둔다 (바꿀 때 기다리지 않게).
      window.setTimeout(() => {
        for (const other of Object.keys(SEASON_IMAGE) as PobreSeason[]) {
          if (other !== season) new Image().src = seasonImageUrl(other);
        }
      }, 1500);
    });
  }

  /**
   * 지도 그림(4320×2640)을 바꾼다. key 는 계절 이름 또는 사파리 맵 id. 받은 뒤 앞 그림과 짧게 겹쳐 바꾼다.
   * onApply 는 그림이 바뀐 순간, afterApply(first) 는 그 뒤에 부른다 (first = 처음 그린 그림).
   */
  private setBackground(
    key: string,
    url: string,
    onApply?: () => void,
    afterApply?: (first: boolean) => void,
  ): void {
    if (this.bgWanted === key && this.bgImage?.key === key) return;
    this.bgWanted = key;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    const apply = (): void => {
      if (this.bgWanted !== key) return; // 그사이 다른 그림으로 바뀌었다.
      const first = !this.bgImage;
      if (this.bgImage) this.bgFade = { img: this.bgImage.img, start: performance.now() };
      this.bgImage = { key, img };
      this.bgCanvas.dataset.map = key;
      onApply?.();
      this.bgDrawnKey = '';
      afterApply?.(first);
    };
    img
      .decode()
      .then(apply)
      .catch(() => {
        if (img.complete && img.naturalWidth > 0) apply();
        else console.warn('홈 지도 그림을 불러오지 못했습니다', img.src);
      });
  }

  /**
   * 화면 크기 캔버스에 지금 보이는 지도 부분만 그린다. 시점·크기·계절이 바뀔 때만 다시 그린다.
   * 확대(그림 1px ≤ 캔버스 1px)일 때는 도트가 뭉개지지 않게 보간을 끄고, 축소일 때만 부드럽게 줄인다.
   */
  private drawBackground(now: number): void {
    const canvas = this.bgCanvas;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    const fade = this.bgFade ? Math.min(1, (now - this.bgFade.start) / SEASON_FADE_MS) : 1;
    const view = this.camera.visibleWorld();
    const key = `${width}x${height}|${view.left.toFixed(2)},${view.top.toFixed(2)},${view.width.toFixed(3)}|${this.bgImage?.key ?? ''}|${fade}`;
    if (key === this.bgDrawnKey) return;
    this.bgDrawnKey = key;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = this.bgCtx;
    ctx.globalAlpha = 1;
    // 그림을 받기 전 바탕: 목장은 풀색, 사파리(어두운 맵이 많다)는 남색
    ctx.fillStyle = this.safari ? '#1b1f2c' : '#6cbf3a';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = width / view.width < 1;
    ctx.imageSmoothingQuality = 'high';
    const draw = (img: HTMLImageElement, alpha: number): void => {
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, view.left, view.top, view.width, view.height, 0, 0, width, height);
    };
    if (this.bgFade && fade < 1) draw(this.bgFade.img, 1);
    if (this.bgImage) draw(this.bgImage.img, fade);
    ctx.globalAlpha = 1;
    if (fade >= 1) this.bgFade = null;
  }

  private updateCount(): void {
    this.count.textContent = `지도에 ${this.mons.length}마리`;
    this.badge.textContent = `DEV · 홈 UI 개발중 · ${this.mons.length}마리`;
  }
}



