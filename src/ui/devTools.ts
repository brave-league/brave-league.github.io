// 개발자 모드: 기술마다 이펙트(move_VFX 의 애니메이션)와 사거리를 지정한다.
// 개발 서버(npm run dev)에서만 불러오며, 바꾼 내용은 scripts/move-settings.json 에 바로 저장된다.
import './devTools.css';
import { preloadSheet, vfxImage } from '../assets/vfx';
import {
  DATA,
  MELEE_STYLES,
  RANGED_STYLES,
  VFX_NONE,
  defaultCooldown,
  defaultRange,
  defaultRecover,
  defaultStatusCharge,
  defaultWindup,
  isMelee,
  meleeStyle,
  moveDropFrom,
  moveRange,
  rangedStyle,
  type DropFrom,
  type MoveRange,
  type MoveStyle,
  type MoveTuning,
  type VfxRef,
  type VfxRole,
  type VfxSheet,
} from '../game/data';
import type { MapDef } from '../game/maps';
import {
  DEFAULT_VFX_SCALE,
  DEFAULT_VFX_TPF,
  hiddenByDefault,
  moveLook,
  vfxLife,
} from '../game/effects';
import type { Category, MoveDef } from '../game/moveParser';
import { moveDescription } from '../game/moveText';
import { STATS } from '../game/stats';
import { el } from './dom';
import { AilmentFxPanel } from './ailmentFxPanel';
import { UiThemePanel } from './uiThemePanel';
import { DurationPanel } from './durationPanel';
import { MapPanel } from './mapPanel';
import { FreeBattleMapPanel } from './freeBattleMapPanel';
import { LeagueEditor } from './leagueEditor';
import { TitleMatchEditor } from './titleMatchEditor';
import { OnlineLeagueEditor } from './onlineLeagueEditor';
import { NewsDevPanel } from './newsDevPanel';
import { UiImageDevPanel } from './uiImageDevPanel';
import { SoundDevPanel } from './soundDevPanel';
import { ItemDevPanel } from './itemDevPanel';
import type { RosterEntry } from '../assets/roster';
import { typeBadge } from './selectScreen';

/** 개발자 모드의 탭 */
type DevTab = 'move' | 'map' | 'free-map' | 'duration' | 'ailment' | 'theme' | 'league' | 'title' | 'online' | 'news' | 'center' | 'battle' | 'bgm' | 'sfx' | 'move-sfx' | 'items';

const SAVE_URL = '/__dev/move-settings';
const SAVE_DELAY_MS = 400;
const TILE_SIZE = 64;
const TICK_MS = 1000 / 60;
const TICKS_PER_SECOND = 60;
// 부채꼴형이 벌어지는 한쪽 각도의 상한 (도). 서버(vite.config.ts)도 같은 값으로 막는다.
const FAN_ANGLE_MAX = 89;

/** 틱을 화면에 적는 초로 바꾼다 (소수 둘째 자리까지). 설정 파일에는 틱으로 저장한다. */
function toSeconds(ticks: number): number {
  return Math.round((ticks / TICKS_PER_SECOND) * 100) / 100;
}

/**
 * 입력한 초를 틱으로 바꾼다. 게임이 1/60초 단위로 돌아가므로 가장 가까운 틱에 맞춘다.
 * 화살표로 0.01초만 움직여서 같은 틱이 나오면 그 방향으로 한 틱 옮긴다 (안 그러면 값이 안 바뀐다).
 */
function toTicks(seconds: number, shownTicks: number, min: number, max: number): number {
  let ticks = Math.round(seconds * TICKS_PER_SECOND);
  const shown = toSeconds(shownTicks);
  if (ticks === Math.round(shownTicks) && seconds !== shown) ticks += seconds > shown ? 1 : -1;
  return Math.min(max, Math.max(min, ticks));
}

const ROLE_LABELS: Record<VfxRole, string> = {
  charge: '시전 대기 (자신에게)',
  cast: '쓰는 순간 (자신에게)',
  projectile: '날아가는 것',
  impact: '맞았을 때 (상대에게)',
  buff: '효과 (자신에게)',
  debuff: '효과 (상대에게)',
  install: '설치형 (맵 끝에 깔림)',
};
const RANGE_LABELS: Record<MoveRange, string> = { melee: '근거리', ranged: '원거리' };
const STYLE_LABELS: Record<MoveStyle, string> = {
  projectile: '투사체형',
  laser: '레이저형',
  homing: '유도형',
  radial: '방사형',
  drop: '낙하형',
  fan: '부채꼴형',
  bind: '속박형',
  approach: '접근형',
  teleport: '순간이동형',
  vanish: '일시무적형',
  uturn: '유턴형',
};
const STYLE_HINTS: Record<MoveStyle, string> = {
  projectile: '직선으로 날아가는 투사체를 쏩니다',
  laser: '발동하는 순간 상대 쪽으로 직선 빔이 뻗고, 그 선 위에 있으면 바로 맞습니다',
  homing: '투사체가 날아가면서 상대 쪽으로 조금씩 방향을 틉니다',
  radial: '몸에서 사방으로 원을 그리며 퍼져 나갑니다. 범위 안에 있으면 방향과 상관없이 맞습니다',
  drop: '상대가 있는 자리의 동그란 범위에 떨어집니다 (하늘에서 내려오거나 바닥에서 솟습니다). 그 순간 범위 안에 있으면 맞습니다',
  fan: '쓴 자리(근거리는 달려든 자리)를 꼭짓점으로 삼아, 상대 쪽으로 부채꼴이 뻗습니다. 부채꼴 모양 그대로가 판정이고 0.6초 동안 남아 있어서, 그 사이에 안에 들어와도 맞습니다',
  bind: '기본 유형처럼 쏘거나 달려들어 때리고, 맞은 상대는 한동안 이동하지 못합니다 (기술은 쓸 수 있습니다)',
  approach: '발동 시간 동안 달려들어 때립니다',
  teleport: '제자리에서 준비하다가 발동하는 순간 상대 바로 앞에 나타나 때립니다',
  vanish: '동작을 시작할 때 몸을 감추고(그동안 어떤 공격에도 맞지 않습니다) 발동하는 순간 상대 앞에 나타나 때립니다',
  uturn: '달려들어 때린 뒤, 후딜 동안 기술을 시작한 자리로 돌아갑니다',
};

const DROP_FROMS: DropFrom[] = ['sky', 'ground'];
const DROP_FROM_LABELS: Record<DropFrom, string> = { sky: '하늘', ground: '바닥' };
const DROP_FROM_HINTS: Record<DropFrom, string> = {
  sky: '위에서 떨어질 자리로 내려옵니다',
  ground: '바닥에 범위만 보이다가, 때가 되면 그 자리에서 솟아오릅니다',
};

/** 이 기술의 지금 세부 유형 (사거리에 따라 원거리용 또는 근거리용) */
function styleOf(move: MoveDef): MoveStyle {
  return isMelee(move) ? meleeStyle(move) : rangedStyle(move);
}
function defaultStyle(move: MoveDef): MoveStyle {
  return isMelee(move) ? 'approach' : 'projectile';
}
const CATEGORY_LABELS: Record<Category, string> = {
  Physical: '물리',
  Special: '특수',
  Status: '변화',
};

/** 설치형 기술: 상대 진영에 설치기를 까는 변화기 (스텔스록·압정 등) */
function isInstall(move: MoveDef): boolean {
  return Boolean(move.switch.hazard);
}

/** 이 기술이 실제로 쓰는 이펙트 역할들, 나오는 순서대로 (사거리에 따라 달라진다) */
function rolesOf(move: MoveDef): VfxRole[] {
  if (move.category === 'Status') {
    // 설치형은 깔아 두는 그래픽을 따로 지정한다 (깔린 진영의 맵 끝에 늘어선다).
    if (isInstall(move)) return ['charge', 'cast', 'install'];
    // 방어류는 시전 대기 없이 바로 나온다.
    if (move.guard) return ['buff'];
    return move.selfTarget ? ['charge', 'buff'] : ['charge', 'cast', 'debuff'];
  }
  // 근거리라도 방사형·부채꼴형은 퍼져 나가는 이펙트('날아가는 것')를 쓴다.
  return isMelee(move) &&
    meleeStyle(move) !== 'radial' &&
    meleeStyle(move) !== 'fan'
    ? ['charge', 'cast', 'impact']
    : ['charge', 'cast', 'projectile', 'impact'];
}

/** 이 칸의 이펙트가 언제 나오는지 */
function roleTiming(move: MoveDef, role: VfxRole): string {
  switch (role) {
    case 'install':
      return '이 기술로 깔린 설치기가 남아 있는 동안, 깔린 진영의 맵 끝에 세로로 늘어놓아 그립니다 (지정하지 않으면 아무것도 깔리지 않습니다)';
    case 'charge':
      if (move.category === 'Status') {
        return '시전 대기 동안 제자리에서 반복 재생됩니다 (지정하지 않으면 공통 기본 이펙트, 없음으로 하면 이펙트만 안 보입니다)';
      }
      return isMelee(move)
        ? '기술을 시작하면 제자리에서 이 이펙트가 재생되고, 끝나야 돌진을 시작합니다 (지정하지 않으면 바로 돌진)'
        : '기술을 시작하면 제자리에서 이 이펙트가 재생되고, 끝나야 기술 동작을 시작합니다 (지정하지 않으면 바로 시작)';
    case 'cast':
      if (!isMelee(move)) return '발동하는 순간(선딜이 끝날 때) 한 번 나옵니다';
      if (meleeStyle(move) === 'radial') return '기술 동작을 시작할 때 자신에게 한 번 나옵니다';
      if (meleeStyle(move) === 'teleport') {
        return '순간이동으로 사라지는 순간, 원래 있던 자리에 한 번 나옵니다';
      }
      if (meleeStyle(move) === 'vanish') {
        return '몸을 감출 때 사라진 자리와, 때리려고 나타난 자리에 한 번씩 나옵니다';
      }
      return '돌진을 시작할 때(시전 대기가 있으면 그것이 끝난 뒤) 한 번 나옵니다';
    case 'projectile':
      if (styleOf(move) === 'radial') return '몸에서 사방으로 퍼져 나가며 재생됩니다';
      if (styleOf(move) === 'fan') {
        return isMelee(move)
          ? '달려든 자리에서 뻗는 부채꼴 안에 늘어놓아 그립니다'
          : '쓴 자리에서 뻗는 부채꼴 안에 늘어놓아 그립니다';
      }
      if (styleOf(move) === 'drop') {
        return moveDropFrom(move) === 'ground'
          ? '때가 되면 떨어질 자리의 바닥에서 솟아오르며 한 번 재생됩니다'
          : '위에서 떨어질 자리로 내려오는 동안 재생됩니다';
      }
      return rangedStyle(move) === 'laser'
        ? '쏜 방향으로 길게 이어 붙여 빔으로 보여 줍니다'
        : '날아가는 동안 반복 재생됩니다';
    case 'impact':
      return '상대가 맞았을 때 한 번 나옵니다';
    default:
      return '발동하는 순간 한 번 나옵니다';
  }
}

/** 애니메이션 한 칸을 그린다. 칸에 맞게 줄이거나(큰 것) 정수배로 키운다(작은 것). */
function drawFrame(
  canvas: HTMLCanvasElement,
  key: string,
  sheet: VfxSheet,
  tint: string | null,
  tpf: number,
  tick: number,
): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const image = vfxImage(key, tint);
  if (!image) return;
  const fit = Math.min(canvas.width / sheet.w, canvas.height / sheet.h);
  const scale = fit >= 1 ? Math.min(3, Math.floor(fit)) : fit;
  const frame = Math.floor(tick / tpf) % sheet.frames;
  const w = sheet.w * scale;
  const h = sheet.h * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    (frame % sheet.cols) * sheet.w,
    Math.floor(frame / sheet.cols) * sheet.h,
    sheet.w,
    sheet.h,
    Math.round((canvas.width - w) / 2),
    Math.round((canvas.height - h) / 2),
    w,
    h,
  );
}

function tileCanvas(): HTMLCanvasElement {
  const canvas = el('canvas', 'dev-canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  return canvas;
}

interface DevToolsOptions {
  /** [기술시연] 을 눌렀을 때 */
  onDemo: (move: MoveDef) => void;
  /** '맵' 탭에서 맵을 고를 때 (배경 그림·선택 화면 표시를 바꾸는 일은 부르는 쪽이 한다) */
  onPickMap: (map: MapDef) => void;
  /** '리그 설정' 탭이 포켓몬을 고를 목록 */
  roster: () => RosterEntry[];
}

export class DevTools {
  private readonly root = el('div', 'dev');
  private readonly status = el('span', 'dev-status');
  private readonly moveList = el('div', 'dev-moves');
  private readonly detail = el('div', 'dev-detail');
  private readonly gallery = el('div', 'dev-gallery');
  private readonly galleryHint = el('p', 'dev-hint');
  /** 기술 탭 화면 (기술 목록 · 설정 · 애니메이션 목록). '맵' 탭에서는 감춘다 */
  private readonly moveBody = el('div', 'dev-body');
  /** '맵' 탭 화면 (맵마다 이동 범위(벽)와 카메라 기본 배율) */
  private readonly mapPanel: MapPanel;
  /** '프리배틀' 탭 (프리배틀에 쓸 맵 여러 개, 2026-10-24) */
  private readonly freeMapPanel: FreeBattleMapPanel;
  /** '지속시간' 탭 화면 (날씨·필드·설치기·상태이상 등의 유지 시간과 피해량) */
  private readonly durationPanel: DurationPanel;
  /** '상태연출' 탭 화면 (걸려 있는 동안 도는 상태이상 연출) */
  private readonly ailmentPanel: AilmentFxPanel;
  private readonly themePanel: UiThemePanel;
  /** '리그 설정' 탭 (리그별 CPU 팀·트레이너·포켓몬, 2026-10-21) */
  readonly leagueEditor: LeagueEditor;
  readonly titleEditor: TitleMatchEditor;
  /** '온라인 리그' 탭 (시즌 규정·보상표, 2026-10-30) */
  readonly onlineEditor: OnlineLeagueEditor;
  /** '뉴스' 탭 (주간 뉴스 문구·그림·팝업 미리보기, 2026-10-22) */
  readonly newsPanel: NewsDevPanel;
  /** '포켓몬센터'·'배틀' 그림 탭 (2026-10-23) */
  readonly centerImages: UiImageDevPanel;
  readonly battleImages: UiImageDevPanel;
  /** 개발자 설정: 배경음·효과음 파일/개별 볼륨 (2026-10-23) */
  readonly bgmPanel: SoundDevPanel;
  readonly sfxPanel: SoundDevPanel;
  readonly moveSfxPanel: SoundDevPanel;
  /** 아이템 상점 판매가 (2026-10-24) */
  readonly itemPanel: ItemDevPanel;
  /** 지금 보고 있는 탭 */
  private mode: DevTab = 'move';
  private tabButtons: Array<[DevTab, HTMLButtonElement]> = [];

  private readonly moveRows = new Map<string, HTMLButtonElement>();
  private readonly tiles = new Map<string, HTMLButtonElement>();
  /** 목록 맨 앞의 '없음 (투명)' 칸 */
  private readonly noneTile = el('button', 'dev-tile dev-tile-none');
  /** 지금 화면에 보이는 목록 칸 (보이는 것만 움직인다) */
  private readonly visibleTiles = new Set<string>();
  /** 상세 영역의 역할별 미리보기 */
  private rolePreviews: Array<{ canvas: HTMLCanvasElement; role: VfxRole }> = [];

  private selected: MoveDef | null = null;
  private activeRole: VfxRole = 'impact';
  private query = '';
  private category: Category | null = null;
  private onlyAssigned = false;
  private saveTimer = 0;
  private running = false;

  constructor(private readonly options: DevToolsOptions) {
    const header = el('div', 'dev-header');
    const close = el('button', 'btn-small', '닫기 (F2)');
    close.type = 'button';
    close.addEventListener('click', () => this.close());
    header.append(el('h2', 'dev-title', '개발자 모드'), this.buildTabs(), this.status, close);

    this.moveBody.append(this.buildMoveColumn(), this.detail, this.buildGalleryColumn());
    this.mapPanel = new MapPanel({ onPickMap: options.onPickMap });
    this.freeMapPanel = new FreeBattleMapPanel();
    this.durationPanel = new DurationPanel();
    this.ailmentPanel = new AilmentFxPanel();
    this.themePanel = new UiThemePanel();
    this.leagueEditor = new LeagueEditor({ roster: options.roster });
    this.titleEditor = new TitleMatchEditor({ roster: options.roster });
    this.onlineEditor = new OnlineLeagueEditor({ roster: options.roster });
    this.newsPanel = new NewsDevPanel();
    this.centerImages = new UiImageDevPanel({
      title: '포켓몬센터 그림',
      hint: '회복·입원 카드 그림을 끌어다 놓거나 칸을 클릭하세요. PNG로 변환해 public/assets/ui/center에 저장합니다.',
      groups: [
        {
          title: '센터 카드',
          slots: [
            { slot: 'center:heal', label: '회복', path: 'ui/center/heal.png' },
            { slot: 'center:hospital', label: '입원', path: 'ui/center/hospital.png' },
          ],
        },
      ],
    });
    this.bgmPanel = new SoundDevPanel('bgm');
    this.sfxPanel = new SoundDevPanel('sfx');
    this.moveSfxPanel = new SoundDevPanel('move');
    this.itemPanel = new ItemDevPanel();
    this.battleImages = new UiImageDevPanel({
      title: '배틀 그림',
      hint: '프리배틀·타이틀매치 카드 그림을 끌어다 놓거나 칸을 클릭하세요. PNG로 변환해 public/assets/ui/battle에 저장합니다.',
      groups: [
        {
          title: '배틀 카드',
          slots: [
            { slot: 'battle:free', label: '프리배틀', path: 'ui/battle/free.png' },
            { slot: 'battle:title', label: '타이틀매치', path: 'ui/battle/title.png' },
          ],
        },
      ],
    });
    this.root.append(
      header,
      this.moveBody,
      this.mapPanel.root,
      this.freeMapPanel.root,
      this.durationPanel.root,
      this.ailmentPanel.root,
      this.themePanel.root,
      this.leagueEditor.root,
      this.titleEditor.root,
      this.onlineEditor.root,
      this.newsPanel.root,
      this.centerImages.root,
      this.battleImages.root,
      this.bgmPanel.root,
      this.sfxPanel.root,
      this.moveSfxPanel.root,
      this.itemPanel.root,
    );
    this.root.hidden = true;
    document.body.append(this.root);

    this.setStatus('바꾸면 자동으로 저장됩니다');
    this.renderDetail();
    this.showTab('move');
  }

  /** 탭 줄: 기술 / 맵 / 지속시간 / 상태연출 / UI 테마 / 리그 설정 / 타이틀 매치. 한 화면에 둘 다 담기에는 둘 다 넓어서 탭으로 나눈다. */
  private buildTabs(): HTMLElement {
    const tabs = el('div', 'segmented dev-tabs');
    const options: Array<[DevTab, string, string]> = [
      ['move', '기술', '기술마다 이펙트와 사거리·수치를 지정합니다'],
      ['map', '맵', '맵마다 이동 범위(벽)와 카메라 기본 배율을 정합니다'],
      ['free-map', '프리배틀', '프리배틀에 쓸 맵을 여러 개 고릅니다. 2개 이상이면 시작할 때마다 무작위로 고릅니다'],
      [
        'duration',
        '지속시간',
        '날씨·필드·설치기·장막·상태이상 등이 유지되는 시간과 피해량을 정합니다',
      ],
      [
        'ailment',
        '상태연출',
        '상태이상에 걸려 있는 동안 도는 연출을 켜고, 초 동안인지 영구 반복인지 정합니다',
      ],
      ['theme', 'UI 테마', '배틀 화면 양옆 교체 줄과 기술 칸의 색 테마를 따로 고릅니다'],
      ['league', '리그 설정', '리그마다 CPU 팀(트레이너·그림·포켓몬)을 입력합니다'],
      ['title', '타이틀 매치', '계절마다 타이틀 매치(난이도·형식·규정·상대 팀)를 고칩니다'],
      ['online', '온라인 리그', '온라인 리그 시즌마다 규정(전설 금지 등)과 보상표를 정합니다'],
      ['news', '뉴스', '주간 뉴스 문구·그림·팝업 레이아웃을 미리 봅니다'],
      ['center', '포켓몬센터', '포켓몬센터 회복·입원 카드 그림을 올립니다'],
      ['battle', '배틀', '배틀 팝업의 프리배틀·타이틀매치 카드 그림을 올립니다'],
      ['bgm', '배경음', '로그인·홈·배틀 등 배경음 파일을 여러 개 올리고 볼륨을 조절합니다'],
      ['sfx', '효과음', '회복·레벨업·성공/실패 등 효과음 파일을 여러 개 올리고 볼륨을 조절합니다'],
      ['move-sfx', '기술효과음', '18타입 기술이 실제로 발동할 때 재생할 효과음을 타입별로 올립니다'],
      ['items', '아이템', '상점에서 팔 도구·나무열매·메가스톤의 판매가를 정합니다'],
    ];
    for (const [mode, label, hint] of options) {
      const button = el('button', 'segment', label);
      button.type = 'button';
      button.title = hint;
      button.addEventListener('click', () => this.showTab(mode));
      this.tabButtons.push([mode, button]);
      tabs.append(button);
    }
    return tabs;
  }

  /** 탭을 바꾼다. 맵·지속시간·상태연출 탭은 열 때마다 새로 그린다 (다른 곳에서 값이 바뀌었을 수 있다). */
  private showTab(mode: DevTab): void {
    this.mode = mode;
    for (const [tab, button] of this.tabButtons) {
      button.setAttribute('aria-pressed', String(tab === mode));
    }
    this.moveBody.hidden = mode !== 'move';
    this.mapPanel.root.hidden = mode !== 'map';
    this.freeMapPanel.root.hidden = mode !== 'free-map';
    this.durationPanel.root.hidden = mode !== 'duration';
    this.ailmentPanel.root.hidden = mode !== 'ailment';
    this.themePanel.root.hidden = mode !== 'theme';
    this.leagueEditor.root.hidden = mode !== 'league';
    this.titleEditor.root.hidden = mode !== 'title';
    this.onlineEditor.root.hidden = mode !== 'online';
    this.newsPanel.root.hidden = mode !== 'news';
    this.centerImages.root.hidden = mode !== 'center';
    this.battleImages.root.hidden = mode !== 'battle';
    this.bgmPanel.root.hidden = mode !== 'bgm';
    this.sfxPanel.root.hidden = mode !== 'sfx';
    this.moveSfxPanel.root.hidden = mode !== 'move-sfx';
    this.itemPanel.root.hidden = mode !== 'items';
    if (mode === 'map') this.mapPanel.refresh();
    if (mode === 'free-map') this.freeMapPanel.refresh();
    if (mode === 'duration') this.durationPanel.refresh();
    if (mode === 'ailment') this.ailmentPanel.refresh();
    if (mode === 'theme') this.themePanel.refresh();
    if (mode === 'league') void this.leagueEditor.refresh();
    if (mode === 'title') void this.titleEditor.refresh();
    if (mode === 'online') void this.onlineEditor.refresh();
    if (mode === 'news') this.newsPanel.refresh();
    if (mode === 'center') this.centerImages.refresh();
    if (mode === 'battle') this.battleImages.refresh();
    if (mode === 'bgm') void this.bgmPanel.refresh();
    if (mode === 'sfx') void this.sfxPanel.refresh();
    if (mode === 'move-sfx') void this.moveSfxPanel.refresh();
    if (mode === 'items') void this.itemPanel.refresh();
    // 리그 설정·타이틀 매치는 자동 저장이 아니라 [저장] 버튼으로 쓴다
    this.setStatus(
      mode === 'league'
        ? '리그 설정은 [저장]을 눌러야 파일에 들어갑니다'
        : mode === 'title'
          ? '타이틀 매치는 [저장]을 눌러야 파일에 들어갑니다'
          : mode === 'online'
            ? '온라인 리그 설정은 [저장]을 눌러야 파일에 들어갑니다 (배포하면 반영)'
          : mode === 'news'
            ? '뉴스는 [미리보기]·[주간 4건 예시]로 팝업을 확인합니다'
            : mode === 'center' || mode === 'battle'
              ? '그림을 끌어다 놓거나 칸을 클릭해 올립니다'
              : mode === 'bgm' || mode === 'sfx' || mode === 'move-sfx'
                ? '음원을 끌어다 놓거나 카드를 클릭해 올립니다 (여러 개면 랜덤 재생)'
                : mode === 'items'
                  ? '아이템 가격을 입력하고 저장합니다 (0 = 판매 안 함)'
              : '바꾸면 자동으로 저장됩니다',
    );
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(): void {
    this.root.hidden = false;
    if (!this.running) {
      this.running = true;
      requestAnimationFrame((now) => this.animate(now));
    }
  }

  close(): void {
    this.root.hidden = true;
    this.running = false;
  }

  // ---- 왼쪽: 기술 목록 ----

  private buildMoveColumn(): HTMLElement {
    const column = el('section', 'dev-column');
    const search = el('input', 'search');
    search.type = 'search';
    search.placeholder = '기술 이름 · 타입 검색';
    search.setAttribute('aria-label', '기술 검색');
    search.addEventListener('input', () => {
      this.query = search.value.trim().toLowerCase();
      this.filterMoves();
    });

    const filters = el('div', 'dev-filters');
    const categories = el('div', 'segmented');
    const options: Array<[Category | null, string]> = [
      [null, '전체'],
      ['Physical', '물리'],
      ['Special', '특수'],
      ['Status', '변화'],
    ];
    const buttons: HTMLButtonElement[] = [];
    for (const [category, text] of options) {
      const button = el('button', 'segment', text);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(category === null));
      button.addEventListener('click', () => {
        this.category = category;
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
        this.filterMoves();
      });
      buttons.push(button);
      categories.append(button);
    }
    const assigned = el('label', 'dev-check');
    const assignedBox = el('input', '');
    assignedBox.type = 'checkbox';
    assignedBox.addEventListener('change', () => {
      this.onlyAssigned = assignedBox.checked;
      this.filterMoves();
    });
    assigned.append(assignedBox, '바꾼 것만');
    filters.append(categories, assigned);

    const typeIndex = (type: string) => DATA.typeOrder.indexOf(type);
    const moves = Object.values(DATA.moves)
      .filter((move) => move.usable)
      .sort((a, b) => typeIndex(a.type) - typeIndex(b.type) || a.ko.localeCompare(b.ko, 'ko'));
    for (const move of moves) {
      const row = el('button', 'dev-move');
      row.type = 'button';
      row.append(
        typeBadge(move.type),
        el('span', 'dev-move-name', move.ko),
        el('span', 'dev-move-tags'),
      );
      row.addEventListener('click', () => this.selectMove(move));
      this.moveRows.set(move.id, row);
      this.moveList.append(row);
      this.refreshMoveRow(move);
    }

    column.append(search, filters, this.moveList);
    return column;
  }

  private isChanged(move: MoveDef): boolean {
    return (
      move.id in DATA.vfx.map.moves ||
      move.id in DATA.ranges ||
      move.id in DATA.styles ||
      move.id in DATA.tuning ||
      move.id in DATA.dropFrom
    );
  }

  /** 목록의 한 줄에 붙는 표시: 사거리와 지정 여부 */
  private refreshMoveRow(move: MoveDef): void {
    const row = this.moveRows.get(move.id);
    const tags = row?.querySelector('.dev-move-tags');
    if (!row || !tags) return;
    const parts: string[] = [CATEGORY_LABELS[move.category]];
    if (move.category !== 'Status') {
      parts.push(RANGE_LABELS[moveRange(move)]);
      // 기본이 아닌 세부 유형만 덧붙인다.
      if (styleOf(move) !== defaultStyle(move)) parts.push(STYLE_LABELS[styleOf(move)]);
    }
    tags.textContent = parts.join(' · ');
    row.classList.toggle('changed', this.isChanged(move));
    row.title = this.isChanged(move) ? '이 기술에 따로 지정한 설정이 있습니다' : '';
  }

  private filterMoves(): void {
    for (const [id, row] of this.moveRows) {
      const move = DATA.moves[id];
      const typeKo = DATA.types[move.type]?.ko ?? '';
      row.hidden = !(
        (this.category === null || move.category === this.category) &&
        (!this.onlyAssigned || this.isChanged(move)) &&
        (this.query === '' ||
          move.ko.toLowerCase().includes(this.query) ||
          move.name.toLowerCase().includes(this.query) ||
          typeKo.includes(this.query))
      );
    }
  }

  private selectMove(move: MoveDef): void {
    if (this.selected) this.moveRows.get(this.selected.id)?.classList.remove('selected');
    this.selected = move;
    this.moveRows.get(move.id)?.classList.add('selected');
    this.activeRole = rolesOf(move)[0];
    this.renderDetail();
  }

  // ---- 가운데: 고른 기술의 설정 ----

  private renderDetail(): void {
    const move = this.selected;
    this.rolePreviews = [];
    if (!move) {
      this.detail.replaceChildren(el('p', 'dev-hint', '왼쪽에서 기술을 고르세요.'));
      this.refreshGallery();
      return;
    }
    const roles = rolesOf(move);
    if (!roles.includes(this.activeRole)) this.activeRole = roles[0];

    const title = el('div', 'dev-detail-title');
    title.append(typeBadge(move.type), el('span', 'dev-detail-name', move.ko));
    const demo = el('button', 'btn-demo', '기술시연');
    demo.type = 'button';
    demo.title = '선택 화면에서 고른 왼쪽 포켓몬이 오른쪽 포켓몬에게 이 기술을 씁니다';
    demo.addEventListener('click', () => this.options.onDemo(move));
    title.append(demo);

    const children: HTMLElement[] = [title, el('p', 'dev-desc', moveDescription(move))];

    // 사거리 (공격기만)
    if (move.category !== 'Status') {
      const field = el('div', 'dev-field');
      field.append(el('span', 'dev-field-label', '사거리'));
      const group = el('div', 'segmented');
      for (const range of ['melee', 'ranged'] as const) {
        const button = el('button', 'segment', RANGE_LABELS[range]);
        button.type = 'button';
        button.title =
          range === 'melee' ? '달려들어 직접 때립니다' : '떨어진 곳에서 투사체를 쏩니다';
        button.setAttribute('aria-pressed', String(moveRange(move) === range));
        button.addEventListener('click', () => this.setRange(move, range));
        group.append(button);
      }
      const fallback = defaultRange(move);
      field.append(
        group,
        el(
          'span',
          'dev-note',
          `기본값: ${RANGE_LABELS[fallback]} (${move.contact === 'contact' ? '접촉' : '비접촉'})`,
        ),
      );
      children.push(field);

      // 세부 유형: 사거리에 따라 고를 수 있는 것이 다르다.
      const styleField = el('div', 'dev-field');
      styleField.append(el('span', 'dev-field-label', '세부 유형'));
      const styleGroup = el('div', 'segmented');
      for (const style of isMelee(move) ? MELEE_STYLES : RANGED_STYLES) {
        const button = el('button', 'segment', STYLE_LABELS[style]);
        button.type = 'button';
        button.title = STYLE_HINTS[style];
        button.setAttribute('aria-pressed', String(styleOf(move) === style));
        button.addEventListener('click', () => this.setStyle(move, style));
        styleGroup.append(button);
      }
      styleField.append(
        styleGroup,
        el('span', 'dev-note', `기본값: ${STYLE_LABELS[defaultStyle(move)]}`),
      );
      children.push(styleField);

      // 낙하형: 어디서 나오는지
      if (styleOf(move) === 'drop') {
        const fromField = el('div', 'dev-field');
        fromField.append(el('span', 'dev-field-label', '사출 방향'));
        const fromGroup = el('div', 'segmented');
        for (const from of DROP_FROMS) {
          const button = el('button', 'segment', DROP_FROM_LABELS[from]);
          button.type = 'button';
          button.title = DROP_FROM_HINTS[from];
          button.setAttribute('aria-pressed', String(moveDropFrom(move) === from));
          button.addEventListener('click', () => this.setDropFrom(move, from));
          fromGroup.append(button);
        }
        fromField.append(fromGroup, el('span', 'dev-note', `기본값: ${DROP_FROM_LABELS.sky}`));
        children.push(fromField);
      }
    }

    children.push(this.buildTuning(move));

    // 역할별 이펙트
    children.push(el('h3', 'dev-subtitle', '이펙트'));
    for (const role of roles) children.push(this.buildRoleCard(move, role));
    children.push(this.buildOptions(move));

    this.detail.replaceChildren(...children);
    this.refreshGallery();
  }

  /**
   * 시전 대기·발동 시간·후딜과 투사체 속도·돌진 속도. 이 기술의 사거리에 해당하는 것만 보여 준다.
   * 시간은 초로 적고 (저장은 틱), 속도는 1틱에 몇 px 인지로 적는다.
   */
  private buildTuning(move: MoveDef): HTMLElement {
    const box = el('div', 'dev-tuning');
    /** @param max 저장하는 단위(시간은 틱)로 본 최댓값 */
    const field = (
      key: keyof MoveTuning,
      label: string,
      hint: string,
      fallback: number,
      max: number,
      seconds: boolean,
    ): HTMLElement => {
      const row = el('label', 'dev-field');
      row.title = hint;
      const input = el('input', 'num');
      input.type = 'number';
      const current = DATA.tuning[move.id]?.[key];
      const value = current ?? fallback;
      if (seconds) {
        input.min = String(toSeconds(1));
        input.max = String(toSeconds(max));
        input.step = '0.01';
        input.value = String(toSeconds(value));
      } else {
        input.min = '1';
        input.max = String(max);
        input.step = '1';
        input.value = String(value);
      }
      input.addEventListener('change', () => {
        const parsed = Number(input.value);
        if (!Number.isFinite(parsed)) return;
        if (!seconds) {
          this.setTuning(move, key, Math.min(max, Math.max(1, parsed)), fallback);
          return;
        }
        // 기본값과 같은 초를 적었으면 기본값으로 본다 (기본값이 정수 틱이 아닐 수 있다).
        const ticks = parsed === toSeconds(fallback) ? fallback : toTicks(parsed, value, 1, max);
        this.setTuning(move, key, ticks, fallback);
      });
      const unit = seconds ? '초' : '';
      const shownFallback = seconds ? toSeconds(fallback) : fallback;
      row.append(el('span', 'dev-field-label', label), input);
      row.append(
        el(
          'span',
          'dev-note',
          current === undefined
            ? `${unit} · 기본값`.replace(/^ · /, '')
            : `${unit} · 바꿈 (기본 ${shownFallback}${unit})`.replace(/^ · /, ''),
        ),
      );
      return row;
    };

    // 변화기는 시전 대기가 기본으로 있고, 공격기는 시전 대기 이펙트를 지정했을 때만 있다
    // (그때의 기본은 그 이펙트가 한 번 재생되는 길이).
    const charge = moveLook(move, 'charge');
    const isStatus = move.category === 'Status';
    if (move.guard ? false : isStatus || !charge.hidden) {
      box.append(
        field(
          'charge',
          '시전 대기',
          isStatus
            ? '기술을 시작한 뒤 제자리에서 기를 모으는 시간 (초). 이 시간이 지나야 기술이 나가고, 그 전에 공격을 맞으면 (근접이든 원거리든) 끊깁니다. 스피드와 상관없이 일정합니다'
            : '기술을 시작한 뒤 제자리에서 시전 대기 이펙트를 재생하는 시간 (초). 이 시간이 지나야 돌진·발사를 시작합니다. 기본값은 이펙트가 한 번 재생되는 길이이고, 더 길게 하면 이펙트가 반복됩니다. 스피드와 상관없이 일정합니다',
          isStatus ? defaultStatusCharge(move) : vfxLife(charge),
          600,
          true,
        ),
      );
    }
    box.append(
      field(
        'windup',
        '발동 시간',
        '시전 대기가 끝나고(없으면 기술을 시작해서) 발동할 때까지의 시간 (초). 기준 스피드일 때의 값이고, 빠른 포켓몬은 더 짧아집니다',
        defaultWindup(move),
        240,
        true,
      ),
      field(
        'recover',
        '후딜',
        `발동한 뒤 다시 움직일 수 있을 때까지의 시간 (초). 기준 스피드일 때의 값입니다. 연속 공격은 마지막 타격부터 세고, 근거리 기술을 맞히면 여기에 ${toSeconds(STATS.hitRecoverExtra)}초가 더해집니다`,
        defaultRecover(move),
        240,
        true,
      ),
      field(
        'cooldown',
        '쿨타임',
        `이 기술을 쓴 뒤 다시 쓸 수 있을 때까지의 시간 (초). 기본값은 ${toSeconds(STATS.moveCooldownMin)}초에서 시작해 PP 가 적을수록 길어집니다. 스피드와 상관없이 일정합니다`,
        defaultCooldown(move),
        3600,
        true,
      ),
    );
    // 세부 유형에 따라 쓰이는 수치만 보여 준다 (순간이동형은 달려들지 않고, 레이저형은 날아가지 않는다).
    const style = move.category === 'Status' ? null : styleOf(move);
    const bindMelee = style === 'bind' && isMelee(move);
    const bindRanged = style === 'bind' && !isMelee(move);
    if (style === 'approach' || style === 'uturn' || bindMelee) {
      box.append(
        field(
          'dashSpeed',
          '돌진 속도',
          style === 'uturn'
            ? '상대에게 달려드는 속도이자 때린 뒤 돌아가는 속도 (1틱에 몇 px). 느리면 더 가까이 붙어야 기술을 시작합니다. 돌아갈 때는 후딜 안에 도착하도록 멀면 더 빨라집니다'
            : '발동 전에 상대에게 달려드는 속도 (1틱에 몇 px). 느리면 더 가까이 붙어야 기술을 시작합니다',
          STATS.meleeDashSpeed,
          40,
          false,
        ),
      );
    }
    if (style === 'projectile' || style === 'homing' || bindRanged) {
      box.append(
        field(
          'projectileSpeed',
          '투사체 속도',
          '투사체가 날아가는 속도 (1틱에 몇 px). 느리면 피하기 쉽습니다',
          STATS.projectileSpeed,
          40,
          false,
        ),
      );
    }
    if (style === 'homing') {
      box.append(
        field(
          'turnRate',
          '유도력',
          '투사체가 1초에 상대 쪽으로 꺾을 수 있는 각도 (도). 클수록 잘 따라갑니다. 명중 판정에 실패한 발은 유도되지 않습니다',
          STATS.homingTurnRate,
          600,
          false,
        ),
      );
    }
    if (move.guard) {
      box.append(
        field(
          'guard',
          '방어 시간',
          '발동한 뒤 막아 주는 시간 (초). 이 동안 제자리에 서 있고 다른 기술을 쓰지 못합니다. 스피드와 상관없이 일정합니다 (후딜 칸은 쓰이지 않습니다)',
          STATS.guardTicks,
          600,
          true,
        ),
      );
    }
    if (move.trap && style !== 'bind') {
      box.append(
        field(
          'bind',
          '구속 시간',
          `맞은 상대가 묶여서 이동하지 못하는 시간 (초). 그동안 기술은 쓸 수 있고${move.trap === 'damage' ? `, ${toSeconds(STATS.trapDotTicks)}초마다 피해를 입습니다` : ''}. 걸려 있는 동안 다시 맞아도 시간은 늘지 않습니다`,
          STATS.trapTicks,
          600,
          true,
        ),
      );
    }
    if (style === 'bind') {
      box.append(
        field(
          'bind',
          '속박 시간',
          '맞은 상대가 이동하지 못하는 시간 (초). 그동안에도 기술은 쓸 수 있고, 걸려 있는 동안 다시 맞아도 시간은 늘지 않습니다',
          STATS.bindTicks,
          600,
          true,
        ),
      );
    }
    if (style === 'drop') {
      const ground = moveDropFrom(move) === 'ground';
      box.append(
        field(
          'projectileSpeed',
          ground ? '솟는 속도' : '떨어지는 속도',
          ground
            ? `바닥에서 솟기까지 걸리는 시간을 정하는 속도 (1틱에 몇 px). 걸리는 시간 = ${STATS.dropHeight}px ÷ 속도 이므로, 느릴수록 상대가 범위 밖으로 피할 시간이 깁니다`
            : `위에서 떨어지는 속도 (1틱에 몇 px). ${STATS.dropHeight}px 높이에서 떨어지므로, 느릴수록 상대가 범위 밖으로 피할 시간이 깁니다`,
          STATS.projectileSpeed,
          40,
          false,
        ),
        field(
          'radius',
          '범위',
          '떨어지는 자리의 반경 (px). 떨어지는 순간 이 안에 있는 상대가 맞습니다',
          STATS.dropRadius,
          600,
          false,
        ),
      );
    }
    if (style === 'fan') {
      const meleeFan = isMelee(move);
      box.append(
        field(
          'radius',
          '길이',
          '꼭짓점에서 부채꼴이 뻗는 길이 (px). 이 안에 있는 상대는 부채꼴의 각도 안에 있으면 맞습니다',
          meleeFan ? STATS.meleeFanRange : STATS.fanRange,
          600,
          false,
        ),
        field(
          'angle',
          '벌어지는 각도',
          `부채꼴이 한쪽으로 벌어지는 각도 (도). 좌우로 이만큼이라 전체 각도는 두 배입니다. 90 도 이상은 부채꼴이 아니라서 ${FAN_ANGLE_MAX} 도까지입니다`,
          meleeFan ? STATS.meleeFanHalfAngle : STATS.fanHalfAngle,
          FAN_ANGLE_MAX,
          false,
        ),
      );
    }
    if (style === 'radial') {
      box.append(
        field(
          'projectileSpeed',
          '퍼지는 속도',
          '파동이 몸에서 퍼져 나가는 속도 (1틱에 몇 px)',
          STATS.projectileSpeed,
          40,
          false,
        ),
        field(
          'radius',
          '범위',
          '파동이 퍼져 나가는 최대 반경 (px). 이 안에 있는 상대는 방향과 상관없이 맞습니다. 넓을수록 멀리서 쓸 수 있습니다',
          isMelee(move) ? STATS.meleeRadialRange : STATS.radialRange,
          600,
          false,
        ),
      );
    }
    return box;
  }

  /** 이 기술·역할에 지금 적용되는 이펙트가 어디서 온 것인지 */
  private sourceOf(move: MoveDef, role: VfxRole): string {
    const map = DATA.vfx.map;
    if (map.moves[move.id]?.[role]) {
      return moveLook(move, role).hidden ? '이 기술에 없음(투명)으로 지정' : '이 기술에 지정';
    }
    // 설치형은 타입 기본·공통 기본이 없어서, 지정한 기술에만 깔린다.
    if (role === 'install') return '없음 (지정하면 깔립니다)';
    if (hiddenByDefault(move, role)) return '없음 (투명) · 지정하면 나옵니다';
    if (map.types[move.type]?.[role]) return `${DATA.types[move.type]?.ko ?? move.type} 타입 기본`;
    if (map.common[role]) return '공통 기본';
    return '없음 (타입 색 도형)';
  }

  private buildRoleCard(move: MoveDef, role: VfxRole): HTMLElement {
    const look = moveLook(move, role);
    const overridden = Boolean(DATA.vfx.map.moves[move.id]?.[role]);

    const card = el('div', 'dev-role');
    card.classList.toggle('active', role === this.activeRole);

    const pick = el('button', 'dev-role-pick');
    pick.type = 'button';
    pick.title = `${roleTiming(move, role)}. 이 칸을 고른 뒤 오른쪽 목록에서 애니메이션을 누르면 지정됩니다`;
    const canvas = tileCanvas();
    this.rolePreviews.push({ canvas, role });
    const text = el('div', 'dev-role-text');
    text.append(
      el('div', 'dev-role-label', ROLE_LABELS[role]),
      el('div', 'dev-role-ref', look.hidden ? '없음' : (look.key ?? '—')),
      el('div', 'dev-role-source', this.sourceOf(move, role)),
    );
    pick.append(canvas, text);
    pick.addEventListener('click', () => {
      this.activeRole = role;
      this.renderDetail();
    });
    card.append(pick);

    if (overridden) {
      const reset = el('button', 'btn-small', '기본값으로');
      reset.type = 'button';
      reset.title = hiddenByDefault(move, role)
        ? '이 기술에 따로 지정한 것을 지워서 다시 투명하게 합니다'
        : '이 기술에 따로 지정한 것을 지우고 타입 기본 이펙트를 씁니다';
      reset.addEventListener('click', () => this.setRef(move, role, null));
      card.append(reset);
    }
    return card;
  }

  /** 고른 역할에 지정한 이펙트의 크기·속도·색 옵션 */
  private buildOptions(move: MoveDef): HTMLElement {
    const role = this.activeRole;
    const box = el('div', 'dev-options');
    const ref = DATA.vfx.map.moves[move.id]?.[role];
    if (!ref) {
      box.append(
        el(
          'p',
          'dev-hint',
          `'${ROLE_LABELS[role]}' 칸이 선택돼 있습니다. 오른쪽 목록에서 애니메이션을 누르면 이 기술에 지정됩니다.`,
        ),
      );
      return box;
    }
    const current = typeof ref === 'string' ? { s: ref } : ref;
    if (current.s === VFX_NONE) {
      box.append(
        el(
          'p',
          'dev-hint',
          `'${ROLE_LABELS[role]}' 칸은 없음(투명)으로 지정돼 있습니다. 오른쪽 목록에서 다른 애니메이션을 누르면 바뀝니다.`,
        ),
      );
      return box;
    }
    const update = (patch: Partial<Exclude<VfxRef, string>>): void => {
      this.setRef(move, role, { ...current, ...patch });
    };
    const tpf = current.tpf ?? DEFAULT_VFX_TPF;

    const number = (
      label: string,
      hint: string,
      value: number,
      min: number,
      max: number,
      step: number,
      apply: (value: number) => void,
      unit = '',
    ): HTMLElement => {
      const field = el('label', 'dev-field');
      field.title = hint;
      const input = el('input', 'num');
      input.type = 'number';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(value);
      input.addEventListener('change', () => {
        const parsed = Number(input.value);
        if (Number.isFinite(parsed)) apply(Math.min(max, Math.max(min, parsed)));
      });
      field.append(el('span', 'dev-field-label', label), input);
      if (unit) field.append(el('span', 'dev-note', unit));
      return field;
    };

    const tintField = el('label', 'dev-check');
    tintField.title = '무채색 애니메이션에 이 기술의 타입 색을 입힙니다';
    const tint = el('input', '');
    tint.type = 'checkbox';
    tint.checked = Boolean(current.tint);
    tint.addEventListener('change', () => update({ tint: tint.checked }));
    tintField.append(tint, '타입 색 입히기');

    box.append(
      number('크기', '확대 배율 (포켓몬 스프라이트는 3배)', current.scale ?? DEFAULT_VFX_SCALE, 1, 6, 0.5, (scale) =>
        update({ scale }),
      ),
      number(
        '느리게',
        `프레임 하나를 보여 주는 시간 (초). 클수록 느립니다. 기본 ${toSeconds(DEFAULT_VFX_TPF)}초`,
        toSeconds(tpf),
        toSeconds(1),
        toSeconds(30),
        0.01,
        (seconds) => update({ tpf: toTicks(seconds, tpf, 1, 30) }),
        '초',
      ),
      tintField,
    );
    return box;
  }

  // ---- 설정 바꾸기 ----

  /** 이 기술·역할의 이펙트를 지정한다. null 이면 지정을 지운다. */
  private setRef(move: MoveDef, role: VfxRole, ref: Exclude<VfxRef, string> | null): void {
    const moves = DATA.vfx.map.moves;
    if (ref === null) {
      if (moves[move.id]) {
        delete moves[move.id][role];
        if (Object.keys(moves[move.id]).length === 0) delete moves[move.id];
      }
    } else {
      // 옵션이 전부 기본값이면 번호만 적는다.
      const plain =
        (ref.scale ?? DEFAULT_VFX_SCALE) === DEFAULT_VFX_SCALE &&
        (ref.tpf ?? DEFAULT_VFX_TPF) === DEFAULT_VFX_TPF &&
        !ref.tint;
      const value: VfxRef = plain
        ? ref.s
        : {
            s: ref.s,
            ...(ref.scale !== undefined && ref.scale !== DEFAULT_VFX_SCALE ? { scale: ref.scale } : {}),
            ...(ref.tpf !== undefined && ref.tpf !== DEFAULT_VFX_TPF ? { tpf: ref.tpf } : {}),
            ...(ref.tint ? { tint: true } : {}),
          };
      (moves[move.id] ??= {})[role] = value;
      if (ref.s !== VFX_NONE) preloadSheet(ref.s);
    }
    // 공격기는 시전 대기 이펙트를 지우거나 없음으로 하면 대기 자체가 없어지므로 따로 정한 대기 시간도 지운다.
    // (변화기는 이펙트와 상관없이 시전 대기가 있다.)
    const tuning = DATA.tuning[move.id];
    const chargeGone = move.category !== 'Status' && (ref === null || ref.s === VFX_NONE);
    if (role === 'charge' && tuning && chargeGone) {
      delete tuning.charge;
      if (Object.keys(tuning).length === 0) delete DATA.tuning[move.id];
    }
    this.changed(move);
  }

  private setTuning(move: MoveDef, key: keyof MoveTuning, value: number, fallback: number): void {
    const tuning = DATA.tuning;
    // 기본값과 같으면 따로 적지 않는다.
    if (value === fallback) {
      if (tuning[move.id]) {
        delete tuning[move.id][key];
        if (Object.keys(tuning[move.id]).length === 0) delete tuning[move.id];
      }
    } else {
      (tuning[move.id] ??= {})[key] = value;
    }
    this.changed(move);
  }

  private setRange(move: MoveDef, range: MoveRange): void {
    // 기본값과 같으면 따로 적지 않는다.
    const previous = moveRange(move);
    if (range === defaultRange(move)) delete DATA.ranges[move.id];
    else DATA.ranges[move.id] = range;
    // 세부 유형은 사거리마다 종류가 달라서, 사거리를 바꾸면 기본 유형으로 돌아간다.
    if (range !== previous) {
      delete DATA.styles[move.id];
      delete DATA.dropFrom[move.id];
    }
    this.changed(move);
  }

  private setStyle(move: MoveDef, style: MoveStyle): void {
    // 기본값과 같으면 따로 적지 않는다.
    if (style === defaultStyle(move)) delete DATA.styles[move.id];
    else DATA.styles[move.id] = style;
    // 사출 방향은 낙하형에만 있다.
    if (style !== 'drop') delete DATA.dropFrom[move.id];
    this.changed(move);
  }

  private setDropFrom(move: MoveDef, from: DropFrom): void {
    // 기본값(하늘)이면 따로 적지 않는다.
    if (from === 'sky') delete DATA.dropFrom[move.id];
    else DATA.dropFrom[move.id] = from;
    this.changed(move);
  }

  private changed(move: MoveDef): void {
    this.refreshMoveRow(move);
    this.renderDetail();
    this.scheduleSave();
  }

  private setStatus(text: string, error = false): void {
    this.status.textContent = text;
    this.status.classList.toggle('error', error);
  }

  private scheduleSave(): void {
    this.setStatus('저장 중…');
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.save(), SAVE_DELAY_MS);
  }

  private async save(): Promise<void> {
    try {
      const response = await fetch(SAVE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moves: DATA.vfx.map.moves,
          ranges: DATA.ranges,
          styles: DATA.styles,
          tuning: DATA.tuning,
          dropFrom: DATA.dropFrom,
        }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      this.setStatus('저장됨 (scripts/move-settings.json)');
    } catch (error) {
      console.error(error);
      this.setStatus('저장 실패: 개발 서버(npm run dev)로 실행했는지 확인하세요', true);
    }
  }

  // ---- 오른쪽: 애니메이션 목록 ----

  private buildGalleryColumn(): HTMLElement {
    const column = el('section', 'dev-column');
    const search = el('input', 'search');
    search.type = 'search';
    search.placeholder = '번호로 찾기 (예: 0024)';
    search.setAttribute('aria-label', '애니메이션 번호 검색');
    search.addEventListener('input', () => {
      const q = search.value.trim();
      for (const [key, tile] of this.tiles) tile.hidden = q !== '' && !key.includes(q);
    });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const key = (entry.target as HTMLElement).dataset.key!;
          if (entry.isIntersecting) this.visibleTiles.add(key);
          else this.visibleTiles.delete(key);
        }
      },
      { root: this.gallery, rootMargin: '100px' },
    );

    // 맨 앞: 없음 (투명). 타입 기본 이펙트가 나오는 칸을 비울 때 쓴다.
    this.noneTile.type = 'button';
    this.noneTile.title = '이펙트 없음 (투명). 타입 기본 이펙트도 나오지 않게 합니다';
    this.noneTile.append(tileCanvas(), el('span', 'dev-tile-label', '없음'));
    this.noneTile.addEventListener('click', () => {
      if (this.selected) this.setRef(this.selected, this.activeRole, { s: VFX_NONE });
    });
    this.gallery.append(this.noneTile);

    for (const key of Object.keys(DATA.vfx.sheets).sort()) {
      const sheet = DATA.vfx.sheets[key];
      const tile = el('button', 'dev-tile');
      tile.type = 'button';
      tile.dataset.key = key;
      tile.title = `${key} · ${sheet.frames}프레임 · ${sheet.w}×${sheet.h}`;
      tile.append(tileCanvas(), el('span', 'dev-tile-label', key));
      tile.addEventListener('click', () => {
        if (this.selected) this.setRef(this.selected, this.activeRole, { s: key });
      });
      observer.observe(tile);
      this.tiles.set(key, tile);
      this.gallery.append(tile);
    }

    column.append(search, this.galleryHint, this.gallery);
    return column;
  }

  /** 지금 고른 칸에 적용된 애니메이션을 목록에서 표시한다. */
  private refreshGallery(): void {
    const move = this.selected;
    const look = move ? moveLook(move, this.activeRole) : null;
    const currentKey = look ? look.key : null;
    for (const [key, tile] of this.tiles) tile.classList.toggle('current', key === currentKey);
    this.noneTile.classList.toggle('current', Boolean(look?.hidden));
    this.galleryHint.textContent = move
      ? `누르면 '${move.ko}'의 '${ROLE_LABELS[this.activeRole]}'에 지정됩니다.`
      : `move_VFX 의 애니메이션 ${this.tiles.size}개. 기술을 먼저 고르세요.`;
  }

  // ---- 재생 ----

  private animate(now: number): void {
    if (!this.running) return;
    // '맵' 탭에서는 기술 미리보기가 화면에 없어서 그릴 것이 없다 (그림만 헛돌지 않게 건너뛴다).
    if (this.mode !== 'move') {
      requestAnimationFrame((next) => this.animate(next));
      return;
    }
    const tick = Math.floor(now / TICK_MS);

    for (const key of this.visibleTiles) {
      const tile = this.tiles.get(key);
      const sheet = DATA.vfx.sheets[key];
      if (!tile || !sheet || tile.hidden) continue;
      drawFrame(tile.querySelector('canvas')!, key, sheet, null, DEFAULT_VFX_TPF, tick);
    }
    const move = this.selected;
    if (move) {
      for (const { canvas, role } of this.rolePreviews) {
        const look = moveLook(move, role);
        if (look.key && look.sheet) {
          drawFrame(canvas, look.key, look.sheet, look.tint, look.tpf, tick);
        } else {
          canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
    }
    requestAnimationFrame((next) => this.animate(next));
  }
}
