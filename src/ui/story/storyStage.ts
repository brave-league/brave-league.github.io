// 스토리 무대 (2026-10-25): 배경 그림 · 대사창 · 시스템 안내 · 선택지 카드 · 아이템 획득 팝업 · 암전 · 화면 효과.
// 대사창은 전투 튜토리얼 때 만든 모양(src/ui/tutorialDialog.css .tutorial-dialog-*)을 그대로 쓴다.
// 대사가 바뀌어도 창·인물 그림을 다시 만들지 않고 내용만 바꿔 깜빡임이 없다.
import { itemIconUrl } from '../../assets/itemIcon';
import type { RosterEntry } from '../../assets/roster';
import { el } from '../dom';
import { confirmSky, useSkyArt } from '../skyDialog';
import { frontSpriteEl } from './frontSprite';
import '../tutorialDialog.css';
import './storyStage.css';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 한 글자씩 찍는 속도 (ms) */
const TYPE_MS = 26;

export interface StorySayView {
  /** 이름표 ('' 이면 숨김) */
  name: string;
  color?: string;
  /** 인물 그림 주소 (없으면 숨김) */
  image: string | null;
  text: string;
  effect?: '' | 'shake' | 'jump' | 'flash';
}

export interface StoryChoiceView {
  title: string;
  style: 'cards' | 'list';
  options: {
    value: string;
    label: string;
    sub?: string;
    image?: string | null;
    mon?: RosterEntry | null;
    /** 도구 아이콘 주소 (아이템 선택지, 2026-10-26) */
    icon?: string | null;
    confirm?: string;
  }[];
}

export class StoryStage {
  /** 배경 (맵·그림·검은 화면). 목장 장면에서는 없다 */
  private backdrop: HTMLElement | null = null;
  private backdropKey = '';
  /** 대사창 겹 */
  private readonly dialogOverlay = el('div', 'tutorial-dialog-overlay story-dialog-overlay');
  private readonly dialogWindow = el('section', 'tutorial-dialog-window story-dialog-window');
  private readonly tag = el('p', 'tutorial-dialog-tag story-dialog-tag');
  private readonly image = document.createElement('img');
  private readonly lines = el('div', 'tutorial-dialog-lines');
  private readonly next = el('span', 'tutorial-dialog-next');
  private imageSrc = '';
  private veil: HTMLElement | null = null;
  /** 지금 기다리는 클릭 (대사·시스템) */
  private advance: (() => void) | null = null;
  private typing: { finish: () => void } | null = null;
  private destroyed = false;

  constructor() {
    this.dialogWindow.setAttribute('role', 'dialog');
    this.dialogWindow.setAttribute('aria-modal', 'true');
    this.image.className = 'tutorial-dialog-image story-dialog-image';
    this.image.alt = '';
    this.image.draggable = false;
    this.image.hidden = true;
    // 대사창 초상화도 못 받으면 캐시를 피해 한 번 더 받는다 (2026-10-26)
    this.image.addEventListener('error', () => {
      const src = this.imageSrc;
      if (!src || this.image.src.includes('r=')) return;
      window.setTimeout(() => {
        if (this.imageSrc === src) this.image.src = `${src}${src.includes('?') ? '&' : '?'}r=${Date.now()}`;
      }, 300);
    });
    this.dialogWindow.append(this.tag, this.image, this.lines, this.next);
    this.dialogOverlay.append(this.dialogWindow);
    this.dialogOverlay.hidden = true;
    // 대사창이 떠 있는 동안 뒤 화면을 누를 수 없다. 누르면 다음 대사.
    this.dialogOverlay.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.dialogOverlay.addEventListener('click', (event) => {
      event.stopPropagation();
      this.press();
    });
    window.addEventListener('keydown', this.onKey, true);
  }

  private onKey = (event: KeyboardEvent): void => {
    if (this.destroyed || this.dialogOverlay.hidden || !this.advance) return;
    if (event.key === 'Enter' || event.key === ' ' || event.code === 'Space') {
      event.preventDefault();
      event.stopPropagation();
      this.press();
    } else if (event.code === 'Escape') {
      // Esc 가 뒤 화면(창 닫기 등)으로 새지 않게 한다
      event.preventDefault();
      event.stopPropagation();
    }
  };

  /** 클릭·Enter: 글자를 찍는 중이면 끝까지 보이고, 다 보였으면 다음으로 */
  private press(): void {
    if (this.typing) {
      this.typing.finish();
      return;
    }
    const advance = this.advance;
    this.advance = null;
    advance?.();
  }

  // ---- 배경 ----

  /** 배경을 깐다 (같은 그림이면 그대로). url 이 null 이면 검은 화면, dim 0~1 */
  async setBackdrop(url: string | null, dim = 0): Promise<void> {
    const key = `${url ?? 'none'}|${dim}`;
    if (this.backdrop && this.backdropKey === key) return;
    const layer = el('div', 'story-backdrop');
    if (url) {
      // 그림을 다 받은 뒤 바꿔 끼워 빈 화면이 비치지 않게 한다
      await new Promise<void>((resolve) => {
        const probe = new Image();
        probe.onload = () => resolve();
        probe.onerror = () => resolve();
        probe.src = url;
      });
      layer.style.backgroundImage = `url("${url}")`;
    }
    layer.style.setProperty('--story-dim', String(Math.max(0, Math.min(1, dim))));
    const old = this.backdrop;
    this.backdrop = layer;
    this.backdropKey = key;
    document.body.append(layer);
    if (old) {
      layer.classList.add('is-entering');
      void layer.offsetWidth;
      layer.classList.remove('is-entering');
      await wait(260);
      old.remove();
    }
  }

  clearBackdrop(): void {
    this.backdrop?.remove();
    this.backdrop = null;
    this.backdropKey = '';
  }

  hasBackdrop(): boolean {
    return Boolean(this.backdrop);
  }

  /** 배틀처럼 무대를 잠깐 치울 때 */
  setHidden(hidden: boolean): void {
    if (this.backdrop) this.backdrop.hidden = hidden;
    if (hidden) this.hideDialog();
  }

  // ---- 대사 ----

  /** 대사 한 줄을 띄우고 클릭(Enter)으로 넘길 때까지 기다린다. */
  say(view: StorySayView): Promise<void> {
    this.showDialog();
    this.dialogWindow.classList.remove('is-system');
    this.tag.hidden = !view.name;
    this.tag.textContent = view.name;
    this.tag.style.color = view.color ?? '';
    if (view.image) {
      if (this.imageSrc !== view.image) {
        this.imageSrc = view.image;
        this.image.src = view.image;
        this.image.classList.remove('is-in');
        void this.image.offsetWidth;
        this.image.classList.add('is-in');
      }
      this.image.hidden = false;
    } else {
      this.image.hidden = true;
      this.imageSrc = '';
    }
    if (view.effect === 'shake') this.effect('shake');
    if (view.effect === 'flash') this.effect('flash');
    if (view.effect === 'jump' && !this.image.hidden) {
      this.image.classList.remove('is-jump');
      void this.image.offsetWidth;
      this.image.classList.add('is-jump');
    }
    return this.typeText(view.text);
  }

  /** 시스템 안내 상자: 그림·이름표 없이 가운데 정렬 */
  system(text: string): Promise<void> {
    this.showDialog();
    this.dialogWindow.classList.add('is-system');
    this.tag.hidden = false;
    this.tag.textContent = '시스템';
    this.tag.style.color = '#8fd0ff';
    this.image.hidden = true;
    this.imageSrc = '';
    return this.typeText(text);
  }

  private showDialog(): void {
    if (!this.dialogOverlay.isConnected) document.body.append(this.dialogOverlay);
    this.dialogOverlay.hidden = false;
    this.dialogOverlay.classList.toggle('has-backdrop', Boolean(this.backdrop));
  }

  hideDialog(): void {
    this.dialogOverlay.hidden = true;
    this.typing?.finish();
    this.typing = null;
  }

  isDialogOpen(): boolean {
    return !this.dialogOverlay.hidden && this.dialogOverlay.isConnected;
  }

  private typeText(text: string): Promise<void> {
    this.typing?.finish();
    const lines = text.split('\n');
    this.lines.replaceChildren(...lines.map(() => el('p', 'tutorial-dialog-line')));
    const nodes = [...this.lines.children] as HTMLElement[];
    this.next.hidden = true;
    return new Promise<void>((resolve) => {
      let line = 0;
      let index = 0;
      let timer = 0;
      const finish = (): void => {
        window.clearInterval(timer);
        nodes.forEach((node, i) => {
          node.textContent = lines[i] ?? '';
        });
        this.typing = null;
        this.next.hidden = false;
        this.advance = resolve;
      };
      const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      if (reduced || text.length === 0) {
        finish();
        return;
      }
      this.typing = { finish };
      timer = window.setInterval(() => {
        if (line >= lines.length) {
          finish();
          return;
        }
        const full = lines[line] ?? '';
        index += 1;
        nodes[line].textContent = full.slice(0, index);
        if (index >= full.length) {
          line += 1;
          index = 0;
        }
      }, TYPE_MS);
    });
  }

  // ---- 선택지 ----

  /** 선택지 (cards = 탐험 UI 형식 카드). 확인 글이 있으면 예/아니오로 한 번 더 묻는다. */
  choice(view: StoryChoiceView): Promise<string> {
    this.hideDialog();
    return new Promise<string>((resolve) => {
      const overlay = el('div', 'story-choice-overlay');
      overlay.addEventListener('pointerdown', (event) => event.stopPropagation());
      const panel = el('section', `story-choice-panel is-${view.style}`);
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.append(el('h2', 'story-choice-title', view.title));
      const body = el('div', 'story-choice-body');
      let busy = false;
      for (const option of view.options) {
        const card = el('button', view.style === 'cards' ? 'story-choice-card' : 'story-choice-row');
        card.type = 'button';
        card.dataset.value = option.value;
        if (view.style === 'cards') {
          const art = el('div', `story-choice-art${option.icon ? ' is-item' : ''}`);
          if (option.image) art.append(storyImage(option.image, 'story-choice-character'));
          if (option.icon) art.append(storyImage(option.icon, 'story-choice-item'));
          // 아래 칸: 포켓몬 정면 도트(발판 위) + 이름·난이도
          const foot = el('div', 'story-choice-foot');
          if (option.mon) {
            const mon = el('div', 'story-choice-mon');
            mon.append(frontSpriteEl(option.mon, 3));
            foot.append(mon);
          }
          const words = el('div', 'story-choice-words');
          words.append(el('strong', 'story-choice-label', option.label));
          if (option.sub) words.append(el('span', 'story-choice-sub', option.sub));
          foot.append(words);
          card.append(art, foot);
        } else {
          if (option.icon) card.append(storyImage(option.icon, 'story-choice-row-icon'));
          card.append(el('strong', 'story-choice-label', option.label));
          if (option.sub) card.append(el('span', 'story-choice-sub', option.sub));
        }
        card.addEventListener('click', async () => {
          if (busy) return;
          busy = true;
          if (option.confirm) {
            const yes = await confirmSky(option.confirm, overlay, { yes: '예', no: '아니오' });
            if (!yes) {
              busy = false;
              return;
            }
          }
          overlay.remove();
          resolve(option.value);
        });
        body.append(card);
      }
      panel.append(body);
      overlay.append(panel);
      // 트레이너 그림을 먼저 받아 두고 보여 준다 (빈 카드가 보이지 않게, 오래 걸려도 2.5초 뒤엔 보인다).
      // 겹은 바로 붙여 두어 무대 정리(clear)가 언제 와도 함께 지워진다.
      overlay.style.visibility = 'hidden';
      document.body.append(overlay);
      void preloadImages(view.options.map((option) => option.image ?? '').filter(Boolean), 2500).then(() => {
        overlay.style.visibility = '';
      });
    });
  }

  // ---- 아이템 획득 ----

  /** '아이템 ○○을 획득했다!' 팝업 (확인을 누를 때까지). icon: 도구 id 또는 그림 요소(가구·바닥 타일·포켓몬, 2026-10-27) */
  itemPopup(title: string, iconId: string | HTMLElement | null, detail = ''): Promise<void> {
    this.hideDialog();
    return new Promise<void>((resolve) => {
      const overlay = el('div', 'story-item-overlay');
      overlay.addEventListener('pointerdown', (event) => event.stopPropagation());
      const panel = el('section', 'story-item-panel');
      // [확인] 스카이 버튼 그림 조각
      useSkyArt(panel);
      panel.setAttribute('role', 'alertdialog');
      panel.setAttribute('aria-modal', 'true');
      if (iconId instanceof HTMLElement) {
        const box = el('div', 'story-item-art');
        box.append(iconId);
        panel.append(box);
      } else if (iconId) {
        const icon = document.createElement('img');
        icon.className = 'story-item-icon';
        icon.src = itemIconUrl(iconId);
        icon.alt = '';
        icon.draggable = false;
        icon.addEventListener('error', () => icon.remove());
        panel.append(icon);
      }
      panel.append(el('p', 'story-item-title', title));
      if (detail) panel.append(el('p', 'story-item-detail', detail));
      const ok = el('button', 'sky-button is-primary story-item-ok', '확인');
      ok.type = 'button';
      const close = (): void => {
        window.removeEventListener('keydown', onKey, true);
        overlay.remove();
        resolve();
      };
      const onKey = (event: KeyboardEvent): void => {
        if (event.key !== 'Enter' && event.key !== ' ' && event.code !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close();
      };
      ok.addEventListener('click', close);
      window.addEventListener('keydown', onKey, true);
      panel.append(ok);
      overlay.append(panel);
      document.body.append(overlay);
      ok.focus({ preventScroll: true });
    });
  }

  // ---- 암전·효과 ----

  /** 암전(out: 검게 덮기) · 밝아짐(in: 걷기) */
  async fade(mode: 'out' | 'in', ms = 600): Promise<void> {
    if (mode === 'out') {
      if (!this.veil) {
        this.veil = el('div', 'story-veil');
        document.body.append(this.veil);
      }
      const veil = this.veil;
      veil.style.transitionDuration = `${ms}ms`;
      void veil.offsetWidth;
      veil.classList.add('is-on');
      await wait(ms + 30);
      return;
    }
    const veil = this.veil;
    if (!veil) return;
    veil.style.transitionDuration = `${ms}ms`;
    veil.classList.remove('is-on');
    await wait(ms + 30);
    if (this.veil === veil) {
      veil.remove();
      this.veil = null;
    }
  }

  /** 검은 막을 떼어 넘긴다 (이어지는 스토리가 받아 걷는다). destroy 해도 남는다 */
  detachVeil(): HTMLElement | null {
    const veil = this.veil;
    this.veil = null;
    return veil;
  }

  isVeiled(): boolean {
    return Boolean(this.veil?.classList.contains('is-on'));
  }

  effect(kind: 'shake' | 'flash' | 'flashWhite'): void {
    if (kind === 'shake') {
      const target = document.body;
      target.classList.remove('story-shake');
      void target.offsetWidth;
      target.classList.add('story-shake');
      window.setTimeout(() => target.classList.remove('story-shake'), 520);
      return;
    }
    const flash = el('div', `story-flash${kind === 'flashWhite' ? ' is-white' : ''}`);
    document.body.append(flash);
    window.setTimeout(() => flash.remove(), 700);
  }

  /** 스토리가 끝나면 무대를 모두 걷는다 (암전 막은 남기지 않는다) */
  destroy(): void {
    this.destroyed = true;
    window.removeEventListener('keydown', this.onKey, true);
    this.typing?.finish();
    this.typing = null;
    this.advance = null;
    this.dialogOverlay.remove();
    this.clearBackdrop();
    this.veil?.remove();
    this.veil = null;
    document.querySelectorAll('.story-choice-overlay, .story-item-overlay').forEach((node) => node.remove());
  }
}

/**
 * 스토리 그림 (2026-10-26: 선택지 트레이너 그림이 안 나오던 문제 재발 방지).
 * 못 받으면 캐시를 피해 두 번 더 받아 보고, 그래도 안 되면 깨진 그림 표시 대신 숨긴다.
 */
export function storyImage(src: string, className: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = className;
  img.alt = '';
  img.draggable = false;
  let tries = 0;
  img.addEventListener('error', () => {
    if (tries >= 2) {
      console.warn('스토리 그림을 불러오지 못했습니다:', src);
      img.style.visibility = 'hidden';
      return;
    }
    tries += 1;
    window.setTimeout(() => {
      img.src = `${src}${src.includes('?') ? '&' : '?'}r=${Date.now()}`;
    }, 300 * tries);
  });
  img.src = src;
  return img;
}

/** 그림들을 미리 받는다. 모두 끝나거나(실패 포함) timeoutMs 가 지나면 끝난다. */
function preloadImages(urls: string[], timeoutMs: number): Promise<void> {
  if (urls.length === 0) return Promise.resolve();
  const loads = urls.map(
    (url) =>
      new Promise<void>((resolve) => {
        const probe = new Image();
        probe.onload = () => resolve();
        probe.onerror = () => resolve();
        probe.src = url;
      }),
  );
  return Promise.race([
    Promise.all(loads).then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}
