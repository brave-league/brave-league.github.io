// 게임 사운드 (2026-10-23): 배경음/BGM과 효과음/SFX를 카테고리별로 여러 파일 중 랜덤 재생.
// 파일은 개발자 설정에서 올려 public/assets/audio/<kind>/<category>/ 에 두고 manifest.json 에 기록한다.
// 소리 크기는 전역(설정 팝업) × 카테고리별(개발자 설정)로 곱한다. 아직 실제 음원이 없으면 조용히 넘어간다.
import { ASSET_BASE } from '../assets/roster';

export type SoundKind = 'bgm' | 'sfx';

export interface SoundCategory {
  id: string;
  kind: SoundKind;
  ko: string;
  desc: string;
}

export const SOUND_CATEGORIES: SoundCategory[] = [
  { id: 'login', kind: 'bgm', ko: '로그인창', desc: '시작·로그인 화면에서 반복 재생' },
  { id: 'home', kind: 'bgm', ko: '홈 UI', desc: '목장(홈)에서 반복 재생' },
  { id: 'center', kind: 'bgm', ko: '포켓몬센터', desc: '센터 팝업에서 반복 재생' },
  { id: 'safari', kind: 'bgm', ko: '사파리존', desc: '사파리 로비·맵에서 반복 재생' },
  { id: 'training', kind: 'bgm', ko: '훈련장', desc: '트레이닝 화면에서 반복 재생' },
  { id: 'parttime', kind: 'bgm', ko: '아르바이트', desc: '아르바이트 화면에서 반복 재생' },
  { id: 'arena', kind: 'bgm', ko: '지하투기장', desc: '지하투기장 예측·배틀에서 반복 재생' },
  { id: 'free-battle', kind: 'bgm', ko: '프리배틀 중', desc: '프리배틀 배틀 중 반복 재생' },
  { id: 'title-tab', kind: 'bgm', ko: '타이틀매치 탭', desc: '타이틀매치 목록·선택 화면에서 반복 재생' },
  { id: 'title-battle', kind: 'bgm', ko: '타이틀매치 배틀 중', desc: '타이틀매치 배틀 중 반복 재생' },
  { id: 'league-select', kind: 'bgm', ko: '리그 포켓몬 선택', desc: '리그·친선전 6→3 선택 화면에서 반복 재생' },
  { id: 'league-battle', kind: 'bgm', ko: '리그 배틀 중', desc: '리그·친선전 배틀 중 반복 재생' },
  { id: 'final-select', kind: 'bgm', ko: '결승전 포켓몬 선택', desc: '결승전 6→3 선택 화면에서 반복 재생' },
  { id: 'final-battle', kind: 'bgm', ko: '결승전 배틀 중', desc: '결승전 배틀 중 반복 재생' },
  { id: 'victory', kind: 'bgm', ko: '승리', desc: '승리 결과 화면에서 재생' },
  { id: 'click', kind: 'sfx', ko: '버튼 클릭', desc: '일반 버튼을 누를 때' },
  { id: 'center-heal', kind: 'sfx', ko: '포켓몬센터 회복', desc: '회복이 끝났을 때' },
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
  { id: 'cry', kind: 'sfx', ko: '포켓몬 울음소리', desc: '포켓몬이 등장·기절할 때 (울음소리 볼륨 사용)' },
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

  async filesFor(kind: SoundKind, id: string): Promise<string[]> {
    const manifest = await this.loadManifest();
    return [...(manifest.categories[`${kind}:${id}`]?.files ?? [])];
  }

  async playBgm(id: string): Promise<void> {
    if (this.bgmCategory === id && this.bgm && !this.bgm.paused) return;
    const file = await this.pickFile('bgm', id);
    if (!file) return;
    this.bgm?.pause();
    this.bgm = new Audio(file);
    this.bgm.loop = true;
    this.bgmCategory = id;
    this.applyBgmVolume();
    await this.bgm.play().catch(() => undefined);
  }

  async playSfx(id: string): Promise<void> {
    const file = await this.pickFile('sfx', id);
    if (!file) return;
    const audio = new Audio(file);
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
    this.bgm?.pause();
    this.bgm = null;
    this.bgmCategory = '';
  }

  private async pickFile(kind: SoundKind, id: string): Promise<string | null> {
    const manifest = await this.loadManifest();
    const files = manifest.categories[`${kind}:${id}`]?.files ?? [];
    if (files.length === 0) return null;
    const file = files[Math.floor(Math.random() * files.length)];
    return `${ASSET_BASE}audio/${kind}/${encodeURIComponent(id)}/${encodeURIComponent(file)}`;
  }

  private volumeFor(kind: SoundKind, id: string): number {
    const master = kind === 'bgm' ? this.master.bgm : id === 'cry' ? this.master.cry : this.master.sfx;
    return Math.max(0, Math.min(1, (master / 100) * (this.categoryVolume(id) / 100)));
  }

  private applyBgmVolume(): void {
    if (!this.bgm) return;
    this.bgm.volume = this.volumeFor('bgm', this.bgmCategory);
  }
}

export const sound = new SoundManager();
