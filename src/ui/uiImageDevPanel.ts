// 개발자 모드 UI 그림 탭 (2026-10-23): 포켓몬센터·배틀 팝업 그림을 드래그/클릭으로 올린다.
// 뉴스 탭(newsDevPanel.ts)과 같은 슬롯 UI를 쓰고, 저장은 /__dev/ui-image 로 보낸다.
import { ASSET_BASE } from '../assets/roster';
import { el } from './dom';
import './newsDevPanel.css';

export interface UiImageSlotDef {
  slot: string;
  label: string;
  path: string;
}

export interface UiImageGroupDef {
  title: string;
  slots: UiImageSlotDef[];
}

export interface UiImageDevPanelOptions {
  title: string;
  hint: string;
  groups: UiImageGroupDef[];
}

export class UiImageDevPanel {
  readonly root: HTMLElement;

  constructor(options: UiImageDevPanelOptions) {
    this.root = el('section', 'dev-news');
    this.root.hidden = true;
    const card = el('div', 'dev-news-card');
    card.append(el('h3', 'dev-news-title', options.title), el('p', 'dev-news-hint', options.hint));
    const section = el('section', 'dev-news-images');
    for (const group of options.groups) {
      const box = el('div', 'dev-news-image-group');
      box.append(el('span', 'dev-news-image-group-title', group.title));
      const grid = el('div', 'dev-news-image-grid');
      for (const entry of group.slots) {
        grid.append(this.imageSlot(entry.slot, entry.label, entry.path));
      }
      box.append(grid);
      section.append(box);
    }
    section.append(el('p', 'dev-news-image-status'));
    card.append(section);
    this.root.append(card);
  }

  refresh(): void {
    // 그림은 슬롯을 만들 때 읽는다. 탭을 다시 열 때 캐시만 살짝 비춘다.
  }

  private imageSlot(slot: string, label: string, path: string): HTMLElement {
    const box = el('div', 'dev-news-image-slot');
    box.dataset.imageSlot = slot;
    const preview = el('button', 'dev-news-image-preview');
    preview.type = 'button';
    const empty = el('span', 'dev-news-image-empty', '없음');
    let img = document.createElement('img');
    const setImage = (src: string | null): void => {
      const next = document.createElement('img');
      next.alt = '';
      next.draggable = false;
      if (src) {
        next.src = src;
        next.hidden = false;
        empty.hidden = true;
        next.addEventListener('load', () => {
          next.hidden = false;
          empty.hidden = true;
        });
        next.addEventListener('error', () => {
          next.hidden = true;
          empty.hidden = false;
        });
      } else {
        next.hidden = true;
        empty.hidden = false;
      }
      img.replaceWith(next);
      img = next;
    };
    setImage(`${ASSET_BASE}${path}?t=${Date.now()}`);
    preview.append(img, empty);
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/png,image/webp,image/jpeg,image/gif';
    file.hidden = true;
    file.dataset.imageFile = slot;
    preview.addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      if (file.files?.[0]) void this.uploadImage(slot, file.files[0], setImage);
      file.value = '';
    });
    box.addEventListener('dragover', (event) => {
      event.preventDefault();
      box.classList.add('is-over');
    });
    box.addEventListener('dragleave', () => box.classList.remove('is-over'));
    box.addEventListener('drop', (event) => {
      event.preventDefault();
      box.classList.remove('is-over');
      const dropped = event.dataTransfer?.files?.[0];
      if (dropped) void this.uploadImage(slot, dropped, setImage);
    });
    const foot = el('div', 'dev-news-image-foot');
    foot.append(el('span', 'dev-news-image-label', label));
    const remove = el('button', 'dev-news-image-remove', '지우기');
    remove.type = 'button';
    remove.addEventListener('click', () => void this.removeImage(slot, setImage));
    foot.append(remove);
    box.append(preview, file, foot);
    return box;
  }

  private async uploadImage(slot: string, file: File, setImage: (src: string | null) => void): Promise<void> {
    if (!file.type.startsWith('image/')) {
      this.status(`그림 파일이 아닙니다: ${file.name}`, true);
      return;
    }
    try {
      this.status('그림을 변환하는 중…');
      const data = await toPng(file);
      const response = await fetch('/__dev/ui-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot, data }),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`HTTP ${response.status} ${detail}`.trim());
      }
      const body = (await response.json()) as { path?: string };
      this.status(`저장됨: ${body.path ?? slot}`);
      setImage(`${ASSET_BASE}${body.path ?? ''}?t=${Date.now()}`);
    } catch (error) {
      this.status(`저장하지 못했습니다: ${(error as Error).message}`, true);
    }
  }

  private async removeImage(slot: string, setImage: (src: string | null) => void): Promise<void> {
    try {
      const response = await fetch('/__dev/ui-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot, remove: true }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setImage(null);
      this.status(`그림을 지웠습니다: ${slot}`);
    } catch (error) {
      this.status(`지우지 못했습니다: ${(error as Error).message}`, true);
    }
  }

  private status(text: string, error = false): void {
    const status = this.root.querySelector('.dev-news-image-status');
    if (!status) return;
    status.textContent = text;
    status.classList.toggle('is-error', error);
  }
}

async function toPng(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const node = new Image();
      node.onload = () => resolve(node);
      node.onerror = () => reject(new Error('그림을 읽지 못했습니다'));
      node.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(1, image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('캔버스를 만들지 못했습니다');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}
