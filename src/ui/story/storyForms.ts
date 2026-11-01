// 스토리 생성기 입력칸 (2026-10-25). 스텝 종류마다 고칠 칸을 만든다.
// 값이 바뀌면 바로 스텝 객체를 고치고 onChange 를 부른다 (목록 요약·더티 표시). 모양이 바뀌는 칸(종류 고르기 등)은 rerender.
import type { RosterEntry } from '../../assets/roster';
import { SOUND_CATEGORIES, sound, soundFileLabel } from '../../app/sound';
import { NATURES } from '../../game/build';
import { DATA } from '../../game/data';
import {
  DEFAULT_RULES,
  STEP_KINDS,
  type StoryCharacter,
  type StoryChoiceOption,
  type StoryCreditScene,
  type StoryDef,
  type StoryMon,
  type StoryRules,
  type StoryStep,
  type StoryStepKind,
  type StoryTrigger,
  type StoryUntil,
} from '../../app/story/storyTypes';
import { learnableMoveIds } from '../../app/story/storyData';
import { DAYS_PER_SEASON, DAYS_PER_WEEK } from '../../app/gameTime';
import { LEAGUE_FINAL_DAY } from '../../app/leagueFixtures';
import { FURNITURE } from '../../app/furnitureCatalog';
import { FREE_BATTLE_TIERS } from '../../app/freeBattle';

/** 스토리 '배경 → assets 그림' 에서 바로 고를 수 있는 그림 (자료/ui/엔딩샷 → public/assets/ui/ending) */
const SCENE_IMAGE_PRESETS: { path: string; ko: string }[] = [
  { path: 'ui/ending/aurora.webp', ko: '엔딩샷 · 오로라' },
  { path: 'ui/ending/yuri.webp', ko: '엔딩샷 · 유리' },
  { path: 'ui/ending/kyle.webp', ko: '엔딩샷 · 카일' },
  // 계절 목장 지도 (4320×1320, 화면에 맞춰 가운데가 보인다) — 엔딩 크레딧 목장 장면
  { path: 'ui/home/spring.png', ko: '목장 지도 · 봄' },
  { path: 'ui/home/summer.png', ko: '목장 지도 · 여름' },
  { path: 'ui/home/autumn.png', ko: '목장 지도 · 가을' },
  { path: 'ui/home/winter.png', ko: '목장 지도 · 겨울' },
];

/**
 * 엔딩 크레딧 기본 액자 (2026-10-28 사용자 지시): 대사 장면을 이야기 순서대로 — 시험(기본 맵) → 마을 친구 셋 →
 * 목장 이야기(봄 → 여름 → 가을 → 겨울 → 다시 봄, 계절 목장 지도) → 엔딩샷 3장(그림만). 대사는 실제 스토리에서 골랐다.
 */
const DEFAULT_CREDIT_SCENES: StoryCreditScene[] = [
  { bg: 'map', bgValue: '기본', speaker: '시험관', expression: '', name: '', text: '71점. 아슬아슬하게 합격입니다.\n축하합니다.' },
  { bg: 'map', bgValue: '마을', speaker: '오로라', expression: '', name: '', text: '{플레이어}, 축하해! 리그 트레이너가 됐다며!' },
  { bg: 'map', bgValue: '마을', speaker: '유리', expression: '', name: '', text: '...뭐, 목장 출신 치고는 제법이네.' },
  { bg: 'map', bgValue: '마을', speaker: '카일', expression: '', name: '', text: '기다려, 트레이너. 리그 결승에서 널 만날거야.' },
  { bg: 'image', bgValue: 'ui/home/spring.png', speaker: '오로라', expression: '', name: '', text: '우리 카지노 가자!' },
  { bg: 'image', bgValue: 'ui/home/spring.png', speaker: '유리', expression: '', name: '', text: '촌뜨기, 리그 준비는 잘 하고 있어?' },
  { bg: 'image', bgValue: 'ui/home/spring.png', speaker: '카일', expression: '카일2', name: '', text: '나 승급 심사에 떨어졌어.' },
  { bg: 'image', bgValue: 'ui/home/summer.png', speaker: '오로라', expression: '', name: '', text: '짜잔, 무려 포켓몬의 알을 주웠단 말씀!' },
  { bg: 'image', bgValue: 'ui/home/summer.png', speaker: '카일', expression: '', name: '', text: '그러니까 앞으로 내 목표는 체육관 제패야!' },
  { bg: 'image', bgValue: 'ui/home/autumn.png', speaker: '오로라', expression: '', name: '', text: '세상에나! 황금 잉어킹이야!' },
  { bg: 'image', bgValue: 'ui/home/autumn.png', speaker: '카일', expression: '카일2', name: '', text: '배틀에서 이기려면,\n포켓몬을 도구로 써야한다는 걸 말이야.' },
  { bg: 'image', bgValue: 'ui/home/winter.png', speaker: '오로라', expression: '기본2', name: '', text: '그게 말이야, 어제 잉어킹이 번쩍 빛나더니...\n갸라도스가 되어버렸지 뭐야!' },
  { bg: 'image', bgValue: 'ui/home/winter.png', speaker: '유리', expression: '', name: '', text: '...이제 인정할게.\n솔직히 네가 여기까지 올 거라고 생각하지 못했어.' },
  { bg: 'image', bgValue: 'ui/home/spring.png', speaker: '카일', expression: '', name: '', text: '고마워, {플레이어}.\n네 덕분에 올바른 길을 되찾은 느낌이야.' },
  { bg: 'image', bgValue: 'ui/home/spring.png', speaker: '유리', expression: '', name: '', text: '너는 내가 인정하는 유일한 트레이너야.\n챔피언이 되어 줘. {플레이어}.' },
  { bg: 'image', bgValue: 'ui/home/spring.png', speaker: '오로라', expression: '기본2', name: '', text: '{플레이어}, 난 진심으로 네가 챔피언이 될 수 있을거라고 생각해.\n기다릴게, 미래의 챔피언!' },
  { bg: 'image', bgValue: 'ui/ending/aurora.webp', speaker: '', expression: '', name: '', text: '' },
  { bg: 'image', bgValue: 'ui/ending/yuri.webp', speaker: '', expression: '', name: '', text: '' },
  { bg: 'image', bgValue: 'ui/ending/kyle.webp', speaker: '', expression: '', name: '', text: '' },
];

const CREDIT_FRAME_LABELS: Record<string, string> = {
  gold: '금색 틀',
  wood: '나무 틀',
  polaroid: '폴라로이드',
};

const emptyCreditScene = (): StoryCreditScene => ({ bg: 'map', bgValue: '마을', speaker: '', expression: '', name: '', text: '' });

/** 엔딩 크레딧 기본 글자 장면 */
const DEFAULT_CREDIT_SECTIONS: { title: string; names: string[] }[] = [
  { title: '제작', names: ['무너33'] },
  { title: '테스터', names: ['Reska', '본게', '이민경', '망치'] },
  { title: 'Special Thanks', names: ['무근깨', '행복개', '왕재덕'] },
];

const CREDIT_WALKER_LABELS: Record<string, string> = {
  all: '박스까지 전부',
  party: '목장 포켓몬만',
  none: '없음',
};

/** 글자 장면 → 입력칸 글 (장면 사이 빈 줄, 첫 줄 제목) */
function creditSectionsText(sections: readonly { title: string; names: string[] }[]): string {
  return sections.map((section) => [section.title, ...section.names].join('\n')).join('\n\n');
}

/** 입력칸 글 → 글자 장면 */
export function parseCreditSections(text: string): { title: string; names: string[] }[] {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.split('\n').map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0)
    .map(([title, ...names]) => ({ title, names }));
}
import { FLOOR_THEMES } from '../homeFacilities';
import { el } from '../dom';
import { STORY_EVENTS } from './storyCheck';

export interface FormContext {
  roster: readonly RosterEntry[];
  byKey: Map<string, RosterEntry>;
  characters: () => readonly StoryCharacter[];
  maps: () => readonly string[];
  stories: () => readonly StoryDef[];
  /** 지금 스토리의 표지 이름들 */
  labels: () => string[];
  /** 값만 바뀜 (요약·더티) */
  onChange: () => void;
  /** 칸 모양이 바뀜 (폼을 다시 그린다) */
  rerender: () => void;
}

// ---- 기본 입력 ----

export function row(label: string, control: HTMLElement, hint = ''): HTMLElement {
  const wrap = el('label', 'se-field');
  wrap.append(el('span', 'se-field-label', label), control);
  if (hint) wrap.append(el('span', 'se-field-hint', hint));
  return wrap;
}

export function textInput(value: string, onInput: (value: string) => void, placeholder = ''): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'se-input';
  input.value = value;
  input.placeholder = placeholder;
  input.spellcheck = false;
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

export function textArea(value: string, onInput: (value: string) => void, rows = 3): HTMLTextAreaElement {
  const area = document.createElement('textarea');
  area.className = 'se-input se-textarea';
  area.value = value;
  area.rows = rows;
  area.spellcheck = false;
  area.addEventListener('input', () => onInput(area.value));
  return area;
}

/** 숫자 칸. allowEmpty 면 비워서 null */
export function numberInput(
  value: number | null | undefined,
  onInput: (value: number | null) => void,
  options: { min?: number; max?: number; allowEmpty?: boolean; step?: number } = {},
): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'se-input se-number';
  if (options.min !== undefined) input.min = String(options.min);
  if (options.max !== undefined) input.max = String(options.max);
  input.step = String(options.step ?? 1);
  input.value = value === null || value === undefined ? '' : String(value);
  input.placeholder = options.allowEmpty ? '(비움)' : '';
  input.addEventListener('input', () => {
    if (input.value === '' && options.allowEmpty) onInput(null);
    else if (input.value !== '' && Number.isFinite(Number(input.value))) onInput(Number(input.value));
  });
  return input;
}

export function select(
  options: readonly { value: string; label: string }[],
  value: string,
  onChange: (value: string) => void,
): HTMLSelectElement {
  const box = document.createElement('select');
  box.className = 'se-input se-select';
  let found = false;
  for (const option of options) {
    const node = document.createElement('option');
    node.value = option.value;
    node.textContent = option.label;
    if (option.value === value) found = true;
    box.append(node);
  }
  // 목록에 없는 값(지워진 캐릭터 등)도 그대로 보이게 한다
  if (!found && value) {
    const node = document.createElement('option');
    node.value = value;
    node.textContent = `${value} (없음)`;
    box.append(node);
  }
  box.value = value;
  box.addEventListener('change', () => onChange(box.value));
  return box;
}

export function checkbox(label: string, value: boolean, onChange: (value: boolean) => void): HTMLElement {
  const wrap = el('label', 'se-check');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = value;
  input.addEventListener('change', () => onChange(input.checked));
  wrap.append(input, el('span', '', label));
  return wrap;
}

/** 여러 개 고르기 (알약 버튼) */
export function chips(
  options: readonly { value: string; label: string }[],
  selected: readonly string[],
  onChange: (values: string[]) => void,
): HTMLElement {
  const wrap = el('div', 'se-chips');
  const current = new Set(selected);
  for (const option of options) {
    const chip = el('button', `se-chip${current.has(option.value) ? ' is-on' : ''}`, option.label);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      if (current.has(option.value)) current.delete(option.value);
      else current.add(option.value);
      chip.classList.toggle('is-on', current.has(option.value));
      onChange(options.map((entry) => entry.value).filter((value) => current.has(value)));
    });
    wrap.append(chip);
  }
  return wrap;
}

/**
 * 자동 완성 목록이 붙은 칸 (포켓몬·도구·기술). 첫 낱말(id)만 값으로 쓴다.
 * 2026-10-26: 브라우저 기본 <datalist> 는 일렉트론에서 휠 스크롤·입력이 먹지 않아 직접 그린 목록으로 바꿨다.
 * 누르거나 입력하면 아래에 목록(최대 300개, 입력한 글로 거름) — 휠·↑↓·Enter·Esc, 누르면 고른다.
 */
const SEARCH_LIMIT = 300;
export function searchInput(
  value: string,
  entries: readonly { value: string; label: string }[],
  onInput: (value: string) => void,
  placeholder = '',
): HTMLElement {
  const wrap = el('span', 'se-search');
  const current = entries.find((entry) => entry.value === value);
  const input = textInput(current ? `${current.value} ${current.label}` : value, (text) => {
    onInput(text.trim().split(/\s+/)[0] ?? '');
    open(false);
  }, placeholder);
  input.autocomplete = 'off';
  const list = el('div', 'se-search-list');
  list.hidden = true;
  list.setAttribute('role', 'listbox');
  // 목록 안을 눌러도 입력칸 포커스가 빠지지 않게
  list.addEventListener('mousedown', (event) => event.preventDefault());
  let shown: { value: string; label: string }[] = [];
  let active = -1;
  const textOf = (entry: { value: string; label: string }): string => `${entry.value} ${entry.label}`;
  const paint = (): void => {
    list.replaceChildren(
      ...shown.map((entry, index) => {
        const item = el('div', `se-search-item${index === active ? ' is-active' : ''}`, textOf(entry));
        item.setAttribute('role', 'option');
        item.addEventListener('click', () => choose(entry));
        return item;
      }),
    );
    if (shown.length >= SEARCH_LIMIT) list.append(el('div', 'se-search-more', '… 더 있습니다. 글자를 더 입력해 좁혀 주세요.'));
    list.hidden = shown.length === 0;
    list.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  };
  /** all = 지금 값과 상관없이 전체 (칸을 눌렀을 때) */
  const open = (all: boolean): void => {
    const query = input.value.trim().toLowerCase();
    // 이미 고른 값(번호 이름 그대로)이면 전체를 보여 줘서 다른 것을 고를 수 있게
    const exact = entries.some((entry) => textOf(entry).toLowerCase() === query);
    shown = (all || exact || !query ? [...entries] : entries.filter((entry) => textOf(entry).toLowerCase().includes(query))).slice(0, SEARCH_LIMIT);
    active = shown.findIndex((entry) => textOf(entry).toLowerCase() === query);
    paint();
  };
  const close = (): void => {
    list.hidden = true;
    active = -1;
  };
  const choose = (entry: { value: string; label: string }): void => {
    input.value = textOf(entry);
    close();
    onInput(entry.value);
  };
  input.addEventListener('focus', () => open(true));
  input.addEventListener('click', () => {
    if (list.hidden) open(true);
  });
  input.addEventListener('blur', () => window.setTimeout(close, 120));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) open(true);
      if (shown.length === 0) return;
      active = event.key === 'ArrowDown' ? Math.min(shown.length - 1, active + 1) : Math.max(0, active - 1);
      paint();
    } else if (event.key === 'Enter') {
      if (!list.hidden && active >= 0 && shown[active]) {
        event.preventDefault();
        choose(shown[active]);
      }
    } else if (event.key === 'Escape') {
      if (!list.hidden) {
        event.preventDefault();
        close();
      }
    }
  });
  wrap.append(input, list);
  return wrap;
}

/** 줄마다 하나씩 (선택자 목록 등) */
export function linesInput(values: readonly string[], onInput: (values: string[]) => void, rows = 2): HTMLTextAreaElement {
  return textArea(values.join('\n'), (text) => onInput(text.split('\n').map((line) => line.trim()).filter(Boolean)), rows);
}

/** 소리 고르기 + ▶ 듣기 (배경음은 한 번 더 누르면 멈춤) */
export function soundPicker(
  kind: 'bgm' | 'sfx',
  options: readonly { value: string; label: string }[],
  value: string,
  onChange: (value: string) => void,
): HTMLElement {
  const wrap = el('span', 'se-sound');
  let current = value;
  const box = select(options, value, (next) => {
    current = next;
    onChange(next);
  });
  const play = el('button', 'se-mini', '▶');
  play.type = 'button';
  play.title = '들어 보기';
  let playing = false;
  play.addEventListener('click', () => {
    const id = current === 'home' ? 'home' : current;
    if (!id || id === 'stop') return;
    if (kind === 'sfx') {
      void sound.playSfx(id);
      return;
    }
    if (playing) {
      sound.stopBgm();
      playing = false;
      play.textContent = '▶';
      return;
    }
    void sound.playBgm(id);
    playing = true;
    play.textContent = '■';
  });
  wrap.append(box, play);
  return wrap;
}

// ---- 목록 ----

const option = (value: string, label: string) => ({ value, label });

/**
 * 배경음 선택칸 목록. 곡을 하나씩 고르는 칸(캐릭터 테마곡 TEMA, 2026-10-28)은 칸 대신 폴더의 곡마다 한 줄
 * ('캐릭터 테마곡 · 오로라테마' = 'TEMA/오로라테마.mp3'). 곡 목록은 생성기를 열 때 받아 둔 소리 목록에서 읽는다.
 */
export function bgmOptions(extra: { value: string; label: string }[] = []): { value: string; label: string }[] {
  const list = [...extra];
  for (const entry of SOUND_CATEGORIES) {
    if (entry.kind !== 'bgm') continue;
    if (!entry.perFile) {
      list.push(option(entry.id, `${entry.ko} (${entry.id})`));
      continue;
    }
    for (const file of sound.knownFiles('bgm', entry.id)) list.push(option(`${entry.id}/${file}`, `${entry.ko} · ${soundFileLabel(file)}`));
  }
  return list;
}

/** 생성기 검사에서 '있는 배경음'으로 볼 id: 모든 칸 + 곡을 하나씩 고르는 칸의 곡들 */
export function bgmIds(): string[] {
  return SOUND_CATEGORIES.filter((entry) => entry.kind === 'bgm').flatMap((entry) => [
    entry.id,
    ...(entry.perFile ? sound.knownFiles('bgm', entry.id).map((file) => `${entry.id}/${file}`) : []),
  ]);
}

export function sfxOptions(extra: { value: string; label: string }[] = []): { value: string; label: string }[] {
  return [
    ...extra,
    ...SOUND_CATEGORIES.filter((entry) => entry.kind === 'sfx').map((entry) => option(entry.id, `${entry.ko} (${entry.id})`)),
  ];
}

export function speciesEntries(roster: readonly RosterEntry[]): { value: string; label: string }[] {
  return roster.map((entry) => option(entry.key, entry.ko));
}

export function itemEntries(): { value: string; label: string }[] {
  return Object.entries(DATA.items).map(([id, info]) => option(id, info.ko ?? id));
}

export function moveEntries(): { value: string; label: string }[] {
  return Object.entries(DATA.moves).map(([id, info]) => option(id, (info as { ko?: string }).ko ?? id));
}

export const RANK_OPTIONS = ['주니어', '슈퍼', '하이퍼', '마스터', '브레이브', '챔피언'].map((rank) => option(rank, rank));
export const SEASON_OPTIONS = ['봄', '여름', '가을', '겨울'].map((season) => option(season, season));
/** 프리시즌 = 봄·가을(친선전), 정규시즌 = 여름·겨울(리그) (2026-10-27) */
export const PHASE_OPTIONS = ['프리시즌', '정규시즌'].map((phase) => option(phase, phase));
export const PERIOD_OPTIONS = ['낮', '황혼', '밤'].map((period) => option(period, period));
export const WEEKDAY_OPTIONS = ['월', '화', '수', '목', '금', '토', '일'].map((day) => option(day, day));

/** 가이드 대상으로 자주 쓰는 버튼 (생성기에서 고르면 선택자가 채워진다) */
export const TARGET_PRESETS: { label: string; selector: string }[] = [
  ...['포켓몬', '훈련', '운영', '상점', '배틀', '외출'].map((label, index) => ({
    label: `홈 메뉴 · ${label}`,
    selector: `.home-menu-item[data-menu="${['pokemon', 'training', 'manage', 'shop', 'battle', 'outing'][index]}"] > .home-menu-button`,
  })),
  ...['박스', '가방', '포켓몬 목록', '트레이닝', '포켓몬센터', '목장', '알 부화장', '도구', '사파리존', '아르바이트', '카지노', '탐험'].map(
    (label) => ({ label: `하위 메뉴 · ${label}`, selector: `.home-menu-row[data-item="${label}"]` }),
  ),
  { label: '목장 · 가방 아이콘', selector: '[data-home-hud-bag]' },
  { label: '목장 · 일정 아이콘', selector: '[data-home-hud-calendar]' },
  { label: '목장 · 순위표 아이콘', selector: '[data-home-hud-standings]' },
  { label: '목장 · 뉴스 아이콘', selector: '[data-home-hud-news]' },
  { label: '목장 · 설정 톱니', selector: '[data-home-settings]' },
  { label: '목장 · 밀탱크 말풍선', selector: '.home-ranch-bubbles [data-product="milk"]' },
  { label: '목장 · 메리프 말풍선', selector: '.home-ranch-bubbles [data-product="pluffyfur"]' },
  { label: '목장 · 폴리곤 말풍선', selector: '.home-ranch-bubbles [data-product="movemc"]' },
  { label: '배틀 팝업 · 프리배틀', selector: '.battle-hub-overlay [data-action="free"]' },
  { label: '배틀 팝업 · 타이틀매치', selector: '.battle-hub-overlay [data-action="title"]' },
  ...FREE_BATTLE_TIERS.map((tier) => ({ label: `프리배틀 · ${tier.ko}`, selector: `[data-tier="${tier.id}"]` })),
  { label: '프리배틀 · [출전]', selector: '.sky-scene-backdrop [data-action="start"]' },
  { label: '사파리 · 야생의 들판 [입장]', selector: '[data-map="map_01"] [data-action="enter"]' },
  { label: '사파리 · [퇴장]', selector: '[data-safari-exit]' },
  { label: '카지노 · 지하 투기장', selector: '[data-casino="arena"]' },
  { label: '투기장 · 레드팀 선택', selector: '.arena-pick[data-pick="red"]' },
  { label: '투기장 · 블루팀 선택', selector: '.arena-pick[data-pick="blue"]' },
  { label: '투기장 · [예측 시작]', selector: '.arena-start' },
  { label: '배틀 · 배속 버튼', selector: '.battle-speed' },
  { label: '배틀 · 항복 버튼', selector: '.battle-surrender' },
  { label: '배틀 · 교체 실습 벤치 ({@counterSlot})', selector: '#team-left .strip-slot:nth-child({@counterSlot})' },
  { label: '출전 선택 · [출전]', selector: '.friendly-start' },
  { label: '센터 · 회복 카드', selector: '[data-action="center-heal"]' },
  { label: '센터 · 입원 카드', selector: '[data-action="center-hospital"]' },
  { label: '센터 · [회복하기]', selector: '[data-action="center-heal-selected"]' },
];

// ---- 기본값 ----

let stepSeq = 0;
export function newStepId(): string {
  stepSeq += 1;
  return `s${Date.now().toString(36)}${stepSeq.toString(36)}`;
}

export function defaultMon(species = '0129'): StoryMon {
  return { species, level: 5, nature: '', ability: '', moves: [], item: null, iv: 31, gender: null, shiny: false };
}

/** 새 스텝 (종류별 기본값) */
export function defaultStep(kind: StoryStepKind, characters: readonly StoryCharacter[]): StoryStep {
  const id = newStepId();
  const speaker = characters[0]?.id ?? '';
  switch (kind) {
    case 'say':
      return { id, kind, speaker, expression: '', text: '' };
    case 'system':
      return { id, kind, text: '' };
    case 'choice':
      return {
        id,
        kind,
        title: '어떻게 할까?',
        style: 'list',
        variable: 'choice',
        options: [
          { value: 'a', label: '첫 번째' },
          { value: 'b', label: '두 번째' },
        ],
      };
    case 'itemChoice':
      return {
        id,
        kind,
        title: '어떤 걸 가져갈까?',
        style: 'cards',
        variable: 'pickedItem',
        popup: true,
        items: [
          { item: 'oranberry', qty: 1 },
          { item: 'sitrusberry', qty: 1 },
          { item: 'leftovers', qty: 1 },
        ],
      };
    case 'label':
      return { id, kind, name: '표지' };
    case 'goto':
      return { id, kind, label: '' };
    case 'branch':
      return { id, kind, variable: 'choice', cases: [{ value: 'a', label: '' }], otherwise: '' };
    case 'setVar':
      return { id, kind, variable: 'var', value: '' };
    case 'check':
      return { id, kind, check: 'explored', variable: 'explored' };
    case 'flag':
      return { id, kind, key: 'story:flag', value: 'true' };
    case 'bgm':
      return { id, kind, bgm: 'story-calm' };
    case 'sfx':
      return { id, kind, sfx: 'click' };
    case 'wait':
      return { id, kind, ms: 500 };
    case 'fade':
      return { id, kind, mode: 'out', ms: 600 };
    case 'effect':
      return { id, kind, effect: 'shake' };
    case 'scene':
      return { id, kind, scene: 'map', value: '마을', dim: 0 };
    case 'dateBanner':
      return { id, kind, season: '', text: '' };
    case 'credits':
      return {
        id,
        kind,
        scenes: DEFAULT_CREDIT_SCENES.map((scene) => ({ ...scene })),
        frame: 'polaroid',
        holdMs: 3500,
        walkers: 'all',
        sections: DEFAULT_CREDIT_SECTIONS.map((section) => ({ title: section.title, names: [...section.names] })),
        textMs: 1500,
        endText: 'THE END',
        endMs: 3500,
        bgm: 'ending',
        fadeOutMs: 2500,
      };
    case 'setDate':
      return { id, kind, day: null, period: null, label: null };
    case 'nextDay':
    case 'advanceTurn':
    case 'closeScreens':
    case 'end':
      return { id, kind } as StoryStep;
    case 'battle':
      return {
        id,
        kind,
        opponent: characters[0]?.name ?? '상대',
        opponentCharacter: speaker,
        team: [defaultMon()],
        player: 'starter',
        count: 1,
        map: '',
        bgm: 'league-battle',
        exp: true,
        noFatigue: true,
        level50: false,
        friendship: true,
        variable: 'battle',
      };
    case 'give':
      return { id, kind, reward: { kind: 'item', item: 'oranberry', amount: 1 }, popup: true };
    case 'promotion':
      return { id, kind, rank: '슈퍼', promote: false };
    case 'guide':
      return { id, kind, text: '', target: TARGET_PRESETS[5].selector };
    case 'waitFor':
      return { id, kind, text: '', until: { kind: 'home' }, allow: [], deny: [] };
    case 'rule':
      return { id, kind, rules: {} };
    case 'ranchReady':
      return { id, kind, animal: 'miltank' };
    case 'checkpoint':
      return { id, kind, name: '체크포인트', restore: 'home' };
    case 'chain':
      return { id, kind, story: '' };
    default:
      return { id, kind: 'end' };
  }
}

// ---- 요약 (목록 한 줄) ----

export function kindKo(kind: StoryStepKind): string {
  return STEP_KINDS.find((entry) => entry.kind === kind)?.ko ?? kind;
}

export function kindGroup(kind: StoryStepKind): string {
  return STEP_KINDS.find((entry) => entry.kind === kind)?.group ?? '';
}

const clip = (text: string, max = 46): string => (text.length > max ? `${text.slice(0, max)}…` : text);

export function stepSummary(step: StoryStep, byKey: Map<string, RosterEntry>): string {
  const mon = (key: string) => byKey.get(key)?.ko ?? key;
  switch (step.kind) {
    case 'say':
      return `${step.speaker === 'player' ? '플레이어' : step.speaker || '(이름 없음)'}${step.expression ? `(${step.expression})` : ''}: ${clip(step.text.replace(/\n/g, ' '))}`;
    case 'system':
      return clip(step.text);
    case 'choice':
      return `${clip(step.title, 24)} → ${step.options.map((entry) => entry.label).join(' / ')} [${step.variable}]`;
    case 'itemChoice':
      return `${clip(step.title, 20)} → ${step.items.map((entry) => `${DATA.items[entry.item]?.ko ?? (entry.item || '?')}${entry.qty > 1 ? `×${entry.qty}` : ''}`).join(' / ')} [${step.variable}]`;
    case 'label':
      return `▸ ${step.name}`;
    case 'goto':
      return `→ ${step.label || '(표지 없음)'}`;
    case 'branch':
      return `${step.variable}: ${step.cases.map((entry) => `${entry.value}→${entry.label}`).join(', ')}${step.otherwise ? ` / 그 밖→${step.otherwise}` : ''}`;
    case 'setVar':
      return `${step.variable} = ${step.value}`;
    case 'check':
      return `${step.variable} ← ${CHECK_LABELS[step.check] ?? step.check}`;
    case 'flag':
      return `${step.key} = ${step.value}`;
    case 'bgm':
      return step.bgm;
    case 'sfx':
      return step.sfx;
    case 'wait':
      return `${step.ms}ms`;
    case 'fade':
      return `${step.mode === 'out' ? '암전' : '밝아짐'} ${step.ms}ms`;
    case 'effect':
      return step.effect;
    case 'scene':
      return step.scene === 'home' ? '목장' : step.scene === 'none' ? '검은 화면' : `${step.scene === 'map' ? '맵' : '그림'}: ${step.value ?? ''}`;
    case 'dateBanner':
      return `${step.season || '(지금 계절)'} / ${step.text}`;
    case 'credits':
      return `액자 ${(step.scenes ?? []).length}장 · ${CREDIT_WALKER_LABELS[step.walkers] ?? step.walkers} · ${step.sections.map((section) => section.title || '(제목 없음)').join(' / ')}`;
    case 'setDate':
      return [step.day != null ? `${step.day}일` : '', step.period ?? '', step.label != null ? `글자 '${step.label}'` : ''].filter(Boolean).join(' · ') || '(바꾸지 않음)';
    case 'battle':
      return `${step.opponent}: ${step.team.map((entry) => `${mon(entry.species)} Lv.${entry.level}`).join(' · ')}${(step.games ?? 1) > 1 ? ` · ${step.games}판` : ''}${step.select?.source === 'party' ? ' · 내 포켓몬 선택' : ''} → [${step.variable}]`;
    case 'give': {
      const reward = step.reward;
      if (reward.kind === 'item') return `도구 ${reward.item === '@스타터타입도구' ? '스타터 타입 도구' : DATA.items[reward.item ?? '']?.ko ?? reward.item} ×${reward.amount ?? 1}`;
      if (reward.kind === 'pokemon') return `포켓몬 ${reward.mon ? `${mon(reward.mon.species)} Lv.${reward.mon.level}` : ''}`;
      return `${reward.kind} ${reward.amount ?? ''}`;
    }
    case 'promotion':
      return `${step.rank}${step.promote ? ' (실제 승급)' : ' (팝업만)'}`;
    case 'guide':
      return clip(step.text || step.target);
    case 'waitFor':
      return `${untilKo(step.until)}${step.text ? ` · ${clip(step.text, 24)}` : ''}`;
    case 'rule':
      return Object.entries(step.rules)
        .map(([key, value]) => `${key}=${Array.isArray(value) ? value.length : value}`)
        .join(', ') || '(없음)';
    case 'ranchReady':
      return step.animal;
    case 'checkpoint':
      return `◆ ${step.name} (${step.restore === 'home' ? '목장' : '배경'})`;
    case 'chain':
      return `⇒ ${step.story || '(스토리 없음)'}`;
    default:
      return '';
  }
}

export function untilKo(until: StoryUntil | null | undefined): string {
  if (!until) return '대상 클릭';
  switch (until.kind) {
    case 'click':
      return '대상 클릭';
    case 'appear':
      return `생기면: ${until.selector}`;
    case 'gone':
      return `사라지면: ${until.selector}`;
    case 'inView':
      return `화면 안: ${until.selector}`;
    case 'event':
      return `사건: ${until.event}`;
    case 'home':
      return '목장 복귀';
    default:
      return '';
  }
}

// ---- 스텝 폼 ----

function characterOptions(context: FormContext, extra: { value: string; label: string }[]): { value: string; label: string }[] {
  return [...extra, ...context.characters().map((entry) => option(entry.id, entry.name))];
}

function expressionOptions(context: FormContext, id: string | undefined): { value: string; label: string }[] {
  const character = context.characters().find((entry) => entry.id === id);
  return [option('', '(기본)'), ...Object.keys(character?.expressions ?? {}).map((name) => option(name, name))];
}

function labelOptions(context: FormContext): { value: string; label: string }[] {
  return [option('', '(고르기)'), ...context.labels().map((name) => option(name, name))];
}

function untilForm(until: StoryUntil, set: (until: StoryUntil) => void, context: FormContext, allowClick: boolean): HTMLElement {
  const wrap = el('div', 'se-group');
  const kinds = [
    ...(allowClick ? [option('click', '대상을 누르면')] : []),
    option('event', '게임 사건이 생기면'),
    option('appear', '선택자가 화면에 생기면'),
    option('gone', '선택자가 사라지면'),
    option('inView', '선택자가 화면 안에 들어오면'),
    option('home', '목장으로 돌아오면'),
  ];
  wrap.append(
    row(
      '넘어가는 조건',
      select(kinds, until.kind, (kind) => {
        if (kind === 'event') set({ kind, event: STORY_EVENTS[0].id });
        else if (kind === 'appear' || kind === 'gone' || kind === 'inView') set({ kind, selector: '' });
        else set({ kind } as StoryUntil);
        context.rerender();
      }),
    ),
  );
  if (until.kind === 'event') {
    wrap.append(
      row(
        '사건',
        select(STORY_EVENTS.map((entry) => option(entry.id, `${entry.ko} (${entry.id})`)), until.event, (event) => {
          set({ kind: 'event', event });
          context.onChange();
        }),
        '사건이 함께 알린 값(win/lose 등)은 변수 @사건이름 에 담깁니다. 예: @arena-done',
      ),
    );
  }
  if (until.kind === 'appear' || until.kind === 'gone' || until.kind === 'inView') {
    wrap.append(
      row('선택자', textInput(until.selector, (selector) => {
        set({ kind: until.kind, selector });
        context.onChange();
      }, '.arena-screen')),
    );
  }
  return wrap;
}

/**
 * 포켓몬 설정 복사·붙여넣기 (2026-10-26): 생성기 안 어느 스토리·스텝으로든 붙일 수 있다.
 * 생성기를 다시 열어도 남도록 localStorage 에도 둔다 (못 쓰면 이 창에서만).
 */
const MON_CLIPBOARD_KEY = 'pbl.story.monClipboard';
let monClipboard: StoryMon | null = null;
function copiedMon(): StoryMon | null {
  if (monClipboard) return monClipboard;
  try {
    const raw = localStorage.getItem(MON_CLIPBOARD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoryMon>;
    if (typeof parsed?.species !== 'string') return null;
    monClipboard = { ...defaultMon(parsed.species), ...parsed, moves: Array.isArray(parsed.moves) ? [...parsed.moves] : [] };
    return monClipboard;
  } catch {
    return null;
  }
}
function copyMon(mon: StoryMon): void {
  monClipboard = { ...mon, moves: [...mon.moves] };
  try {
    localStorage.setItem(MON_CLIPBOARD_KEY, JSON.stringify(monClipboard));
  } catch {
    // 저장소를 못 쓰면 이 창에서만 기억한다
  }
}
/** 복사해 둔 포켓몬의 새 사본 (붙여넣을 때마다 따로) */
export function pastedMon(): StoryMon | null {
  const copied = copiedMon();
  return copied ? { ...copied, moves: [...copied.moves] } : null;
}
function monLabel(mon: StoryMon, context: FormContext): string {
  const entry = context.byKey.get(mon.species);
  return `${entry?.ko ?? mon.species} Lv.${mon.level}`;
}

/** 세부 설정을 펼쳐 둔 포켓몬 (다시 그려도 펼친 채로) */
const monDetailOpen = new WeakSet<StoryMon>();

/** 세부 설정(성격·특성·성별·도구·기술·개체값)을 하나라도 바꿨는지 */
function monHasDetail(mon: StoryMon): boolean {
  return Boolean(mon.nature || mon.ability || mon.gender || mon.item || mon.moves.length > 0 || mon.iv !== 31);
}

/** 그 종이 배울 수 있는 기술만 (자료가 없으면 전체) */
function learnableMoveEntries(dataId: string | null | undefined): { value: string; label: string }[] {
  const learnable = learnableMoveIds(dataId);
  if (!learnable) return moveEntries();
  return [...learnable]
    .filter((id) => DATA.moves[id])
    .map((id) => option(id, (DATA.moves[id] as { ko?: string }).ko ?? id));
}

/**
 * 상대 포켓몬 한 마리 (2026-10-26 정리): 기본은 종·레벨·이로치만. 나머지는 [세부 설정]을 켰을 때만 (끄면 자동으로 되돌림).
 * 종을 바꾸면 다시 그려서 특성 목록이 그 종 것으로 바뀌고, 그 종이 못 배우는 기술·없는 특성은 지운다.
 */
function monForm(mon: StoryMon, context: FormContext, remove: (() => void) | null): HTMLElement {
  const box = el('div', 'se-mon');
  const entry = () => context.byKey.get(mon.species);
  const head = el('div', 'se-mon-head');
  head.append(
    searchInput(mon.species, speciesEntries(context.roster), (value) => {
      if (value === mon.species) return;
      mon.species = value;
      const next = context.byKey.get(value);
      // 아직 입력 중(없는 번호)이면 다시 그리지 않는다 — 다시 그리면 입력칸이 바뀌어 타자가 끊긴다
      if (!next) {
        context.onChange();
        return;
      }
      // 새 종에 없는 특성·못 배우는 기술은 지운다
      if (!next?.abilities.some((ability) => ability.id === mon.ability)) mon.ability = '';
      const learnable = learnableMoveIds(next?.dataId);
      if (learnable) mon.moves = mon.moves.filter((id) => learnable.has(id));
      context.rerender();
    }, '포켓몬 (번호 이름)'),
  );
  // 복사 · 붙여넣기 (이 칸을 복사해 둔 값으로 덮어쓴다)
  const copy = el('button', 'se-mini', '복사');
  copy.type = 'button';
  copy.dataset.monCopy = '';
  copy.title = '이 포켓몬 설정(종·레벨·세부 설정)을 복사합니다';
  copy.addEventListener('click', () => {
    copyMon(mon);
    copy.textContent = '복사됨';
    window.setTimeout(() => (copy.textContent = '복사'), 900);
    // 복사는 편집이 아니다: 다시 그리지 않고 붙여넣기 버튼들만 켠다
    const label = monLabel(mon, context);
    document.querySelectorAll<HTMLButtonElement>('[data-mon-paste]').forEach((button) => {
      button.disabled = false;
      button.title = `복사해 둔 ${label} 으로 바꿉니다`;
    });
    document.querySelectorAll<HTMLButtonElement>('[data-mon-paste-new]').forEach((button) => {
      button.disabled = false;
      button.textContent = `+ 복사한 포켓몬 붙여넣기 (${label})`;
    });
  });
  const clip = copiedMon();
  const paste = el('button', 'se-mini', '붙여넣기');
  paste.type = 'button';
  paste.dataset.monPaste = '';
  paste.disabled = !clip;
  paste.title = clip ? `복사해 둔 ${monLabel(clip, context)} 으로 바꿉니다` : '먼저 다른 포켓몬을 [복사]하세요';
  paste.addEventListener('click', () => {
    const next = pastedMon();
    if (!next) return;
    Object.assign(mon, next);
    if (monHasDetail(mon)) monDetailOpen.add(mon);
    context.rerender();
  });
  head.append(copy, paste);
  if (remove) {
    const del = el('button', 'se-mini is-danger', '삭제');
    del.type = 'button';
    del.addEventListener('click', remove);
    head.append(del);
  }
  box.append(head);
  const basic = el('div', 'se-grid');
  basic.append(
    row('레벨', numberInput(mon.level, (value) => {
      mon.level = Math.max(1, Math.min(100, value ?? 5));
      context.onChange();
    }, { min: 1, max: 100 })),
    checkbox('이로치', mon.shiny, (value) => {
      mon.shiny = value;
      context.onChange();
    }),
  );
  box.append(basic);

  const open = monDetailOpen.has(mon) || monHasDetail(mon);
  box.append(checkbox('세부 설정 (특성·성격·성별·지닌 도구·기술·개체값) — 끄면 자동', open, (value) => {
    if (value) {
      monDetailOpen.add(mon);
    } else {
      monDetailOpen.delete(mon);
      // 자동으로 되돌린다: 첫 특성·무작위 성격/성별·도구 없음·레벨 기술·개체값 31
      mon.nature = '';
      mon.ability = '';
      mon.gender = null;
      mon.item = null;
      mon.moves = [];
      mon.iv = 31;
    }
    context.rerender();
  }));
  if (!open) return box;

  const grid = el('div', 'se-grid');
  grid.append(
    row('개체값 (6칸 모두)', numberInput(mon.iv, (value) => {
      mon.iv = Math.max(0, Math.min(31, value ?? 0));
      context.onChange();
    }, { min: 0, max: 31 }), '0 = 0V, 31 = 6V'),
    row('성격', select([option('', '(자동 · 무작위)'), ...NATURES.map((nature) => option(nature.id, nature.ko))], mon.nature, (value) => {
      mon.nature = value;
      context.onChange();
    })),
    row('특성', select([option('', '(자동 · 첫 특성)'), ...(entry()?.abilities ?? []).map((ability) => option(ability.id, DATA.abilities[ability.id]?.ko ?? ability.id))], mon.ability, (value) => {
      mon.ability = value;
      context.onChange();
    })),
    row('성별', select([option('', '(자동 · 무작위)'), option('male', '수컷'), option('female', '암컷')], mon.gender ?? '', (value) => {
      mon.gender = value === 'male' || value === 'female' ? value : null;
      context.onChange();
    })),
    row('지닌 도구', searchInput(mon.item ?? '', itemEntries(), (value) => {
      mon.item = value || null;
      context.onChange();
    }, '(없음)')),
  );
  box.append(grid);
  const moves = el('div', 'se-moves');
  const moveList = learnableMoveEntries(entry()?.dataId);
  for (let i = 0; i < 4; i++) {
    moves.append(
      searchInput(mon.moves[i] ?? '', moveList, (value) => {
        const next = [...mon.moves];
        next[i] = value;
        mon.moves = next.filter(Boolean);
        context.onChange();
      }, `기술 ${i + 1} (비우면 레벨 기술)`),
    );
  }
  box.append(row('기술 (이 포켓몬이 배울 수 있는 기술)', moves));
  return box;
}

/** 엔딩 크레딧 액자 장면 한 장 (2026-10-28) */
function creditSceneForm(
  scene: StoryCreditScene,
  index: number,
  context: FormContext,
  remove: () => void,
  move: (dir: -1 | 1) => void,
): HTMLElement {
  const box = el('div', 'se-option');
  const head = el('div', 'se-mon-head');
  const up = el('button', 'se-mini', '▲');
  const down = el('button', 'se-mini', '▼');
  const del = el('button', 'se-mini is-danger', '삭제');
  for (const button of [up, down, del]) button.type = 'button';
  up.addEventListener('click', () => move(-1));
  down.addEventListener('click', () => move(1));
  del.addEventListener('click', remove);
  const who = scene.speaker === 'player' ? '플레이어' : scene.speaker || '그림만';
  head.append(el('strong', '', `액자 ${index + 1} · ${who}`), up, down, del);
  const grid = el('div', 'se-grid');
  grid.append(
    row('배경', select([option('map', '배틀 맵 그림'), option('image', 'assets 그림'), option('none', '검은 화면')], scene.bg, (value) => {
      scene.bg = value as StoryCreditScene['bg'];
      if (scene.bg === 'map' && !context.maps().includes(scene.bgValue)) scene.bgValue = context.maps()[0] ?? '';
      if (scene.bg === 'none') scene.bgValue = '';
      context.rerender();
    })),
  );
  if (scene.bg === 'map') {
    grid.append(row('맵', select(context.maps().map((key) => option(key, key)), scene.bgValue, (value) => {
      scene.bgValue = value;
      context.onChange();
    })));
  }
  if (scene.bg === 'image') {
    const preset = SCENE_IMAGE_PRESETS.some((entry) => entry.path === scene.bgValue) ? scene.bgValue : '';
    grid.append(
      row('넣어 둔 그림', select([option('', '(직접 입력)'), ...SCENE_IMAGE_PRESETS.map((entry) => option(entry.path, entry.ko))], preset, (value) => {
        if (!value) return;
        scene.bgValue = value;
        context.rerender();
      })),
      row('그림 경로', textInput(scene.bgValue, (value) => {
        scene.bgValue = value;
        context.onChange();
      }, 'ui/ending/aurora.webp'), 'public/assets/ 기준 경로'),
    );
  }
  grid.append(
    row('대사창 인물', select(characterOptions(context, [option('', '(없음)'), option('player', '플레이어')]), scene.speaker, (value) => {
      scene.speaker = value;
      scene.expression = '';
      context.rerender();
    })),
    row('표정', select(expressionOptions(context, scene.speaker), scene.expression, (value) => {
      scene.expression = value;
      context.onChange();
    })),
    row('이름표 바꾸기', textInput(scene.name, (value) => {
      scene.name = value;
      context.onChange();
    }, '(비우면 캐릭터 이름)')),
    row('대사', textArea(scene.text, (value) => {
      scene.text = value;
      context.onChange();
    }, 2), '비우면 대사창 없이 그림만 (엔딩샷 등) · {플레이어} 등 치환 · 줄바꿈 = 다음 줄'),
  );
  box.append(head, grid);
  return box;
}

function choiceOptionForm(entry: StoryChoiceOption, context: FormContext, remove: () => void, move: (dir: -1 | 1) => void): HTMLElement {
  const box = el('div', 'se-option');
  const head = el('div', 'se-mon-head');
  const up = el('button', 'se-mini', '▲');
  const down = el('button', 'se-mini', '▼');
  const del = el('button', 'se-mini is-danger', '삭제');
  for (const button of [up, down, del]) button.type = 'button';
  up.addEventListener('click', () => move(-1));
  down.addEventListener('click', () => move(1));
  del.addEventListener('click', remove);
  head.append(el('strong', '', entry.label || '(선택지)'), up, down, del);
  const grid = el('div', 'se-grid');
  grid.append(
    row('값 (변수에 담김)', textInput(entry.value, (value) => {
      entry.value = value;
      context.onChange();
    })),
    row('글', textInput(entry.label, (value) => {
      entry.label = value;
      context.onChange();
    })),
    row('작은 글', textInput(entry.sub ?? '', (value) => {
      entry.sub = value || undefined;
      context.onChange();
    }, '난이도: 쉬움')),
    row('확인 질문', textInput(entry.confirm ?? '', (value) => {
      entry.confirm = value || undefined;
      context.onChange();
    }, '(비우면 바로 확정)')),
    row('카드 그림 (캐릭터)', select(characterOptions(context, [option('', '(없음)')]), entry.character ?? '', (value) => {
      entry.character = value || undefined;
      context.rerender();
    })),
    row('표정', select(expressionOptions(context, entry.character), entry.expression ?? '', (value) => {
      entry.expression = value || undefined;
      context.onChange();
    })),
    row('정면 도트 포켓몬', searchInput(entry.mon ?? '', speciesEntries(context.roster), (value) => {
      entry.mon = value || undefined;
      context.onChange();
    }, '(없음)')),
  );
  box.append(head, grid);
  return box;
}

const RULE_FIELDS: { key: keyof StoryRules; ko: string; type: 'bool' | 'text' | 'number' | 'species' }[] = [
  { key: 'noInjury', ko: '부상 없음 (배틀·아르바이트)', type: 'bool' },
  { key: 'healNoTurn', ko: '센터 회복이 턴을 쓰지 않음', type: 'bool' },
  { key: 'noSurrender', ko: '배틀 항복 버튼 숨김', type: 'bool' },
  { key: 'safariMap', ko: '사파리 입장 맵 id (map_01 …)', type: 'text' },
  { key: 'safariSpecies', ko: '사파리 출현 고정 (포켓몬 번호, 줄마다)', type: 'species' },
  { key: 'safariFirstCatch', ko: '사파리 첫 포획 확정', type: 'bool' },
  { key: 'safariExitLocked', ko: '사파리 퇴장 잠금', type: 'bool' },
  { key: 'arenaSponsor', ko: '카지노 판돈 대신 내 주기 (G)', type: 'number' },
  { key: 'arenaSponsorName', ko: '판돈 내 주는 사람 이름', type: 'text' },
  { key: 'freeBattleTier', ko: '프리배틀 단계 제한 (beginner-1 …)', type: 'text' },
];

function ruleForm(rules: Partial<StoryRules>, context: FormContext): HTMLElement {
  const wrap = el('div', 'se-group');
  wrap.append(el('p', 'se-note', '켠 칸만 바꿉니다. 스토리가 끝나면 모든 규칙이 기본값으로 돌아갑니다.'));
  for (const field of RULE_FIELDS) {
    const line = el('div', 'se-rule');
    const has = rules[field.key] !== undefined;
    const toggle = checkbox(field.ko, has, (on) => {
      if (on) (rules as Record<string, unknown>)[field.key] = Array.isArray(DEFAULT_RULES[field.key]) ? [] : DEFAULT_RULES[field.key];
      else delete rules[field.key];
      context.rerender();
    });
    line.append(toggle);
    if (has) {
      const value = rules[field.key];
      if (field.type === 'bool') {
        line.append(select([option('true', '켜기'), option('false', '끄기')], String(value), (next) => {
          (rules as Record<string, unknown>)[field.key] = next === 'true';
          context.onChange();
        }));
      } else if (field.type === 'number') {
        line.append(numberInput(Number(value) || 0, (next) => {
          (rules as Record<string, unknown>)[field.key] = next ?? 0;
          context.onChange();
        }, { min: 0 }));
      } else if (field.type === 'species') {
        line.append(linesInput((value as string[]) ?? [], (next) => {
          (rules as Record<string, unknown>)[field.key] = next;
          context.onChange();
        }, 3));
      } else {
        line.append(textInput(String(value ?? ''), (next) => {
          (rules as Record<string, unknown>)[field.key] = next;
          context.onChange();
        }));
      }
    }
    wrap.append(line);
  }
  return wrap;
}

/** 스텝 하나를 고치는 칸들 */
export function stepForm(step: StoryStep, context: FormContext): HTMLElement {
  const form = el('div', 'se-form');
  const change = context.onChange;
  switch (step.kind) {
    case 'say': {
      form.append(
        row('말하는 사람', select(characterOptions(context, [option('', '(그림 없이 이름표만)'), option('player', '플레이어')]), step.speaker, (value) => {
          step.speaker = value;
          step.expression = '';
          context.rerender();
        })),
        row('표정', select(expressionOptions(context, step.speaker), step.expression ?? '', (value) => {
          step.expression = value;
          change();
        }), '캐릭터 폴더에 그림을 넣으면 표정이 생깁니다.'),
        row('이름표 바꾸기', textInput(step.name ?? '', (value) => {
          step.name = value || undefined;
          change();
        }, '(비우면 캐릭터 이름)')),
        row('대사', textArea(step.text, (value) => {
          step.text = value;
          change();
        }, 3), '{플레이어} {스타터} {상대} {아이템} {var:이름} · 조사: (이)가 (을)를 (은)는 (과)와 (으)로 · 줄바꿈 = 다음 줄'),
        row('효과음', soundPicker('sfx', sfxOptions([option('', '(없음)')]), step.sfx ?? '', (value) => {
          step.sfx = value || undefined;
          change();
        })),
        row('배경음 바꾸기', soundPicker('bgm', bgmOptions([option('', '(그대로)'), option('stop', '멈춤')]), step.bgm ?? '', (value) => {
          step.bgm = value || undefined;
          change();
        })),
        row('연출', select([option('', '(없음)'), option('jump', '인물 깡충'), option('shake', '화면 흔들림'), option('flash', '번쩍')], step.effect ?? '', (value) => {
          step.effect = value as typeof step.effect;
          change();
        })),
      );
      break;
    }
    case 'system':
      form.append(row('안내 글', textArea(step.text, (value) => {
        step.text = value;
        change();
      })));
      break;
    case 'choice': {
      form.append(
        row('제목', textInput(step.title, (value) => {
          step.title = value;
          change();
        })),
        row('모양', select([option('cards', '카드 (탐험 UI 형식, 그림·도트)'), option('list', '목록 (버튼)')], step.style, (value) => {
          step.style = value === 'cards' ? 'cards' : 'list';
          change();
        })),
        row('결과 변수', textInput(step.variable, (value) => {
          step.variable = value;
          change();
        }), '고른 값이 담깁니다. [변수로 분기] 스텝에서 씁니다.'),
      );
      step.options.forEach((entry, index) => {
        form.append(
          choiceOptionForm(
            entry,
            context,
            () => {
              step.options.splice(index, 1);
              context.rerender();
            },
            (dir) => {
              const to = index + dir;
              if (to < 0 || to >= step.options.length) return;
              [step.options[index], step.options[to]] = [step.options[to], step.options[index]];
              context.rerender();
            },
          ),
        );
      });
      const add = el('button', 'se-button', '+ 선택지');
      add.type = 'button';
      add.addEventListener('click', () => {
        step.options.push({ value: `opt${step.options.length + 1}`, label: '새 선택지' });
        context.rerender();
      });
      form.append(add);
      break;
    }
    case 'itemChoice': {
      // 아이템 선택지 (2026-10-26): 고른 도구를 플레이어가 받는다
      form.append(
        row('제목', textInput(step.title, (value) => {
          step.title = value;
          change();
        })),
        row('모양', select([option('cards', '카드 (큰 도구 그림, 4개까지 보기 좋음)'), option('list', '목록 (작은 그림 + 설명)')], step.style, (value) => {
          step.style = value === 'list' ? 'list' : 'cards';
          change();
        })),
        row('결과 변수', textInput(step.variable, (value) => {
          step.variable = value;
          change();
        }), '고른 도구 id 가 담깁니다 ({var:이름}, 이름은 {var:이름:label}). [변수로 분기]에도 쓸 수 있습니다.'),
        checkbox("받으면 '아이템 ○○을 획득했다!' 팝업", step.popup, (value) => {
          step.popup = value;
          change();
        }),
      );
      step.items.forEach((entry, index) => {
        const box = el('div', 'se-mon');
        const head = el('div', 'se-mon-head');
        head.append(
          searchInput(entry.item, itemEntries(), (value) => {
            entry.item = value;
            change();
          }, '도구 (id 이름)'),
        );
        const up = el('button', 'se-mini', '▲');
        const down = el('button', 'se-mini', '▼');
        const del = el('button', 'se-mini is-danger', '삭제');
        for (const button of [up, down, del]) button.type = 'button';
        up.addEventListener('click', () => {
          if (index === 0) return;
          [step.items[index - 1], step.items[index]] = [step.items[index], step.items[index - 1]];
          context.rerender();
        });
        down.addEventListener('click', () => {
          if (index >= step.items.length - 1) return;
          [step.items[index + 1], step.items[index]] = [step.items[index], step.items[index + 1]];
          context.rerender();
        });
        del.disabled = step.items.length <= 1;
        del.addEventListener('click', () => {
          step.items.splice(index, 1);
          context.rerender();
        });
        head.append(up, down, del);
        const grid = el('div', 'se-grid');
        grid.append(
          row('개수', numberInput(entry.qty, (value) => {
            entry.qty = Math.max(1, Math.min(99, value ?? 1));
            change();
          }, { min: 1, max: 99 })),
          row('확인 질문', textInput(entry.confirm ?? '', (value) => {
            entry.confirm = value || undefined;
            change();
          }, '(비우면 바로 받음)')),
        );
        box.append(head, grid);
        form.append(box);
      });
      if (step.items.length < 8) {
        const add = el('button', 'se-button', '+ 도구');
        add.type = 'button';
        add.addEventListener('click', () => {
          step.items.push({ item: 'oranberry', qty: 1 });
          context.rerender();
        });
        form.append(add);
      }
      break;
    }
    case 'label':
      form.append(row('표지 이름', textInput(step.name, (value) => {
        step.name = value;
        change();
      })));
      break;
    case 'goto':
      form.append(row('이동할 표지', select(labelOptions(context), step.label, (value) => {
        step.label = value;
        change();
      })));
      break;
    case 'branch': {
      form.append(row('변수', textInput(step.variable, (value) => {
        step.variable = value;
        change();
      }), '배틀 결과 win/lose/draw, 선택지 값, 사건 값(@arena-done 등)'));
      step.cases.forEach((entry, index) => {
        const line = el('div', 'se-case');
        const del = el('button', 'se-mini is-danger', '삭제');
        del.type = 'button';
        del.addEventListener('click', () => {
          step.cases.splice(index, 1);
          context.rerender();
        });
        line.append(
          textInput(entry.value, (value) => {
            entry.value = value;
            change();
          }, '값'),
          el('span', '', '→'),
          select(labelOptions(context), entry.label, (value) => {
            entry.label = value;
            change();
          }),
          del,
        );
        form.append(line);
      });
      const add = el('button', 'se-button', '+ 경우');
      add.type = 'button';
      add.addEventListener('click', () => {
        step.cases.push({ value: '', label: '' });
        context.rerender();
      });
      form.append(add, row('그 밖에 (맞는 값이 없을 때)', select(labelOptions(context), step.otherwise ?? '', (value) => {
        step.otherwise = value;
        change();
      })));
      break;
    }
    case 'setVar':
      form.append(
        row('변수', textInput(step.variable, (value) => {
          step.variable = value;
          change();
        })),
        row('값', textInput(step.value, (value) => {
          step.value = value;
          change();
        }), '{플레이어} 같은 치환을 쓸 수 있습니다.'),
      );
      break;
    case 'check':
      form.append(
        row('확인할 것', select(Object.entries(CHECK_LABELS).map(([value, label]) => option(value, label)), step.check, (value) => {
          step.check = value as typeof step.check;
          change();
        }), '결과는 yes / no (목장 포켓몬 수는 숫자). [변수로 분기]로 갈라 쓰세요.'),
        row('넣을 변수', textInput(step.variable, (value) => {
          step.variable = value;
          change();
        })),
      );
      break;
    case 'flag':
      form.append(
        row('플래그 이름', textInput(step.key, (value) => {
          step.key = value;
          change();
        }), '세이브 flags 에 남아 다른 스토리의 발동 조건으로 쓸 수 있습니다.'),
        row('값', textInput(step.value, (value) => {
          step.value = value;
          change();
        }), 'true / false / 숫자 / 글자'),
      );
      break;
    case 'bgm':
      form.append(row('배경음', soundPicker('bgm', bgmOptions([option('stop', '멈춤'), option('home', '목장 (home)')]), step.bgm, (value) => {
        step.bgm = value;
        change();
      }), '스토리 전용 배경음에 파일이 없으면 목장 배경음으로 대신합니다.'));
      break;
    case 'sfx':
      form.append(row('효과음', soundPicker('sfx', sfxOptions(), step.sfx, (value) => {
        step.sfx = value;
        change();
      })));
      break;
    case 'wait':
      form.append(row('기다리기 (ms)', numberInput(step.ms, (value) => {
        step.ms = Math.max(0, value ?? 0);
        change();
      }, { min: 0, step: 100 })));
      break;
    case 'fade':
      form.append(
        row('종류', select([option('out', '암전 (검게)'), option('in', '밝아짐 (걷기)')], step.mode, (value) => {
          step.mode = value === 'in' ? 'in' : 'out';
          change();
        })),
        row('시간 (ms)', numberInput(step.ms, (value) => {
          step.ms = Math.max(0, value ?? 0);
          change();
        }, { min: 0, step: 100 })),
      );
      break;
    case 'effect':
      form.append(row('효과', select([option('shake', '화면 흔들림'), option('flash', '노란 번쩍'), option('flashWhite', '하얀 번쩍')], step.effect, (value) => {
        step.effect = value as typeof step.effect;
        change();
      })));
      break;
    case 'scene': {
      form.append(row('배경', select([option('map', '배틀 맵 그림'), option('image', 'assets 그림'), option('home', '목장 (배경 걷기)'), option('none', '검은 화면')], step.scene, (value) => {
        step.scene = value as typeof step.scene;
        context.rerender();
      })));
      if (step.scene === 'map') {
        form.append(row('맵', select(context.maps().map((key) => option(key, key)), step.value ?? '', (value) => {
          step.value = value;
          change();
        })));
      }
      if (step.scene === 'image') {
        // 미리 넣어 둔 그림 (2026-10-28: 엔딩샷 3장). 고르면 아래 경로 칸이 채워진다
        const preset = SCENE_IMAGE_PRESETS.some((entry) => entry.path === step.value) ? step.value! : '';
        form.append(row('넣어 둔 그림', select([option('', '(직접 입력)'), ...SCENE_IMAGE_PRESETS.map((entry) => option(entry.path, entry.ko))], preset, (value) => {
          if (!value) return;
          step.value = value;
          change();
          context.rerender();
        })));
        form.append(row('그림 경로', textInput(step.value ?? '', (value) => {
          step.value = value;
          change();
        }, 'ui/brave/login.png'), 'public/assets/ 기준 경로'));
      }
      if (step.scene !== 'home') {
        form.append(row('어둡게 (0~1)', numberInput(step.dim ?? 0, (value) => {
          step.dim = Math.max(0, Math.min(1, value ?? 0));
          change();
        }, { min: 0, max: 1, step: 0.05 })));
      }
      break;
    }
    case 'credits': {
      // 액자 장면: 배경 + 대사창 인물 + 대사 (대사를 비우면 그림만). 세피아로 한 장씩 아래에서 올라와 머물다 사라진다
      if (!Array.isArray(step.scenes)) step.scenes = [];
      form.append(
        // 배경음은 장면 목록 아래에 묻히지 않게 맨 위에 둔다 (2026-10-28) — ▶ 로 들어 보고, 미리보기도 이 곡으로 튼다
        row('엔딩 배경음', soundPicker('bgm', bgmOptions([option('', '(그대로)')]), step.bgm, (value) => {
          step.bgm = value;
          change();
        }), '▶ 를 누르면 들어 봅니다 · 미리보기도 이 곡으로 재생됩니다 (처음 값: 엔딩 크레딧 = THE END.mp3)'),
        row('액자 모양', select(Object.entries(CREDIT_FRAME_LABELS).map(([value, label]) => option(value, label)), step.frame ?? 'polaroid', (value) => {
          step.frame = value as typeof step.frame;
          change();
        })),
      );
      step.scenes.forEach((scene, index) => {
        form.append(
          creditSceneForm(
            scene,
            index,
            context,
            () => {
              step.scenes.splice(index, 1);
              context.rerender();
            },
            (dir) => {
              const to = index + dir;
              if (to < 0 || to >= step.scenes.length) return;
              [step.scenes[index], step.scenes[to]] = [step.scenes[to], step.scenes[index]];
              context.rerender();
            },
          ),
        );
      });
      const addScene = el('button', 'se-button', '+ 액자 장면');
      addScene.type = 'button';
      addScene.addEventListener('click', () => {
        step.scenes.push(emptyCreditScene());
        context.rerender();
      });
      form.append(addScene);
      form.append(
        row('액자 한 장 머무는 시간 (ms)', numberInput(step.holdMs, (value) => {
          step.holdMs = Math.max(500, value ?? 3500);
          change();
        }, { min: 500, step: 100 }), '포켓몬은 액자가 나오는 동안 내내 걷도록 속도가 맞춰지고, 아주 많으면 액자가 그만큼 오래 머뭅니다'),
        row('걸어 나올 포켓몬', select(Object.entries(CREDIT_WALKER_LABELS).map(([value, label]) => option(value, label)), step.walkers, (value) => {
          step.walkers = value as typeof step.walkers;
          change();
        }), '잡은 순서대로 왼쪽에서 걸어 나와 오른쪽으로 사라집니다 (그림이 나오는 동안)'),
        row('글자 장면', textArea(creditSectionsText(step.sections), (value) => {
          step.sections = parseCreditSections(value);
          change();
        }, 12), '빈 줄로 장면을 나눕니다 · 장면의 첫 줄 = 제목, 나머지 줄 = 이름'),
        row('글자 장면 한 장 시간 (ms)', numberInput(step.textMs, (value) => {
          step.textMs = Math.max(300, value ?? 1500);
          change();
        }, { min: 300, step: 100 }), '앞뒤로 0.35초씩 흐려지며 나타나고 사라집니다'),
        row('맨 끝 큰 글자', textInput(step.endText ?? 'THE END', (value) => {
          step.endText = value;
          change();
        }, '(비우면 없음)'), '글자 장면이 끝난 뒤 검은 화면 가운데에 크게'),
        row('큰 글자 시간 (ms)', numberInput(step.endMs ?? 3500, (value) => {
          step.endMs = Math.max(500, value ?? 3500);
          change();
        }, { min: 500, step: 100 }), '앞뒤로 1.2초씩 흐려지며 나타나고 사라집니다'),
        row('끝날 때 배경음 줄이기 (ms)', numberInput(step.fadeOutMs, (value) => {
          step.fadeOutMs = Math.max(0, value ?? 0);
          change();
        }, { min: 0, step: 100 }), '건너뛰기를 눌러도 줄입니다 · 0 = 그대로 둠'),
      );
      break;
    }
    case 'dateBanner':
      form.append(
        row('계절 줄', textInput(step.season ?? '', (value) => {
          step.season = value;
          change();
        }, '(비우면 지금 계절)')),
        row('날짜 줄', textInput(step.text, (value) => {
          step.text = value;
          change();
        }, '튜토리얼')),
      );
      break;
    case 'setDate':
      form.append(
        row('날', numberInput(step.day ?? null, (value) => {
          step.day = value;
          change();
        }, { min: 0, max: DAYS_PER_SEASON, allowEmpty: true })),
        row('때', select([option('', '(그대로)'), ...PERIOD_OPTIONS], step.period ?? '', (value) => {
          step.period = (value || null) as typeof step.period;
          change();
        })),
        checkbox('요일 대신 글자 바꾸기', step.label !== null && step.label !== undefined, (on) => {
          step.label = on ? '' : null;
          context.rerender();
        }),
      );
      if (step.label !== null && step.label !== undefined) {
        form.append(row('요일 글자', textInput(step.label, (value) => {
          step.label = value;
          change();
        }, '(비우면 지우기)'), '이 글자가 있는 날은 일요일 잠금·경기일·주간 뉴스가 없습니다.'));
      }
      break;
    case 'battle': {
      // 2026-10-26: 상대 / 내 출전 / 경기 방식 / 결과·보상 네 묶음으로 정리 (내 출전과 VS 화면 설정을 '출전 방식' 하나로)
      const section = (title: string): void => {
        form.append(el('h4', 'se-form-section', title));
      };

      // ── 상대 ──
      section('상대');
      form.append(
        row('상대 이름', textInput(step.opponent, (value) => {
          step.opponent = value;
          change();
        })),
        row('상대 그림', select(characterOptions(context, [option('', '(없음)')]), step.opponentCharacter ?? '', (value) => {
          step.opponentCharacter = value || undefined;
          change();
        }), 'VS 화면·결과창에 보입니다.'),
      );
      step.team.forEach((mon, index) => {
        form.append(monForm(mon, context, step.team.length > 1 ? () => {
          step.team.splice(index, 1);
          context.rerender();
        } : null));
      });
      if (step.team.length < 6) {
        const add = el('button', 'se-button', '+ 상대 포켓몬');
        add.type = 'button';
        add.addEventListener('click', () => {
          step.team.push(defaultMon());
          context.rerender();
        });
        form.append(add);
        // 복사해 둔 포켓몬을 새 칸으로 붙여넣기 (복사한 것이 없으면 꺼져 있다)
        const copied = pastedMon();
        const addCopied = el('button', 'se-button', copied ? `+ 복사한 포켓몬 붙여넣기 (${monLabel(copied, context)})` : '+ 복사한 포켓몬 붙여넣기');
        addCopied.type = 'button';
        addCopied.dataset.monPasteNew = '';
        addCopied.disabled = !copied;
        addCopied.title = copied ? '' : '먼저 포켓몬 칸의 [복사]를 누르세요';
        addCopied.addEventListener('click', () => {
          const next = pastedMon();
          if (!next) return;
          step.team.push(next);
          if (monHasDetail(next)) monDetailOpen.add(next);
          context.rerender();
        });
        form.append(addCopied);
      }
      form.append(
        checkbox('상대 첫 포켓몬 = 내 1번에게 유리한 타입', Boolean(step.counterLead), (value) => {
          step.counterLead = value || undefined;
          change();
        }),
        checkbox('상대 첫 포켓몬은 변화기만', Boolean(step.leadStatusOnly), (value) => {
          step.leadStatusOnly = value || undefined;
          change();
        }),
      );

      // ── 내 출전: 출전 방식 하나로 (바로 시작 2가지 · VS 화면에서 고르기 2가지) ──
      type EntryMode = 'starter' | 'party' | 'pick-party' | 'pick-rental';
      const mode: EntryMode = step.select
        ? (step.select.source ?? 'rental') === 'party'
          ? 'pick-party'
          : 'pick-rental'
        : step.player === 'party'
          ? 'party'
          : 'starter';
      const modeHints: Record<EntryMode, string> = {
        'pick-party': '입원·탐험·피로 100 인 포켓몬은 고를 수 없습니다. 목장이 6마리를 넘으면 스쿼드(최대 6)부터 고릅니다.',
        party: '고르는 화면 없이 목장 앞에서부터 나갈 수 있는 포켓몬으로 바로 시작합니다.',
        starter: '고르는 화면 없이 첫 파트너 한 마리로 바로 시작합니다.',
        'pick-rental': '대여 포켓몬은 그 배틀에만 쓰고 세이브에 들어가지 않습니다.',
      };
      section('내 출전');
      form.append(row('출전 방식', select([
        option('pick-party', 'VS 화면에서 내 포켓몬 골라서 (친선전처럼)'),
        option('party', '바로 시작: 목장 앞에서부터 N마리'),
        option('starter', '바로 시작: 첫 파트너만'),
        option('pick-rental', 'VS 화면에서 스타터 + 대여 포켓몬 골라서 (전투 튜토리얼)'),
      ], mode, (value) => {
        const next = value as EntryMode;
        const prev = step.select ?? null;
        if (next === 'starter' || next === 'party') {
          step.select = null;
          step.player = next;
          step.count = Math.max(1, Math.min(6, step.count || 3));
        } else if (next === 'pick-party') {
          step.player = 'party';
          step.select = {
            source: 'party',
            title: prev?.title || '배틀',
            subtitle: prev?.subtitle || '',
            pick: Math.max(1, Math.min(6, prev?.pick ?? 3)),
            pickMin: prev?.pickMin ?? 1,
            rentals: [],
            rentalCount: 0,
            rentalLevel: 5,
            allowForfeit: prev?.allowForfeit,
          };
        } else {
          step.player = 'party';
          step.select = {
            source: 'rental',
            title: prev?.title || '배틀',
            subtitle: prev?.subtitle || '',
            pick: Math.max(1, Math.min(3, prev?.pick ?? 3)),
            rentals: prev?.rentals?.length ? prev.rentals : ['0004', '0007', '0001', '0152', '0155', '0158'],
            rentalCount: prev?.rentalCount || 5,
            rentalLevel: prev?.rentalLevel || 5,
          };
        }
        context.rerender();
      }), modeHints[mode]));
      if (mode === 'party') {
        form.append(row('출전 수', numberInput(step.count, (value) => {
          step.count = Math.max(1, Math.min(6, value ?? 1));
          change();
        }, { min: 1, max: 6 })));
      }
      const pick = step.select;
      if (pick && mode === 'pick-party') {
        form.append(
          row('최소 출전 수', numberInput(pick.pickMin ?? 1, (value) => {
            pick.pickMin = Math.max(1, Math.min(pick.pick, value ?? 1));
            change();
          }, { min: 1, max: 6 })),
          row('최대 출전 수', numberInput(pick.pick, (value) => {
            pick.pick = Math.max(1, Math.min(6, value ?? 3));
            if ((pick.pickMin ?? 1) > pick.pick) pick.pickMin = pick.pick;
            change();
          }, { min: 1, max: 6 })),
          checkbox('[기권하기] 허용 (기권 = 패배, 시리즈면 남은 판 모두 패배 · 변수 @forfeit = yes)', pick.allowForfeit !== false, (value) => {
            pick.allowForfeit = value ? undefined : false;
            change();
          }),
        );
      }
      if (pick && mode === 'pick-rental') {
        form.append(
          row('고를 수', numberInput(pick.pick, (value) => {
            pick.pick = Math.max(1, Math.min(3, value ?? 3));
            change();
          }, { min: 1, max: 3 })),
          checkbox('첫 파트너도 후보에 넣기 (끄면 대여 포켓몬만)', pick.withStarter !== false, (value) => {
            pick.withStarter = value ? undefined : false;
            const max = value ? 5 : 6;
            if (pick.rentalCount > max) pick.rentalCount = max;
            context.rerender();
          }),
          row('대여 후보 (포켓몬 번호, 줄마다)', linesInput(pick.rentals, (value) => {
            pick.rentals = value;
            change();
          }, 3), pick.withStarter !== false ? '스타터와 같은 종은 건너뜁니다.' : '앞에서부터 대여 수만큼 씁니다.'),
          row('대여 수', numberInput(pick.rentalCount, (value) => {
            pick.rentalCount = Math.max(0, Math.min(pick.withStarter !== false ? 5 : 6, value ?? 0));
            change();
          }, { min: 0, max: pick.withStarter !== false ? 5 : 6 })),
          row('대여 레벨', numberInput(pick.rentalLevel, (value) => {
            pick.rentalLevel = Math.max(1, Math.min(100, value ?? 5));
            change();
          }, { min: 1, max: 100 })),
        );
      }
      if (pick) {
        form.append(
          row('VS 화면 제목', textInput(pick.title, (value) => {
            pick.title = value;
            change();
          })),
          row('VS 화면 작은 글', textInput(pick.subtitle, (value) => {
            pick.subtitle = value;
            change();
          }, '(예: 3판 2선)')),
        );
      }

      // ── 경기 방식 ──
      section('경기 방식');
      form.append(
        row('판 수', select([
          option('1', '단판'),
          option('3', '3판 2선'),
          option('5', '5판 3선'),
          option('7', '7판 4선'),
        ], String(step.games ?? 1), (value) => {
          step.games = Number(value) > 1 ? Number(value) : undefined;
          change();
        }), step.wait === false
          ? '배틀 중 대사(기다리지 않기)를 켜면 단판으로만 합니다.'
          : '과반을 먼저 이기면 끝. 판마다 다시 고릅니다.'),
        row('맵', select([option('', '(지금 맵)'), ...context.maps().map((key) => option(key, key))], step.map ?? '', (value) => {
          step.map = value;
          change();
        })),
        row('배틀 배경음', soundPicker('bgm', bgmOptions([option('', '(리그 배틀)')]), step.bgm ?? '', (value) => {
          step.bgm = value;
          change();
        })),
        checkbox('결과창 보이기', step.resultScreen !== false, (value) => {
          step.resultScreen = value ? undefined : false;
          change();
        }),
        checkbox('배틀이 끝날 때까지 기다리기 (끄면 배틀 중 대사·교체 실습)', step.wait !== false, (value) => {
          step.wait = value ? undefined : false;
          context.rerender();
        }),
      );
      if (step.wait === false) {
        form.append(el('p', 'se-note', '배틀 중 사건: battle-switch-ready(처음 교체 가능) · battle-switched(교체함) · battle-done(끝, win/lose/draw). 변수: {@foeLead} {@counter} {@counterSlot}'));
      }

      // ── 결과·보상 ──
      section('결과·보상');
      form.append(
        checkbox('이기면 경험치', step.exp, (value) => {
          step.exp = value;
          change();
        }),
        checkbox('피로도·부상 없음', step.noFatigue, (value) => {
          step.noFatigue = value;
          change();
        }),
        checkbox('양쪽 모두 Lv.50 고정', step.level50 === true, (value) => {
          step.level50 = value;
          change();
        }),
        checkbox('친밀도 변화 (승 +10 / 패 -5)', step.friendship, (value) => {
          step.friendship = value;
          change();
        }),
        row('결과 변수', textInput(step.variable, (value) => {
          step.variable = value;
          change();
        }), 'win / lose / draw (시리즈면 시리즈 결과). {var:@game} 마지막 판 · {var:@seriesWins}/{var:@seriesLosses} 승패 수 · {var:@forfeit} 기권이면 yes'),
      );
      break;
    }
    case 'give': {
      const reward = step.reward;
      form.append(row('보상 종류', select([
        option('item', '도구'),
        option('money', '돈'),
        option('pokemon', '포켓몬'),
        option('egg', '알'),
        option('exp', '경험치'),
        option('friendship', '친밀도'),
        option('fatigue', '피로도 (음수 = 회복)'),
        option('facility', '시설 (울타리)'),
        option('furniture', '가구·바닥 타일'),
      ], reward.kind, (value) => {
        const item = value === 'item' ? 'oranberry' : value === 'facility' ? 'fence_s' : value === 'furniture' ? FURNITURE[0].id : undefined;
        step.reward = { kind: value as typeof reward.kind, amount: value === 'money' ? 1000 : value === 'exp' ? 100 : 1, item, mon: value === 'pokemon' ? defaultMon() : undefined };
        context.rerender();
      })));
      if (reward.kind === 'item') {
        form.append(row('도구', searchInput(reward.item ?? '', [option('@스타터타입도구', '스타터 첫 타입의 1.2배 도구'), ...itemEntries()], (value) => {
          reward.item = value;
          change();
        })));
      }
      if (reward.kind === 'facility') {
        const fences = Object.entries(DATA.items).filter(([, info]) => info.kind === 'facility').map(([id, info]) => option(id, info.ko ?? id));
        form.append(row('시설', select(fences, reward.item ?? 'fence_s', (value) => {
          reward.item = value;
          change();
        })));
      }
      if (reward.kind === 'furniture') {
        const entries = [
          ...FURNITURE.map((def) => option(def.id, `${def.category} · ${def.name}`)),
          ...FLOOR_THEMES.map((theme) => option(`floor:${theme.id}`, `바닥 타일 · ${theme.ko}`)),
        ];
        form.append(row('가구·바닥 타일', searchInput(reward.item ?? '', entries, (value) => {
          reward.item = value;
          change();
        }), '건축 모드(망치) 보관함에 들어갑니다'));
      }
      if (reward.kind !== 'pokemon') {
        form.append(row(reward.kind === 'item' || reward.kind === 'egg' || reward.kind === 'facility' || reward.kind === 'furniture' ? '개수' : '양', numberInput(reward.amount ?? 1, (value) => {
          reward.amount = value ?? 0;
          change();
        })));
      }
      if (reward.kind === 'exp' || reward.kind === 'friendship' || reward.kind === 'fatigue') {
        form.append(row('누구에게', select([option('starter', '첫 파트너'), option('party', '목장 전원')], reward.target ?? 'starter', (value) => {
          reward.target = value === 'party' ? 'party' : 'starter';
          change();
        })));
      }
      if (reward.kind === 'pokemon') {
        reward.mon ??= defaultMon();
        form.append(monForm(reward.mon, context, null));
      }
      form.append(checkbox('획득 팝업 보이기', step.popup, (value) => {
        step.popup = value;
        change();
      }));
      break;
    }
    case 'promotion':
      form.append(
        row('등급', select(RANK_OPTIONS, step.rank, (value) => {
          step.rank = value as typeof step.rank;
          change();
        })),
        checkbox('실제로 승급시키기 (끄면 팝업만)', step.promote, (value) => {
          step.promote = value;
          change();
        }),
      );
      break;
    case 'guide': {
      form.append(
        row('안내 글', textArea(step.text, (value) => {
          step.text = value;
          change();
        }, 2)),
        row('자주 쓰는 대상', select([option('', '(고르면 아래 칸이 채워집니다)'), ...TARGET_PRESETS.map((entry) => option(entry.selector, entry.label))], '', (value) => {
          if (!value) return;
          step.target = value;
          context.rerender();
        })),
        row('대상 선택자', textInput(step.target, (value) => {
          step.target = value;
          change();
        }), '이 버튼만 누를 수 있게 하고 노란 테두리로 강조합니다.'),
        row('더 허용할 곳 (줄마다)', linesInput(step.allow ?? [], (value) => {
          step.allow = value;
          change();
        }), '비우면 대상 말고는 모두 막고 주변을 어둡게 합니다.'),
        row('막을 곳 (줄마다)', linesInput(step.deny ?? [], (value) => {
          step.deny = value;
          change();
        })),
        checkbox('강조 테두리', step.spotlight !== false, (value) => {
          step.spotlight = value;
          change();
        }),
        checkbox('기다리는 동안 배틀 시간 멈춤', Boolean(step.freeze), (value) => {
          step.freeze = value || undefined;
          change();
        }),
        row('시간 제한 (ms, 비우면 없음)', numberInput(step.timeoutMs ?? null, (value) => {
          step.timeoutMs = value ?? undefined;
          change();
        }, { min: 0, step: 500, allowEmpty: true }), '이 시간이 지나면 조건이 안 돼도 넘어갑니다 (위치 안내만 할 때).'),
        untilForm(step.until ?? { kind: 'click' }, (until) => {
          step.until = until.kind === 'click' ? null : until;
        }, context, true),
      );
      break;
    }
    case 'waitFor':
      form.append(
        row('안내 글', textArea(step.text ?? '', (value) => {
          step.text = value;
          change();
        }, 2), '(비우면 안내 없이 기다립니다)'),
        untilForm(step.until, (until) => {
          step.until = until;
        }, context, false),
        row('누를 수 있는 곳 (줄마다)', linesInput(step.allow ?? [], (value) => {
          step.allow = value;
          change();
        }), '비우면 모든 곳'),
        row('막을 곳 (줄마다)', linesInput(step.deny ?? [], (value) => {
          step.deny = value;
          change();
        })),
        checkbox('기다리는 동안 배틀 시간 멈춤', Boolean(step.freeze), (value) => {
          step.freeze = value || undefined;
          change();
        }),
        row('시간 제한 (ms, 비우면 없음)', numberInput(step.timeoutMs ?? null, (value) => {
          step.timeoutMs = value ?? undefined;
          change();
        }, { min: 0, step: 500, allowEmpty: true })),
      );
      break;
    case 'chain':
      form.append(
        row('이어서 재생할 스토리', select([option('', '(고르기)'), ...context.stories().map((entry) => option(entry.id, entry.title))], step.story, (value) => {
          step.story = value;
          change();
        }), '이 스토리를 끝낸 것으로 적고 바로 이어 재생합니다. 검은 화면으로 끝났으면 그 화면에서 이어집니다.'),
      );
      break;
    case 'rule':
      form.append(ruleForm(step.rules, context));
      break;
    case 'ranchReady':
      form.append(row('목장 동물', select([option('miltank', '밀탱크 (튼튼밀크)'), option('mareep', '메리프 (푹신한털)'), option('porygon', '폴리곤 (기술머신)')], step.animal, (value) => {
        step.animal = value as typeof step.animal;
        change();
      })));
      break;
    case 'checkpoint':
      form.append(
        row('이름', textInput(step.name, (value) => {
          step.name = value;
          change();
        }), '앱을 껐다 켜면 여기서 다시 재생합니다. 이미 받은 보상·끝낸 배틀은 다시 하지 않습니다.'),
        row('다시 열 때 깔 화면', select([option('home', '목장'), option('scene', '앞의 배경(맵·그림)')], step.restore, (value) => {
          step.restore = value === 'scene' ? 'scene' : 'home';
          change();
        })),
      );
      break;
    case 'nextDay':
      form.append(el('p', 'se-note', '다음 날 낮으로 넘깁니다. 날짜 연출·리그 시뮬·뉴스 준비는 평소처럼 하고, 뉴스 팝업은 스토리가 끝난 뒤에 뜹니다.'));
      break;
    case 'advanceTurn':
      form.append(el('p', 'se-note', '때(낮→황혼→밤)를 하나 넘깁니다. 밤이면 다음 날로.'));
      break;
    case 'closeScreens':
      form.append(el('p', 'se-note', '열린 창을 닫고 목장으로 돌아갑니다. 사파리 안이면 퇴장(턴 1)합니다.'));
      break;
    case 'end':
      form.append(el('p', 'se-note', '여기서 스토리를 끝냅니다. 뒤의 스텝은 재생하지 않습니다.'));
      break;
    default:
      break;
  }
  return form;
}

// ---- 발동 조건 폼 ----

/** 계절 안 날 → 요일 (1일 = 월) */
const WEEKDAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];
const SEASON_ORDER = ['봄', '여름', '가을', '겨울'];

/** 절대 일(첫 봄 1일 = 1) → '여름 4일 목요일' (2년차부터는 앞에 'n년차') */
function dayLabel(absolute: number): string {
  const index = Math.floor((absolute - 1) / DAYS_PER_SEASON);
  const day = ((absolute - 1) % DAYS_PER_SEASON) + 1;
  const year = Math.floor(index / 4) + 1;
  const season = SEASON_ORDER[index % 4];
  return `${year > 1 ? `${year}년차 ` : ''}${season} ${day}일 ${WEEKDAY_NAMES[(day - 1) % DAYS_PER_WEEK]}요일`;
}

/** 승급 뒤 N일 예시: 봄 1일(튜토리얼 주니어 승급)·여름 14일(리그 결승 승급) 기준 */
export function promotionExample(days: number | null | undefined): string {
  if (days === null || days === undefined) return '비우면 승급과 상관없이 발동합니다.';
  const n = Math.max(0, Math.floor(days));
  const fromSpring = dayLabel(1 + n);
  const fromFinal = dayLabel(DAYS_PER_SEASON + LEAGUE_FINAL_DAY + n);
  const finalDay = dayLabel(DAYS_PER_SEASON + LEAGUE_FINAL_DAY);
  return `예: 봄 1일 월요일에 승급했다면 → ${fromSpring}부터 · ${finalDay}(리그 결승)에 승급했다면 → ${fromFinal}부터`;
}

export function triggerForm(story: StoryDef, context: FormContext): HTMLElement {
  const trigger: StoryTrigger = story.trigger;
  const form = el('div', 'se-form');
  const change = context.onChange;
  const otherStories = context.stories().filter((entry) => entry.id !== story.id);
  form.append(
    row('발동 시점', select([
      option('home', '목장이 조용할 때 (조건이 맞으면 바로)'),
      option('dayStart', '하루 시작 (그날 조건이 맞는 첫 순간, 목장 스토리보다 먼저)'),
      option('event', '게임 사건 (코드가 이름으로 부를 때)'),
      option('manual', '자동 발동 안 함 (미리보기 전용)'),
    ], trigger.timing, (value) => {
      trigger.timing = value as StoryTrigger['timing'];
      context.rerender();
    })),
  );
  if (trigger.timing === 'event') {
    form.append(row('사건 이름', textInput(trigger.event ?? '', (value) => {
      trigger.event = value;
      change();
    }, 'new-game'), 'new-game = 스타터를 고른 직후 (전투 튜토리얼 시험) · brave-champion = 브레이브 리그 1위 시상식을 닫은 직후 (엔딩 크레딧)'));
  }
  form.append(
    row('등급 (비우면 모두)', chips(RANK_OPTIONS, trigger.ranks ?? [], (values) => {
      trigger.ranks = values as StoryTrigger['ranks'];
      change();
    })),
    row('계절 (비우면 모두)', chips(SEASON_OPTIONS, trigger.seasons ?? [], (values) => {
      trigger.seasons = values as StoryTrigger['seasons'];
      change();
    })),
    row('시즌 (비우면 모두)', chips(PHASE_OPTIONS, trigger.phases ?? [], (values) => {
      trigger.phases = values as StoryTrigger['phases'];
      change();
    }), '프리시즌 = 봄·가을, 정규시즌 = 여름·겨울'),
    row('요일 (비우면 모두)', chips(WEEKDAY_OPTIONS, trigger.weekdays ?? [], (values) => {
      trigger.weekdays = values;
      change();
    })),
    row('때 (비우면 모두)', chips(PERIOD_OPTIONS, trigger.periods ?? [], (values) => {
      trigger.periods = values as StoryTrigger['periods'];
      change();
    })),
  );
  const range = (label: string, min: number | null | undefined, max: number | null | undefined, set: (min: number | null, max: number | null) => void, limits: { min: number; max: number }) => {
    const line = el('div', 'se-range');
    let low = min ?? null;
    let high = max ?? null;
    line.append(
      numberInput(low, (value) => {
        low = value;
        set(low, high);
        change();
      }, { ...limits, allowEmpty: true }),
      el('span', '', '~'),
      numberInput(high, (value) => {
        high = value;
        set(low, high);
        change();
      }, { ...limits, allowEmpty: true }),
    );
    return row(label, line);
  };
  form.append(
    range(`날 (계절 안 1~${DAYS_PER_SEASON})`, trigger.dayMin, trigger.dayMax, (min, max) => {
      trigger.dayMin = min;
      trigger.dayMax = max;
    }, { min: 0, max: DAYS_PER_SEASON }),
    range('년차', trigger.yearMin, trigger.yearMax, (min, max) => {
      trigger.yearMin = min;
      trigger.yearMax = max;
    }, { min: 1, max: 99 }),
    (() => {
      // 승급 뒤 N일: 적은 숫자로 실제 날짜 예시를 바로 보여 준다 (2026-10-26 사용자 지시)
      const example = el('span', 'se-field-hint');
      const draw = (): void => {
        example.textContent = promotionExample(trigger.daysAfterPromotion);
      };
      const field = row('승급 뒤 며칠 (비우면 상관없음)', numberInput(trigger.daysAfterPromotion ?? null, (value) => {
        trigger.daysAfterPromotion = value;
        draw();
        change();
      }, { min: 0, allowEmpty: true }));
      draw();
      field.append(example);
      return field;
    })(),
    row('다른 스토리를 끝낸 뒤', select([option('', '(상관없음)'), ...otherStories.map((entry) => option(entry.id, entry.title))], trigger.afterStory?.id ?? '', (value) => {
      trigger.afterStory = value ? { id: value, days: trigger.afterStory?.days ?? 0 } : null;
      context.rerender();
    })),
  );
  if (trigger.afterStory) {
    form.append(row('그 뒤 며칠', numberInput(trigger.afterStory.days, (value) => {
      if (trigger.afterStory) trigger.afterStory.days = value ?? 0;
      change();
    }, { min: 0 })));
  }
  form.append(
    row('먼저 끝내야 하는 스토리', chips(otherStories.map((entry) => option(entry.id, entry.title)), trigger.requires ?? [], (values) => {
      trigger.requires = values;
      change();
    })),
    row('가진 돈 이상', numberInput(trigger.moneyMin ?? null, (value) => {
      trigger.moneyMin = value;
      change();
    }, { min: 0, allowEmpty: true })),
    row('목장 포켓몬 수 이상', numberInput(trigger.partyMin ?? null, (value) => {
      trigger.partyMin = value;
      change();
    }, { min: 0, allowEmpty: true })),
    checkbox('이번 주 뉴스를 닫은 뒤에만 (월요일 뉴스 다음에 재생)', Boolean(trigger.newsSeen), (value) => {
      trigger.newsSeen = value || undefined;
      change();
    }),
    row('세이브 플래그', textInput(trigger.flag?.key ?? '', (value) => {
      trigger.flag = value ? { key: value, value: trigger.flag?.value ?? '' } : null;
      change();
    }, '(비우면 상관없음)')),
    row('플래그 값', textInput(trigger.flag?.value ?? '', (value) => {
      if (trigger.flag) trigger.flag.value = value;
      change();
    }, '(비우면 켜져 있기만 하면)')),
  );
  return form;
}

/** 게임 상태 확인 스텝의 항목 이름 (2026-10-26) */
const CHECK_LABELS: Record<string, string> = {
  explored: '탐험을 보내 본 적 있음',
  canExplore: '지금 탐험 보낼 포켓몬 있음',
  canTrain: '지금 훈련·경기에 나갈 포켓몬 있음',
  partyCount: '목장 포켓몬 수',
};

