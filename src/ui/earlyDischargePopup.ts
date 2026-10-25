// 조기 퇴원 팝업 (2026-10-24). 간호순이 입원 기간을 줄여 줄 때, 탐험 귀환과 별개의 창으로 보여 준다.
import { sound } from '../app/sound';
import { el } from './dom';
import './earlyDischargePopup.css';

export interface EarlyDischargeMon {
  id: string;
  name: string;
  portrait: string | null;
}

export interface EarlyDischargePopupOptions {
  mons: EarlyDischargeMon[];
  /** early = 간호순 조기 퇴원, normal = 입원 기간이 끝난 정상 퇴원 */
  kind?: 'early' | 'normal';
  onClose: () => void;
}

export class EarlyDischargePopup {
  readonly root: HTMLElement;
  private readonly kind: 'early' | 'normal';

  constructor(private readonly options: EarlyDischargePopupOptions) {
    this.kind = options.kind ?? 'early';
    this.root = el('div', 'early-discharge-overlay');
    this.root.dataset.dischargeKind = this.kind;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', this.kind === 'normal' ? '퇴원' : '조기 퇴원');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  /** probe·디버그용 */
  state(): { names: string[]; count: number; kind: 'early' | 'normal' } {
    return {
      names: this.options.mons.map((mon) => mon.name),
      count: this.options.mons.length,
      kind: this.kind,
    };
  }

  show(): void {
    document.body.append(this.root);
    void sound.playSfx('discharge');
    window.addEventListener('keydown', this.onKey, true);
    this.root.querySelector<HTMLButtonElement>('[data-action="early-discharge-done"]')?.focus({ preventScroll: true });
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
    const panel = el('section', `early-discharge-panel${this.options.mons.length > 1 ? ' is-multi' : ''}`);
    const head = el('header', 'early-discharge-head');
    head.append(
      el('span', 'early-discharge-kicker', this.kind === 'normal' ? '퇴원' : '조기 퇴원'),
      el('span', 'early-discharge-place', '포켓몬센터'),
    );
    const close = el('button', 'early-discharge-close', '×');
    close.type = 'button';
    close.dataset.action = 'early-discharge-close';
    close.setAttribute('aria-label', '닫기');
    close.addEventListener('click', () => this.close());
    head.append(close);

    const body = el('div', 'early-discharge-body');
    const portraits = el('div', 'early-discharge-portraits');
    for (const mon of this.options.mons) {
      const figure = el('figure', 'early-discharge-mon');
      const frame = el('div', 'early-discharge-portrait');
      if (mon.portrait) {
        const image = document.createElement('img');
        image.src = mon.portrait;
        image.alt = '';
        image.draggable = false;
        frame.append(image);
      } else {
        frame.append(el('span', 'early-discharge-empty', '?'));
      }
      figure.append(frame, el('figcaption', 'early-discharge-name', mon.name));
      portraits.append(figure);
    }
    const title = el(
      'h2',
      'early-discharge-title',
      this.kind === 'normal'
        ? this.options.mons.length > 1
          ? `${this.options.mons.length}마리가 퇴원했습니다!`
          : '퇴원했습니다!'
        : this.options.mons.length > 1
          ? `간호순의 빠른 처치로 ${this.options.mons.length}마리가 일찍 퇴원했습니다!`
          : '간호순의 빠른 처치로 일찍 퇴원했습니다!',
    );
    body.append(portraits, title, el('p', 'early-discharge-sub', '부상을 치료하고 병원에서 나왔습니다.'));

    const foot = el('footer', 'early-discharge-foot');
    const done = el('button', 'early-discharge-done', '확인');
    done.type = 'button';
    done.dataset.action = 'early-discharge-done';
    done.addEventListener('click', () => this.close());
    foot.append(done);

    panel.append(head, body, foot);
    this.root.replaceChildren(panel);
  }
}
