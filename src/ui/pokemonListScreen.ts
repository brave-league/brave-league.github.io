// 포켓몬 목록 (2026-10-24): 목장 포켓몬을 고르고 능력치·도구를 확인하며 즐겨찾기/도구 전달을 한다.
import { itemIconEl } from '../assets/itemIcon';
import { portraitUrl, type RosterEntry } from '../assets/roster';
import { moveInRanch, partyMons } from '../app/career';
import { inventoryEntries } from '../app/inventory';
import { DATA } from '../game/data';
import { normalizeTactics, tacticsLabel, type Tactics } from '../game/tactics';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { el } from './dom';
import { relearnableMoves } from '../app/moveEdit';
import { skyButton } from './skyDialog';
import { MonInfoPanel } from './monInfoPanel';
import { promptNickname } from './nicknameDialog';
import { TacticsForm } from './tacticsForm';
import { EV_STAT_MAX, evsOf, evTotal } from '../app/training';
import { STAT_KEYS, type StatKey } from '../game/build';
import type { StatSpread } from '../shared/types';
import './pokemonListScreen.css';
// 노력치 재분배 창은 훈련 [투자] 화면의 줄·막대·버튼 모양을 그대로 쓴다 (2026-10-30)
import './trainingScreen.css';

export interface PokemonListOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  layout?: 'a' | 'b' | 'c';
  onToggleFavorite: (monId: string) => Promise<CareerSaveV1>;
  onEquip: (itemId: string, monId: string) => Promise<CareerSaveV1>;
  /** 지닌 도구를 빼서 가방으로 (2026-10-26) */
  onUnequip: (monId: string) => Promise<CareerSaveV1>;
  onChangeMoves: (monId: string, moves: string[], pp: number[]) => Promise<CareerSaveV1>;
  /** 개체별 작전 지시 저장 (2026-10-25). 모든 배틀에 자동 적용된다. */
  onChangeTactics: (monId: string, tactics: Tactics) => Promise<CareerSaveV1>;
  /** 정보창 [이름바꾸기] = 별명 (2026-10-29). null 이면 원래 이름으로 */
  onRename: (monId: string, nickname: string | null) => Promise<CareerSaveV1>;
  /** [노력치 재분배] 저장 (2026-10-30, src/app/training.ts redistributeEvs) */
  onChangeEvs: (monId: string, evs: StatSpread) => Promise<CareerSaveV1>;
  /** [▲][▼] 순서 바꾸기 저장 (2026-10-31, src/app/career.ts moveInRanch). step -1 = 앞으로 */
  onReorder: (monId: string, step: -1 | 1) => Promise<CareerSaveV1>;
  onClose: () => void;
}

const EV_LABELS: Record<StatKey, string> = { hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' };

export class PokemonListScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private selectedId: string | null = null;
  private pickingItem = false;
  /** [노력치 재분배] 창: 옮기는 중인 노력치 (2026-10-30) */
  private evEditor: { monId: string; original: StatSpread; draft: StatSpread } | null = null;
  private moveEditor: { monId: string; slots: (string | null)[]; pp: number[]; active: number } | null = null;
  private tacticsEditor: { monId: string; form: TacticsForm } | null = null;
  private busy = false;
  private notice = '';

  constructor(private readonly options: PokemonListOptions) {
    this.career = options.career;
    this.selectedId = partyMons(this.career, options.byKey)[0]?.id ?? null;
    this.root = el('div', 'pl-overlay');
    this.root.dataset.layout = options.layout ?? 'a';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '포켓몬 목록');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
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
    if (this.pickingItem) {
      this.pickingItem = false;
      this.render();
      return;
    }
    if (this.moveEditor) {
      this.moveEditor = null;
      this.render();
      return;
    }
    if (this.tacticsEditor) {
      this.tacticsEditor = null;
      this.render();
      return;
    }
    this.close();
  };

  private render(): void {
    const party = partyMons(this.career, this.options.byKey);
    const selected = party.find((mon) => mon.id === this.selectedId) ?? party[0] ?? null;
    this.selectedId = selected?.id ?? null;
    const panel = el('section', 'pl-panel');
    const head = el('header', 'pl-head');
    const titles = el('div', 'pl-titles');
    titles.append(el('p', 'pl-kicker', '포켓몬'), el('h2', 'pl-title', '포켓몬 목록'));
    titles.append(el('p', 'pl-sub', `목장 ${party.length}마리`));
    const actions = el('div', 'pl-head-actions');
    const close = skyButton('닫기');
    close.dataset.action = 'pl-close';
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);

    const body = el('div', 'pl-body');
    const list = el('div', 'pl-list');
    if (party.length === 0) list.append(el('p', 'pl-empty', '목장에 포켓몬이 없습니다.'));
    for (const mon of party) list.append(this.card(mon));
    body.append(list);
    if (selected) body.append(this.detail(selected));
    else body.append(el('div', 'pl-detail', '포켓몬이 없습니다.'));

    panel.append(head, body);
    if (this.notice) panel.append(el('p', 'pl-notice', this.notice));
    this.root.replaceChildren(panel);
    if (this.pickingItem && selected) this.root.append(this.itemPicker(selected));
    if (this.moveEditor) this.root.append(this.moveEditorModal());
    if (this.tacticsEditor) this.root.append(this.tacticsEditorModal());
    if (this.evEditor) this.root.append(this.evEditorModal());
  }

  private card(mon: OwnedPokemon): HTMLElement {
    const entry = this.options.byKey.get(mon.speciesKey);
    const card = el('article', `pl-card${mon.id === this.selectedId ? ' is-selected' : ''}`);
    card.dataset.mon = mon.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    const star = this.star(mon);
    star.classList.add('pl-card-star');
    const img = document.createElement('img');
    img.src = entry ? portraitUrl(entry, mon.shiny, mon.gender === 'female') : '';
    img.alt = '';
    img.draggable = false;
    const text = el('div', 'pl-card-text');
    text.append(
      el('strong', '', mon.nickname || entry?.ko || mon.speciesKey),
      el('span', '', `Lv.${mon.level}${mon.item ? ` · ${DATA.items[mon.item]?.ko ?? mon.item}` : ''}`),
    );
    card.append(star, img, text);
    // 고른 포켓몬만 [▲][▼]: 목록 순서 = 모든 메뉴에서 포켓몬을 고르는 순서 (2026-10-31 사용자)
    if (mon.id === this.selectedId) {
      const moves = el('div', 'pl-card-order');
      for (const [label, step, action] of [['▲', -1, 'pl-move-up'], ['▼', 1, 'pl-move-down']] as const) {
        const button = el('button', 'pl-order-button', label);
        button.type = 'button';
        button.dataset.action = action;
        button.title = step < 0 ? '앞으로' : '뒤로';
        button.setAttribute('aria-label', step < 0 ? '앞으로 옮기기' : '뒤로 옮기기');
        button.disabled = this.busy || !moveInRanch(this.career, mon.id, step);
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          void this.reorder(mon.id, step);
        });
        moves.append(button);
      }
      card.append(moves);
    }
    card.addEventListener('click', () => {
      this.selectedId = mon.id;
      this.pickingItem = false;
      this.notice = '';
      this.render();
    });
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        card.click();
      }
    });
    return card;
  }

  private star(mon: OwnedPokemon): HTMLButtonElement {
    const star = el('button', `pl-star${mon.favorite ? ' is-on' : ''}`, mon.favorite ? '★' : '☆');
    star.type = 'button';
    star.title = '즐겨찾기';
    star.dataset.favorite = mon.id;
    star.setAttribute('aria-label', '즐겨찾기');
    star.setAttribute('aria-pressed', String(Boolean(mon.favorite)));
    star.addEventListener('click', (event) => {
      event.stopPropagation();
      void this.toggleFavorite(mon.id);
    });
    return star;
  }

  private detail(mon: OwnedPokemon): HTMLElement {
    const entry = this.options.byKey.get(mon.speciesKey);
    if (!entry) return el('div', 'pl-detail', '포켓몬 정보를 찾지 못했습니다.');
    const detail = el('section', 'pl-detail');
    const info = el('div', 'pl-detail-info');
    const actions = el('div', 'pl-move-actions');
    const changeMoves = el('button', 'pl-moves-change', '기술 변경');
    changeMoves.type = 'button';
    changeMoves.dataset.changeMoves = mon.id;
    changeMoves.addEventListener('click', () => this.openMoveEditor(mon));
    const equip = el('button', 'pl-equip', '도구를 건네준다');
    equip.type = 'button';
    equip.dataset.equip = mon.id;
    equip.addEventListener('click', () => {
      this.pickingItem = true;
      this.notice = '';
      this.render();
    });
    const unequip = el('button', 'pl-unequip', '도구 빼기');
    unequip.type = 'button';
    unequip.dataset.unequip = mon.id;
    unequip.hidden = !mon.item;
    unequip.title = '지닌 도구를 빼서 가방에 넣습니다';
    unequip.addEventListener('click', () => void this.unequip(mon.id));
    const tactics = el('button', 'pl-tactics-change', '작전');
    tactics.type = 'button';
    tactics.dataset.tactics = mon.id;
    tactics.title = '이 포켓몬이 배틀에서 어떻게 움직일지 정합니다';
    tactics.addEventListener('click', () => {
      this.tacticsEditor = { monId: mon.id, form: new TacticsForm(mon.tactics) };
      this.notice = '';
      this.render();
    });
    const current = tacticsLabel(normalizeTactics(mon.tactics));
    const evButton = el('button', 'pl-ev-change', '노력치 재분배');
    evButton.type = 'button';
    evButton.dataset.evs = mon.id;
    evButton.title = '가진 노력치를 빼거나 초기화해 원하는 능력치에 다시 넣습니다';
    evButton.disabled = evTotal(evsOf(mon)) === 0;
    evButton.addEventListener('click', () => {
      const original = { ...evsOf(mon) };
      this.evEditor = { monId: mon.id, original, draft: { ...original } };
      this.notice = '';
      this.render();
    });
    actions.append(
      changeMoves,
      equip,
      unequip,
      tactics,
      evButton,
      el('p', 'pl-tactics-summary', current ? `작전: ${current}` : '작전: 기본'),
    );
    new MonInfoPanel(info, {
      onMoveReorder: (from, to) => void this.reorderMoves(mon, from, to),
      moveActions: () => actions,
      onRename: () => void this.rename(mon),
    }).open(entry, mon);
    detail.append(info);
    return detail;
  }

  private openMoveEditor(mon: OwnedPokemon): void {
    const slots: (string | null)[] = [0, 1, 2, 3].map((index) => mon.moves[index] ?? null);
    const pp = [0, 1, 2, 3].map((index) => mon.pp[index] ?? 0);
    this.moveEditor = { monId: mon.id, slots, pp, active: 0 };
    this.render();
  }

  private moveEditorModal(): HTMLElement {
    const editor = this.moveEditor!;
    const mon = this.career.owned.find((entry) => entry.id === editor.monId);
    const overlay = el('div', 'pl-picker-overlay');
    const panel = el('section', 'pl-move-editor');
    const head = el('header', 'pl-picker-head');
    head.append(el('h3', '', '기술 변경 · 칸을 끌어 순서를 바꿀 수 있습니다'));
    const close = skyButton('취소');
    close.addEventListener('click', () => {
      this.moveEditor = null;
      this.render();
    });
    head.append(close);
    const slots = el('div', 'pl-move-slots');
    editor.slots.forEach((moveId, index) => {
      const button = el('button', `pl-move-slot${editor.active === index ? ' is-active' : ''}`, moveId ? (DATA.moves[moveId]?.ko ?? moveId) : '비어 있음');
      button.type = 'button';
      button.dataset.slot = String(index);
      button.draggable = Boolean(moveId);
      button.addEventListener('click', () => {
        editor.active = index;
        this.render();
      });
      button.addEventListener('dragstart', (event) => event.dataTransfer?.setData('text/plain', String(index)));
      button.addEventListener('dragover', (event) => event.preventDefault());
      button.addEventListener('drop', (event) => {
        event.preventDefault();
        const from = Number(event.dataTransfer?.getData('text/plain'));
        if (!Number.isInteger(from) || from === index) return;
        const moving = editor.slots[from];
        editor.slots[from] = editor.slots[index];
        editor.slots[index] = moving;
        const movingPp = editor.pp[from];
        editor.pp[from] = editor.pp[index];
        editor.pp[index] = movingPp;
        this.render();
      });
      slots.append(button);
    });
    const known = el('div', 'pl-move-known');
    const learned = mon ? [...new Set([...(mon.learnedMoves ?? []), ...mon.moves])] : [];
    // 기술머신으로만 배울 수 있는 기술은 기술 칸에서 빠지면 다시 넣을 수 없다 (2026-10-26)
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    const allowed = mon ? relearnableMoves(entry, mon) : new Set<string>();
    for (const id of learned) {
      const move = DATA.moves[id];
      if (!move?.usable) continue;
      const tmOnly = !allowed.has(id);
      const chip = el('button', `pl-move-chip${editor.slots.includes(id) ? ' is-current' : ''}${tmOnly ? ' is-tm-only' : ''}`, move.ko);
      chip.type = 'button';
      chip.dataset.move = id;
      chip.title = tmOnly ? `${move.ko} · 기술머신으로만 배울 수 있는 기술이라 다시 넣으려면 기술머신이 필요합니다` : `${move.ko} · ${move.type}`;
      chip.disabled = tmOnly;
      chip.addEventListener('click', () => {
        if (tmOnly) return;
        const at = Math.max(0, Math.min(3, editor.active));
        editor.slots[at] = id;
        editor.pp[at] = move.pp;
        for (let i = 0; i < editor.slots.length; i++) {
          if (i !== at && editor.slots[i] === id) editor.slots[i] = null;
        }
        this.render();
      });
      known.append(chip);
    }
    const save = el('button', 'pl-move-save', '저장');
    save.type = 'button';
    save.addEventListener('click', () => void this.saveMoves(editor));
    panel.append(head, slots, el('p', 'pl-picker-hint', '칸을 고른 뒤 배웠던 기술을 누르면 그 자리에 들어갑니다.'), known, save);
    overlay.append(panel);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        this.moveEditor = null;
        this.render();
      }
    });
    return overlay;
  }

  private async saveMoves(editor: { monId: string; slots: (string | null)[]; pp: number[] }): Promise<void> {
    if (this.busy) return;
    const moves = editor.slots.filter((id): id is string => Boolean(id));
    if (moves.length === 0) {
      this.notice = '기술을 하나 이상 남겨야 합니다.';
      this.render();
      return;
    }
    const pp = editor.slots.map((id, index) => (id ? editor.pp[index] : 0)).filter((_, index) => Boolean(editor.slots[index]));
    this.busy = true;
    try {
      this.career = await this.options.onChangeMoves(editor.monId, moves, pp);
      this.moveEditor = null;
      this.notice = '기술을 바꿨습니다.';
    } catch (error) {
      this.notice = `기술을 바꾸지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private tacticsEditorModal(): HTMLElement {
    const editor = this.tacticsEditor!;
    const mon = this.career.owned.find((entry) => entry.id === editor.monId);
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    const name = mon?.nickname ?? entry?.ko ?? '포켓몬';
    const overlay = el('div', 'pl-picker-overlay');
    const panel = el('section', 'pl-tactics-editor');
    const head = el('header', 'pl-picker-head');
    const close = skyButton('취소');
    close.addEventListener('click', () => {
      this.tacticsEditor = null;
      this.render();
    });
    head.append(el('h3', '', `작전 · ${name}`), close);

    const foot = el('div', 'pl-tactics-foot');
    const reset = el('button', 'pl-tactics-reset', '기본값으로');
    reset.type = 'button';
    reset.title = '세 축을 모두 기본값(맡김·맡김·보통)으로 되돌립니다';
    reset.addEventListener('click', () => editor.form.reset());
    const save = el('button', 'pl-tactics-save', '저장');
    save.type = 'button';
    save.addEventListener('click', () => void this.saveTactics(editor));
    foot.append(reset, save);

    panel.append(head, editor.form.root, foot);
    overlay.append(panel);
    overlay.addEventListener('click', (event) => {
      if (event.target !== overlay) return;
      this.tacticsEditor = null;
      this.render();
    });
    return overlay;
  }

  /**
   * 노력치 재분배 창 (2026-10-30 사용자). 훈련 [투자] 화면과 같은 줄: 능력치 · 막대 · 값 · 버튼.
   * [-10][-5][-1] 로 빼면 '남은 노력치'로 모이고, [+1][+5][+10] 으로 다시 넣는다. [초기화] = 모두 빼기, [되돌리기] = 처음 값.
   * 합계는 처음보다 늘지 않고, 남은 노력치를 다 넣어야 [완료] 가 눌린다.
   */
  private evEditorModal(): HTMLElement {
    const editor = this.evEditor!;
    const mon = this.career.owned.find((entry) => entry.id === editor.monId);
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    const name = mon?.nickname || entry?.ko || '포켓몬';
    const left = evTotal(editor.original) - evTotal(editor.draft);
    const overlay = el('div', 'pl-picker-overlay');
    const panel = el('section', 'pl-ev-editor');
    const head = el('header', 'pl-picker-head');
    const close = skyButton('취소');
    close.addEventListener('click', () => {
      this.evEditor = null;
      this.render();
    });
    head.append(el('h3', '', `노력치 재분배 · ${name}`), close);

    const wrap = el('div', 'training-allocate pl-ev-allocate');
    const summary = el('div', 'training-alloc-summary');
    const leftLabel = el('strong', 'training-alloc-left', `남은 노력치 ${left}`);
    leftLabel.dataset.left = String(left);
    summary.append(el('span', 'training-alloc-got', `노력치 합계 ${evTotal(editor.original)} / 510`), leftLabel);
    wrap.append(summary);
    const list = el('div', 'training-alloc-list');
    const set = (key: StatKey, value: number): void => {
      editor.draft = { ...editor.draft, [key]: value };
      this.render();
    };
    for (const key of STAT_KEYS) {
      const now = editor.draft[key] ?? 0;
      const was = editor.original[key] ?? 0;
      const row = el('div', 'training-alloc-row pl-ev-row');
      row.dataset.stat = key;
      const bar = el('div', 'training-alloc-bar');
      const base = el('span', 'training-alloc-bar-base');
      base.style.width = `${(Math.min(now, was) / EV_STAT_MAX) * 100}%`;
      bar.append(base);
      if (now > was) {
        const plus = el('span', 'training-alloc-bar-plus');
        plus.style.left = `${(was / EV_STAT_MAX) * 100}%`;
        plus.style.width = `${((now - was) / EV_STAT_MAX) * 100}%`;
        bar.append(plus);
      }
      const value = el('span', 'training-alloc-value');
      value.append(el('span', '', String(now)));
      if (now !== was) value.append(el('span', now > was ? 'training-alloc-add' : 'pl-ev-minus', ` (${now > was ? '+' : ''}${now - was})`));
      value.append(el('span', 'training-alloc-max', ` / ${EV_STAT_MAX}`));
      const buttons = el('div', 'training-alloc-steps');
      for (const step of [-10, -5, -1, 1, 5, 10]) {
        const button = el('button', `training-step${step < 0 ? ' pl-ev-step-minus' : ''}`, step > 0 ? `+${step}` : String(step));
        button.type = 'button';
        button.dataset.step = String(step);
        button.disabled = step < 0 ? now + step < 0 : step > left || now + step > EV_STAT_MAX;
        button.addEventListener('click', () => set(key, now + step));
        buttons.append(button);
      }
      row.append(el('span', 'training-alloc-label', EV_LABELS[key]), bar, value, buttons);
      list.append(row);
    }
    wrap.append(list);

    const foot = el('div', 'pl-tactics-foot');
    const clear = el('button', 'pl-tactics-reset', '초기화');
    clear.type = 'button';
    clear.dataset.action = 'ev-clear';
    clear.title = '모든 능력치의 노력치를 빼서 남은 노력치로 모읍니다';
    clear.addEventListener('click', () => {
      editor.draft = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
      this.render();
    });
    const undo = el('button', 'pl-tactics-reset', '되돌리기');
    undo.type = 'button';
    undo.dataset.action = 'ev-undo';
    undo.addEventListener('click', () => {
      editor.draft = { ...editor.original };
      this.render();
    });
    const save = el('button', 'pl-tactics-save', left > 0 ? `남은 ${left}을(를) 넣어 주세요` : '완료');
    save.type = 'button';
    save.dataset.action = 'ev-save';
    save.disabled = left > 0 || this.busy || STAT_KEYS.every((key) => editor.draft[key] === editor.original[key]);
    save.addEventListener('click', () => void this.saveEvs(editor));
    foot.append(clear, undo, save);
    panel.append(head, wrap, foot);
    overlay.append(panel);
    overlay.addEventListener('click', (event) => {
      if (event.target !== overlay) return;
      this.evEditor = null;
      this.render();
    });
    return overlay;
  }

  private async saveEvs(editor: { monId: string; draft: StatSpread }): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      this.career = await this.options.onChangeEvs(editor.monId, editor.draft);
      this.evEditor = null;
      this.notice = '노력치를 다시 나눴습니다.';
    } catch (error) {
      this.notice = `노력치를 저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async saveTactics(editor: { monId: string; form: TacticsForm }): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      this.career = await this.options.onChangeTactics(editor.monId, editor.form.value());
      this.tacticsEditor = null;
      this.notice = '작전을 저장했습니다.';
    } catch (error) {
      this.notice = `작전을 저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  /** [이름바꾸기]: 별명을 묻고 저장한다 (목록·정보창 모두 새 이름으로 다시 그린다) */
  private async rename(mon: OwnedPokemon): Promise<void> {
    if (this.busy) return;
    const entry = this.options.byKey.get(mon.speciesKey);
    const answer = await promptNickname(mon.nickname, entry?.ko ?? '');
    if (answer === undefined) return;
    try {
      this.career = await this.options.onRename(mon.id, answer);
      this.notice = '';
    } catch (error) {
      this.notice = `이름을 바꾸지 못했습니다: ${(error as Error).message}`;
    }
    this.render();
  }

  private async reorderMoves(mon: OwnedPokemon, from: number, to: number): Promise<void> {
    const moves = [...mon.moves];
    const pp = [...mon.pp];
    if (from < 0 || from >= moves.length || to < 0 || to >= moves.length) return;
    const [move] = moves.splice(from, 1);
    const [power] = pp.splice(from, 1);
    moves.splice(to, 0, move);
    pp.splice(to, 0, power);
    try {
      this.career = await this.options.onChangeMoves(mon.id, moves, pp);
      this.notice = '기술 순서를 바꿨습니다.';
      this.render();
    } catch (error) {
      this.notice = `기술 순서를 바꾸지 못했습니다: ${(error as Error).message}`;
      this.render();
    }
  }

  private itemPicker(mon: OwnedPokemon): HTMLElement {
    const overlay = el('div', 'pl-picker-overlay');
    const panel = el('section', 'pl-picker');
    const head = el('header', 'pl-picker-head');
    head.append(el('h3', '', `${mon.nickname || this.options.byKey.get(mon.speciesKey)?.ko || '포켓몬'}에게 건넬 도구`));
    const close = skyButton('취소');
    close.addEventListener('click', () => {
      this.pickingItem = false;
      this.render();
    });
    head.append(close);
    const list = el('div', 'pl-picker-list');
    // 지닐 수 있는 도구만 (알·소모품·기술머신·시설은 빼고, 2026-10-26)
    const items = inventoryEntries(this.career).filter((item) => {
      const kind = DATA.items[item.id]?.kind;
      return kind === 'held' || kind === 'berry' || kind === 'megaStone';
    });
    if (items.length === 0) list.append(el('p', 'pl-empty', '가방에 도구가 없습니다. 상점에서 구매해 보세요.'));
    for (const item of items) {
      const info = DATA.items[item.id];
      if (!info) continue;
      const button = el('button', 'pl-picker-row');
      button.type = 'button';
      button.dataset.item = item.id;
      const itemImg = itemIconEl(item.id);
      const text = el('span', 'pl-picker-text');
      text.append(el('strong', '', info.ko), el('span', '', info.koDesc));
      const qty = el('span', 'pl-picker-qty', `×${item.qty}`);
      button.append(itemImg, text, qty);
      button.addEventListener('click', () => void this.equip(item.id, mon.id));
      list.append(button);
    }
    panel.append(head, list);
    overlay.append(panel);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        this.pickingItem = false;
        this.render();
      }
    });
    return overlay;
  }

  private async reorder(monId: string, step: -1 | 1): Promise<void> {
    if (this.busy) return;
    if (!moveInRanch(this.career, monId, step)) return;
    this.busy = true;
    try {
      this.career = await this.options.onReorder(monId, step);
    } catch (error) {
      this.notice = `순서를 바꾸지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
      this.root.querySelector<HTMLElement>('.pl-card.is-selected')?.scrollIntoView({ block: 'nearest' });
    }
  }

  private async toggleFavorite(monId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      this.career = await this.options.onToggleFavorite(monId);
    } catch (error) {
      this.notice = `즐겨찾기를 바꾸지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async unequip(monId: string): Promise<void> {
    if (this.busy) return;
    const itemId = this.career.owned.find((mon) => mon.id === monId)?.item;
    if (!itemId) return;
    this.busy = true;
    try {
      this.career = await this.options.onUnequip(monId);
      this.notice = `${DATA.items[itemId]?.ko ?? itemId}을(를) 빼서 가방에 넣었습니다.`;
    } catch (error) {
      this.notice = `도구를 빼지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async equip(itemId: string, monId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      this.career = await this.options.onEquip(itemId, monId);
      this.pickingItem = false;
      this.notice = `${DATA.items[itemId]?.ko ?? itemId}을(를) 건넸습니다.`;
    } catch (error) {
      this.notice = `도구를 건네지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }
}
