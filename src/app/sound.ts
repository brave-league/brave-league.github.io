// 게임 사운드 (2026-10-23): 배경음/BGM과 효과음/SFX를 카테고리별로 여러 파일 중 랜덤 재생.
// 파일은 개발자 설정에서 올려 public/assets/audio/<kind>/<category>/ 에 두고 manifest.json 에 기록한다.
// 소리 크기는 전역(설정 팝업) × 카테고리별(개발자 설정)로 곱한다. 아직 실제 음원이 없으면 조용히 넘어간다.
import { ASSET_BASE } from '../assets/roster';

export type SoundKind = 'bgm' | 'sfx' | 'move';

export interface SoundCategory {
  id: string;
  kind: SoundKind;
  ko: string;
  desc: string;
  /** 칸 안에서 랜덤이 아니라 곡을 하나씩 고르는 칸 (배경음 id = '<칸>/<파일 이름>', 예: 캐릭터 테마곡) */
  perFile?: boolean;
}

/**
 * 배경음 id 를 칸과 파일로 나눈다 (2026-10-28). 'TEMA/오로라테마.mp3' → 칸 TEMA 의 그 곡 하나,
 * 'home' → 칸 home 안에서 랜덤 (file = null).
 */
export function splitSoundId(id: string): { category: string; file: string | null } {
  const at = id.indexOf('/');
  return at < 0 ? { category: id, file: null } : { category: id.slice(0, at), file: id.slice(at + 1) };
}

/** 곡 하나를 고른 배경음의 보이는 이름: '오로라테마.mp3' → '오로라테마' */
export function soundFileLabel(file: string): string {
  return file.replace(/\.[a-z0-9]+$/i, '');
}

export const SOUND_CATEGORIES: SoundCategory[] = [
  { id: 'award', kind: 'bgm', ko: '시상식', desc: '리그 시상식에서 반복 재생' },
  { id: 'promotion', kind: 'sfx', ko: '승급 팝업창', desc: '트레이너 승급 팝업이 열릴 때' },
  // 스토리 (2026-10-25): 스토리 생성기에서 고르는 배경음·효과음. 파일을 올리기 전까지 무음.
  { id: 'story-village', kind: 'bgm', ko: '스토리: 마을', desc: '마을 장면 (튜토리얼 친구들)' },
  { id: 'story-calm', kind: 'bgm', ko: '스토리: 잔잔', desc: '평온한 대화 장면' },
  { id: 'story-cheerful', kind: 'bgm', ko: '스토리: 경쾌', desc: '밝고 즐거운 장면' },
  { id: 'story-tense', kind: 'bgm', ko: '스토리: 긴장', desc: '긴장되는 장면' },
  { id: 'story-sad', kind: 'bgm', ko: '스토리: 슬픔', desc: '슬픈 장면' },
  { id: 'story-tutorial', kind: 'bgm', ko: '스토리: 목장 튜토리얼', desc: '목장 안내 튜토리얼 동안' },
  { id: 'item-get', kind: 'sfx', ko: '아이템 획득', desc: '스토리 보상 팝업이 열릴 때' },
  { id: 'story-surprise', kind: 'sfx', ko: '스토리: 놀람', desc: '대사에서 놀랄 때' },
  { id: 'story-laugh', kind: 'sfx', ko: '스토리: 웃음', desc: '대사에서 웃을 때' },
  // 배경음 정리 (2026-10-26 사용자 지시): 홈에서 여는 팝업(센터·훈련·아르바이트·프리배틀 로비·사파리 로비 등)은
  // 배경음을 바꾸지 않고 홈 UI 곡이 끊기지 않게 이어진다. 화면을 바꾸는 곳(지하투기장·타이틀매치·사파리 맵·배틀)만 따로 튼다.
  // 겹치던 칸(리그 배틀 배틀중·프리배틀 배틀중·결승전 배틀 배틀중)과 팝업 칸(포켓몬센터·훈련장·아르바이트)은 없앴다.
  { id: 'login', kind: 'bgm', ko: '로그인창', desc: '시작·로그인 화면에서 반복 재생' },
  { id: 'home', kind: 'bgm', ko: '홈 UI', desc: '목장과 목장에서 여는 모든 팝업(센터·훈련·아르바이트·상점·로비 등)에서 끊기지 않고 반복' },
  { id: 'safari', kind: 'bgm', ko: '사파리존 맵', desc: '사파리 맵에 들어가 있는 동안 (맵 고르는 창은 홈 UI 곡)' },
  { id: 'arena', kind: 'bgm', ko: '지하투기장 예측 화면', desc: '레드·블루를 고르는 지하투기장 화면' },
  { id: 'arena-battle', kind: 'bgm', ko: '지하투기장 배틀 중', desc: '지하투기장 관전 배틀 중' },
  { id: 'title-tab', kind: 'bgm', ko: '타이틀매치 목록·선택', desc: '타이틀매치 목록·출전 선택 화면' },
  { id: 'title-battle', kind: 'bgm', ko: '타이틀매치 배틀 중', desc: '타이틀매치 배틀 중' },
  { id: 'free-battle', kind: 'bgm', ko: '프리배틀 배틀 중', desc: '프리배틀 배틀 중 (난이도·출전 고르는 창은 홈 UI 곡)' },
  { id: 'league-select', kind: 'bgm', ko: '리그·친선전 출전 선택', desc: '친선전 6→3 출전 선택 화면' },
  { id: 'league-battle', kind: 'bgm', ko: '리그·친선전 배틀 중', desc: '친선전·전투 튜토리얼·스토리 배틀 중' },
  { id: 'final-select', kind: 'bgm', ko: '리그 결승 출전 선택', desc: '리그 결승 6→3 출전 선택 화면' },
  { id: 'final-battle', kind: 'bgm', ko: '리그 결승 배틀 중', desc: '리그 결승(5판 3선) 배틀 중' },
  { id: 'victory', kind: 'bgm', ko: '승리 결과', desc: '배틀에서 이겨 결과 창이 뜰 때' },
  { id: 'ending', kind: 'bgm', ko: '엔딩 크레딧', desc: '브레이브 리그 우승 뒤 엔딩 크레딧 (끝나면 줄여 끈다)' },
  // 캐릭터 배틀 테마곡 (2026-10-28 사용자): bgm/TEMA/ 폴더의 곡을 스토리 생성기에서 **한 곡씩** 고른다 (id 'TEMA/<파일 이름>').
  // 개발 서버에서는 폴더에 파일을 넣기만 해도 manifest 에 올라간다 (vite.config.ts audioDevPlugin 의 폴더 맞추기).
  { id: 'TEMA', kind: 'bgm', ko: '캐릭터 테마곡', desc: '캐릭터별 배틀 테마 — 스토리 생성기에서 곡을 하나씩 고른다 (폴더 bgm/TEMA)', perFile: true },
  { id: 'click', kind: 'sfx', ko: '버튼 클릭', desc: '일반 버튼을 누를 때' },
  { id: 'center-heal', kind: 'sfx', ko: '포켓몬센터 회복', desc: '회복이 끝났을 때' },
  { id: 'exploration-return', kind: 'sfx', ko: '탐험 복귀', desc: '탐험에서 돌아온 팝업이 열릴 때' },
  { id: 'discharge', kind: 'sfx', ko: '퇴원', desc: '조기 퇴원 팝업이 열릴 때' },
  { id: 'egg-hatch', kind: 'sfx', ko: '알 부화', desc: '알 부화 결과 팝업이 열릴 때' },
  { id: 'level-up', kind: 'sfx', ko: '레벨업', desc: '경험치로 레벨이 올랐을 때' },
  { id: 'success', kind: 'sfx', ko: '성공', desc: '아르바이트·포획 등 성공' },
  { id: 'great-success', kind: 'sfx', ko: '대성공', desc: '아르바이트 대성공' },
  { id: 'failure', kind: 'sfx', ko: '실패', desc: '아르바이트 실패·대실패' },
  { id: 'defeat', kind: 'sfx', ko: '패배', desc: '배틀 패배 결과' },
  { id: 'purchase', kind: 'sfx', ko: '구매', desc: '상점·업그레이드 구매' },
  { id: 'capture', kind: 'sfx', ko: '포획 성공', desc: '사파리 포획 성공' },
  { id: 'ball-throw', kind: 'sfx', ko: '볼 던지기', desc: '사파리 볼을 던질 때' },
  { id: 'flee', kind: 'sfx', ko: '도망', desc: '야생 포켓몬이 도망갈 때' },
  { id: 'shiny', kind: 'sfx', ko: '이로치', desc: '이로치를 만났을 때' },
  { id: 'injury', kind: 'sfx', ko: '부상', desc: '부상 발생' },
  { id: 'turn', kind: 'sfx', ko: '턴 진행', desc: '날짜·시간이 넘어갈 때' },
  { id: 'ball-shake', kind: 'sfx', ko: '볼 흔들림', desc: '사파리 볼이 흔들릴 때마다' },
  { id: 'ball-stop', kind: 'sfx', ko: '볼 멈춤', desc: '사파리 볼이 흔들림을 멈췄을 때' },
  { id: 'ball-open', kind: 'sfx', ko: '볼에서 나올 때', desc: '배틀에서 포켓몬이 볼에서 나올 때' },
  { id: 'ball-return', kind: 'sfx', ko: '볼로 들어갈 때', desc: '배틀에서 포켓몬이 볼로 들어갈 때' },
  // 변화기는 타입과 무관하게 이 효과음 하나로 통일한다. 기본은 파일이 없어 무음 (2026-10-25).
  { id: 'status', kind: 'sfx', ko: '변화기', desc: '변화기(상태 변화 기술)가 발동할 때. 기본은 소리 없음' },
  { id: 'normal', kind: 'move', ko: '노말', desc: '노말 타입 기술이 발동할 때' },
  { id: 'fire', kind: 'move', ko: '불꽃', desc: '불꽃 타입 기술이 발동할 때' },
  { id: 'water', kind: 'move', ko: '물', desc: '물 타입 기술이 발동할 때' },
  { id: 'electric', kind: 'move', ko: '전기', desc: '전기 타입 기술이 발동할 때' },
  { id: 'grass', kind: 'move', ko: '풀', desc: '풀 타입 기술이 발동할 때' },
  { id: 'ice', kind: 'move', ko: '얼음', desc: '얼음 타입 기술이 발동할 때' },
  { id: 'fighting', kind: 'move', ko: '격투', desc: '격투 타입 기술이 발동할 때' },
  { id: 'poison', kind: 'move', ko: '독', desc: '독 타입 기술이 발동할 때' },
  { id: 'ground', kind: 'move', ko: '땅', desc: '땅 타입 기술이 발동할 때' },
  { id: 'flying', kind: 'move', ko: '비행', desc: '비행 타입 기술이 발동할 때' },
  { id: 'psychic', kind: 'move', ko: '에스퍼', desc: '에스퍼 타입 기술이 발동할 때' },
  { id: 'bug', kind: 'move', ko: '벌레', desc: '벌레 타입 기술이 발동할 때' },
  { id: 'rock', kind: 'move', ko: '바위', desc: '바위 타입 기술이 발동할 때' },
  { id: 'ghost', kind: 'move', ko: '고스트', desc: '고스트 타입 기술이 발동할 때' },
  { id: 'dragon', kind: 'move', ko: '드래곤', desc: '드래곤 타입 기술이 발동할 때' },
  { id: 'dark', kind: 'move', ko: '악', desc: '악 타입 기술이 발동할 때' },
  { id: 'steel', kind: 'move', ko: '강철', desc: '강철 타입 기술이 발동할 때' },
  { id: 'fairy', kind: 'move', ko: '페어리', desc: '페어리 타입 기술이 발동할 때' },

];

export interface AudioManifest {
  version: 1;
  categories: Record<string, { files: string[]; volume?: number }>;
}

export interface MasterAudio {
  bgm: number;
  sfx: number;
  cry: number;
}

const MASTER_KEY = 'pbl-audio-settings';
const MIX_KEY = 'pbl-audio-mix';
const DEFAULT_MASTER: MasterAudio = { bgm: 50, sfx: 50, cry: 50 };

export function clampVolume(value: unknown): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 50;
}

export function loadMasterAudio(): MasterAudio {
  try {
    const raw = localStorage.getItem(MASTER_KEY);
    if (!raw) return { ...DEFAULT_MASTER };
    const parsed = JSON.parse(raw) as Partial<MasterAudio>;
    return {
      bgm: clampVolume(parsed.bgm),
      sfx: clampVolume(parsed.sfx),
      cry: clampVolume(parsed.cry),
    };
  } catch {
    return { ...DEFAULT_MASTER };
  }
}

export function saveMasterAudio(settings: MasterAudio): void {
  try {
    localStorage.setItem(MASTER_KEY, JSON.stringify(settings));
  } catch {
    /* 저장 공간을 못 쓰면 이번 실행에만 적용 */
  }
}

function loadMix(): Record<string, number> {
  try {
    const raw = localStorage.getItem(MIX_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) out[key] = clampVolume(value);
    return out;
  } catch {
    return {};
  }
}

function saveMix(mix: Record<string, number>): void {
  try {
    localStorage.setItem(MIX_KEY, JSON.stringify(mix));
  } catch {
    /* noop */
  }
}

export class SoundManager {
  private manifest: AudioManifest | null = null;
  private manifestTask: Promise<AudioManifest> | null = null;
  private master = loadMasterAudio();
  private mix = loadMix();
  private bgm: HTMLAudioElement | null = null;
  private bgmCategory = '';
  /** 배경음 요청 세대. 늦게 도착한 이전 요청이 새 곡을 덮어쓰지 않게 한다 (2026-10-25). */
  private bgmToken = 0;
  /** 목록에 없어서 이미 한 번 다시 받아 본 칸 (pickFile) */
  private readonly missRetried = new Set<string>();
  private suspended = false;
  private bgmWasPlaying = false;
  private readonly activeAudios = new Set<HTMLAudioElement>();

  get masterSettings(): MasterAudio {
    return { ...this.master };
  }

  categoryVolume(id: string): number {
    return this.mix[id] ?? 100;
  }

  setCategoryVolume(id: string, value: number): void {
    this.mix = { ...this.mix, [id]: clampVolume(value) };
    saveMix(this.mix);
    this.applyBgmVolume();
  }

  setMaster(key: keyof MasterAudio, value: number): void {
    this.master = { ...this.master, [key]: clampVolume(value) };
    saveMasterAudio(this.master);
    this.applyBgmVolume();
  }

  async refreshManifest(): Promise<AudioManifest> {
    this.manifestTask = null;
    this.manifest = null;
    return this.loadManifest(true);
  }

  async loadManifest(force = false): Promise<AudioManifest> {
    if (this.manifest && !force) return this.manifest;
    if (this.manifestTask && !force) return this.manifestTask;
    this.manifestTask = (async () => {
      try {
        const response = await fetch(`${ASSET_BASE}audio/manifest.json?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as Partial<AudioManifest>;
        const categories: AudioManifest['categories'] = {};
        for (const [key, value] of Object.entries(data.categories ?? {})) {
          const files = Array.isArray(value?.files) ? value.files.filter((file): file is string => typeof file === 'string') : [];
          categories[key] = { files, ...(typeof value?.volume === 'number' ? { volume: clampVolume(value.volume) } : {}) };
        }
        this.manifest = { version: 1, categories };
      } catch {
        this.manifest = { version: 1, categories: {} };
      }
      return this.manifest;
    })();
    return this.manifestTask;
  }

  /** 칸의 파일들. 곡 하나를 고른 id('TEMA/오로라테마.mp3')면 그 곡이 있을 때만 [그 곡] */
  async filesFor(kind: SoundKind, id: string): Promise<string[]> {
    const { category, file } = splitSoundId(id);
    const files = (await this.loadManifest()).categories[`${kind}:${category}`]?.files ?? [];
    return file ? files.filter((entry) => entry === file) : [...files];
  }

  /** 이미 받아 둔 목록에서 칸의 파일들 (스토리 생성기 선택칸용 — 목록을 받기 전이면 빈 배열) */
  knownFiles(kind: SoundKind, category: string): string[] {
    return [...(this.manifest?.categories[`${kind}:${category}`]?.files ?? [])];
  }

  async playBgm(id: string): Promise<void> {
    if (this.suspended) return;
    if (this.bgmCategory === id && this.bgm && !this.bgm.paused) return;
    // 새 배경음 요청이 오면 이전 곡은 **무조건** 즉시 멈춘다. 새 곡 파일이 없으면 그냥 침묵한다.
    // (홈 복귀·프리배틀에서 이전 BGM이 계속 나던 문제, 2026-10-25 — 배경음은 하나만 존재)
    this.bgmToken += 1;
    const token = this.bgmToken;
    const previous = this.bgm;
    this.bgm = null;
    this.bgmCategory = '';
    previous?.pause();
    const file = await this.pickFile('bgm', id);
    if (!file || token !== this.bgmToken) return; // 더 새로운 요청이 이겼다
    const audio = new Audio(file);
    this.trackAudio(audio);
    audio.loop = true;
    audio.volume = this.volumeFor('bgm', id);
    this.bgm = audio;
    this.bgmCategory = id;
    await audio.play().catch(() => undefined);
    // 재생을 기다리는 사이 새 요청이 왔으면 이 곡은 즉시 멈춘다.
    if (token !== this.bgmToken) audio.pause();
  }

  /** PokemonCries 자동 매칭 파일. 한 번 받아 캐시하고, 울음소리는 겹치지 않게 순서대로 재생한다. */
  private cryFiles: Record<string, string> | null = null;
  private cryTask: Promise<Record<string, string>> | null = null;
  private cryQueue: string[] = [];
  private crying = false;

  /** 첫 배틀 전에 울음소리 목록만 미리 받아 둔다. */
  preloadCries(): void {
    void this.loadCryFiles();
  }

  async playCry(dataId: string): Promise<void> {
    if (this.suspended) return;
    const files = await this.loadCryFiles();
    let file = files[dataId];
    // 메가진화 등 dataId 에 붙은 모습은 가장 긴 기본 종 울음소리로 대체한다.
    if (!file) {
      const target = dataId.toLowerCase().replace(/[^a-z0-9]/g, '');
      let best = 0;
      for (const [key, candidate] of Object.entries(files)) {
        const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normalized.length >= 3 && target.startsWith(normalized) && normalized.length > best) {
          best = normalized.length;
          file = candidate;
        }
      }
    }
    if (!file) return;
    this.cryQueue.push(file);
    if (this.cryQueue.length > 6) this.cryQueue.splice(0, this.cryQueue.length - 6);
    this.drainCries();
  }

  private loadCryFiles(): Promise<Record<string, string>> {
    if (this.cryFiles) return Promise.resolve(this.cryFiles);
    if (this.cryTask) return this.cryTask;
    this.cryTask = (async () => {
      try {
        const response = await fetch(`${ASSET_BASE}audio/cries.json`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as { files?: Record<string, string> };
        const files: Record<string, string> = {};
        for (const [id, file] of Object.entries(data.files ?? {})) {
          if (typeof file === 'string') files[id] = file;
        }
        this.cryFiles = files;
        return files;
      } catch {
        this.cryFiles = {};
        return this.cryFiles;
      }
    })();
    return this.cryTask;
  }

  private drainCries(): void {
    if (this.crying) return;
    const file = this.cryQueue.shift();
    if (!file) return;
    this.crying = true;
    const audio = new Audio(`${ASSET_BASE}audio/cries/${encodeURIComponent(file)}`);
    this.trackAudio(audio);
    audio.volume = Math.max(0, Math.min(1, this.master.cry / 100));
    const next = (): void => {
      this.crying = false;
      this.drainCries();
    };
    audio.addEventListener('ended', next, { once: true });
    audio.addEventListener('error', next, { once: true });
    void audio.play().catch(next);
  }

  async playMoveSfx(type: string, category?: string): Promise<void> {
    if (this.suspended) return;
    // 변화기는 타입 상관없이 '변화기' 효과음 하나로 통일한다 (2026-10-25). 기본은 파일이 없어 무음.
    if (category === 'Status') {
      await this.playSfx('status');
      return;
    }
    const id = type.toLowerCase();
    const file = await this.pickFile('move', id);
    if (!file) return;
    const audio = new Audio(file);
    this.trackAudio(audio);
    audio.volume = this.volumeFor('move', id);
    await audio.play().catch(() => undefined);
  }

  async playSfx(id: string): Promise<void> {
    if (this.suspended) return;
    const file = await this.pickFile('sfx', id);
    if (!file) return;
    const audio = new Audio(file);
    this.trackAudio(audio);
    audio.volume = this.volumeFor('sfx', id);
    await audio.play().catch(() => undefined);
  }

  async preview(kind: SoundKind, id: string): Promise<void> {
    if (kind === 'bgm') {
      this.bgmCategory = '';
      await this.playBgm(id);
      return;
    }
    await this.playSfx(id);
  }

  stopBgm(): void {
    this.bgmToken += 1;
    this.bgm?.pause();
    this.bgm = null;
    this.bgmCategory = '';
  }

  /**
   * 지금 배경음을 ms 동안 줄여 끈다 (2026-10-28, 엔딩 크레딧). 도중에 새 배경음을 틀면 줄이던 곡은 바로 멈추고
   * 새 곡은 건드리지 않는다 (playBgm 이 bgmToken 을 올리므로).
   */
  async fadeOutBgm(ms: number): Promise<void> {
    const audio = this.bgm;
    if (!audio || audio.paused || ms <= 0) {
      this.stopBgm();
      return;
    }
    const token = this.bgmToken;
    const from = audio.volume;
    const started = performance.now();
    await new Promise<void>((resolve) => {
      const tick = (): void => {
        if (token !== this.bgmToken) {
          resolve();
          return;
        }
        const t = Math.min(1, (performance.now() - started) / ms);
        audio.volume = Math.max(0, from * (1 - t));
        if (t >= 1) resolve();
        else window.setTimeout(tick, 40);
      };
      tick();
    });
    if (token === this.bgmToken) this.stopBgm();
    else audio.pause();
  }

  /** 모바일 홈 버튼 등으로 앱이 백그라운드로 가면 모든 소리를 멈춘다. */
  suspendAll(): void {
    if (this.suspended) return;
    this.suspended = true;
    this.bgmWasPlaying = Boolean(this.bgm && !this.bgm.paused);
    this.bgm?.pause();
    for (const audio of this.activeAudios) audio.pause();
    this.cryQueue = [];
  }

  /** 앱으로 돌아오면 배경음만 이어서 재생한다 (효과음은 다시 재생하지 않는다). */
  resumeAll(): void {
    if (!this.suspended) return;
    this.suspended = false;
    if (this.bgm && this.bgmWasPlaying) void this.bgm.play().catch(() => undefined);
    this.bgmWasPlaying = false;
  }

  private trackAudio(audio: HTMLAudioElement): void {
    this.activeAudios.add(audio);
    const remove = (): void => {
      this.activeAudios.delete(audio);
    };
    audio.addEventListener('ended', remove, { once: true });
    audio.addEventListener('error', remove, { once: true });
  }

  private async pickFile(kind: SoundKind, id: string): Promise<string | null> {
    // 'TEMA/오로라테마.mp3' 처럼 곡 하나를 고른 id 면 그 곡만, 아니면 칸 안에서 랜덤
    const { category, file: wanted } = splitSoundId(id);
    const key = `${kind}:${category}`;
    const usable = (files: string[]): boolean => (wanted ? files.includes(wanted) : files.length > 0);
    let files = (await this.loadManifest()).categories[key]?.files ?? [];
    // 목록은 창을 연 때 한 번 받아 두므로, 그 뒤에 넣은 곡(예: 엔딩 크레딧 THE END)은 모른다 (2026-10-28).
    // 없는 칸·곡이면 목록을 한 번만 다시 받아 본다 — id 마다 한 번이라 정말 빈 칸이 배틀 중에 계속 받아 오지는 않는다.
    if (!usable(files) && !this.missRetried.has(`${kind}:${id}`)) {
      this.missRetried.add(`${kind}:${id}`);
      files = (await this.refreshManifest()).categories[key]?.files ?? [];
    }
    if (!usable(files)) return null;
    const file = wanted ?? files[Math.floor(Math.random() * files.length)];
    return `${ASSET_BASE}audio/${kind}/${encodeURIComponent(category)}/${encodeURIComponent(file)}`;
  }

  /** 소리 크기 = 전역 × 칸별 (곡 하나를 고른 id 는 그 칸의 크기) */
  private volumeFor(kind: SoundKind, id: string): number {
    const master = kind === 'bgm' ? this.master.bgm : this.master.sfx;
    return Math.max(0, Math.min(1, (master / 100) * (this.categoryVolume(splitSoundId(id).category) / 100)));
  }

  private applyBgmVolume(): void {
    if (!this.bgm) return;
    this.bgm.volume = this.volumeFor('bgm', this.bgmCategory);
  }
}

export const sound = new SoundManager();
