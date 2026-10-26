// 가방 소모품 사용 창 (2026-10-24): 튼튼밀크·푹신한털·기술머신·경험사탕(2026-10-26).
// 대상 선택 → (기술머신이면) 기술 선택 → 4칸이면 교체 기술 선택.
import { itemIconEl } from '../assets/itemIcon';
import { portraitUrl, type RosterEntry } from '../assets/roster';
import { atExpCap, EXP_CANDY, isExpCandy, tmMovesFor, type ConsumableId } from '../app/consumables';
import { DATA } from '../game/data';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { el } from './dom';
import { attachMoveTooltip } from './moveTooltip';
import './consumablePanel.css';

export interface ConsumablePanelOptions {
  itemId: ConsumableId;
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  use: (
    itemId: ConsumableId,
    monId: string,
    moveId: string | null,
    replaceIndex: number | null,
  ) => Promise<CareerSaveV1>;
  onDone: (career: CareerSaveV1, message: string) => void;
  onClose: () => void;
}

type Step = 'target' | 'move' | 'replace';

export class ConsumablePanel {
  readonly root: HTMLElement;
  private target: OwnedPokemon | null = null;
  private step: Step = 'target';
  private pendingMove: string | null = null;
  private busy = false;
  private notice = '';

  constructor(private readonly options: ConsumablePanelOptions) {
    this.root = el('div', 'consumable-overlay');
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '소모품 사용');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  private get itemName(): string {
    return DATA.items[this.options.itemId]?.ko ?? this.options.itemId;
  }

  private close(): void {
    if (!this.root.isConnected) return;
    this.root.remove();
    this.options.onClose();
  }

  private render(): void {
    const panel = el('section', 'consumable-panel');
    const head = el('header', 'consumable-head');
    const icon = el('span', 'consumable-icon');
    icon.append(itemIconEl(this.options.itemId));
    const heading = el('div', 'consumable-heading');
    heading.append(
      el('p', 'consumable-kicker', '소모품'),
      el('h2', 'consumable-title', this.itemName),
    );
    if (this.step === 'target') {
      heading.append(el('p', 'consumable-lead', '어느 포켓몬에게 사용할까요?'));
    } else if (this.step === 'move') {
      heading.append(
        el(
          'p',
          'consumable-lead',
          `${this.target?.nickname || this.targetEntry()?.ko || '포켓몬'}에게 가르칠 기술을 고르세요.`,
        ),
      );
    } else {
      heading.append(el('p', 'consumable-lead', '기술 칸이 가득 찼습니다. 잊을 기술을 고르세요.'));
    }
    const close = el('button', 'consumable-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '닫기');
    close.addEventListener('click', () => this.close());
    head.append(icon, heading, close);

    const body = el('div', 'consumable-body');
    if (this.step === 'target') body.append(this.targetList());
    else if (this.step === 'move') body.append(this.moveList());
    else body.append(this.replaceList());
    if (this.notice) body.append(el('p', 'consumable-notice', this.notice));

    const foot = el('footer', 'consumable-foot');
    if (this.step !== 'target') {
      const back = el('button', 'consumable-back', this.step === 'replace' ? '기술 다시 고르기' : '대상 다시 고르기');
      back.type = 'button';
      back.disabled = this.busy;
      back.addEventListener('click', () => {
        if (this.step === 'replace') {
          this.step = 'move';
          this.pendingMove = null;
        } else {
          this.step = 'target';
          this.target = null;
        }
        this.notice = '';
        this.render();
      });
      foot.append(back);
    }
    const cancel = el('button', 'consumable-cancel', '닫기');
    cancel.type = 'button';
    cancel.disabled = this.busy;
    cancel.addEventListener('click', () => this.close());
    foot.append(cancel);
    panel.append(head, body, foot);
    this.root.replaceChildren(panel);
  }

  private targetEntry(): RosterEntry | undefined {
    return this.target ? this.options.byKey.get(this.target.speciesKey) : undefined;
  }

  private targetList(): HTMLElement {
    const list = el('div', 'consumable-targets');
    if (this.options.career.owned.length === 0) {
      list.append(el('p', 'consumable-empty', '포켓몬이 없습니다.'));
      return list;
    }
    for (const mon of this.options.career.owned) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      const row = el('button', 'consumable-target');
      row.type = 'button';
      row.dataset.mon = mon.id;
      const img = document.createElement('img');
      img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      const text = el('span', 'consumable-target-text');
      // 이름 옆에 레벨 (2026-10-26)
      const nameLine = el('strong', '', mon.nickname || entry.ko);
      nameLine.append(el('span', 'consumable-target-level', ` Lv.${mon.level}`));
      text.append(nameLine);
      if (this.options.itemId === 'milk') {
        const fatigue = Math.max(0, Math.floor(mon.fatigue) || 0);
        text.append(el('span', '', `피로도 ${fatigue}`));
        row.disabled = fatigue <= 0;
      } else if (this.options.itemId === 'pluffyfur') {
        const friendship = Math.max(0, Math.min(255, Math.floor(mon.friendship ?? 0)));
        text.append(el('span', '', `친밀도 ${friendship}`));
        row.disabled = friendship >= 255;
      } else if (isExpCandy(this.options.itemId)) {
        const capped = atExpCap(this.options.career, entry, mon);
        text.append(el('span', '', capped ? '레벨 제한에 닿음' : '경험치를 받을 수 있음'));
        row.disabled = capped;
      } else {
        const moves = tmMovesFor(entry, mon);
        text.append(el('span', '', `기술 ${mon.moves.length}/4 · 가르칠 수 있는 기술 ${moves.length}`));
        row.disabled = moves.length === 0;
      }
      row.append(img, text);
      row.addEventListener('click', () => {
        this.target = mon;
        if (this.options.itemId === 'movemc') {
          this.step = 'move';
          this.render();
        } else {
          void this.use(null);
        }
      });
      list.append(row);
    }
    return list;
  }

  private moveList(): HTMLElement {
    const list = el('div', 'consumable-moves');
    const entry = this.targetEntry();
    if (!this.target || !entry) return list;
    const moves = tmMovesFor(entry, this.target);
    if (moves.length === 0) {
      list.append(el('p', 'consumable-empty', '가르칠 수 있는 기술이 없습니다.'));
      return list;
    }
    for (const id of moves) {
      const move = DATA.moves[id];
      if (!move) continue;
      const button = el('button', 'consumable-move');
      button.type = 'button';
      button.dataset.move = id;
      const type = el('span', 'consumable-type', DATA.types[move.type]?.ko ?? move.type);
      type.style.background = DATA.types[move.type]?.color ?? '#666';
      const info = el('span', 'consumable-move-info');
      info.append(
        el('strong', '', move.ko),
        el(
          'span',
          '',
          `${move.category === 'Status' ? '변화' : `위력 ${move.power}`} · 명중 ${move.accuracy ?? '—'} · PP ${move.pp}`,
        ),
      );
      button.append(type, info);
      // 마우스를 올리면 기술 설명 (2026-10-26)
      attachMoveTooltip(button, id);
      button.addEventListener('click', () => {
        if (this.target!.moves.length >= 4) {
          this.pendingMove = id;
          this.step = 'replace';
          this.render();
        } else {
          void this.use(id);
        }
      });
      list.append(button);
    }
    return list;
  }

  private replaceList(): HTMLElement {
    const list = el('div', 'consumable-replace');
    if (!this.target) return list;
    this.target.moves.forEach((id, index) => {
      const move = DATA.moves[id];
      if (!move) return;
      const button = el('button', 'consumable-current');
      button.type = 'button';
      button.dataset.index = String(index);
      const type = el('span', 'consumable-type', DATA.types[move.type]?.ko ?? move.type);
      type.style.background = DATA.types[move.type]?.color ?? '#666';
      button.append(type, el('strong', '', move.ko), el('span', '', `PP ${this.target?.pp?.[index] ?? 0}/${move.pp}`));
      attachMoveTooltip(button, id);
      button.addEventListener('click', () => void this.use(this.pendingMove, index));
      list.append(button);
    });
    return list;
  }

  private async use(moveId: string | null, replaceIndex: number | null = null): Promise<void> {
    if (this.busy || !this.target) return;
    this.busy = true;
    this.notice = '';
    this.render();
    try {
      const before = this.target;
      const next = await this.options.use(this.options.itemId, this.target.id, moveId, replaceIndex);
      this.busy = false;
      const after = next.owned.find((mon) => mon.id === before.id);
      const itemId = this.options.itemId;
      const text = isExpCandy(itemId)
        ? candyMessage(this.itemName, EXP_CANDY[itemId], before, after)
        : itemId === 'milk'
          ? '튼튼밀크를 사용해 피로도를 20 줄였습니다.'
          : this.options.itemId === 'pluffyfur'
            ? '푹신한털을 사용해 친밀도를 20 올렸습니다.'
            : '기술머신으로 기술을 가르쳤습니다.';
      this.root.remove();
      this.options.onDone(next, text);
    } catch (error) {
      this.busy = false;
      this.notice = error instanceof Error ? error.message : '사용하지 못했습니다.';
      if (this.root.isConnected) this.render();
    }
  }
}

/** 경험사탕 결과 문구: 받은 경험치(제한에 닿으면 실제 오른 만큼)와 레벨 업 */
function candyMessage(name: string, amount: number, before: OwnedPokemon, after: OwnedPokemon | undefined): string {
  const gained = after ? Math.max(0, after.exp - before.exp) : amount;
  const capped = gained < amount ? ' (레벨 제한까지)' : '';
  const level = after && after.level > before.level ? ` Lv.${before.level} → Lv.${after.level} 레벨 업!` : '';
  // 영문 끝 글자 받침: M(엠)·L(엘)·N(엔)·R(알)만 받침이 있다 → 경험사탕M을 / 경험사탕S를
  const last = name.slice(-1);
  const object = /[가-힣]/.test(last) ? ((last.charCodeAt(0) - 0xac00) % 28 > 0 ? '을' : '를') : /[LMNR]/i.test(last) ? '을' : '를';
  return `${name}${object} 사용해 경험치 ${gained.toLocaleString()}을 얻었습니다${capped}.${level}`;
}
