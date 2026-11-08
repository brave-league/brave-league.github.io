import { itemIconEl } from '../assets/itemIcon';
import { portraitUrl, type MegaForm, type RosterEntry } from '../assets/roster';
import {
  BASE_MAX,
  BASE_MIN,
  EV_MAX_PER_STAT,
  EV_MAX_TOTAL,
  FRIENDSHIP_MAX,
  FRIENDSHIP_MIN,
  LEVEL_MAX,
  LEVEL_MIN,
  NATURES,
  STAT_KEYS,
  STAT_LABELS,
  attackTimingOf,
  baseStatsOf,
  calcStats,
  defaultBuild,
  moveSpeedOf,
  type Build,
  type StatKey,
} from '../game/build';
import { abilityStatus } from '../game/abilities';
import { abilityDescription } from '../game/abilityText';
import type { Control, MegaMode } from '../game/game';
import { itemDescription, itemStatus } from '../game/items';
import { currentMap, mapImageUrl, mapList, type MapDef } from '../game/maps';
import { moveDescription } from '../game/moveText';
import {
  DATA,
  STRUGGLE_ID,
  defaultMoves,
  learnableMoves,
  moveCooldown,
  moveRange,
  moveWindup,
} from '../game/data';
import type { Category, MoveDef } from '../game/moveParser';
import { chargeTicksOf } from '../game/effects';
import {
  GENDER_LABELS,
  GENDER_SYMBOLS,
  canSwitchGender,
  genderRateText,
  hasOwnArt,
  nextGender,
  rollGender,
  type Gender,
} from '../game/gender';

import { TACTIC_AXES, tacticsLabel, type Tactics } from '../game/tactics';
import { el } from './dom';

/** 한쪽 진영에서 고른 포켓몬과 능력치·기술 설정 */
export interface Pick {
  entry: RosterEntry;
  build: Build;
  /**
   * 이로치(색이 다른 모습)로 나오는지. 스프라이트만 바뀌고 성능은 그대로다.
   * 이로치 스프라이트가 없는 포켓몬(entry.shiny === null)은 늘 false 다.
   */
  shiny: boolean;
  /**
   * 이 개체의 성별. 종별 성비로 뽑고, 수컷·암컷 둘 다 될 수 있는 종은 골라서 바꿀 수 있다.
   * 성별에 따라 그림이 다른 포켓몬(피카츄·화염레오 등 61마리)은 이 값에 따라 그림이 바뀌고,
   * 그런 그림이 없는 포켓몬은 성능·그림 모두 그대로다 (표시만 다르다).
   */
  gender: Gender;
  /** 세이브 개체의 친밀도. 없으면 개발용 픽으로 보고 메가진화를 허용한다. */
  friendship?: number;
  /** 부상으로 인한 전투 시작 랭크 -2 (능력치별, 전투 중 유지) */
  injuryStages?: Partial<Record<StatKey, number>>;
  /** 허리 부상: 전투 최대 HP 배율 (1 = 정상) */
  injuryHpScale?: number;
  /** 세이브 개체 id (배틀 뒤 이 개체에 기록할 것: 급소 진화 등). 개발용 픽은 없다 */
  ownedId?: string;
}

/** 한쪽 진영의 팀: 포켓몬 1~6마리(첫 번째가 먼저 나온다)와 교체 방식 */
export interface TeamPick {
  members: Pick[];
  control: Control;
  /** 직접 조작할 때, 다음 포켓몬을 고르지 않고 상성이 가장 좋은 포켓몬을 바로 내보낸다 */
  autoSend: boolean;
  /** 메가진화를 사람이 정하는지(선택), AI 가 정하는지(자동) */
  mega: MegaMode;
  /** AI 가 스스로 교체하지 않는다 (프리배틀 야생) */
  noSwitch?: boolean;
}

/** 한 팀에 넣을 수 있는 포켓몬 수 */
const TEAM_MAX = 6;

type StartHandler = (left: TeamPick, right: TeamPick) => Promise<void>;
/** [기술시연] 을 눌렀을 때: 누른 쪽, 상대 쪽, 기술 */
type DemoHandler = (user: Pick, target: Pick, move: MoveDef) => void;

const MOVE_SLOTS = 4;
const CATEGORY_LABELS: Record<Category, string> = {
  Physical: '물리',
  Special: '특수',
  Status: '변화',
};
const CATEGORY_HINTS: Record<Category, string> = {
  Physical: '물리 기술: 공격 능력치로 때립니다 (접촉기는 붙어서, 비접촉기는 떨어져서)',
  Special: '특수 기술: 특수공격 능력치로 때립니다 (접촉기는 붙어서, 비접촉기는 떨어져서)',
  Status: '변화기: 능력치를 바꾸거나 상태이상을 겁니다',
};
const RANGE_LABELS = { melee: '근거리', ranged: '원거리' };
type TabId = 'pokemon' | 'stats' | 'moves' | 'item' | 'tactics';
const TABS: Array<[TabId, string]> = [
  ['pokemon', '포켓몬'],
  ['stats', '능력치'],
  ['moves', '기술'],
  ['item', '도구'],
  ['tactics', '작전'],
];
// 시작 기술(opener)은 축이 아니라 따로 고른다 (개발 모드 선택 화면에는 없다)
type TacticAxis = Exclude<keyof Tactics, 'opener' | 'autoMega'>;
const TACTIC_AXIS_ORDER: TacticAxis[] = ['range', 'moves', 'stance'];

/** portraitUrl 이 실제로 가리키는 얼굴 그림이 있는지 (없으면 '?' 자리를 그린다) */
function hasPortrait(entry: RosterEntry, shiny: boolean, female: boolean): boolean {
  if (female && shiny && entry.femaleShiny?.portrait) return true;
  if (female && entry.female?.portrait) return true;
  if (shiny && entry.shiny?.portrait) return true;
  return entry.portrait;
}

function portrait(entry: RosterEntry, lazy: boolean, shiny = false, female = false): HTMLElement {
  if (!hasPortrait(entry, shiny, female)) return el('span', 'portrait portrait-empty', '?');
  const img = el('img', 'portrait');
  if (lazy) img.loading = 'lazy';
  img.alt = '';
  img.src = portraitUrl(entry, shiny, female);
  img.classList.toggle('shiny', shiny);
  return img;
}

/** 만들어 둔 얼굴 그림을 이로치/일반·암컷/수컷으로 바꾼다. 그림이 없으면 그대로 둔다. */
function setFace(element: HTMLElement | null, entry: RosterEntry, shiny: boolean, female = false): void {
  const img = element instanceof HTMLImageElement ? element : element?.querySelector('img');
  if (!img) return;
  img.src = portraitUrl(entry, shiny, female);
  img.classList.toggle('shiny', shiny);
}

export function typeBadge(type: string): HTMLElement {
  const info = DATA.types[type];
  const badge = el('span', 'type-badge', info?.ko ?? type);
  badge.style.background = info?.color ?? '#666';
  return badge;
}

function numberInput(min: number, max: number, label: string): HTMLInputElement {
  const input = el('input', 'num');
  input.type = 'number';
  input.min = String(min);
  input.max = String(max);
  input.setAttribute('aria-label', label);
  return input;
}

function clampInt(text: string, min: number, max: number): number {
  const value = Math.floor(Number(text));
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

function natureLabel(nature: (typeof NATURES)[number]): string {
  if (!nature.up || !nature.down) return `${nature.ko} (무보정)`;
  return `${nature.ko} (${STAT_LABELS[nature.up]}↑ ${STAT_LABELS[nature.down]}↓)`;
}

/** "접촉 · 근거리 · 위력 90 · 명중 100 · PP 15 · 쿨타임 5.8초" */
function moveNumbers(move: MoveDef): string {
  const parts: string[] = [];
  if (move.category !== 'Status') {
    // 사거리는 접촉 여부를 따르지만 개발자 모드에서 따로 정했을 수 있어서 둘 다 적는다.
    parts.push(move.contact === 'contact' ? '접촉' : '비접촉', RANGE_LABELS[moveRange(move)]);
    const power =
      move.fixedDamage === 'level'
        ? '레벨만큼'
        : move.fixedDamage !== null
          ? `고정 ${move.fixedDamage}`
          : move.counter !== null
            ? '되돌려줌'
            : move.damageKind === 'halfTargetHp' || move.damageKind === 'endeavor'
              ? 'HP 비례'
              : move.damageKind === 'psywave'
                ? '레벨 비례'
                : move.damageKind === 'userHp'
                  ? '내 HP 만큼'
                  : move.powerKind !== null
                    ? '가변'
                    : String(move.power || '—');
    // 일격기는 위력 0 이 아니라 "맞으면 기절" 이라 위력 대신 그렇게 적는다.
    parts.push(move.ohko ? '일격기' : `위력 ${power}`);
  }
  parts.push(`명중 ${move.accuracy ?? '필중'}`);
  parts.push(`PP ${move.pp}`);
  // 변화기는 시전이 오래 걸린다 (그동안 공격을 맞으면 끊긴다). 시전 대기 + 발동 시간.
  if (move.category === 'Status') {
    parts.push(`시전 ${((chargeTicksOf(move) + moveWindup(move)) / 60).toFixed(1)}초`);
  }
  parts.push(`쿨타임 ${(moveCooldown(move) / 60).toFixed(1)}초`);
  // (효과의 내용과 수치는 아래 설명 줄에 문장으로 나온다: game/moveText.ts)
  return parts.join(' · ');
}

/** 한쪽 진영의 포켓몬 선택 + 능력치 + 기술 설정 패널 */
class SidePanel {
  readonly root: HTMLElement;
  /** 이 쪽의 팀. 탭들은 그중 지금 고른 칸(current)의 포켓몬을 편집한다 */
  private members: Pick[];
  private current = 0;
  /** 교체를 누가 정하는지와, 쓰러진 뒤 자동으로 내보낼지, 메가진화를 누가 정하는지 */
  private control: Control;
  private autoSend = false;
  private mega: MegaMode = 'select';
  private readonly teamBar = el('div', 'team-bar');

  /** 지금 편집 중인 포켓몬 */
  get selected(): RosterEntry {
    return this.members[this.current].entry;
  }

  set selected(entry: RosterEntry) {
    const member = this.members[this.current];
    // 종이 바뀌면 성별을 다시 뽑는다 (무성인 종은 무성, 수컷만·암컷만인 종은 그 성별로 정해진다).
    if (member.entry !== entry) member.gender = rollGender(entry.genderRate);
    member.entry = entry;
  }

  /** 지금 편집 중인 포켓몬의 설정 */
  get build(): Build {
    return this.members[this.current].build;
  }

  set build(build: Build) {
    this.members[this.current].build = build;
  }

  /** 지금 편집 중인 포켓몬의 이로치 여부 */
  get shiny(): boolean {
    return this.members[this.current].shiny;
  }

  set shiny(shiny: boolean) {
    this.members[this.current].shiny = shiny;
  }

  /** 지금 편집 중인 포켓몬의 성별 (성별 그림이 있는 포켓몬은 그림도 이 값을 따른다) */
  get gender(): Gender {
    return this.members[this.current].gender;
  }

  set gender(gender: Gender) {
    this.members[this.current].gender = gender;
  }

  /** 항목 키 -> 목록 항목 (이로치 표시를 되돌릴 때 얼굴 그림을 만들려고 둔다) */
  private readonly byKey: Map<string, RosterEntry>;
  /** 지금 목록 칸에 걸어 둔 얼굴 (항목 키 -> '이로치|성별'). 달라진 칸만 다시 그린다 */
  private readonly cellFaces = new Map<string, string>();
  /** 지금 카드에 걸린 얼굴 그림 (이로치를 켜고 끌 때 자리에서 바꾼다) */
  private cardFace: HTMLElement | null = null;

  private readonly card = el('div', 'pick-card');
  private readonly cells = new Map<string, HTMLButtonElement>();
  private readonly empty = el('p', 'list-empty', '검색 결과가 없습니다');
  private readonly tabButtons = new Map<TabId, HTMLButtonElement>();
  private readonly tabBodies = new Map<TabId, HTMLElement>();

  // 능력치 탭
  private readonly level = numberInput(LEVEL_MIN, LEVEL_MAX, '레벨');
  private readonly friendship = numberInput(FRIENDSHIP_MIN, FRIENDSHIP_MAX, '친밀도');
  private readonly nature = el('select', 'nature');
  private readonly ability = el('select', 'nature');
  private readonly abilityDesc = el('p', 'ability-desc');
  private readonly baseInputs = new Map<StatKey, HTMLInputElement>();
  private readonly evInputs = new Map<StatKey, HTMLInputElement>();
  private readonly outputs = new Map<StatKey, HTMLElement>();
  private readonly evTotal = el('span', 'ev-total');
  private readonly derived = el('div', 'derived');

  // 기술 탭
  /** 기술 슬롯 4칸. 빈 칸은 null */
  private slots: Array<string | null> = [];
  private activeSlot = 0;
  private readonly slotBar = el('div', 'move-slots');
  private readonly moveList = el('div', 'move-list');
  private readonly moveRows = new Map<string, HTMLElement>();
  private readonly moveEmpty = el('p', 'list-empty', '조건에 맞는 기술이 없습니다');
  private moveQuery = '';
  private moveCategory: Category | null = null;

  // 도구 탭
  private readonly itemList = el('div', 'move-list');
  /** 도구 ID → 줄. '' 는 '없음' */
  private readonly itemRows = new Map<string, HTMLElement>();
  /** 메가스톤 ID → '이 포켓몬은 메가진화할 수 없음' 표시 (고른 포켓몬에 따라 보였다 숨겼다 한다) */
  private readonly stoneTags = new Map<string, HTMLElement>();
  private readonly itemEmpty = el('p', 'list-empty', '조건에 맞는 도구가 없습니다');
  private itemQuery = '';
  private itemChampionsOnly = false;

  // 작전 탭
  /** "축:선택지" → 버튼 */
  private readonly tacticButtons = new Map<string, HTMLButtonElement>();
  private readonly tacticHints = new Map<TacticAxis, HTMLElement>();

  constructor(
    sideClass: string,
    private readonly label: string,
    private readonly roster: RosterEntry[],
    /** 메가스톤 id -> 메가진화한 모습 (메가스톤 줄의 설명과 '메가진화할 수 없음' 표시에 쓴다) */
    private readonly megaForms: Record<string, MegaForm>,
    initial: RosterEntry,
    control: Control,
    private readonly onDemo: (panel: SidePanel, move: MoveDef) => void,
  ) {
    this.members = [
      { entry: initial, build: defaultBuild(initial), shiny: false, gender: rollGender(initial.genderRate) },
    ];
    this.byKey = new Map(roster.map((entry) => [entry.key, entry]));
    this.control = control;
    this.root = el('section', `side ${sideClass}`);

    const header = el('div', 'side-header');
    header.append(el('h2', 'side-label', label));
    const random = el('button', 'btn-small', '랜덤');
    random.type = 'button';
    random.addEventListener('click', () => this.pickRandom());
    header.append(random);

    const tabBar = el('div', 'tabs');
    tabBar.setAttribute('role', 'tablist');
    for (const [id, text] of TABS) {
      const button = el('button', 'tab', text);
      button.type = 'button';
      button.setAttribute('role', 'tab');
      button.addEventListener('click', () => this.showTab(id));
      this.tabButtons.set(id, button);
      tabBar.append(button);
    }
    this.tabBodies.set('pokemon', this.buildPokemonTab());
    this.tabBodies.set('stats', this.buildStatsTab());
    this.tabBodies.set('moves', this.buildMovesTab());
    this.tabBodies.set('item', this.buildItemTab());
    this.tabBodies.set('tactics', this.buildTacticsTab());

    this.root.append(header, this.teamBar, this.buildTeamOptions(), this.card, tabBar, ...this.tabBodies.values());
    this.refreshTactics();
    this.select(initial);
    this.showTab('pokemon');
  }

  // ---- 팀 ----

  /** 교체 방식: 누가 교체를 정하는지와, 쓰러진 뒤 자동으로 내보낼지 */
  private buildTeamOptions(): HTMLElement {
    const row = el('div', 'team-options');
    row.append(el('span', 'team-options-label', '교체'));
    const group = el('div', 'segmented');
    const auto = el('label', 'team-auto');
    const check = el('input', '');
    check.type = 'checkbox';
    check.checked = this.autoSend;
    const buttons: HTMLButtonElement[] = [];
    const sync = (): void => {
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.control === this.control)));
      // 자동 선출은 직접 조작할 때만 뜻이 있다 (AI 는 늘 알아서 내보낸다).
      check.disabled = this.control !== 'manual';
      auto.classList.toggle('disabled', check.disabled);
      // 메가진화도 AI 가 교체를 맡았으면 AI 가 정한다 (선택은 고를 수 없다).
      const ai = this.control === 'ai';
      const mode = ai ? 'auto' : this.mega;
      megaButtons.forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.control === mode));
        b.disabled = ai;
      });
      megaRow.classList.toggle('disabled', ai);
    };
    for (const [control, text, hint] of [
      ['manual', '직접', '배틀 화면 옆줄의 얼굴 아이콘을 필드로 끌어다 놓거나 숫자 키로 직접 교체합니다'],
      ['ai', 'AI', 'AI 가 상대의 타입과 지금까지 본 기술로 상성을 따져 교체합니다'],
    ] as const) {
      const button = el('button', 'segment', text);
      button.type = 'button';
      button.title = hint;
      button.dataset.control = control;
      button.addEventListener('click', () => {
        this.control = control;
        sync();
      });
      buttons.push(button);
      group.append(button);
    }
    check.addEventListener('change', () => (this.autoSend = check.checked));
    auto.title =
      '켜면 포켓몬이 쓰러지거나 기술(유턴 등)로 나갈 때, 고르지 않고 상대와 상성이 가장 좋은 포켓몬이 바로 나옵니다';
    auto.append(check, el('span', '', '쓰러지면 자동 선출'));
    row.append(group, auto);

    // 메가진화: 지닌 메가스톤으로 배틀 중 한 번 메가진화한다. 한 배틀에 팀의 한 마리만 할 수 있다.
    const megaRow = el('div', 'team-options');
    megaRow.append(el('span', 'team-options-label', '메가진화'));
    const megaGroup = el('div', 'segmented');
    const megaButtons: HTMLButtonElement[] = [];
    for (const [mode, text, hint] of [
      ['select', '선택', '배틀 화면 왼쪽의 메가진화 아이콘을 눌러 직접 메가진화합니다'],
      [
        'auto',
        '자동',
        'AI 가 정합니다: 포켓몬이 나오면 곧바로 메가진화하고, 메가진화한 모습이 상대에게 더 아프게 맞으면서 되받을 이점도 없을 때만 아낍니다',
      ],
    ] as const) {
      const button = el('button', 'segment', text);
      button.type = 'button';
      button.title = hint;
      button.dataset.control = mode;
      button.addEventListener('click', () => {
        this.mega = mode;
        sync();
      });
      megaButtons.push(button);
      megaGroup.append(button);
    }
    const megaNote = el('span', 'team-options-label', '팀의 한 마리만');
    megaNote.title = '한 배틀에서 팀의 한 마리만 메가진화할 수 있습니다';
    megaRow.append(megaGroup, megaNote);

    const box = el('div', 'team-options-list');
    box.append(row, megaRow);
    sync();
    return box;
  }

  /** 팀 칸들을 다시 그린다. 칸을 누르면 그 포켓몬을 편집하고, × 로 빼고, + 로 추가한다. */
  private renderTeam(): void {
    this.refreshStoneTags();
    this.teamBar.replaceChildren();
    this.members.forEach((member, i) => {
      const slot = el('div', 'team-slot');
      slot.classList.toggle('active', i === this.current);
      const pick = el('button', 'team-slot-pick', `${i + 1}. ${member.entry.ko}`);
      pick.type = 'button';
      pick.title =
        i === 0 ? '배틀이 시작될 때 먼저 나오는 포켓몬입니다' : '눌러서 이 포켓몬의 설정을 고칩니다';
      if (member.shiny) {
        pick.title += ' · 이로치로 나옵니다 ★';
        pick.append(el('span', 'team-slot-shiny', '★'));
      }
      if (member.gender !== 'none') {
        pick.title += ` · ${GENDER_LABELS[member.gender]}`;
        pick.append(el('span', `team-slot-gender ${member.gender}`, GENDER_SYMBOLS[member.gender]));
      }
      pick.addEventListener('click', () => this.showMember(i));
      slot.append(pick);
      if (this.members.length > 1) {
        const remove = el('button', 'team-slot-clear', '×');
        remove.type = 'button';
        remove.setAttribute('aria-label', `${member.entry.ko} 빼기`);
        remove.addEventListener('click', () => this.removeMember(i));
        slot.append(remove);
      }
      this.teamBar.append(slot);
    });
    if (this.members.length < TEAM_MAX) {
      const add = el('button', 'team-add', '+ 추가');
      add.type = 'button';
      add.title = `팀에 포켓몬을 추가합니다 (최대 ${TEAM_MAX}마리)`;
      add.addEventListener('click', () => this.addMember());
      this.teamBar.append(add);
    }
  }

  /** 팀의 index 번째 포켓몬을 편집 대상으로 삼고, 탭들에 그 설정을 다시 채운다. */
  private showMember(index: number): void {
    this.cells.get(this.selected.key)?.classList.remove('selected');
    this.current = index;
    const entry = this.selected;
    this.cells.get(entry.key)?.classList.add('selected');
    this.fillAbilities(entry);
    this.refreshInputs();
    this.setMoves(this.build.moves);
    this.rebuildMoveList();
    this.setItem(this.build.item);
    this.refreshTactics();
    this.renderTeam();
  }

  /** 팀에 포켓몬을 하나 더한다. 아직 팀에 없는 포켓몬 중 목록의 첫 번째로 넣고, 포켓몬 탭에서 바꿀 수 있다. */
  private addMember(): void {
    if (this.members.length >= TEAM_MAX) return;
    const taken = new Set(this.members.map((member) => member.entry.key));
    const pool = this.roster.filter((entry) => entry.available);
    const entry = pool.find((candidate) => !taken.has(candidate.key)) ?? pool[0];
    this.members.push({ entry, build: defaultBuild(entry), shiny: false, gender: rollGender(entry.genderRate) });
    this.showMember(this.members.length - 1);
    this.showTab('pokemon');
    this.cells.get(entry.key)?.scrollIntoView({ block: 'center' });
  }

  private removeMember(index: number): void {
    if (this.members.length <= 1) return;
    // 지우기 전에 지금 강조된 칸의 표시를 내린다 (번호가 밀리기 때문이다).
    this.cells.get(this.selected.key)?.classList.remove('selected');
    this.members.splice(index, 1);
    const next = Math.min(this.current > index ? this.current - 1 : this.current, this.members.length - 1);
    this.current = next;
    this.showMember(next);
    this.refreshMemberFaces();
  }

  /**
   * 목록 칸의 얼굴을 팀의 이로치·성별 설정에 맞춘다. 설정이 바뀌거나 팀에 넣고 뺄 때 부른다.
   * 바뀐 칸만 손댄다 (1082칸을 매번 다시 그리지 않는다).
   */
  private refreshMemberFaces(): void {
    const wanted = new Map(this.members.map((member) => [member.entry.key, `${member.shiny}|${member.gender}`]));
    for (const [key, want] of wanted) {
      const cell = this.cells.get(key);
      if (!cell || this.cellFaces.get(key) === want) continue;
      const [shiny, gender] = want.split('|');
      setFace(cell, this.byKey.get(key)!, shiny === 'true', gender === 'female');
      this.cellFaces.set(key, want);
    }
    // 팀에서 빠진 포켓몬의 칸은 기본 얼굴로 돌린다.
    for (const key of [...this.cellFaces.keys()]) {
      if (wanted.has(key)) continue;
      const cell = this.cells.get(key);
      if (cell) setFace(cell, this.byKey.get(key)!, false, false);
      this.cellFaces.delete(key);
    }
  }

  /** 이 포켓몬이 가질 수 있는 특성으로 선택 칸을 채운다. */
  private fillAbilities(entry: RosterEntry): void {
    this.ability.replaceChildren(
      ...entry.abilities.map(({ id, slot }) => {
        const name = DATA.abilities[id]?.ko ?? id;
        const tags = [
          ...(slot === 'H' ? ['숨겨진 특성'] : []),
          ...(abilityStatus(id).implemented ? [] : ['효과 없음']),
        ];
        const option = el('option', '', tags.length > 0 ? `${name} (${tags.join(', ')})` : name);
        option.value = id;
        return option;
      }),
    );
    this.ability.disabled = entry.abilities.length === 0;
  }

  private showTab(id: TabId): void {
    for (const [tab, button] of this.tabButtons) {
      button.setAttribute('aria-selected', String(tab === id));
      this.tabBodies.get(tab)!.hidden = tab !== id;
    }
  }

  // ---- 포켓몬 탭 ----

  private buildPokemonTab(): HTMLElement {
    const body = el('div', 'tab-body');
    const search = el('input', 'search');
    search.type = 'search';
    search.placeholder = '번호 · 이름 검색';
    search.setAttribute('aria-label', `${this.label} 포켓몬 검색`);
    search.addEventListener('input', () => this.filterPokemon(search.value));

    const grid = el('div', 'pick-grid');
    for (const entry of this.roster) {
      const cell = el('button', 'cell');
      cell.type = 'button';
      cell.title = `${entry.no} ${entry.ko} (${entry.en})`;
      cell.append(portrait(entry, true), el('span', 'cell-name', entry.ko));
      if (entry.available) {
        cell.addEventListener('click', () => this.select(entry));
      } else {
        cell.disabled = true;
        cell.title += ' - 스프라이트가 없어 출전할 수 없습니다';
      }
      this.cells.set(entry.key, cell);
      grid.append(cell);
    }
    this.empty.hidden = true;
    grid.append(this.empty);
    body.append(search, grid);
    return body;
  }

  private filterPokemon(query: string): void {
    const q = query.trim().toLowerCase();
    let shown = 0;
    for (const entry of this.roster) {
      const match =
        q === '' ||
        entry.no.includes(q) ||
        entry.ko.toLowerCase().includes(q) ||
        entry.en.toLowerCase().includes(q);
      this.cells.get(entry.key)!.hidden = !match;
      if (match) shown++;
    }
    this.empty.hidden = shown > 0;
  }

  private pickRandom(): void {
    const pool = this.roster.filter((entry) => entry.available);
    const entry = pool[Math.floor(Math.random() * pool.length)];
    this.select(entry);
    this.cells.get(entry.key)?.scrollIntoView({ block: 'center' });
  }

  /** 포켓몬을 바꾼다. 종족값과 기술은 그 포켓몬의 기본값으로 돌아가고 레벨·성격·노력치는 유지된다. */
  select(entry: RosterEntry): void {
    this.cells.get(this.selected.key)?.classList.remove('selected');
    this.selected = entry;
    // 이로치 스프라이트가 없는 포켓몬으로 바꾸면 이로치 표시를 내린다.
    if (entry.shiny === null) this.shiny = false;
    this.cells.get(entry.key)?.classList.add('selected');

    this.build.base = baseStatsOf(entry);
    // 특성은 포켓몬마다 달라서 그 포켓몬의 기본 특성으로 돌아간다.
    this.build.ability = entry.abilities[0]?.id ?? null;
    this.fillAbilities(entry);
    this.refreshInputs();
    this.setMoves(defaultMoves(entry, this.build.base.atk, this.build.base.spa));
    this.rebuildMoveList();
    this.renderTeam();
    this.refreshMemberFaces();
  }

  // ---- 능력치 탭 ----

  private buildStatsTab(): HTMLElement {
    const body = el('div', 'tab-body settings');

    const row = el('div', 'settings-row');
    const levelField = el('label', 'field', '레벨');
    this.level.addEventListener('input', () => {
      this.build.level = clampInt(this.level.value, LEVEL_MIN, LEVEL_MAX);
      this.refreshStats();
    });
    this.level.addEventListener('change', () => (this.level.value = String(this.build.level)));
    levelField.append(this.level);

    // 친밀도: 은혜갚기·화풀이의 위력을 정한다 (0~255, 기본 255).
    const friendshipField = el('label', 'field', '친밀도');
    this.friendship.title = '은혜갚기는 친밀도가 높을수록, 화풀이는 낮을수록 세진다 (0~255)';
    this.friendship.addEventListener('input', () => {
      this.build.friendship = clampInt(this.friendship.value, FRIENDSHIP_MIN, FRIENDSHIP_MAX);
    });
    this.friendship.addEventListener('change', () => {
      this.friendship.value = String(this.build.friendship);
    });
    friendshipField.append(this.friendship);

    const natureField = el('label', 'field', '성격');
    for (const nature of NATURES) {
      const option = el('option', '', natureLabel(nature));
      option.value = nature.id;
      this.nature.append(option);
    }
    this.nature.addEventListener('change', () => {
      this.build.nature = this.nature.value;
      this.refreshStats();
    });
    natureField.append(this.nature);
    row.append(levelField, natureField, friendshipField);

    // 특성: 효과는 game/abilities.ts 에 있고, 이 게임에 없는 요소에 기대는 특성은 효과가 없다.
    const abilityRow = el('div', 'settings-row');
    const abilityField = el('label', 'field', '특성');
    this.ability.setAttribute('aria-label', `${this.label} 특성`);
    this.ability.addEventListener('change', () => {
      this.build.ability = this.ability.value || null;
      this.refreshAbility();
    });
    abilityField.append(this.ability);
    abilityRow.append(abilityField);

    const table = el('div', 'stat-table');
    table.append(el('span', 'stat-head'));
    for (const key of STAT_KEYS) table.append(el('span', 'stat-head', STAT_LABELS[key]));

    table.append(el('span', 'stat-row-label', '종족값'));
    for (const key of STAT_KEYS) {
      const input = numberInput(BASE_MIN, BASE_MAX, `${this.label} ${STAT_LABELS[key]} 종족값`);
      input.addEventListener('input', () => {
        this.build.base[key] = clampInt(input.value, BASE_MIN, BASE_MAX);
        this.refreshStats();
      });
      input.addEventListener('change', () => (input.value = String(this.build.base[key])));
      this.baseInputs.set(key, input);
      table.append(input);
    }

    table.append(el('span', 'stat-row-label', '노력치'));
    for (const key of STAT_KEYS) {
      const input = numberInput(0, EV_MAX_PER_STAT, `${this.label} ${STAT_LABELS[key]} 노력치`);
      input.step = '4';
      input.addEventListener('input', () => {
        // 한 능력치 252, 여섯 개 합계 510 을 넘지 못한다.
        const others = this.evSum() - this.build.ev[key];
        const max = Math.min(EV_MAX_PER_STAT, EV_MAX_TOTAL - others);
        this.build.ev[key] = clampInt(input.value, 0, max);
        this.refreshStats();
      });
      input.addEventListener('change', () => (input.value = String(this.build.ev[key])));
      this.evInputs.set(key, input);
      table.append(input);
    }

    table.append(el('span', 'stat-row-label', '능력치'));
    for (const key of STAT_KEYS) {
      const output = el('output', 'stat-out');
      this.outputs.set(key, output);
      table.append(output);
    }

    const footer = el('div', 'settings-footer');
    const reset = el('button', 'btn-small', '초기화');
    reset.type = 'button';
    reset.title =
      '레벨 50, 친밀도 255, 무보정 성격, 노력치 0, 원래 종족값, 기본 특성으로 되돌립니다 (기술과 작전은 그대로)';
    reset.addEventListener('click', () => {
      this.build = {
        ...defaultBuild(this.selected),
        moves: this.build.moves,
        item: this.build.item,
        tactics: this.build.tactics,
      };
      this.refreshInputs();
    });
    footer.append(this.evTotal, reset);

    this.derived.title = '스피드가 높을수록 빨리 움직이고 기술 모션이 빨라집니다';
    body.append(row, abilityRow, this.abilityDesc, table, this.derived, footer);
    return body;
  }

  /** 고른 특성을 선택 칸에 맞추고 그 설명을 보여 준다. */
  private refreshAbility(): void {
    const id = this.build.ability;
    this.ability.value = id ?? '';
    const info = id ? DATA.abilities[id] : undefined;
    if (!id || !info) {
      this.abilityDesc.textContent = '특성 데이터가 없는 포켓몬입니다';
      return;
    }
    // 구현한 특성은 이 게임의 실제 동작과 수치로 적은 설명을, 아닌 특성은 원작 설명과 효과가 없는 이유를 보여 준다.
    const { implemented, reason } = abilityStatus(id);
    this.abilityDesc.textContent = implemented
      ? (abilityDescription(id) ?? info.koDesc)
      : `${info.koDesc} ※ 이 게임에서는 효과가 없습니다 (${reason}).`;
    this.abilityDesc.classList.toggle('unimplemented', !implemented);
  }

  private evSum(): number {
    return STAT_KEYS.reduce((sum, key) => sum + this.build.ev[key], 0);
  }

  /** 설정 값을 입력칸에 다시 써넣는다. */
  private refreshInputs(): void {
    this.level.value = String(this.build.level);
    this.friendship.value = String(this.build.friendship);
    this.nature.value = this.build.nature;
    this.refreshAbility();
    for (const key of STAT_KEYS) {
      this.baseInputs.get(key)!.value = String(this.build.base[key]);
      this.evInputs.get(key)!.value = String(this.build.ev[key]);
    }
    this.refreshStats();
  }

  /** 계산된 능력치와 강조 표시를 갱신한다. */
  private refreshStats(): void {
    const stats = calcStats(this.selected, this.build);
    const nature = NATURES.find((n) => n.id === this.build.nature);
    for (const key of STAT_KEYS) {
      const output = this.outputs.get(key)!;
      output.textContent = String(stats[key]);
      output.classList.toggle('stat-up', nature?.up === key);
      output.classList.toggle('stat-down', nature?.down === key);
    }
    this.evTotal.textContent = `노력치 합계 ${this.evSum()} / ${EV_MAX_TOTAL}`;

    const move = moveSpeedOf(stats.spe, this.build.level);
    const { windup } = attackTimingOf(stats.spe, this.build.level);
    this.derived.textContent = `스피드 효과: 이동 속도 ${move.toFixed(2)} · 기술 선딜 ${(windup / 60).toFixed(2)}초`;
  }

  // ---- 기술 탭 ----

  private buildMovesTab(): HTMLElement {
    const body = el('div', 'tab-body');

    const filters = el('div', 'move-filters');
    const search = el('input', 'search');
    search.type = 'search';
    search.placeholder = '기술 이름 · 타입 검색';
    search.setAttribute('aria-label', `${this.label} 기술 검색`);
    search.addEventListener('input', () => {
      this.moveQuery = search.value.trim().toLowerCase();
      this.filterMoves();
    });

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
      if (category) button.title = CATEGORY_HINTS[category];
      button.setAttribute('aria-pressed', String(category === null));
      button.addEventListener('click', () => {
        this.moveCategory = category;
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
        this.filterMoves();
      });
      buttons.push(button);
      categories.append(button);
    }
    filters.append(search, categories);

    body.append(this.slotBar, filters, this.moveList);
    return body;
  }

  /** 기술 슬롯을 통째로 바꾼다. */
  private setMoves(ids: string[]): void {
    const usable = ids.filter((id) => id !== STRUGGLE_ID && DATA.moves[id]?.usable);
    this.slots = Array.from({ length: MOVE_SLOTS }, (_, i) => usable[i] ?? null);
    const firstEmpty = this.slots.indexOf(null);
    this.activeSlot = firstEmpty === -1 ? 0 : firstEmpty;
    this.movesChanged();
  }

  /** 지금 고른 슬롯에 기술을 넣는다. 이미 다른 칸에 있던 기술이면 옮긴다. */
  private assignMove(move: MoveDef): void {
    const existing = this.slots.indexOf(move.id);
    if (existing === this.activeSlot) return;
    if (existing !== -1) this.slots[existing] = null;
    this.slots[this.activeSlot] = move.id;
    // 다음 빈 칸으로 넘어간다.
    const nextEmpty = this.slots.indexOf(null);
    if (nextEmpty !== -1) this.activeSlot = nextEmpty;
    this.movesChanged();
  }

  private movesChanged(): void {
    this.build.moves = this.slots.filter((id): id is string => id !== null);
    this.renderSlots();
    this.renderCard();
    for (const [id, row] of this.moveRows) row.classList.toggle('selected', this.slots.includes(id));
  }

  private renderSlots(): void {
    this.slotBar.replaceChildren();
    this.slots.forEach((id, i) => {
      const move = id ? DATA.moves[id] : null;
      const slot = el('div', 'move-slot');
      slot.classList.toggle('active', i === this.activeSlot);
      if (move) slot.style.setProperty('--type', DATA.types[move.type]?.color ?? '#666');

      const pick = el('button', 'move-slot-pick', move ? move.ko : `기술 ${i + 1} (비어 있음)`);
      pick.type = 'button';
      pick.title = move
        ? `${move.ko}: 이 칸을 고른 뒤 아래 목록에서 기술을 누르면 바뀝니다`
        : '이 칸을 고른 뒤 아래 목록에서 기술을 누르세요';
      pick.addEventListener('click', () => {
        this.activeSlot = i;
        this.renderSlots();
      });
      slot.append(pick);

      if (move) {
        const clear = el('button', 'move-slot-clear', '×');
        clear.type = 'button';
        clear.setAttribute('aria-label', `${move.ko} 빼기`);
        clear.addEventListener('click', () => {
          this.slots[i] = null;
          this.activeSlot = i;
          this.movesChanged();
        });
        slot.append(clear);
      }
      this.slotBar.append(slot);
    });
  }

  /** 지금 포켓몬이 배울 수 있는 기술 목록을 다시 만든다. */
  private rebuildMoveList(): void {
    this.moveRows.clear();
    this.moveList.replaceChildren();
    for (const move of learnableMoves(this.selected)) {
      if (move.id === STRUGGLE_ID) continue;
      const row = el('div', 'move-row');
      row.classList.toggle('unusable', !move.usable);
      row.classList.toggle('selected', this.slots.includes(move.id));

      const main = el('button', 'move-main');
      main.type = 'button';
      const title = el('div', 'move-title');
      const category = el('span', `move-category cat-${move.category.toLowerCase()}`);
      category.textContent = CATEGORY_LABELS[move.category];
      category.title = CATEGORY_HINTS[move.category];
      title.append(typeBadge(move.type), category, el('span', 'move-name', move.ko));
      if (!move.usable) title.append(el('span', 'move-tag', '미구현'));
      else if (move.doublesOnly) title.append(el('span', 'move-tag', '더블 전용'));
      else if (move.partial) title.append(el('span', 'move-tag', '부가효과 일부 미구현'));
      main.append(
        title,
        el('div', 'move-numbers', moveNumbers(move)),
        el('div', 'move-desc', moveDescription(move)),
      );
      row.append(main);

      if (move.usable) {
        main.addEventListener('click', () => this.assignMove(move));
        const demo = el('button', 'btn-demo', '기술시연');
        demo.type = 'button';
        demo.title = `${move.ko}의 모션과 이펙트를 미리 봅니다`;
        demo.addEventListener('click', () => this.onDemo(this, move));
        row.append(demo);
      } else {
        main.disabled = true;
        main.title = '이번 버전에서 효과가 구현되지 않아 고를 수 없습니다';
      }
      this.moveRows.set(move.id, row);
      this.moveList.append(row);
    }
    this.moveList.append(this.moveEmpty);
    this.filterMoves();
  }

  private filterMoves(): void {
    let shown = 0;
    for (const [id, row] of this.moveRows) {
      const move = DATA.moves[id];
      const typeKo = DATA.types[move.type]?.ko ?? '';
      const match =
        (this.moveCategory === null || move.category === this.moveCategory) &&
        (this.moveQuery === '' ||
          move.ko.toLowerCase().includes(this.moveQuery) ||
          move.name.toLowerCase().includes(this.moveQuery) ||
          typeKo.includes(this.moveQuery));
      row.hidden = !match;
      if (match) shown++;
    }
    this.moveEmpty.hidden = shown > 0;
  }

  // ---- 선택 카드 ----

  private renderCard(): void {
    const entry = this.selected;
    const info = el('div', 'pick-info');
    // 이름 옆에 성별과 이로치 체크박스를 둔다 (무성인 종은 성별이 바뀌지 않고, 이로치가 없으면 잠긴다).
    const nameRow = el('div', 'pick-name-row');
    nameRow.append(el('div', 'pick-name', entry.ko), this.genderBadge(entry), this.shinyToggle(entry));
    const sub = el('div', 'pick-sub');
    sub.append(el('span', '', `No.${entry.no} · ${entry.en}`), ...entry.types.map(typeBadge));

    const moves = el('div', 'pick-moves');
    for (const id of this.build.moves) {
      const move = DATA.moves[id];
      const chip = el('span', 'move-chip', move.ko);
      chip.style.setProperty('--type', DATA.types[move.type]?.color ?? '#666');
      chip.title = `${DATA.types[move.type]?.ko ?? move.type} · ${CATEGORY_LABELS[move.category]}`;
      moves.append(chip);
    }
    if (this.build.moves.length === 0) {
      moves.append(el('span', 'pick-moves-empty', '기술 없음 (발버둥으로 싸웁니다)'));
    }
    info.append(nameRow, sub, moves);
    const item = this.build.item;
    if (item) {
      // 그림이 있으면 이름 앞에 아이콘이 붙는다 (없으면 아이콘 요소가 스스로 숨어 글자만 남는다).
      const line = el('div', 'pick-tactics');
      line.append(itemIconEl(item), el('span', '', `도구: ${DATA.items[item]?.ko ?? item}`));
      info.append(line);
    }
    // 기본값이 아닌 작전만 한 줄로 보여 준다.
    const tactics = tacticsLabel(this.build.tactics);
    if (tactics) info.append(el('div', 'pick-tactics', `작전: ${tactics}`));
    // 카드 오른쪽 끝의 [작전] — 아래 탭까지 내려가지 않고 바로 작전 탭을 연다.
    // 고른 작전은 이 팀원의 Build.tactics 에 남아 탭·포켓몬을 바꿔도 유지된다.
    const tacticsButton = el('button', 'btn-small pick-tactics-button', '작전');
    tacticsButton.type = 'button';
    tacticsButton.dataset.tactics = entry.key;
    tacticsButton.title = '이 포켓몬의 작전을 고칩니다 (아래 작전 탭으로 이동)';
    tacticsButton.addEventListener('click', () => {
      this.showTab('tactics');
      this.tabBodies.get('tactics')?.scrollIntoView({ block: 'nearest' });
      this.tacticButtons.get(`range:${this.build.tactics.range}`)?.focus({ preventScroll: true });
    });
    this.cardFace = portrait(entry, false, this.shiny, this.gender === 'female');
    this.card.classList.toggle('shiny', this.shiny);
    this.card.replaceChildren(this.cardFace, info, tacticsButton);
  }

  /**
   * 성별 표시. 종별 성비로 뽑혀 있고, 수컷·암컷 둘 다 될 수 있는 종은 눌러서 바꾼다
   * (무성인 종과 수컷만·암컷만인 종은 바뀌지 않는다). 성별 그림이 따로 있는 포켓몬은
   * 이 값에 따라 카드 얼굴과 배틀에 나오는 그림이 함께 바뀐다.
   */
  private genderBadge(entry: RosterEntry): HTMLElement {
    const gender = this.gender;
    const button = el('button', `gender-badge ${gender}`);
    button.type = 'button';
    button.setAttribute('aria-label', `${entry.ko} 성별`);
    button.textContent = gender === 'none' ? GENDER_LABELS.none : `${GENDER_SYMBOLS[gender]} ${GENDER_LABELS[gender]}`;
    button.disabled = !canSwitchGender(entry.genderRate);
    const rate = `성비: ${genderRateText(entry.genderRate)}`;
    button.title = button.disabled ? rate : `${rate} · 눌러서 수컷 ↔ 암컷`;
    // 성별 그림이 따로 있는 포켓몬은 눌렀을 때 그림이 바뀐다는 것도 알려 준다.
    if (hasOwnArt(entry, 'female')) button.title += ' (암컷 그림이 따로 있음)';
    button.addEventListener('click', () => {
      this.gender = nextGender(entry.genderRate, gender);
      // 카드 얼굴·팀 칸·목록 칸을 새 성별로 다시 그린다.
      this.renderCard();
      this.renderTeam();
      this.refreshMemberFaces();
    });
    return button;
  }

  /** 이로치(색이 다른 모습)로 나올지 정하는 체크박스. 이로치 스프라이트가 없으면 잠근다. */
  private shinyToggle(entry: RosterEntry): HTMLElement {
    const label = el('label', 'shiny-toggle');
    const box = el('input', 'shiny-box');
    box.type = 'checkbox';
    box.checked = this.shiny;
    box.disabled = entry.shiny === null;
    box.addEventListener('change', () => {
      this.shiny = box.checked;
      // 카드 얼굴, 목록 칸의 얼굴, 팀 칸의 ★ 를 바로 바꾼다.
      setFace(this.cardFace, entry, this.shiny, this.gender === 'female');
      this.card.classList.toggle('shiny', this.shiny);
      this.refreshMemberFaces();
      this.renderTeam();
    });
    label.append(box, el('span', 'shiny-label', '★ 이로치'));
    label.title = entry.shiny
      ? '색이 다른 이로치로 나옵니다 (초상화와 배틀 스프라이트가 이로치로 바뀝니다)'
      : '이 포켓몬은 이로치 스프라이트가 없어 고를 수 없습니다';
    label.classList.toggle('disabled', box.disabled);
    return label;
  }

  // ---- 도구 탭 ----

  /**
   * 지닐 도구를 하나 고른다 (없음이 기본). 도구는 포켓몬을 바꿔도 그대로 남는다.
   * 그림(자료/item/<도구 id>.png)이 있으면 이름 앞에 아이콘을 붙이고, 없으면 이름과 설명만 보여 준다.
   * 배틀 효과가 원래 없는 도구(진화용 도구 등)는 뺐다.
   */
  private buildItemTab(): HTMLElement {
    const body = el('div', 'tab-body');

    const filters = el('div', 'move-filters');
    const search = el('input', 'search');
    search.type = 'search';
    search.placeholder = '도구 이름 · 설명 검색';
    search.setAttribute('aria-label', `${this.label} 도구 검색`);
    search.addEventListener('input', () => {
      this.itemQuery = search.value.trim().toLowerCase();
      this.filterItems();
    });
    const scope = el('div', 'segmented');
    const buttons: HTMLButtonElement[] = [];
    for (const [only, text] of [
      [false, '전체'],
      [true, '챔피언스만'],
    ] as const) {
      const button = el('button', 'segment', text);
      button.type = 'button';
      button.title = only ? '포켓몬 챔피언스에서 쓸 수 있는 도구만 봅니다' : '';
      button.setAttribute('aria-pressed', String(!only));
      button.addEventListener('click', () => {
        this.itemChampionsOnly = only;
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
        this.filterItems();
      });
      buttons.push(button);
      scope.append(button);
    }
    filters.append(search, scope);

    const addRow = (id: string, name: string, tags: Array<string | HTMLElement>, lines: string[], usable: boolean) => {
      const row = el('div', 'move-row');
      row.classList.toggle('unusable', !usable);
      const main = el('button', 'move-main');
      main.type = 'button';
      const title = el('div', 'move-title');
      // '없음' 은 그림이 없으므로 아이콘 자리도 만들지 않는다.
      if (id) title.append(itemIconEl(id));
      title.append(el('span', 'move-name', name));
      for (const tag of tags) title.append(typeof tag === 'string' ? el('span', 'move-tag', tag) : tag);
      main.append(title, ...lines.map((line, i) => el('div', i === 0 ? 'move-desc' : 'move-numbers', line)));
      if (usable) {
        main.addEventListener('click', () => this.setItem(id || null));
      } else {
        main.disabled = true;
        main.title = '이 게임에 없는 요소에 기대는 도구라 효과가 없습니다';
      }
      row.append(main);
      this.itemRows.set(id, row);
      this.itemList.append(row);
    };

    addRow('', '없음', [], ['도구를 지니지 않습니다'], true);
    // 효과가 있는 도구를 먼저, 그 안에서는 일반 도구 → 나무열매, 이름 순으로 늘어놓는다.
    const entries = Object.entries(DATA.items)
      .map(([id, info]) => ({ id, info, status: itemStatus(id) }))
      .filter(({ status }) => status.state !== 'none')
      .sort(
        (a, b) =>
          Number(a.status.state === 'blocked') - Number(b.status.state === 'blocked') ||
          Number(a.info.kind === 'berry') - Number(b.info.kind === 'berry') ||
          a.info.ko.localeCompare(b.info.ko, 'ko'),
      );
    for (const { id, info, status } of entries) {
      const usable = status.state === 'implemented';
      const stone = info.kind === 'megaStone';
      const form = stone ? this.megaForms[id] : undefined;
      const tags: Array<string | HTMLElement> = [...(info.kind === 'berry' ? ['나무열매'] : [])];
      if (stone) tags.push('메가스톤');
      // 효과가 있는 도구는 이 게임의 실제 수치로 적은 설명을 보여 준다 (데이터의 설명은 원작 기준이라 다를 수 있다).
      const lines = [itemDescription(id) ?? info.koDesc];
      if (stone) {
        lines.push(form ? `메가진화 → ${form.form.ko}` : '이 게임에는 메가진화하는 모습이 없음');
        if (form) {
          // 지금 고른 포켓몬이 메가진화할 수 있는지는 달라지므로, 표시를 따로 갱신한다.
          const mismatch = el('span', 'move-tag', '이 포켓몬은 메가진화할 수 없음');
          mismatch.hidden = true;
          this.stoneTags.set(id, mismatch);
          tags.push(mismatch);
        }
      }
      tags.push(...(info.champions ? [] : ['챔피언스에 없음']), ...(usable ? [] : ['효과 없음']));
      if (status.note) lines.push(`효과 없음: ${status.note}`);
      addRow(id, info.ko, tags, lines, usable);
    }
    this.itemList.append(this.itemEmpty);
    this.filterItems();
    this.setItem(this.build.item);

    body.append(filters, this.itemList);
    return body;
  }

  private setItem(id: string | null): void {
    this.build.item = id;
    for (const [key, row] of this.itemRows) row.classList.toggle('selected', key === (id ?? ''));
    this.refreshStoneTags();
    this.renderCard();
  }

  /**
   * 메가스톤 줄의 '이 포켓몬은 메가진화할 수 없음' 표시를 지금 고른 포켓몬에 맞춘다.
   * (메가스톤은 포켓몬마다 맞는 것이 달라서, 편집할 포켓몬을 바꾸면 표시도 따라 바뀐다.)
   */
  private refreshStoneTags(): void {
    const key = this.selected.key;
    for (const [id, tag] of this.stoneTags) tag.hidden = this.megaForms[id]?.fromKey === key;
  }

  private filterItems(): void {
    let shown = 0;
    for (const [id, row] of this.itemRows) {
      const info = DATA.items[id];
      // '없음' 은 늘 보인다.
      const match =
        !info ||
        ((!this.itemChampionsOnly || info.champions) &&
          (this.itemQuery === '' ||
            info.ko.toLowerCase().includes(this.itemQuery) ||
            (itemDescription(id) ?? info.koDesc).toLowerCase().includes(this.itemQuery)));
      row.hidden = !match;
      if (match) shown++;
    }
    this.itemEmpty.hidden = shown > 0;
  }

  // ---- 작전 탭 ----

  /** 축마다 선택지 버튼과, 고른 선택지의 설명을 둔다. */
  private buildTacticsTab(): HTMLElement {
    const body = el('div', 'tab-body tactics');
    body.append(
      el(
        'p',
        'tactic-intro',
        '배틀 중 포켓몬이 어떻게 움직일지 정합니다. 능력치는 바뀌지 않고, 기술을 고르는 기준과 거리 두는 방식만 달라집니다.',
      ),
    );
    for (const axis of TACTIC_AXIS_ORDER) {
      const { label, options } = TACTIC_AXES[axis];
      const group = el('div', 'tactic-group');
      const buttons = el('div', 'tactic-options');
      buttons.setAttribute('role', 'group');
      buttons.setAttribute('aria-label', `${this.label} ${label}`);
      for (const option of options) {
        const button = el('button', 'tactic-option', option.label);
        button.type = 'button';
        button.title = option.hint;
        button.addEventListener('click', () => {
          // 축마다 선택지의 종류가 달라서, 축 이름으로 고른 값을 그대로 넣는다.
          (this.build.tactics as Record<TacticAxis, string>)[axis] = option.id;
          this.refreshTactics();
          this.renderCard();
        });
        this.tacticButtons.set(`${axis}:${option.id}`, button);
        buttons.append(button);
      }
      const hint = el('p', 'tactic-hint');
      this.tacticHints.set(axis, hint);
      group.append(el('h3', 'tactic-label', label), buttons, hint);
      body.append(group);
    }
    return body;
  }

  /** 고른 작전을 버튼과 설명에 반영한다. */
  private refreshTactics(): void {
    for (const axis of TACTIC_AXIS_ORDER) {
      const chosen = this.build.tactics[axis];
      for (const option of TACTIC_AXES[axis].options) {
        const pressed = option.id === chosen;
        this.tacticButtons.get(`${axis}:${option.id}`)?.setAttribute('aria-pressed', String(pressed));
        if (pressed) this.tacticHints.get(axis)!.textContent = option.hint;
      }
    }
  }

  /** 지금 편집 중인 포켓몬 (설정은 복사본). 기술시연이 쓴다. */
  pick(): Pick {
    return copyPick(this.members[this.current]);
  }

  /** 배틀에 넘길 팀 (설정은 복사본) */
  team(): TeamPick {
    return {
      members: this.members.map(copyPick),
      control: this.control,
      autoSend: this.autoSend,
      // 교체를 AI 가 맡았으면 메가진화도 AI 가 정한다.
      mega: this.control === 'ai' ? 'auto' : this.mega,
    };
  }
}

function copyPick({ entry, build, shiny, gender, friendship }: Pick): Pick {
  return {
    entry,
    shiny,
    gender,
    friendship,
    build: {
      ...build,
      base: { ...build.base },
      ev: { ...build.ev },
      moves: [...build.moves],
      tactics: { ...build.tactics },
    },
  };
}

/** 배틀 전에 양쪽 포켓몬을 고르는 화면 (캔버스 위에 덮는 DOM 오버레이) */
export class SelectScreen {
  private readonly root = el('div', 'select');
  private readonly left: SidePanel;
  private readonly right: SidePanel;
  private readonly start = el('button', 'btn-start', '배틀 시작');
  private readonly error = el('p', 'select-error');
  /** 게임 시작 바로 밑의 배틀장 한 칸: 지금 배틀장 그림과 이름을 보여 주고, 누르면 고르는 창을 연다 */
  private readonly mapCard = el('button', 'map-card');
  private readonly mapCardArt = el('img', 'map-card-art');
  private readonly mapCardName = el('span', 'map-card-name');
  /** 배틀장 고르기 창. 누르면 열리고, 고르면 닫힌다 (포켓몬 고르는 칸 위에 덮으므로 서로 건드리지 않는다) */
  private readonly mapModal = el('div', 'map-modal');
  private readonly mapChoices = el('div', 'map-modal-list');
  /** 고르는 창의 배틀장마다의 항목 (개발자 모드에서 이름을 바꾸면 refreshMaps 가 다시 적는다) */
  private readonly mapItems = new Map<
    string,
    { box: HTMLButtonElement; name: HTMLSpanElement; art: HTMLImageElement }
  >();

  /**
   * @param megaForms 메가스톤 id -> 메가진화한 모습 (도구 탭의 메가스톤 설명에 쓴다)
   * @param onPickMap 배틀장(맵)을 고를 때 알린다 (배경 그림을 갈아 끼우는 일은 부르는 쪽이 한다)
   * @param onDevTools 주면 '개발자 모드' 버튼이 생긴다 (개발 서버로 실행했을 때만 넘긴다).
   */
  constructor(
    roster: RosterEntry[],
    megaForms: Record<string, MegaForm>,
    onStart: StartHandler,
    onDemo: DemoHandler,
    onPickMap: (map: MapDef) => void,
    onDevTools?: () => void,
  ) {
    const available = roster.filter((entry) => entry.available);
    const byKey = (key: string, fallback: number) =>
      available.find((entry) => entry.key === key) ?? available[fallback % available.length];

    const demo = (panel: SidePanel, move: MoveDef): void => {
      const other = panel === this.left ? this.right : this.left;
      onDemo(panel.pick(), other.pick(), move);
    };
    // 기본은 왼쪽을 직접 교체하고 오른쪽은 AI 에게 맡긴다 (포켓몬이 한 마리씩이면 차이가 없다).
    this.left = new SidePanel('side-left', '왼쪽', roster, megaForms, byKey('0001', 0), 'manual', demo);
    this.right = new SidePanel('side-right', '오른쪽', roster, megaForms, byKey('0004', 1), 'ai', demo);

    const center = el('div', 'select-center');
    this.start.type = 'button';
    this.start.addEventListener('click', async () => {
      this.start.disabled = true;
      this.start.textContent = '불러오는 중…';
      this.error.textContent = '';
      try {
        await onStart(this.left.team(), this.right.team());
      } catch (error) {
        console.error(error);
        this.error.textContent = '포켓몬을 불러오지 못했습니다. 다른 포켓몬을 골라 보세요.';
      } finally {
        this.start.disabled = false;
        this.start.textContent = '배틀 시작';
      }
    });
    // 배틀장은 '게임 시작' 바로 밑에 한 칸만 둔다 (고르는 목록은 누르면 열리는 창에 있다).
    this.buildMapCard();
    center.append(el('div', 'vs', 'VS'), this.start, this.mapCard, this.error);

    const body = el('div', 'select-body');
    body.append(this.left.root, center, this.right.root);
    this.root.append(
      el('h1', 'select-title', 'Pokemon Battle League'),
      body,
      this.buildMapModal(onPickMap),
    );
    if (onDevTools) {
      const dev = el('button', 'btn-small btn-dev', '개발자 모드 (F2)');
      dev.type = 'button';
      dev.title = '기술마다 이펙트와 사거리, 맵마다 이동 범위와 카메라 배율을 정합니다. F2 키로도 열고 닫습니다';
      dev.addEventListener('click', onDevTools);
      this.root.append(dev);
    }
    document.body.append(this.root);
  }

  /**
   * 게임 시작 바로 밑의 배틀장 한 칸. 지금 배틀장 그림과 이름만 보여 주고, 누르면 고르는 창(openMapModal)이 열린다.
   * 포켓몬 고르는 칸은 왼쪽·오른쪽 판에 있고 이 칸은 가운데 세로줄에 있어서 서로 자리를 다투지 않는다.
   */
  private buildMapCard(): void {
    this.mapCard.type = 'button';
    this.mapCardArt.alt = '';
    this.mapCardArt.draggable = false;
    // 그림을 못 읽는 자리(맵 목록을 못 받았을 때)에서는 빈 자리를 남기지 않고 이름만 보여 준다.
    this.mapCardArt.addEventListener('error', () => {
      this.mapCardArt.hidden = true;
    });
    const nameRow = el('span', 'map-card-row');
    nameRow.append(this.mapCardName, el('span', 'map-card-caret', '▾'));
    this.mapCard.append(el('span', 'map-card-label', '배틀장'), this.mapCardArt, nameRow);
    this.mapCard.addEventListener('click', () => this.openMapModal());
  }

  /**
   * 배틀장 고르기 창. 맵 그림 한 장이 곧 배틀장이라 그 그림을 목록 칸의 그림으로 쓴다.
   * 고르면 바로 닫히고 게임 시작 밑의 한 칸이 그 배틀장으로 바뀐다.
   * 배틀장은 배틀을 시작하기 전에만 바꿀 수 있다 (배틀 중에 바꾸면 벽·시작 자리가 어긋난다) —
   * 이 화면은 배틀 중에 보이지 않으므로 자연히 그렇게 된다.
   */
  private buildMapModal(onPick: (map: MapDef) => void): HTMLElement {
    for (const map of mapList()) {
      const option = el('button', 'map-option');
      option.type = 'button';
      option.title = `${map.ko} · ${map.width}×${map.height}`;
      const art = el('img', 'map-option-art');
      // 그림 주소는 창을 처음 열 때 붙인다. 부팅 때 26장(≈51MB)을 한꺼번에 받지 않으려는 것.
      art.loading = 'lazy';
      art.alt = '';
      art.draggable = false;
      const name = el('span', 'map-option-name', map.ko);
      option.append(art, name);
      option.addEventListener('click', () => {
        onPick(map);
        this.refreshMaps();
        this.closeMapModal();
      });
      this.mapItems.set(map.key, { box: option, name, art });
      this.mapChoices.append(option);
    }

    const close = el('button', 'btn-small', '닫기');
    close.type = 'button';
    close.addEventListener('click', () => this.closeMapModal());
    const header = el('div', 'map-modal-header');
    header.append(el('h2', 'map-modal-title', '배틀장 고르기'), close);

    const panel = el('div', 'map-modal-box');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '배틀장 고르기');
    panel.append(
      header,
      this.mapChoices,
      el('p', 'map-modal-hint', '고르면 다음 배틀부터 이 배틀장에서 싸웁니다'),
    );
    this.mapModal.append(panel);
    this.mapModal.hidden = true;
    // 창 바깥을 누르거나 Esc 를 누르면 닫힌다 (포켓몬 고르던 자리로 그대로 돌아간다).
    this.mapModal.addEventListener('click', (event) => {
      if (event.target === this.mapModal) this.closeMapModal();
    });
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && !this.mapModal.hidden) this.closeMapModal();
    });
    this.refreshMaps();
    return this.mapModal;
  }

  /** 배틀장 고르기 창을 연다 (열기 전에 이름을 다시 읽어 목록을 맞추고, 그림 주소를 처음 붙인다) */
  openMapModal(): void {
    this.refreshMaps();
    for (const map of mapList()) {
      const item = this.mapItems.get(map.key);
      if (!item || item.art.hasAttribute('src')) continue;
      item.art.src = mapImageUrl(map);
    }
    this.mapModal.hidden = false;
  }

  /** 배틀장 고르기 창을 닫는다 */
  closeMapModal(): void {
    this.mapModal.hidden = true;
  }

  /**
   * 지금 고른 배틀장을 한 칸(그림·이름)과 고르는 창의 목록에 비춘다. 이름은 개발자 모드 '맵' 탭에서
   * 바꿀 수 있으므로 글자·툴팁도 여기서 다시 적는다 (개발자 모드에서 이름을 바꾸면 이 함수가 불린다).
   */
  refreshMaps(): void {
    const current = currentMap();
    this.mapCardArt.hidden = false;
    this.mapCardArt.src = mapImageUrl(current);
    this.mapCardName.textContent = current.ko;
    this.mapCard.title = `배틀장: ${current.ko} (${current.width}×${current.height}) — 누르면 목록에서 고릅니다`;
    for (const map of mapList()) {
      const item = this.mapItems.get(map.key);
      if (!item) continue;
      item.name.textContent = map.ko;
      item.box.title = `${map.ko} · ${map.width}×${map.height}`;
      item.box.classList.toggle('selected', map.key === current.key);
    }
  }

  /** 지금 양쪽에 골라 둔 포켓몬 [왼쪽, 오른쪽] */
  picks(): [Pick, Pick] {
    return [this.left.pick(), this.right.pick()];
  }

  show(): void {
    this.root.hidden = false;
  }

  hide(): void {
    // 배틀 중에 배틀장 고르기 창이 남아 있으면 안 된다 (배틀 중에는 배틀장을 바꿀 수 없다).
    this.closeMapModal();
    this.root.hidden = true;
  }
}
