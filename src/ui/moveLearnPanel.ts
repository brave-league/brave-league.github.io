// 레벨업으로 배운 기술을 목장에서 처리하는 팝업.
// - 4칸 미만: [배운다] [그만두기]
// - 4칸: 기존 기술 4개 중 하나를 눌러 교체, [그만두기]
// - 여러 개가 쌓였으면 한 개씩 처리하고, 남아 있으면 다음 기술을 보여 준다.
import type { RosterEntry } from '../assets/roster';
import { portraitUrl } from '../assets/roster';
import { DATA } from '../game/data';
import { moveDescription } from '../game/moveText';
import type { OwnedPokemon } from '../shared/types';
import { el } from './dom';
import { attachMoveTooltip } from './moveTooltip';
import { skyButton, useSkyArt } from './skyDialog';
import './battleLobby.css';

export interface MoveLearnOptions {
  mon: OwnedPokemon;
  entry: RosterEntry;
  /** 기술을 배운다. 4칸이면 replaceIndex 자리를 잊는다. 갱신된 개체를 돌려준다. */
  onLearn: (moveId: string, replaceIndex: number | null) => Promise<OwnedPokemon>;
  /** 이번 기술을 그만둔다. 갱신된 개체를 돌려준다. */
  onDiscard: (moveId: string) => Promise<OwnedPokemon>;
  /** 창을 닫았다 (대기 기술은 그대로). later 는 '나중에'·Esc 로 닫았을 때 참 (말풍선을 내린다). */
  onClose: (later: boolean) => void;
}

const CATEGORY: Record<string, string> = { Physical: '물리', Special: '특수', Status: '변화' };

function subject(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `${word}${hasFinal ? '이' : '가'}`;
}

export class MoveLearnPanel {
  readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly options: MoveLearnOptions;
  private mon: OwnedPokemon;
  private busy = false;
  private error = '';
  private headingId = `move-learn-${Math.random().toString(36).slice(2, 8)}`;

  constructor(options: MoveLearnOptions) {
    this.options = options;
    this.mon = options.mon;
    this.root = el('div', 'sky-scene-backdrop');
    useSkyArt(this.root);
    this.root.hidden = true;
    this.panel = el('section', 'sky-scene is-learn');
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
    // Esc = 나중에 (대기 기술은 지우지 않는다)
    this.close(true);
  };

  /** 세이브가 갱신된 뒤 이 창의 개체를 바꾼다. 대기 기술이 없으면 닫는다. */
  setMon(mon: OwnedPokemon): void {
    this.mon = mon;
    if (this.pending.length === 0) {
      this.close();
      return;
    }
    this.render();
  }

  private get pending(): string[] {
    return (this.mon.pendingMoves ?? []).filter((id) => DATA.moves[id]?.usable && !this.mon.moves.includes(id));
  }

  private render(): void {
    const pending = this.pending;
    const moveId = pending[0];
    const move = moveId ? DATA.moves[moveId] : undefined;
    if (!move) {
      this.close();
      return;
    }
    const name = this.mon.nickname || this.options.entry.ko;
    const head = el('header', 'sky-scene-head');
    head.append(el('p', 'sky-scene-kicker', '기술 습득'));
    const title = el('h2', 'sky-scene-title', `${subject(name)} 새로운 기술을 배웠다!`);
    title.id = this.headingId;
    head.append(title, el('p', 'sky-scene-lead', '어떻게 할까?'));
    if (pending.length > 1) head.append(el('p', 'sky-scene-sub', `남은 기술 ${pending.length}개`));

    const body = el('div', 'sky-scene-body');
    body.append(this.renderMove(moveId, move));
    if (this.mon.moves.length >= 4) {
      body.append(el('p', 'sky-scene-note', '기술 칸이 가득 찼습니다. 잊을 기술을 고르세요.'));
      body.append(this.renderCurrentMoves(moveId));
    } else {
      const learn = skyButton('배운다', 'is-primary');
      learn.dataset.action = 'learn';
      learn.disabled = this.busy;
      learn.addEventListener('click', () => void this.learn(moveId, null));
      body.append(this.actionRow(learn));
    }
    if (this.error) body.append(el('p', 'sky-scene-error', this.error));

    const foot = el('footer', 'sky-scene-foot');
    const discard = skyButton('그만두기');
    discard.dataset.action = 'discard';
    discard.disabled = this.busy;
    discard.addEventListener('click', () => void this.discard(moveId));
    const later = skyButton('나중에');
    later.dataset.action = 'later';
    later.disabled = this.busy;
    later.addEventListener('click', () => this.close(true));
    foot.append(discard, later);

    this.panel.replaceChildren(head, body, foot);
    this.panel.scrollTop = 0;
    const first = this.panel.querySelector<HTMLButtonElement>(
      '.sky-move-learn-action .sky-button, .sky-move-pick, .sky-scene-foot .sky-button',
    );
    first?.focus({ preventScroll: true });
  }

  private renderMove(moveId: string, move: (typeof DATA.moves)[string]): HTMLElement {
    const card = el('div', 'sky-move-learn');
    const face = document.createElement('span');
    face.className = 'sky-move-learn-face';
    const img = document.createElement('img');
    img.src = portraitUrl(this.options.entry, this.mon.shiny, this.mon.gender === 'female');
    img.alt = '';
    img.draggable = false;
    face.append(img);

    const info = el('div', 'sky-move-learn-info');
    const top = el('div', 'sky-move-learn-top');
    const type = el('span', 'sky-move-type', DATA.types[move.type]?.ko ?? move.type);
    type.style.background = DATA.types[move.type]?.color ?? '#666';
    top.append(type, el('strong', 'sky-move-name', move.ko));
    top.append(el('span', 'sky-move-category', CATEGORY[move.category] ?? move.category));
    const numbers = el(
      'div',
      'sky-move-numbers',
      `${move.category === 'Status' ? '변화' : `위력 ${move.power}`} · 명중 ${move.accuracy ?? '—'} · PP ${move.pp}`,
    );
    const desc = el('p', 'sky-move-desc', moveDescription(move));
    info.append(top, numbers, desc);
    card.append(face, info);
    card.dataset.move = moveId;
    return card;
  }

  private renderCurrentMoves(newId: string): HTMLElement {
    const grid = el('div', 'sky-move-replace');
    this.mon.moves.forEach((id, index) => {
      const move = DATA.moves[id];
      if (!move) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sky-move-pick';
      button.dataset.move = id;
      button.dataset.index = String(index);
      const type = el('span', 'sky-move-type', DATA.types[move.type]?.ko ?? move.type);
      type.style.background = DATA.types[move.type]?.color ?? '#666';
      const label = el('span', 'sky-move-pick-name', move.ko);
      button.append(type, label, el('span', 'sky-move-pick-pp', `PP ${this.mon.pp[index] ?? 0}/${move.pp}`));
      // 잊을 기술을 고를 때 마우스를 올리면 그 기술 설명 (2026-10-26)
      attachMoveTooltip(button, id);
      button.addEventListener('click', () => void this.learn(newId, index));
      grid.append(button);
    });
    return grid;
  }

  private actionRow(learn: HTMLButtonElement): HTMLElement {
    const row = el('div', 'sky-move-learn-action');
    row.append(learn);
    return row;
  }

  private async learn(moveId: string, replaceIndex: number | null): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.render();
    try {
      const mon = await this.options.onLearn(moveId, replaceIndex);
      this.busy = false;
      this.setMon(mon);
    } catch (error) {
      console.error('기술을 배우지 못했습니다', error);
      this.busy = false;
      this.error = error instanceof Error ? error.message : '기술을 배우지 못했습니다.';
      this.render();
    }
  }

  private async discard(moveId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.render();
    try {
      const mon = await this.options.onDiscard(moveId);
      this.busy = false;
      this.setMon(mon);
    } catch (error) {
      console.error('기술을 그만두지 못했습니다', error);
      this.busy = false;
      this.error = error instanceof Error ? error.message : '기술을 그만두지 못했습니다.';
      this.render();
    }
  }
}
