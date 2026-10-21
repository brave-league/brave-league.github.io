// 목장의 별 말풍선(또는 오른쪽 세로 아이콘 목록) → 진화 창.
// 1) '어라…!? ○○의 모습이…!' + 지금 모습 → 진화할 모습, [진화시킨다] [나중에]
// 2) 진화시키면 흰 빛이 번쩍인 뒤 '축하합니다! ○○는 △△로 진화했다!' + [확인]
// Esc 는 1) 에서 '나중에', 2) 에서 '확인'.
import type { RosterEntry } from '../assets/roster';
import { portraitUrl } from '../assets/roster';
import type { OwnedPokemon } from '../shared/types';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import './battleLobby.css';

export interface EvolvePanelOptions {
  mon: OwnedPokemon;
  from: RosterEntry;
  to: RosterEntry;
  /** 진화를 세이브에 반영한다. 진화한 뒤의 개체를 돌려준다. */
  onEvolve: () => Promise<OwnedPokemon>;
  /** 창을 닫았다. later 는 진화하지 않고 '나중에'·Esc 로 닫았을 때 참. */
  onClose: (later: boolean) => void;
}

/** 받침이 있으면 '이', 없으면 '가' */
function subject(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `${word}${hasFinal ? '이' : '가'}`;
}

/** 받침이 있으면 '으로', 없거나 ㄹ 받침이면 '로' */
function toward(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const final = code >= 0 && code <= 11171 ? code % 28 : 0;
  return `${word}${final !== 0 && final !== 8 ? '으로' : '로'}`;
}

export class EvolvePanel {
  readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly options: EvolvePanelOptions;
  private stage: 'ask' | 'done' = 'ask';
  private busy = false;
  private error = '';
  private evolved: OwnedPokemon | null = null;
  private headingId = `evolve-${Math.random().toString(36).slice(2, 8)}`;

  constructor(options: EvolvePanelOptions) {
    this.options = options;
    this.root = el('div', 'sky-scene-backdrop');
    useSkyArt(this.root);
    this.root.hidden = true;
    this.panel = el('section', 'sky-scene is-evolve');
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-labelledby', this.headingId);
    this.root.append(this.panel);
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => event.stopPropagation());
  }

  show(): void {
    if (this.root.isConnected) return;
    document.body.append(this.root);
    this.root.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
    this.render();
  }

  close(later = false): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose(later);
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape' || this.busy) return;
    event.preventDefault();
    event.stopPropagation();
    this.close(this.stage === 'ask');
  };

  private face(entry: RosterEntry, mon: OwnedPokemon, className: string): HTMLElement {
    const box = el('span', `sky-evolve-face ${className}`.trim());
    const img = document.createElement('img');
    img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
    img.alt = '';
    img.draggable = false;
    box.append(img, el('span', 'sky-evolve-name', entry.ko));
    return box;
  }

  private render(): void {
    const { mon, from, to } = this.options;
    const name = mon.nickname || from.ko;
    const head = el('header', 'sky-scene-head');
    head.append(el('p', 'sky-scene-kicker', '진화'));
    const title = el('h2', 'sky-scene-title');
    title.id = this.headingId;
    const body = el('div', 'sky-scene-body');
    const row = el('div', 'sky-evolve-row');
    const foot = el('footer', 'sky-scene-foot');

    if (this.stage === 'ask') {
      title.textContent = `어라…!? ${name}의 모습이…!`;
      head.append(title, el('p', 'sky-scene-lead', '진화시킬까?'));
      // 진화할 모습은 진화하기 전까지 '?' 로 감춘다.
      const unknown = el('span', 'sky-evolve-face is-to');
      unknown.append(el('span', 'sky-evolve-unknown', '?'), el('span', 'sky-evolve-name', '?'));
      row.append(this.face(from, mon, 'is-from'), el('span', 'sky-evolve-arrow', '▶'), unknown);
      body.append(row);
      if (this.error) body.append(el('p', 'sky-scene-error', this.error));
      const later = skyButton('나중에');
      later.dataset.action = 'later';
      later.disabled = this.busy;
      later.addEventListener('click', () => this.close(true));
      const evolve = skyButton('진화시킨다', 'is-primary');
      evolve.dataset.action = 'evolve';
      evolve.disabled = this.busy;
      evolve.addEventListener('click', () => void this.evolve());
      foot.append(later, evolve);
    } else {
      title.textContent = '축하합니다!';
      head.append(title, el('p', 'sky-scene-lead', `${subject(name)} ${toward(to.ko)} 진화했다!`));
      row.append(this.face(to, this.evolved ?? mon, 'is-done'));
      body.append(row);
      const ok = skyButton('확인', 'is-primary');
      ok.dataset.action = 'confirm';
      ok.addEventListener('click', () => this.close(false));
      foot.append(el('span', ''), ok);
    }
    this.panel.replaceChildren(head, body, foot);
    this.panel.querySelector<HTMLButtonElement>('.sky-scene-foot .is-primary')?.focus({ preventScroll: true });
  }

  private async evolve(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.render();
    try {
      this.evolved = await this.options.onEvolve();
      // 흰 빛이 번쩍이는 동안 바꾼다.
      this.panel.classList.add('is-flash');
      await new Promise((resolve) => setTimeout(resolve, 420));
      this.busy = false;
      this.stage = 'done';
      this.render();
      window.setTimeout(() => this.panel.classList.remove('is-flash'), 420);
    } catch (error) {
      console.error('진화하지 못했습니다', error);
      this.busy = false;
      this.error = error instanceof Error ? error.message : '진화하지 못했습니다.';
      this.render();
    }
  }
}
