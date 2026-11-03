// 배틀 화면 아래의 기술 패널: 지금 나와 있는 포켓몬의 기술 칸과 남은 PP 를 보여 준다.
// 기술마다 남은 PP 를 적고, 다시 쓸 수 있을 때까지는 칸 전체가 어두웠다가 왼쪽부터 밝게 차오른다.
//
// 기술 버튼은 기술박스 v3(자료/ui/move_box_v3)의 타입 색 버튼(<타입>_normal / 쓰는 중 <타입>_selected, 212×44)을
// 칸 크기에 맞춰 늘려 쓰고, 왼쪽 원 위에 그 기술 타입의 네모 아이콘(브레이브 UI 팩 types/<타입>.png)을 얹는다.
// 기술명·PP 만 적는다 (v3 README: 효과 문구·쿨타임 게이지 없음). 글자는 도트 글꼴(--brave-font = Galmuri11 Bold). 4개를 2×2 로 쌓는다.
// 자리와 치수는 config.ts 의 PANEL_* 이 정하고(캔버스 1px = 무대 --u 의 720/1024), 모양은 index.html 의 .move-panel 규칙이 맡는다.
// 렌더 루프에서 매 프레임 불리므로, 값이 달라진 것만 다시 그린다.
import { itemIconImage } from '../assets/itemIcon';
import { ASSET_BASE } from '../assets/roster';
import { PANEL_BOTTOM, PANEL_BOX_H, PANEL_BOX_W, PANEL_COLS, PANEL_GAP, PANEL_MARGIN } from '../config';
import { DATA } from '../game/data';
import type { Game } from '../game/game';
import { GENDER_SYMBOLS } from '../game/gender';
import type { Pokemon, Side } from '../game/pokemon';
import { el } from './dom';

/** 양쪽. index.html 의 .move-panel--left / --right 와 같은 순서 */
const SIDES: readonly Side[] = [0, 1];

/** 기술명 칸에 12px 도트 글자 그대로 들어가는 글자 수 (index.html .move-box-name). 가장 긴 기술명이 8자 */
const NAME_FIT_CHARS = 8;

/** 기술박스 v3 그림이 있는 타입 (public/assets/ui/movebox/<타입>_normal|selected.png). 그 밖은 neutral. */
const MOVE_BOX_TYPES: ReadonlySet<string> = new Set([
  'normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground',
  'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
]);

/**
 * 칸에 그 기술 타입의 기술박스 v3 그림 3조각(--mv-<normal|selected>-<l|m|r>)을 입힌다. 작전 팝업의 시작 기술 칸도 쓴다 (2026-11-03).
 * @param type 데이터의 타입('Fire' 꼴). null 이면 흰 기본형(neutral)
 * @returns 소문자 타입 (타입 아이콘 이름)
 */
export function applyMoveBoxSkin(root: HTMLElement, type: string | null): string {
  // 데이터의 타입은 'Fire' 꼴이고 그림 이름은 소문자다. v3 에 없는 타입이면 흰 기본형(neutral).
  const lower = (type ?? '').toLowerCase();
  const skin = MOVE_BOX_TYPES.has(lower) ? lower : 'neutral';
  root.dataset.type = skin;
  // 그림 3조각 (왼쪽 원 · 가운데 · PP 칸). 칸을 가로로 늘려도 가운데만 늘어난다 (scripts/brave-ui.mjs)
  for (const state of ['normal', 'selected']) {
    for (const piece of ['l', 'm', 'r']) {
      root.style.setProperty(`--mv-${state}-${piece}`, `url("${ASSET_BASE}ui/movebox/${skin}_${state}-${piece}.png")`);
    }
  }
  return lower;
}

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

/** 윗줄에 얹을 글자 (이름·특성·도구). 값이 같으면 다시 만들지 않는다. 작전명은 표시하지 않는다. */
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
    // 오른쪽 패널도 칸은 왼쪽부터 놓는다 (2×2: 위 줄 1·2번, 아래 줄 3·4번).
    const width = PANEL_COLS * PANEL_BOX_W + (PANEL_COLS - 1) * PANEL_GAP;
    root.style.setProperty('--panel-w', String(width));
    root.style.setProperty('--panel-margin', String(PANEL_MARGIN));
    root.style.setProperty('--box-w', String(PANEL_BOX_W));
    root.style.setProperty('--box-h', String(PANEL_BOX_H));
    root.style.setProperty('--box-gap', String(PANEL_GAP));
    // 칸 아래로 남는 자리 (캔버스 아래끝 - 패널 아래끝)
    root.style.setProperty('--panel-bottom', String(PANEL_BOTTOM));
    root.style.setProperty('--panel-cols', String(PANEL_COLS));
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

  /** 윗줄: 진영 색 막대 + 이름(성별) + 특성 + 지닌 도구 (캔버스 판과 같은 차례, 작전명은 표시하지 않는다) */
  private rebuildHead(panel: Panel, p: Pokemon): void {
    const spent = p.spentMoves !== null;
    const ability = p.ability ? DATA.abilities[p.ability]?.ko : null;
    // 일루전 중에는 흉내 내는 포켓몬의 이름만 보이고 특성은 감춘다.
    const name = p.disguise ? p.shownName : p.name;
    const held = p.item ?? p.usedItem;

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
    // 발버둥 안내만 덧붙인다 (작전명은 특성 옆에 표시하지 않는다, 2026-10-25 사용자 지시).
    const tail = spent ? 'PP 없음 (발버둥)' : '';
    if (tail) panel.head.append(el('span', 'move-tail', tail));
    panel.root.classList.toggle('spent', spent);
  }

  private rebuildBoxes(panel: Panel, slots: SlotValue[]): void {
    panel.slots = slots.map((slot) => {
      const root = el('div', 'move-box');
      const type = applyMoveBoxSkin(root, slot.move.type);
      // 다시 쓸 수 있을 때까지 칸(그림·아이콘·PP 숫자)을 덮는 어두운 막 (refreshBoxes 가 진행만큼 왼쪽부터 걷어 낸다)
      const fill = el('div', 'move-fill');
      // 왼쪽 원 위의 네모 타입 아이콘
      const icon = el('img', 'move-type-icon');
      icon.alt = '';
      icon.draggable = false;
      icon.src = `${ASSET_BASE}ui/brave/types/${type}.png`;
      const name = el('span', 'move-box-name', slot.move.ko);
      // 기술명 칸(넓힌 칸 기준 12px 글자로 8자)보다 긴 이름은 글자를 그만큼 줄여 말줄임 없이 넣는다.
      const length = [...slot.move.ko].length;
      if (length > NAME_FIT_CHARS) root.style.setProperty('--name-fit', (NAME_FIT_CHARS / length).toFixed(3));
      const pp = el('span', 'move-box-pp', '');
      // 쌓는 순서: 아이콘·PP 는 막 아래(쿨타임 중엔 흰 PP 숫자도 어두워진다), 기술명은 막 위
      root.append(icon, pp, fill, name);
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
      // 다시 쓸 수 있을 때까지: 칸을 덮은 어두운 막이 진행만큼 왼쪽부터 걷혀 밝게 차오른다. 다 차면 막이 없다.
      box.fill.style.clipPath = `inset(0 0 0 ${progress * 100}%)`;
      box.fill.hidden = progress >= 1;
      box.root.classList.toggle('charging', progress < 1);
      box.root.classList.toggle('off', empty);
      box.root.classList.toggle('active', slot.active);
      // PP 는 v3 PP 칸에 `10/10` 꼴로. 발버둥처럼 횟수 제한이 없는 기술은 적지 않는다.
      const text = Number.isFinite(slot.maxPp) ? `${slot.pp}/${slot.maxPp}` : '';
      if (box.pp.textContent !== text) box.pp.textContent = text;
    });
  }
}
