// 가방 소모품 사용 창 (2026-10-24): 튼튼밀크·푹신한털·기술머신·경험사탕(2026-10-26).
// 대상 선택 → (기술머신이면) 기술 선택 → 4칸이면 교체 기술 선택.
// 폼 체인지 도구(2026-10-28, 로토무 카탈로그·그라시데아꽃·운석·굴레의항아리·비추는거울·꿀): 쓸 수 있는 포켓몬 선택 → 바꿀 모습
// → (로토무) 전용기 칸이 없으면 잊을 기술 선택. 도구는 남는다.
// 합체 도구(2026-10-29, 유대의고삐·유전자쐐기): 버드렉스·큐레무 선택 → 함께할 포켓몬(목장·박스) 선택 → (버드렉스) 전용기 칸이
//   없으면 잊을 기술 선택. 합체한 포켓몬을 고르면 [분리하기]. 규칙은 src/app/fusion.ts.
// 2026-10-27 사용자 지시: 튼튼밀크·푹신한털·경험사탕은 목록 줄마다 [−] 개수 [+] · [사용] · [최대치까지 사용].
//   쓴 뒤에도 창이 닫히지 않고 목록 스크롤도 그대로다 (결과는 아래 안내 줄에).
import { itemIconEl } from '../assets/itemIcon';
import { portraitUrl, type RosterEntry } from '../assets/roster';
import { atExpCap, EXP_CANDY, FORM_TOOLS, formMovesFor, formToolGroup, FUSION_SPLIT, isBottleCap, isExpCandy, isFormTool, tmMovesFor, type ConsumableId } from '../app/consumables';
import { FUSIONS, fusedMoves, fusionOf, fusionPartners, fusionRole, fusionTargetBlock, isFusionTool } from '../app/fusion';
import { ranchCapacity } from '../app/safariCatch';
import { IV_MAX, ivChoices, ivOf, STAT_KO } from '../app/lab';
import { STAT_KEYS, type StatKey } from '../game/build';
import { FRIENDSHIP_ITEM } from '../app/friendship';
import { FATIGUE_MAX } from '../app/fatigue';
import { inventoryOf } from '../app/inventory';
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
  /** 창을 닫지 않고 쓴 뒤 (튼튼밀크·푹신한털·경험사탕) */
  onUsed?: (career: CareerSaveV1, message: string) => void;
  onClose: () => void;
}

type Step = 'target' | 'move' | 'replace' | 'stat' | 'form' | 'partner';

/** 기술머신 분류에 보이는 18타입 순서 (types.json order) */
const MOVE_TYPE_ORDER = ['Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

export class ConsumablePanel {
  readonly root: HTMLElement;
  private target: OwnedPokemon | null = null;
  private step: Step = 'target';
  private pendingMove: string | null = null;
  /** 기술머신 목록의 타입 분류 (null = 전체) · 타입 고르는 칸이 열렸는지 (2026-10-29) */
  private moveType: string | null = null;
  private typePickerOpen = false;
  private busy = false;
  private notice = '';
  private noticeOk = false;
  private career: CareerSaveV1;
  /** 줄마다 고른 개수 */
  private counts = new Map<string, number>();

  constructor(private readonly options: ConsumablePanelOptions) {
    this.career = options.career;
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
      el(
        'p',
        'consumable-kicker',
        isFormTool(this.options.itemId) ? '폼 체인지 (써도 없어지지 않음)' : isFusionTool(this.options.itemId) ? '합체 (써도 없어지지 않음)' : '소모품',
      ),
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
    } else if (this.step === 'form') {
      heading.append(el('p', 'consumable-lead', `${this.target?.nickname || this.targetEntry()?.ko || '포켓몬'}을(를) 어떤 모습으로 바꿀까요?`));
    } else if (this.step === 'partner') {
      const who = this.target?.nickname || this.targetEntry()?.ko || '포켓몬';
      heading.append(el('p', 'consumable-lead', this.target?.fusedWith ? `${josa(who, '을를')} 분리할까요?` : `${josa(who, '과와')} 함께할 포켓몬을 고르세요.`));
    } else if (this.step === 'stat') {
      heading.append(
        el('p', 'consumable-lead', `${this.target?.nickname || this.targetEntry()?.ko || '포켓몬'}의 개체값을 최대로 올릴 능력치를 고르세요.`),
      );
    } else {
      heading.append(el('p', 'consumable-lead', '기술 칸이 가득 찼습니다. 잊을 기술을 고르세요.'));
    }
    const close = el('button', 'consumable-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', '닫기');
    close.addEventListener('click', () => this.close());
    head.append(icon, heading, close);

    // 목록 스크롤을 그대로 둔다 (쓴 뒤 다시 그려도 맨 위로 올라가지 않게)
    const scroll = this.root.querySelector('.consumable-body')?.scrollTop ?? 0;
    const body = el('div', 'consumable-body');
    if (this.step === 'target') body.append(this.targetList());
    else if (this.step === 'move') body.append(this.moveList());
    else if (this.step === 'stat') body.append(this.statList());
    else if (this.step === 'form') body.append(this.formList());
    else if (this.step === 'partner') body.append(this.partnerList());
    else body.append(this.replaceList());

    const foot = el('footer', 'consumable-foot');
    // 안내 줄은 아래 고정칸에 (목록을 내려 둔 채로도 결과가 보이게 — 2026-10-27)
    if (this.notice) foot.append(el('p', `consumable-notice${this.noticeOk ? ' is-ok' : ''}`, this.notice));
    if (this.step !== 'target') {
      const back = el(
        'button',
        'consumable-back',
        this.step === 'replace'
          ? isFormTool(this.options.itemId)
            ? '모습 다시 고르기'
            : isFusionTool(this.options.itemId)
              ? '상대 다시 고르기'
              : '기술 다시 고르기'
          : '대상 다시 고르기',
      );
      back.type = 'button';
      back.disabled = this.busy;
      back.addEventListener('click', () => {
        if (this.step === 'replace') {
          this.step = isFormTool(this.options.itemId) ? 'form' : isFusionTool(this.options.itemId) ? 'partner' : 'move';
          this.pendingMove = null;
        } else {
          this.step = 'target';
          this.target = null;
          this.moveType = null;
          this.typePickerOpen = false;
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
    body.scrollTop = scroll;
  }

  private get owned(): number {
    return inventoryOf(this.career)[this.options.itemId] ?? 0;
  }

  /** 이 포켓몬에게 쓸 수 있는 최대 개수 (가진 개수 안에서) */
  private maxFor(mon: OwnedPokemon): number {
    const itemId = this.options.itemId;
    let need = this.owned;
    if (itemId === 'milk') need = Math.ceil(Math.max(0, Math.floor(mon.fatigue) || 0) / 20);
    else if (itemId === 'pluffyfur') need = Math.ceil((255 - Math.max(0, Math.min(255, Math.floor(mon.friendship ?? 0)))) / FRIENDSHIP_ITEM);
    return Math.max(0, Math.min(this.owned, need));
  }

  /** 개수 조절 · [사용] · [최대치까지 사용] (밀크·털·사탕) */
  private useControls(mon: OwnedPokemon, disabled: boolean): HTMLElement {
    const box = el('div', 'consumable-use');
    const max = this.maxFor(mon);
    const count = Math.max(1, Math.min(max || 1, this.counts.get(mon.id) ?? 1));
    const minus = el('button', 'consumable-step', '−');
    minus.type = 'button';
    minus.dataset.step = 'minus';
    minus.disabled = disabled || this.busy || count <= 1;
    const value = el('span', 'consumable-count', String(count));
    const plus = el('button', 'consumable-step', '+');
    plus.type = 'button';
    plus.dataset.step = 'plus';
    plus.disabled = disabled || this.busy || count >= max;
    const set = (n: number): void => {
      this.counts.set(mon.id, n);
      this.render();
    };
    minus.addEventListener('click', () => set(count - 1));
    plus.addEventListener('click', () => set(count + 1));
    const use = el('button', 'consumable-use-one', '사용');
    use.type = 'button';
    use.dataset.action = 'consumable-use';
    use.disabled = disabled || this.busy || max <= 0;
    use.addEventListener('click', () => void this.useMany(mon, count));
    const all = el('button', 'consumable-use-max', '최대치까지 사용');
    all.type = 'button';
    all.dataset.action = 'consumable-use-max';
    all.disabled = disabled || this.busy || max <= 0;
    all.title = max > 0 ? `${max}개 사용` : '';
    all.addEventListener('click', () => void this.useMany(mon, max));
    box.append(minus, value, plus, use, all);
    return box;
  }

  /** 같은 포켓몬에게 n 개를 차례로 쓴다 (도중에 더 못 쓰게 되면 거기서 멈춘다) */
  private async useMany(mon: OwnedPokemon, count: number): Promise<void> {
    if (this.busy || count <= 0) return;
    this.busy = true;
    this.notice = '';
    this.noticeOk = false;
    this.render();
    const itemId = this.options.itemId;
    const before = this.career.owned.find((entry) => entry.id === mon.id) ?? mon;
    let used = 0;
    let error = '';
    for (let i = 0; i < count; i++) {
      try {
        this.career = await this.options.use(itemId, mon.id, null, null);
        used += 1;
      } catch (reason) {
        error = reason instanceof Error ? reason.message : '사용하지 못했습니다.';
        break;
      }
    }
    this.busy = false;
    this.counts.delete(mon.id);
    this.noticeOk = used > 0;
    const after = this.career.owned.find((entry) => entry.id === mon.id);
    const name = mon.nickname || this.options.byKey.get(mon.speciesKey)?.ko || '포켓몬';
    if (used === 0) {
      this.notice = error || '사용하지 못했습니다.';
    } else {
      const n = used > 1 ? ` ${used}개` : '';
      this.notice = isExpCandy(itemId)
        ? `${name}: ${candyMessage(`${this.itemName}${n}`, EXP_CANDY[itemId] * used, before, after)}`
        : itemId === 'milk'
          ? `${name}에게 튼튼밀크${n}를 사용해 피로도가 ${Math.max(0, Math.floor(before.fatigue) || 0)} → ${Math.max(0, Math.floor(after?.fatigue ?? 0) || 0)} 이 되었습니다.`
          : `${name}에게 푹신한털${n}을 사용해 친밀도가 ${Math.floor(before.friendship ?? 0)} → ${Math.floor(after?.friendship ?? 0)} 이 되었습니다.`;
      this.options.onUsed?.(this.career, this.notice);
    }
    if (this.root.isConnected) this.render();
  }

  private targetEntry(): RosterEntry | undefined {
    return this.target ? this.options.byKey.get(this.target.speciesKey) : undefined;
  }

  private targetList(): HTMLElement {
    const list = el('div', 'consumable-targets');
    // 박스에 맡긴 포켓몬은 목록에 넣지 않는다 (2026-10-27 사용자 지시)
    const boxed = new Set(this.career.boxes.flat());
    const mons = this.career.owned.filter((mon) => !boxed.has(mon.id));
    if (mons.length === 0) {
      list.append(el('p', 'consumable-empty', '포켓몬이 없습니다.'));
      return list;
    }
    // 기술머신·병뚜껑은 한 번에 하나씩 (줄을 눌러 고른다)
    const multi =
      this.options.itemId !== 'movemc' && !isFormTool(this.options.itemId) && !isFusionTool(this.options.itemId) && !isBottleCap(this.options.itemId);
    if (multi) list.append(el('p', 'consumable-owned', `가진 개수 ${this.owned}개`));
    for (const mon of mons) {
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
        const fatigue = Math.max(0, Math.min(FATIGUE_MAX, Math.floor(mon.fatigue) || 0));
        text.append(el('span', '', `피로도 ${fatigue} / ${FATIGUE_MAX}`));
        // 피로도 게이지 (2026-10-29 사용자, 포켓몬센터 회복 목록과 같은 색 단계)
        const gauge = el('span', 'consumable-fatigue-gauge');
        const fill = el('span', `consumable-fatigue-fill ${fatigue >= 80 ? 'is-danger' : fatigue >= 50 ? 'is-warn' : fatigue >= 20 ? 'is-mid' : 'is-ok'}`);
        fill.style.width = `${(fatigue / FATIGUE_MAX) * 100}%`;
        gauge.append(fill);
        text.append(gauge);
        row.disabled = fatigue <= 0;
      } else if (this.options.itemId === 'pluffyfur') {
        const friendship = Math.max(0, Math.min(255, Math.floor(mon.friendship ?? 0)));
        text.append(el('span', '', `친밀도 ${friendship}`));
        row.disabled = friendship >= 255;
      } else if (isBottleCap(this.options.itemId)) {
        const ivText = STAT_KEYS.map((stat) => (ivOf(mon, stat) >= IV_MAX ? 'V' : ivOf(mon, stat))).join('/');
        const full = ivChoices(mon).length === 0;
        text.append(el('span', '', full ? `개체값 ${ivText} · 모두 최대` : `개체값 ${ivText}`));
        row.disabled = full;
      } else if (isFormTool(this.options.itemId)) {
        const itemId = this.options.itemId;
        const group = formToolGroup(itemId, mon);
        const who = FORM_TOOLS[itemId].map((row) => this.options.byKey.get(row.no)?.ko ?? row.no).join('·');
        text.append(el('span', '', group ? `지금: ${group.forms.find((form) => form.key === mon.speciesKey)?.ko ?? entry.ko}` : `${who}만 쓸 수 있음`));
        row.disabled = !group;
      } else if (isFusionTool(this.options.itemId)) {
        // 합체 도구: 합체할 수 있는 버드렉스·큐레무(쓸 수 있는 상대 수) · 합체한 모습(분리) · 그 밖은 못 고른다
        const itemId = this.options.itemId;
        const role = fusionRole(itemId, mon);
        const block = role ? fusionTargetBlock(this.career, mon) : null;
        const bases = [...new Set(FUSIONS[itemId].map((def) => def.base))].map((key) => this.options.byKey.get(key)?.ko ?? key).join('·');
        const partnerKo = [...new Set(FUSIONS[itemId].map((def) => this.options.byKey.get(def.partner)?.ko ?? def.partner))].join('·');
        const usable = role === 'fuse' ? fusionPartners(this.career, itemId, mon).filter((row) => !row.block).length : 0;
        const def = role === 'unfuse' ? fusionOf(mon) : null;
        const status = !role
          ? `${bases}만 쓸 수 있음`
          : block
            ? block
            : role === 'unfuse'
              ? `지금: ${def?.ko ?? '합체한 모습'} · 다시 쓰면 분리`
              : usable > 0
                ? `함께할 수 있는 포켓몬 ${usable}마리`
                : `함께할 ${partnerKo}이(가) 없음`;
        text.append(el('span', '', status));
        row.disabled = !role || Boolean(block) || (role === 'fuse' && usable === 0);
      } else if (isExpCandy(this.options.itemId)) {
        const capped = atExpCap(this.career, entry, mon);
        text.append(el('span', '', capped ? '레벨 제한에 닿음' : '경험치를 받을 수 있음'));
        row.disabled = capped;
      } else {
        const moves = tmMovesFor(entry, mon);
        text.append(el('span', '', `기술 ${mon.moves.length}/4 · 가르칠 수 있는 기술 ${moves.length}`));
        row.disabled = moves.length === 0;
      }
      row.append(img, text);
      if (multi) {
        // 줄 전체를 누르는 대신 오른쪽 조절칸으로 쓴다
        const line = el('div', `consumable-target is-multi${row.disabled ? ' is-off' : ''}`);
        line.dataset.mon = mon.id;
        line.append(img, text, this.useControls(mon, row.disabled || this.owned <= 0));
        list.append(line);
        continue;
      }
      row.addEventListener('click', () => {
        this.target = mon;
        if (this.options.itemId === 'goldbottlecap') {
          void this.use(null);
          return;
        }
        this.step =
          this.options.itemId === 'bottlecap'
            ? 'stat'
            : isFormTool(this.options.itemId)
              ? 'form'
              : isFusionTool(this.options.itemId)
                ? 'partner'
                : 'move';
        this.render();
      });
      list.append(row);
    }
    return list;
  }

  /** 은색병뚜껑: 올릴 능력치 (이미 V 면 못 고른다) */
  private statList(): HTMLElement {
    const list = el('div', 'consumable-moves consumable-stats');
    const mon = this.target;
    if (!mon) return list;
    for (const stat of STAT_KEYS) {
      const value = ivOf(mon, stat);
      const maxed = value >= IV_MAX;
      const button = el('button', `consumable-move consumable-stat${maxed ? ' is-v' : ''}`);
      button.type = 'button';
      button.dataset.stat = stat;
      button.disabled = maxed || this.busy;
      const info = el('span', 'consumable-move-info');
      info.append(el('strong', '', STAT_KO[stat]), el('span', '', maxed ? `개체값 V (${IV_MAX}) · 이미 최대` : `개체값 ${value} → ${IV_MAX}`));
      button.append(el('span', 'consumable-type consumable-iv', maxed ? 'V' : String(value)), info);
      button.addEventListener('click', () => void this.use(stat as StatKey));
      list.append(button);
    }
    return list;
  }

  /** 폼 체인지 도구: 바꿀 모습 (지금 모습은 못 고른다). 전용기 칸이 없으면 잊을 기술을 고르러 간다 */
  private formList(): HTMLElement {
    const list = el('div', 'consumable-moves consumable-forms');
    const mon = this.target;
    const itemId = this.options.itemId;
    const group = mon && isFormTool(itemId) ? formToolGroup(itemId, mon) : null;
    if (!mon || !group || !isFormTool(itemId)) return list;
    const hasSignature = group.forms.some((form) => form.move);
    for (const form of group.forms) {
      const entry = this.options.byKey.get(form.key);
      if (!entry) continue;
      const current = form.key === mon.speciesKey;
      const button = el('button', `consumable-move consumable-form${current ? ' is-current' : ''}`);
      button.type = 'button';
      button.dataset.form = form.key;
      button.disabled = current || this.busy;
      const img = document.createElement('img');
      img.className = 'consumable-form-face';
      img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      const info = el('span', 'consumable-move-info');
      const move = form.move ? DATA.moves[form.move] : null;
      const types = entry.types.map((type) => DATA.types[type]?.ko ?? type).join('/');
      const ability = entry.abilities[0] ? (DATA.abilities[entry.abilities[0].id]?.ko ?? entry.abilities[0].id) : '';
      const extra = !hasSignature ? (ability ? ` · ${ability}` : '') : move ? ` · 전용기 ${move.ko}` : ' · 가전 전용기를 잊는다';
      info.append(el('strong', '', form.ko), el('span', '', current ? `지금 모습 · ${types}` : `${types}${extra}`));
      button.append(img, info);
      button.addEventListener('click', () => {
        const plan = formMovesFor(itemId, mon, form.key);
        if (plan?.needsReplace) {
          this.pendingMove = form.key;
          this.step = 'replace';
          this.notice = `${move?.ko ?? '전용기'}을(를) 배울 칸이 없습니다. 잊을 기술을 고르세요.`;
          this.noticeOk = false;
          this.render();
          return;
        }
        void this.use(form.key);
      });
      list.append(button);
    }
    return list;
  }
  /** 합체 도구: 함께할 포켓몬(목장·박스) 또는 [분리하기]. 버드렉스가 전용기를 배울 칸이 없으면 잊을 기술을 고르러 간다 */
  private partnerList(): HTMLElement {
    const list = el('div', 'consumable-moves consumable-partners');
    const mon = this.target;
    const itemId = this.options.itemId;
    if (!mon || !isFusionTool(itemId)) return list;
    const face = (key: string, shiny: boolean, female: boolean): HTMLImageElement => {
      const img = document.createElement('img');
      img.className = 'consumable-form-face';
      const entry = this.options.byKey.get(key);
      if (entry) img.src = portraitUrl(entry, shiny, female);
      img.alt = '';
      img.draggable = false;
      return img;
    };
    if (mon.fusedWith) {
      // 분리: 상대가 목장(자리가 있으면) 또는 박스로 돌아간다
      const partner = mon.fusedWith;
      const partnerName = partner.nickname || this.options.byKey.get(partner.speciesKey)?.ko || '포켓몬';
      const place = this.career.party.length < ranchCapacity(this.career.player.rank) ? '목장' : '박스';
      const button = el('button', 'consumable-move consumable-form consumable-split');
      button.type = 'button';
      button.dataset.split = '';
      button.disabled = this.busy;
      const info = el('span', 'consumable-move-info');
      info.append(el('strong', '', '분리하기'), el('span', '', `${partnerName} Lv.${partner.level} → ${placeTo(place)} 돌아갑니다`));
      button.append(face(partner.speciesKey, partner.shiny, partner.gender === 'female'), info);
      button.addEventListener('click', () => void this.use(FUSION_SPLIT));
      list.append(button);
      return list;
    }
    const partners = fusionPartners(this.career, itemId, mon);
    if (partners.length === 0) {
      list.append(el('p', 'consumable-empty', '함께할 포켓몬이 없습니다.'));
      return list;
    }
    for (const row of partners) {
      const partnerName = row.mon.nickname || this.options.byKey.get(row.mon.speciesKey)?.ko || '포켓몬';
      const button = el('button', `consumable-move consumable-form${row.block ? ' is-blocked' : ''}`);
      button.type = 'button';
      button.dataset.partner = row.mon.id;
      button.disabled = Boolean(row.block) || this.busy;
      const info = el('span', 'consumable-move-info');
      const where = row.place === 'box' ? '박스' : '목장';
      info.append(
        el('strong', '', `${partnerName} Lv.${row.mon.level}`),
        el('span', '', row.block ? `${where} · ${row.block}` : `${where} · 합체하면 ${row.def.ko}`),
      );
      button.append(face(row.mon.speciesKey, row.mon.shiny, row.mon.gender === 'female'), info);
      button.addEventListener('click', () => {
        if (fusedMoves(mon, row.def).needsReplace) {
          this.pendingMove = row.mon.id;
          this.step = 'replace';
          this.notice = `${josa(DATA.moves[row.def.signature ?? '']?.ko ?? '전용기', '을를')} 배울 칸이 없습니다. 잊을 기술을 고르세요.`;
          this.noticeOk = false;
          this.render();
          return;
        }
        void this.use(row.mon.id);
      });
      list.append(button);
    }
    return list;
  }

  private moveList(): HTMLElement {
    const list = el('div', 'consumable-moves');
    const entry = this.targetEntry();
    if (!this.target || !entry) return list;
    const all = tmMovesFor(entry, this.target);
    if (all.length === 0) {
      list.append(el('p', 'consumable-empty', '가르칠 수 있는 기술이 없습니다.'));
      return list;
    }
    // 목록 위 [분류] (2026-10-29 사용자): 누르면 18타입 중 하나를 골라 그 타입 기술만. [전체]로 되돌린다.
    // 이 포켓몬이 배울 수 있는 기술이 없는 타입은 흐리게(못 고름), 칸마다 배울 수 있는 수.
    const countOf = (type: string): number => all.filter((id) => DATA.moves[id]?.type === type).length;
    const bar = el('div', 'consumable-filter');
    const current = this.moveType ? DATA.types[this.moveType]?.ko ?? this.moveType : '전체';
    const toggle = el('button', `consumable-filter-button${this.typePickerOpen ? ' is-open' : ''}`, `분류 · ${current} ${this.typePickerOpen ? '▲' : '▼'}`);
    toggle.type = 'button';
    toggle.dataset.action = 'move-type';
    toggle.addEventListener('click', () => {
      this.typePickerOpen = !this.typePickerOpen;
      this.render();
    });
    bar.append(toggle);
    list.append(bar);
    if (this.typePickerOpen) {
      const grid = el('div', 'consumable-type-grid');
      const choose = (type: string | null): void => {
        this.moveType = type;
        this.typePickerOpen = false;
        this.render();
      };
      const allButton = el('button', `consumable-type-chip is-all${this.moveType === null ? ' is-on' : ''}`, `전체 ${all.length}`);
      allButton.type = 'button';
      allButton.dataset.type = '';
      allButton.addEventListener('click', () => choose(null));
      grid.append(allButton);
      for (const type of MOVE_TYPE_ORDER) {
        const info = DATA.types[type];
        const n = countOf(type);
        const chip = el('button', `consumable-type-chip${this.moveType === type ? ' is-on' : ''}`);
        chip.type = 'button';
        chip.dataset.type = type;
        chip.disabled = n === 0;
        chip.style.setProperty('--type-color', info?.color ?? '#888');
        chip.append(el('span', '', info?.ko ?? type), el('span', 'consumable-type-count', String(n)));
        chip.addEventListener('click', () => choose(type));
        grid.append(chip);
      }
      list.append(grid);
    }
    const moves = this.moveType ? all.filter((id) => DATA.moves[id]?.type === this.moveType) : all;
    if (moves.length === 0) list.append(el('p', 'consumable-empty', '이 타입으로 가르칠 수 있는 기술이 없습니다.'));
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
      const name = before.nickname || this.targetEntry()?.ko || '포켓몬';
      const text = isExpCandy(itemId)
        ? candyMessage(this.itemName, EXP_CANDY[itemId], before, after)
        : isFusionTool(itemId) && moveId
          ? fusionMessage(name, before, after, next, (key) => this.options.byKey.get(key)?.ko ?? key)
          : isFormTool(itemId) && moveId
          ? formMessage(name, FORM_TOOLS[itemId].flatMap((row) => row.forms).find((form) => form.key === moveId)?.ko ?? '다른 모습', before, after)
          : itemId === 'bottlecap' && moveId
          ? `은색병뚜껑을 사용해 ${name}의 ${STAT_KO[moveId as StatKey] ?? moveId} 개체값이 최대(V)가 됐습니다.`
          : itemId === 'goldbottlecap'
            ? `금색병뚜껑을 사용해 ${name}의 모든 개체값이 최대(V)가 됐습니다.`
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

/** 합체·분리 결과 문구: 합체한 모습 · 돌아간 자리 · 배운·잊은 기술 */
function fusionMessage(
  name: string,
  before: OwnedPokemon,
  after: OwnedPokemon | undefined,
  next: CareerSaveV1,
  koOf: (key: string) => string,
): string {
  const learned = (after?.moves ?? []).filter((id) => !before.moves.includes(id)).map((id) => DATA.moves[id]?.ko ?? id);
  const forgot = before.moves.filter((id) => !(after?.moves ?? []).includes(id)).map((id) => DATA.moves[id]?.ko ?? id);
  const parts = [learned.length ? `${josa(learned.join('·'), '을를')} 배웠다` : '', forgot.length ? `${josa(forgot.join('·'), '을를')} 잊었다` : ''].filter(Boolean);
  const moves = parts.length ? ` (${parts.join(', ')})` : '';
  if (before.fusedWith) {
    const partner = before.fusedWith;
    const partnerName = partner.nickname || koOf(partner.speciesKey);
    const place = next.party.includes(partner.id) ? '목장' : '박스';
    // 분리한 뒤의 이름 (별명이 없으면 원래 모습 이름 — 버드렉스(백마 탄 모습)가 아니라 버드렉스)
    const who = after && !after.nickname ? koOf(after.speciesKey) : name;
    return `${josa(who, '과와')} ${josa(partnerName, '이가')} 분리되었다! ${josa(partnerName, '은는')} ${placeTo(place)} 돌아갔다.${moves}`;
  }
  const partner = after?.fusedWith;
  const partnerName = partner ? partner.nickname || koOf(partner.speciesKey) : '포켓몬';
  const def = after ? fusionOf(after) : null;
  return `${josa(name, '이가')} ${josa(partnerName, '과와')} 합체해 ${josa(def?.ko ?? '새 모습', '이가')} 되었다!${moves}`;
}

/** 받침에 맞는 조사 (합체 문구용 — battleFx.josa 와 같은 규칙, 배틀 연출 모듈을 끌어오지 않으려고 따로 둔다) */
function josa(word: string, pair: '은는' | '이가' | '을를' | '과와'): string {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0);
  const batchim = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 !== 0 : /[0-9]/.test(ch) ? '013678'.includes(ch) : /[lmn]/i.test(ch);
  return word + (batchim ? pair[0] : pair[1]);
}

/** '목장으로' · '박스로' */
function placeTo(place: string): string {
  return place === '목장' ? '목장으로' : '박스로';
}

/** 폼 체인지 도구 결과 문구: 바뀐 모습과 배운·잊은 기술 */
function formMessage(name: string, formKo: string, before: OwnedPokemon, after: OwnedPokemon | undefined): string {
  const learned = (after?.moves ?? []).filter((id) => !before.moves.includes(id)).map((id) => DATA.moves[id]?.ko ?? id);
  const forgot = before.moves.filter((id) => !(after?.moves ?? []).includes(id)).map((id) => DATA.moves[id]?.ko ?? id);
  const parts = [learned.length ? `${learned.join('·')}을(를) 배웠다` : '', forgot.length ? `${forgot.join('·')}을(를) 잊었다` : ''].filter(Boolean);
  return `${name}이(가) ${formKo}(으)로 바뀌었다!${parts.length ? ` (${parts.join(', ')})` : ''}`;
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
