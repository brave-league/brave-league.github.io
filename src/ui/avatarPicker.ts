// 온라인 리그 프로필 그림 (2026-10-30 사용자): 포켓몬 초상화·표정 초상화 중에서 검색해 고른다.
// 그림: public/assets/portrait-emotion/<key>.webp (표정을 가로 한 줄로 붙인 40px 칸, scripts/portrait-emotions.cjs)
// 목록: public/assets/data/portrait_emotions.json { key: ['Normal', 'Happy', ...] } (줄 그림의 칸 순서)
// 고르기 칸은 도감처럼 도감 번호순 박스 아이콘 + 이름·번호 검색 + 타입. 누르면 그 포켓몬의 표정 줄이 나오고 위 네모 칸에 크게 보인다.
import { ASSET_BASE, portraitUrl, type RosterEntry } from '../assets/roster';
import { DATA } from '../game/data';
import { el } from './dom';
import './avatarPicker.css';

export type EmotionIndex = Record<string, string[]>;
type IconInfo = Record<string, { shiny: boolean; female: boolean }>;

let emotionTask: Promise<EmotionIndex> | null = null;
let iconTask: Promise<IconInfo> | null = null;

export function loadPortraitEmotions(): Promise<EmotionIndex> {
  emotionTask ??= fetch(`${ASSET_BASE}data/portrait_emotions.json`)
    .then((response) => (response.ok ? (response.json() as Promise<EmotionIndex>) : {}))
    .catch(() => ({}));
  return emotionTask;
}

/** 박스 아이콘이 있는 종 (박스·도감과 같은 data/box_icons.json) */
export function loadBoxIconInfo(): Promise<IconInfo> {
  iconTask ??= fetch(`${ASSET_BASE}data/box_icons.json`)
    .then((response) => (response.ok ? (response.json() as Promise<IconInfo>) : {}))
    .catch(() => ({}));
  return iconTask;
}

/** 종·이로치·성별로 박스 아이콘 주소 (없으면 초상화) */
export function memberIconUrl(icons: IconInfo, entry: RosterEntry, shiny: boolean, female: boolean): string {
  const info = icons[entry.key];
  if (!info) return portraitUrl(entry, shiny, female);
  const color = shiny && info.shiny ? 'shiny' : 'regular';
  return `${ASSET_BASE}box/${color}/${entry.key}${female && info.female ? '-f' : ''}.png`;
}

export const EMOTION_KO: Record<string, string> = {
  Normal: '기본',
  Happy: '기쁨',
  Joyous: '환희',
  Inspired: '감동',
  Determined: '결의',
  Surprised: '놀람',
  Angry: '화남',
  Sad: '슬픔',
  'Teary-Eyed': '글썽',
  Crying: '울음',
  Worried: '걱정',
  Pain: '아픔',
  Dizzy: '어질',
  Stunned: '멍',
  Shouting: '외침',
  Sigh: '한숨',
  Special0: '특별1',
  Special1: '특별2',
  Special2: '특별3',
  Special3: '특별4',
};

/**
 * 프로필 네모 그림. 표정 줄 그림에서 그 칸만 잘라 size 로 키운다.
 * image 가 있으면(CPU 트레이너) 그 그림을 쓴다. 모르는 key 면 '?'
 */
export function avatarFace(key: string, emotion: string, index: EmotionIndex, size: number, image: string | null = null): HTMLElement {
  const face = el('span', 'ol-avatar');
  face.style.width = `${size}px`;
  face.style.height = `${size}px`;
  if (image) {
    const img = document.createElement('img');
    img.src = `${ASSET_BASE}${image}`;
    img.alt = '';
    img.draggable = false;
    face.classList.add('is-trainer');
    face.append(img);
    return face;
  }
  const list = index[key];
  if (!list?.length) {
    face.classList.add('is-empty');
    face.textContent = '?';
    return face;
  }
  const at = Math.max(0, list.indexOf(emotion));
  face.style.backgroundImage = `url("${ASSET_BASE}portrait-emotion/${key}.webp")`;
  face.style.backgroundSize = `${list.length * size}px ${size}px`;
  face.style.backgroundPosition = `${-at * size}px 0`;
  face.dataset.key = key;
  face.dataset.emotion = list[at];
  return face;
}

const TYPE_ORDER = ['Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

export interface AvatarPickerOptions {
  byKey: Map<string, RosterEntry>;
  emotions: EmotionIndex;
  key: string;
  emotion: string;
  onChange: (key: string, emotion: string) => void;
}

export class AvatarPicker {
  readonly root = el('div', 'ol-avatar-picker');
  private readonly entries: RosterEntry[];
  private key: string;
  private emotion: string;
  private query = '';
  private type = '';
  private icons: IconInfo = {};
  private iconsReady = false;
  private readonly preview = el('div', 'ol-avatar-preview');
  private readonly faces = el('div', 'ol-avatar-faces');
  private readonly grid = el('div', 'ol-avatar-grid');

  constructor(private readonly options: AvatarPickerOptions) {
    this.key = options.key;
    this.emotion = options.emotion;
    this.entries = [...options.byKey.values()]
      .filter((entry) => entry.available && options.emotions[entry.key]?.length)
      .sort((a, b) => a.no.localeCompare(b.no) || a.key.localeCompare(b.key));
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'ol-avatar-search';
    search.placeholder = '이름·번호로 찾기';
    search.spellcheck = false;
    search.autocomplete = 'off';
    search.setAttribute('aria-label', '프로필 포켓몬 검색');
    search.addEventListener('input', () => {
      this.query = search.value;
      this.renderGrid();
    });
    const type = document.createElement('select');
    type.className = 'ol-avatar-type';
    type.setAttribute('aria-label', '타입');
    for (const id of ['', ...TYPE_ORDER]) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = id ? (DATA.types[id]?.ko ?? id) : '타입 전체';
      type.append(option);
    }
    type.addEventListener('change', () => {
      this.type = type.value;
      this.renderGrid();
    });
    const controls = el('div', 'ol-avatar-controls');
    controls.append(search, type);
    const top = el('div', 'ol-avatar-top');
    top.append(this.preview, this.faces);
    this.root.append(top, controls, this.grid);
    this.renderTop();
    this.renderGrid();
    void loadBoxIconInfo().then((icons) => {
      this.icons = icons;
      this.iconsReady = true;
      this.renderGrid();
    });
  }

  get value(): { key: string; emotion: string } {
    return { key: this.key, emotion: this.emotion };
  }

  private set(key: string, emotion: string): void {
    this.key = key;
    this.emotion = emotion;
    this.renderTop();
    for (const cell of this.grid.querySelectorAll<HTMLElement>('.ol-avatar-cell')) {
      cell.classList.toggle('is-selected', cell.dataset.key === key);
    }
    this.options.onChange(key, emotion);
  }

  private renderTop(): void {
    const entry = this.options.byKey.get(this.key);
    const big = avatarFace(this.key, this.emotion, this.options.emotions, 96);
    const name = el('strong', 'ol-avatar-name', entry ? `No.${entry.no} ${entry.ko}` : '포켓몬을 고르세요');
    const mood = el('span', 'ol-avatar-mood', EMOTION_KO[this.emotion] ?? this.emotion);
    this.preview.replaceChildren(big, name, mood);
    const list = this.options.emotions[this.key] ?? [];
    this.faces.replaceChildren(
      ...list.map((emotion) => {
        const button = el('button', `ol-avatar-face${emotion === this.emotion ? ' is-selected' : ''}`);
        button.type = 'button';
        button.dataset.emotion = emotion;
        button.title = EMOTION_KO[emotion] ?? emotion;
        button.append(avatarFace(this.key, emotion, this.options.emotions, 40));
        button.addEventListener('click', () => this.set(this.key, emotion));
        return button;
      }),
    );
  }

  private renderGrid(): void {
    if (!this.iconsReady) {
      this.grid.replaceChildren(el('p', 'ol-empty', '포켓몬을 불러오는 중…'));
      return;
    }
    const raw = this.query.trim().toLowerCase();
    const number = /^\d+$/.test(raw) ? Number(raw) : null;
    const list = this.entries.filter((entry) => {
      if (this.type && !entry.types.includes(this.type)) return false;
      if (!raw) return true;
      if (number !== null) return Number(entry.no) === number;
      return entry.ko.toLowerCase().includes(raw) || entry.en.toLowerCase().includes(raw);
    });
    const cells = list.map((entry) => {
      const cell = el('button', `ol-avatar-cell${entry.key === this.key ? ' is-selected' : ''}`);
      cell.type = 'button';
      cell.dataset.key = entry.key;
      cell.title = `No.${entry.no} ${entry.ko}`;
      const img = document.createElement('img');
      img.src = memberIconUrl(this.icons, entry, false, false);
      img.alt = '';
      img.loading = 'lazy';
      img.draggable = false;
      cell.append(img, el('span', 'ol-avatar-cell-name', entry.ko));
      // 다른 포켓몬을 고르면 표정은 '기본'으로
      cell.addEventListener('click', () => this.set(entry.key, this.options.emotions[entry.key]?.[0] ?? 'Normal'));
      return cell;
    });
    this.grid.replaceChildren(...(cells.length ? cells : [el('p', 'ol-empty', '찾는 포켓몬이 없습니다.')]));
  }
}
