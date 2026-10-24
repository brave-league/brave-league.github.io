// 개발자 모드 '배경음'·'효과음' 탭 (2026-10-23).
// 카테고리마다 오디오 파일을 끌어다 놓거나 클릭해 여러 개 올리고, 여러 개면 랜덤 재생한다.
// 개별 볼륨은 localStorage(pbl-audio-mix)에 저장하고, 파일·manifest는 /__dev/audio 가 public/assets/audio 에 쓴다.
import { SOUND_CATEGORIES, sound, type SoundKind } from '../app/sound';
import { el } from './dom';
import './soundDevPanel.css';

interface AudioManifest {
  version: 1;
  categories: Record<string, { files: string[]; volume?: number }>;
}

async function readManifest(): Promise<AudioManifest> {
  try {
    const response = await fetch(`/assets/audio/manifest.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as AudioManifest;
  } catch {
    return { version: 1, categories: {} };
  }
}

async function toBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export class SoundDevPanel {
  readonly root: HTMLElement;
  private manifest: AudioManifest = { version: 1, categories: {} };
  private status = '파일을 끌어다 놓거나 카드를 클릭해 올립니다.';
  private busy = false;

  constructor(private readonly kind: SoundKind) {
    this.root = el('section', 'sound-dev');
    this.root.hidden = true;
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.manifest = await readManifest();
    this.render();
  }

  private render(): void {
    const card = el('div', 'sound-dev-card');
    const head = el('div', 'sound-dev-head');
    head.append(
      el(
        'h3',
        'sound-dev-title',
        this.kind === 'bgm' ? '배경음 (BGM)' : this.kind === 'move' ? '기술 효과음 (18타입)' : '효과음 (SFX)',
      ),
      el(
        'p',
        'sound-dev-hint',
        this.kind === 'bgm'
          ? '카테고리마다 여러 곡을 넣으면 랜덤으로 한 곡이 반복 재생됩니다. 볼륨은 곡별이 아니라 카테고리별입니다.'
          : this.kind === 'move'
            ? '타입별로 여러 개를 넣으면 기술이 실제로 발동할 때 그중 하나가 랜덤으로 재생됩니다.'
            : '카테고리마다 여러 개를 넣으면 그중 하나가 랜덤으로 한 번 재생됩니다.',
      ),
    );
    const grid = el('div', 'sound-dev-grid');
    for (const category of SOUND_CATEGORIES.filter((entry) => entry.kind === this.kind)) {
      grid.append(this.categoryCard(category.id, category.ko, category.desc));
    }
    const status = el('p', 'sound-dev-status', this.status);
    card.append(head, grid, status);
    this.root.replaceChildren(card);
  }

  private categoryCard(id: string, ko: string, desc: string): HTMLElement {
    const key = `${this.kind}:${id}`;
    const files = this.manifest.categories[key]?.files ?? [];
    const card = el('article', 'sound-dev-category');
    card.dataset.category = id;
    card.dataset.kind = this.kind;
    const head = el('div', 'sound-dev-category-head');
    const names = el('div', 'sound-dev-category-title');
    names.append(el('strong', '', ko), el('span', '', desc));
    const volume = sound.categoryVolume(id);
    const mix = el('label', 'sound-dev-mix');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '1';
    input.value = String(volume);
    input.dataset.mix = id;
    const out = el('output', 'sound-dev-mix-value', String(volume));
    input.addEventListener('input', () => {
      const next = Number(input.value);
      out.textContent = String(next);
      sound.setCategoryVolume(id, next);
    });
    mix.append(el('span', '', '볼륨'), input, out);
    head.append(names, mix);

    const drop = el('div', 'sound-dev-drop');
    drop.tabIndex = 0;
    drop.setAttribute('role', 'button');
    drop.append(el('strong', '', files.length ? `파일 ${files.length}개` : '파일 없음'));
    drop.append(el('span', '', '여기에 끌어다 놓기 / 클릭해서 선택'));
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'audio/*,.mp3,.ogg,.wav,.m4a,.flac';
    file.multiple = true;
    file.hidden = true;
    file.addEventListener('change', () => {
      if (file.files?.length) void this.upload(id, [...file.files]);
      file.value = '';
    });
    drop.addEventListener('click', () => file.click());
    drop.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        file.click();
      }
    });
    drop.addEventListener('dragover', (event) => {
      event.preventDefault();
      drop.classList.add('is-over');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
    drop.addEventListener('drop', (event) => {
      event.preventDefault();
      drop.classList.remove('is-over');
      const dropped = [...(event.dataTransfer?.files ?? [])].filter((item) => item.type.startsWith('audio/') || /\.(mp3|ogg|wav|m4a|flac)$/i.test(item.name));
      if (dropped.length) void this.upload(id, dropped);
    });

    const list = el('div', 'sound-dev-files');
    if (files.length === 0) {
      list.append(el('span', 'sound-dev-empty', '아직 올린 파일이 없습니다.'));
    } else {
      for (const name of files) list.append(this.fileRow(id, name));
    }
    const preview = el('div', 'sound-dev-actions');
    const play = el('button', 'sound-dev-button', '▶ 미리듣기');
    play.type = 'button';
    play.disabled = files.length === 0;
    play.addEventListener('click', () => void sound.preview(this.kind, id));
    preview.append(play);
    if (this.kind === 'bgm') {
      const stop = el('button', 'sound-dev-button', '■ 정지');
      stop.type = 'button';
      stop.addEventListener('click', () => sound.stopBgm());
      preview.append(stop);
    }
    card.append(head, drop, file, list, preview);
    return card;
  }

  private fileRow(category: string, name: string): HTMLElement {
    const row = el('div', 'sound-dev-file');
    row.append(el('span', 'sound-dev-file-name', name));
    const play = el('button', 'sound-dev-file-button', '▶');
    play.type = 'button';
    play.title = '이 파일 미리듣기';
    play.addEventListener('click', () => {
      const url = `/assets/audio/${this.kind}/${encodeURIComponent(category)}/${encodeURIComponent(name)}`;
      const audio = new Audio(url);
      audio.volume = Math.max(0, Math.min(1, (sound.masterSettings[this.kind === 'bgm' ? 'bgm' : 'sfx'] / 100) * (sound.categoryVolume(category) / 100)));
      void audio.play().catch(() => undefined);
    });
    const remove = el('button', 'sound-dev-file-button is-danger', '×');
    remove.type = 'button';
    remove.title = '파일 지우기';
    remove.addEventListener('click', () => void this.remove(category, name));
    row.append(play, remove);
    return row;
  }

  private async upload(category: string, files: File[]): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      for (const file of files) {
        if (file.size > 25 * 1024 * 1024) {
          this.status = `${file.name}: 25MB가 넘어 올리지 못했습니다.`;
          continue;
        }
        const data = await toBase64(file);
        const response = await fetch('/__dev/audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: this.kind, category, name: file.name, data }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status} ${await response.text().catch(() => '')}`);
      }
      this.status = `${files.length}개 파일을 올렸습니다.`;
      await sound.refreshManifest();
    } catch (error) {
      this.status = `올리지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      await this.refresh();
    }
  }

  private async remove(category: string, name: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const response = await fetch('/__dev/audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: this.kind, category, name, remove: true }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      this.status = `${name}을 지웠습니다.`;
      await sound.refreshManifest();
    } catch (error) {
      this.status = `지우지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      await this.refresh();
    }
  }
}
