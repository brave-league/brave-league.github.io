// 부상 확인 팝업 (2026-10-23). 목장 반창고 말풍선/오른쪽 알림을 누르면 연다.
import type { OwnedPokemon } from '../shared/types';
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import { injuryDef, injuriesOf } from '../app/fatigue';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import './injuryPopup.css';

export interface InjuryPopupOptions {
  mon: OwnedPokemon;
  entry: RosterEntry;
  onClose: () => void;
}

export class InjuryPopup {
  readonly root: HTMLElement;

  constructor(private readonly options: InjuryPopupOptions) {
    this.root = el('div', 'injury-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '부상 확인');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });

    const panel = el('section', 'injury-panel');
    const head = el('header', 'injury-head');
    const face = document.createElement('img');
    face.className = 'injury-face';
    face.src = portraitUrl(options.entry, options.mon.shiny, options.mon.gender === 'female');
    face.alt = '';
    face.draggable = false;
    const titles = el('div', 'injury-titles');
    titles.append(
      el('p', 'injury-kicker', '부상'),
      el('h2', 'injury-name', `${options.mon.nickname || options.entry.ko} Lv.${options.mon.level}`),
    );
    head.append(face, titles);

    const list = el('div', 'injury-list');
    const injuries = injuriesOf(options.mon);
    if (injuries.length === 0) {
      list.append(el('p', 'injury-empty', '지금은 부상이 없습니다.'));
    } else {
      for (const type of injuries) {
        const def = injuryDef(type);
        const row = el('div', 'injury-row');
        row.dataset.injury = type;
        const icon = document.createElement('img');
        icon.src = `${ASSET_BASE}ui/icons/bandage.webp`;
        icon.alt = '';
        icon.draggable = false;
        row.append(icon, el('strong', 'injury-label', def.ko), el('span', 'injury-effect', def.effect));
        list.append(row);
      }
    }
    const note = el(
      'p',
      'injury-note',
      // 2026-10-26: 포켓몬센터 입원이 생겨서 옛 '회복 수단 없음' 문구를 바꿨다 (부상은 퇴원할 때 낫는다)
      `포켓몬센터에서 입원시키면 퇴원할 때 부상이 낫습니다. (운영 > 포켓몬센터 > 입원)`,
    );
    const foot = el('footer', 'injury-foot');
    const ok = skyButton('확인', 'is-primary');
    ok.dataset.action = 'injury-close';
    ok.addEventListener('click', () => this.close());
    foot.append(ok);
    panel.append(head, list, note, foot);
    this.root.append(panel);
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.root.querySelector<HTMLButtonElement>('[data-action="injury-close"]')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };
}
