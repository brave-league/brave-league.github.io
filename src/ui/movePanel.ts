// 배틀 화면 아래의 기술 패널: 지금 나와 있는 포켓몬의 기술 칸과 남은 PP 를 보여 준다.
// 기술마다 남은 PP 를 적고, 다시 쓸 수 있을 때까지의 시간은 흐려진 칸에 타입 색이 왼쪽부터 차오르는 것으로 보여 준다.
//
// 캔버스(renderer.ts)에 그리던 것을 킷(pokemon-hud-kit) 자산으로 옮긴 DOM 판이다.
// 칸 테두리는 킷의 hp_frame 을 9-slice 로 늘리고, 빈 칸 바탕은 hp_bg 타일, 글자는 Galmuri11-Bold 12 / GalmuriMono9 10 을 쓴다.
// 자리와 치수는 config.ts 의 PANEL_* 이 정하고(캔버스 1px = 무대 --u 의 720/1024), 모양은 index.html 의 .move-panel 규칙이 맡는다.
// 렌더 루프에서 매 프레임 불리므로, 값이 달라진 것만 다시 그린다.
import { itemIconImage } from '../assets/itemIcon';
import { PANEL_BOX_H, PANEL_BOX_W, PANEL_GAP, PANEL_MARGIN, PANEL_SLOTS, PANEL_TOP, VIEW_H } from '../config';
import { DATA } from '../game/data';
import type { Game } from '../game/game';
import { GENDER_SYMBOLS } from '../game/gender';
import type { Pokemon, Side } from '../game/pokemon';
import { tacticsLabel } from '../game/tactics';
import { el } from './dom';

/** 양쪽. index.html 의 .move-panel--left / --right 와 같은 순서 */
const SIDES: readonly Side[] = [0, 1];

/** 화면에 반영해 둔 기술 칸 하나. shown 이 그대로면 아무것도 하지 않는다 */
interface Box {
  root: HTMLElement;
  fill: HTMLElement;
  name: HTMLElement;
  pp: HTMLElement;
  /** 마지막으로 반영한 상태 (타입·쿨타임·PP·출전 여부) */
  shown: string;
}

/** 한쪽 패널 */
interface Panel {
  root: HTMLElement;
  /** 윗줄 (진영 색 막대 + 이름 + 특성 + 도구 + 작전) */
  head: HTMLElement;
  boxes: HTMLElement;
  /** 지금 보여 주는 포켓몬 */
  who: Pokemon | null;
  /** 윗줄에 반영해 둔 글자 묶음 */
  headShown: string;
  /** 기술 칸의 짜임새 (기술 id·최대 PP). 달라지면 칸을 다시 만든다 */
  movesShown: string;
  /** 지금 있는 칸들 */
  slots: Box[];
}

/** 기술 칸 하나가 보여 줄 값 (renderer.ts 가 캔버스에 그리던 것과 같다) */
interface SlotValue {
  move: { id: string; ko: string; type: string };
  pp: number;
  maxPp: number;
  progress: number;
  active: boolean;
}

/** 이름 뒤에 붙일 성별 기호 (' ♂'·' ♀'). 무성인 종은 빈 글자다 (일루전 중에는 흉내 내는 포켓몬의 성별). */
function genderMark(p: Pokemon): string {
  return p.shownGender === 'none' ? '' : ` ${GENDER_SYMBOLS[p.shownGender]}`;
}

/**
 * 기술 칸에 넣을 값. PP 가 전부 떨어져 발버둥만 남았으면 그 전에 갖고 있던 기술들을 빈 채로 보여 준다.
 */
function slotsOf(p: Pokemon): SlotValue[] {
  const spent = p.spentMoves;
  if (spent) return spent.map(({ move, maxPp }) => ({ move, pp: 0, maxPp, progress: 1, active: false }));
  return p.moves.map((move, i) => ({
    move,
    pp: p.pp[i],
    maxPp: p.maxPp[i],
    progress: p.readyProgress(i),
    active: p.state === 'attack' && p.currentMove === move,
  }));
}

/** 윗줄에 얹을 글자 (이름·특성·도구·작전). 값이 같으면 다시 만들지 않는다. */
function headKey(p: Pokemon): string {
  return [
    p.name,
    p.shownName,
    p.disguise ? '1' : '0',
    p.shownGender,
    p.ability ?? '',
    p.item ?? '',
    p.usedItem ?? '',
    p.itemOff ? '1' : '0',
    tacticsLabel(p.tactics) ?? '',
    p.spentMoves ? '1' : '0',
  ].join('|');
}

/**
 * 배틀 화면 필드 칸에 얹는 기술 패널 두 쪽. 렌더 루프에서 update(game) 만 불러 주면 된다.
 * 기술시연(game.demo)에는 기술 패널이 없으므로 두 쪽 다 숨긴다.
 */
export class MovePanel {
  private readonly panels: [Panel, Panel];

  /** @param field 패널을 얹을 필드 칸 (#field) */
  constructor(field: HTMLElement) {
    this.panels = [this.build(field, 0), this.build(field, 1)];
  }

  private build(field: HTMLElement, side: Side): Panel {
    const root = el('div', `move-panel move-panel--${side === 0 ? 'left' : 'right'}`);
    // 자리와 치수는 config.ts 의 PANEL_* 하나로 정한다 (index.html 의 .move-panel 이 그 값을 그대로 곱해 쓴다).
    // 오른쪽 패널도 칸은 왼쪽부터 놓는다: 캔버스 판과 같다.
    const width = PANEL_SLOTS * PANEL_BOX_W + (PANEL_SLOTS - 1) * PANEL_GAP;
    root.style.setProperty('--panel-w', String(width));
    root.style.setProperty('--panel-margin', String(PANEL_MARGIN));
    root.style.setProperty('--box-w', String(PANEL_BOX_W));
    root.style.setProperty('--box-h', String(PANEL_BOX_H));
    root.style.setProperty('--box-gap', String(PANEL_GAP));
    // 칸 아래로 남는 자리 (캔버스 아래끝 - 패널 아래끝)
    root.style.setProperty('--panel-bottom', String(VIEW_H - (PANEL_TOP + PANEL_BOX_H)));
    const head = el('div', 'move-head');
    const boxes = el('div', 'move-boxes');
    root.append(head, boxes);
    field.append(root);
    root.hidden = true;
    return { root, head, boxes, who: null, headShown: '', movesShown: '', slots: [] };
  }

  /** 매 프레임 불린다. 배틀이 없으면(선택 화면·기술시연) 숨긴다. */
  update(game: Game | null): void {
    const live = game !== null && !game.demo;
    for (const panel of this.panels) {
      panel.root.hidden = !live;
      if (!live && panel.who) this.clear(panel);
    }
    if (!game || !live) return;
    for (const side of SIDES) this.refresh(game.fighters[side], this.panels[side]);
  }

  /** 다음 배틀이 처음부터 다시 그리도록 비운다 */
  private clear(panel: Panel): void {
    panel.who = null;
    panel.headShown = '';
    panel.movesShown = '';
    panel.slots = [];
    panel.head.replaceChildren();
    panel.boxes.replaceChildren();
  }

  private refresh(p: Pokemon, panel: Panel): void {
    const slots = slotsOf(p);
    // 처음 보는 포켓몬이거나 기술이 달라졌으면(교체·발버둥) 칸을 다시 만든다.
    const movesShown = `${p.name}|${slots.map((slot) => `${slot.move.id}/${slot.maxPp}`).join(',')}`;
    if (panel.who !== p || panel.movesShown !== movesShown) {
      panel.who = p;
      panel.movesShown = movesShown;
      this.rebuildBoxes(panel, slots);
    }
    const key = headKey(p);
    if (panel.headShown !== key) {
      panel.headShown = key;
      this.rebuildHead(panel, p);
    }
    this.refreshBoxes(panel, slots);
  }

  /** 윗줄: 진영 색 막대 + 이름(성별) + 특성 + 지닌 도구 + 작전 지시 (캔버스 판과 같은 차례) */
  private rebuildHead(panel: Panel, p: Pokemon): void {
    const spent = p.spentMoves !== null;
    const ability = p.ability ? DATA.abilities[p.ability]?.ko : null;
    // 일루전 중에는 흉내 내는 포켓몬의 이름만 보이고 특성은 감춘다.
    const name = p.disguise ? p.shownName : p.name;
    const held = p.item ?? p.usedItem;
    const tactics = tacticsLabel(p.tactics);

    panel.head.replaceChildren(
      el('span', 'move-side'),
      el('span', 'move-title', `${name}${genderMark(p)}`),
    );
    if (ability && !p.disguise) panel.head.append(el('span', 'move-ability', `· ${ability}`));
    if (held) {
      // 써서 없앤 도구는 아이콘도 흐리게 (킷 자산이 아니라 게임의 도구 아이콘을 그대로 쓴다).
      const icon = p.item ? itemIconImage(p.item) : null;
      const mark = el('img', 'move-item');
      mark.alt = '';
      if (icon) mark.src = icon.src;
      else mark.hidden = true;
      const label = el('span', 'move-held', `· ${DATA.items[held]?.ko ?? held}`);
      mark.classList.toggle('used', !p.item);
      label.classList.toggle('used', !p.item);
      // 매직룸·금제로 꺼진 도구는 효과가 없으니 흐리게 (써서 없앤 것보다는 진하게).
      if (p.item && p.itemOff) {
        mark.classList.add('off');
        label.classList.add('off');
      }
      panel.head.append(mark, label);
    }
    // 기본값이 아닌 작전 지시와 발버둥 안내를 덧붙인다.
    const tail = `${tactics ? `〔${tactics}〕` : ''}${spent ? `${tactics ? ' · ' : ''}PP 없음 (발버둥)` : ''}`;
    if (tail) panel.head.append(el('span', 'move-tail', tail));
    panel.root.classList.toggle('spent', spent);
  }

  private rebuildBoxes(panel: Panel, slots: SlotValue[]): void {
    panel.slots = slots.map((slot) => {
      const root = el('div', 'move-box');
      const fill = el('div', 'move-fill');
      const name = el('span', 'move-box-name', slot.move.ko);
      const pp = el('span', 'move-box-pp', '');
      root.append(fill, name, pp);
      return { root, fill, name, pp, shown: '' };
    });
    panel.boxes.replaceChildren(...panel.slots.map((slot) => slot.root));
  }

  private refreshBoxes(panel: Panel, slots: SlotValue[]): void {
    slots.forEach((slot, i) => {
      const box = panel.slots[i];
      if (!box) return;
      const progress = Math.max(0, Math.min(1, slot.progress));
      const empty = slot.pp <= 0;
      const shown = `${slot.move.type}|${Math.round(progress * 1000)}|${slot.pp}|${empty ? 1 : 0}|${slot.active ? 1 : 0}`;
      if (box.shown === shown) return;
      box.shown = shown;
      // 쿨타임이 찬 만큼만 타입 색이 왼쪽부터 차오른다 (킷의 HP 채움과 같은 방식).
      box.root.style.setProperty('--type', DATA.types[slot.move.type]?.color ?? '#666');
      box.fill.style.width = `${progress * 100}%`;
      box.root.classList.toggle('off', empty);
      box.root.classList.toggle('active', slot.active);
      // 발버둥처럼 횟수 제한이 없는 기술은 PP 를 적지 않는다.
      const text = Number.isFinite(slot.maxPp) ? `PP ${slot.pp}/${slot.maxPp}` : '';
      if (box.pp.textContent !== text) box.pp.textContent = text;
    });
  }
}
