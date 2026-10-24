// 알 부화 결과 (2026-10-24). 부화장에서 알이 깨어나면 초상화·개체값·이로치를 보여 준다.
import { sound } from '../app/sound';
import { el } from './dom';
import './eggHatchPopup.css';

export interface HatchedMonView {
  id: string;
  name: string;
  portrait: string | null;
  ivCount: number;
  shiny: boolean;
}

export interface EggHatchPopupOptions {
  mons: HatchedMonView[];
  onClose: () => void;
}

export class EggHatchPopup {
  readonly root: HTMLElement;

  constructor(private readonly options: EggHatchPopupOptions) {
    this.root = el('div', 'egg-hatch-overlay');
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '알 부화');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  state(): { names: string[]; count: number } {
    return { names: this.options.mons.map((mon) => mon.name), count: this.options.mons.length };
  }

  show(): void {
    document.body.append(this.root);
    void sound.playSfx('egg-hatch');
    window.addEventListener('keydown', this.onKey, true);
    this.root.querySelector<HTMLButtonElement>('[data-action="egg-hatch-done"]')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape' && event.code !== 'Enter' && event.code !== 'Space') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private render(): void {
    const multi = this.options.mons.length > 1;
    const panel = el('section', `egg-hatch-panel${multi ? ' is-multi' : ''}`);
    const head = el('header', 'egg-hatch-head');
    head.append(el('span', 'egg-hatch-kicker', '부화'), el('span', 'egg-hatch-place', '알 부화장'));
    const close = el('button', 'egg-hatch-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '닫기');
    close.addEventListener('click', () => this.close());
    head.append(close);

    const body = el('div', 'egg-hatch-body');
    const list = el('div', 'egg-hatch-list');
    for (const mon of this.options.mons) {
      const card = el('figure', `egg-hatch-mon${mon.shiny ? ' is-shiny' : ''}`);
      const frame = el('div', 'egg-hatch-portrait');
      if (mon.portrait) {
        const image = document.createElement('img');
        image.src = mon.portrait;
        image.alt = '';
        image.draggable = false;
        frame.append(image);
      } else {
        frame.append(el('span', 'egg-hatch-empty', '?'));
      }
      const caption = el('figcaption', 'egg-hatch-caption');
      const name = el('strong', 'egg-hatch-name', mon.name);
      if (mon.shiny) name.append(el('span', 'egg-hatch-shiny', '이로치'));
      caption.append(name, el('span', 'egg-hatch-iv', `${mon.ivCount}V`));
      card.append(frame, caption);
      list.append(card);
    }
    body.append(
      list,
      el(
        'h2',
        'egg-hatch-title',
        multi ? `알에서 ${this.options.mons.length}마리가 태어났다!` : '알에서 포켓몬이 태어났다!',
      ),
      el('p', 'egg-hatch-sub', '부화한 포켓몬은 목장이나 박스에서 만날 수 있습니다.'),
    );

    const foot = el('footer', 'egg-hatch-foot');
    const done = el('button', 'egg-hatch-done', '확인');
    done.type = 'button';
    done.dataset.action = 'egg-hatch-done';
    done.addEventListener('click', () => this.close());
    foot.append(done);
    panel.append(head, body, foot);
    this.root.replaceChildren(panel);
  }
}
