// 배틀 화면 양옆의 팀 줄: 고른 순서대로 얼굴 아이콘을 세우고, 맨 아래에 교체 쿨타임을 보여 준다.
// 직접 조작하는 쪽은 벤치의 아이콘을 끌어다 필드(가운데 캔버스)에 놓아 교체한다.
import { portraitUrl } from '../assets/roster';
import type { Game } from '../game/game';
import { GENDER_LABELS, GENDER_SYMBOLS } from '../game/gender';
import type { Pokemon } from '../game/pokemon';
import { STATS } from '../game/stats';
import { appScale } from './dom';

type Side = 0 | 1;
const SIDES: Side[] = [0, 1];

/** 이만큼(px)은 움직여야 끌기로 친다. 그냥 누르기만 해서는 교체되지 않는다 */
const DRAG_START = 6;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

interface Slot {
  root: HTMLElement;
  hpFill: HTMLElement;
  /** 마지막으로 화면에 반영한 상태. 바뀐 것만 다시 그린다 */
  shown: string;
}

interface Strip {
  root: HTMLElement;
  hazards: HTMLElement;
  icons: HTMLElement;
  cooldown: HTMLElement;
  cdFill: HTMLElement;
  cdText: HTMLElement;
  slots: Slot[];
  shown: string;
}

interface Drag {
  side: Side;
  index: number;
  pointer: number;
  startX: number;
  startY: number;
  slot: HTMLElement;
  ghost: HTMLElement | null;
}

export class TeamBar {
  private readonly strips: [Strip, Strip];
  private game: Game | null = null;
  /** 지금 줄에 세워 둔 팀 (포켓몬 키를 이은 것). 달라지면 아이콘을 다시 만든다 */
  private lineup = '';
  private drag: Drag | null = null;

  /**
   * @param field 필드(캔버스). 아이콘을 이 위에 놓으면 교체한다.
   */
  constructor(
    roots: [HTMLElement, HTMLElement],
    private readonly field: HTMLElement,
  ) {
    this.strips = [this.buildStrip(roots[0]), this.buildStrip(roots[1])];
    window.addEventListener('pointermove', (event) => this.onMove(event));
    window.addEventListener('pointerup', (event) => this.onUp(event, true));
    window.addEventListener('pointercancel', (event) => this.onUp(event, false));
  }

  private buildStrip(root: HTMLElement): Strip {
    const hazards = el('div', 'strip-hazards');
    const icons = el('div', 'strip-icons');
    const cooldown = el('div', 'strip-cooldown');
    const bar = el('div', 'strip-cd-bar');
    const cdFill = el('div', 'strip-cd-fill');
    const cdText = el('div', 'strip-cd-text');
    bar.append(cdFill);
    cooldown.append(el('div', 'strip-cd-label', '교체'), bar, cdText);
    root.replaceChildren(hazards, icons, cooldown);
    return { root, hazards, icons, cooldown, cdFill, cdText, slots: [], shown: '' };
  }

  /** 매 프레임 불린다. 배틀이 없으면 줄을 비운다. */
  update(game: Game | null): void {
    if (!game || game.demo) {
      if (this.game) {
        this.game = null;
        this.lineup = '';
        this.cancelDrag();
        for (const strip of this.strips) strip.root.classList.add('empty');
      }
      return;
    }
    const lineup = game.teams.map((team) => team.map((p) => p.entry.key).join(',')).join('|');
    if (game !== this.game || lineup !== this.lineup) {
      this.game = game;
      this.lineup = lineup;
      this.cancelDrag();
      for (const side of SIDES) this.buildIcons(side, game.teams[side], game.isManual(side));
    }
    for (const side of SIDES) this.refresh(game, side);
  }

  private buildIcons(side: Side, team: readonly Pokemon[], manual: boolean): void {
    const strip = this.strips[side];
    strip.root.classList.remove('empty');
    strip.shown = '';
    strip.slots = team.map((p, index) => {
      const root = el('div', 'strip-slot');
      const marks = [p.shiny ? '★이로치' : null, p.gender === 'none' ? null : GENDER_LABELS[p.gender]].filter(Boolean);
      root.title = marks.length > 0 ? `${p.name} ${marks.join(' · ')}` : p.name;
      if (p.entry.portrait) {
        const img = el('img', 'strip-face');
        // 암컷 그림·초상화가 따로 있는 포켓몬은 그 성별의 얼굴을 쓴다 (없으면 일반 얼굴로 돌아온다).
        img.src = portraitUrl(p.entry, p.shiny, p.gender === 'female');
        img.alt = p.name;
        img.draggable = false;
        root.append(img);
      } else {
        root.append(el('span', 'strip-face', p.name));
      }
      // 이로치는 얼굴 옆에 ★ 를 붙여 한눈에 알아보게 한다.
      if (p.shiny) root.append(el('span', 'strip-shiny', '★'));
      // 성별도 붙여 둔다 (무성인 종은 아무것도 붙지 않는다).
      if (p.gender !== 'none') {
        root.append(el('span', `strip-gender ${p.gender}`, GENDER_SYMBOLS[p.gender]));
      }
      // 직접 조작하는 쪽은 교체 키의 번호를 붙인다.
      if (manual && team.length > 1) root.append(el('span', 'strip-num', String(index + 1)));
      const hp = el('div', 'strip-hp');
      const hpFill = el('div', 'strip-hp-fill');
      hp.append(hpFill);
      root.append(hp);
      root.addEventListener('pointerdown', (event) => this.onDown(event, side, index, root));
      return { root, hpFill, shown: '' };
    });
    strip.icons.replaceChildren(...strip.slots.map((slot) => slot.root));
  }

  /** 지금 이 아이콘을 끌어다 놓아 내보낼 수 있는 포켓몬인지 (교체 쿨타임과는 상관없이, 벤치에 살아 있는지) */
  private canDrag(game: Game, side: Side, index: number): boolean {
    const p = game.teams[side][index];
    // (일루전 중에는 흉내 내는 포켓몬의 아이콘이 나와 있는 것처럼 보이지만, 실제로는 벤치에 있어서 끌 수 있다.)
    return !game.over && game.isManual(side) && p.alive && p !== game.fighters[side];
  }

  private refresh(game: Game, side: Side): void {
    const strip = this.strips[side];
    const team = game.teams[side];
    const out = game.shownIndex(side);
    team.forEach((p, index) => {
      const slot = strip.slots[index];
      const ratio = Math.max(0, p.hp / p.maxHp);
      const percent = Math.round(ratio * 100);
      const draggable = this.canDrag(game, side, index);
      const shown = `${index === out}|${p.alive}|${percent}|${draggable}`;
      if (shown === slot.shown) return;
      slot.shown = shown;
      slot.root.classList.toggle('out', index === out);
      slot.root.classList.toggle('fainted', !p.alive);
      slot.root.classList.toggle('draggable', draggable);
      slot.hpFill.style.width = `${percent}%`;
      slot.hpFill.classList.toggle('mid', ratio <= 0.5 && ratio > 0.2);
      slot.hpFill.classList.toggle('low', ratio <= 0.2);
    });

    // 맨 아래: 교체 쿨타임. 팀이 한 마리면 교체가 없으니 숨긴다.
    const choosing = game.isChoosing(side);
    const blocked = game.switchBlocked(side);
    const left = game.switchCooldown[side];
    const text = choosing
      ? '고르세요'
      : blocked
        ? '교체 불가'
        : left > 0
          ? `${(left / 60).toFixed(1)}초`
          : '교체 가능';
    const filled = Math.round((1 - Math.min(1, left / STATS.switchCooldown)) * 100);
    const hazards = game.hazardLabels(side).join('/');
    const shown = `${team.length > 1}|${choosing}|${text}|${filled}|${hazards}`;
    if (shown === strip.shown) return;
    strip.shown = shown;
    strip.root.classList.toggle('choosing', choosing);
    strip.cooldown.classList.toggle('hidden', team.length <= 1);
    strip.cooldown.classList.toggle('ready', !choosing && !blocked && left <= 0);
    strip.cooldown.classList.toggle('blocked', blocked && !choosing);
    strip.cdText.textContent = text;
    strip.cdFill.style.width = `${filled}%`;
    // 링형 교체 게이지(B안, 2026-10-25): CSS conic-gradient 가 이 값을 쓴다.
    strip.cooldown.style.setProperty('--cd', String(filled));
    strip.hazards.replaceChildren(
      ...game.hazardLabels(side).map((label) => el('span', 'strip-hazard', label)),
    );
  }

  // ---- 끌어다 놓기 ----

  private onDown(event: PointerEvent, side: Side, index: number, slot: HTMLElement): void {
    if (!this.game || this.drag || event.button !== 0 || !this.canDrag(this.game, side, index)) return;
    event.preventDefault();
    this.drag = { side, index, pointer: event.pointerId, startX: event.clientX, startY: event.clientY, slot, ghost: null };
  }

  private overField(event: PointerEvent): boolean {
    const rect = this.field.getBoundingClientRect();
    return (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  }

  private onMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointer || !this.game) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_START) return;
      // 아이콘을 복제해 포인터를 따라다니게 한다.
      const face = drag.slot.querySelector('.strip-face') as HTMLElement;
      const ghost = face.cloneNode(true) as HTMLElement;
      // offsetWidth 는 화면(1280×720) 기준 크기다 (getBoundingClientRect 는 창 배율이 곱해진 값).
      const size = face.offsetWidth;
      // 얼굴 판의 킷 테두리(4 킷 픽셀)를 같은 눈금으로 옮겨 준다 (ghost 는 --u 가 없는 body 에 붙는다).
      const frame = Math.max(1, Math.round(parseFloat(getComputedStyle(face).borderTopWidth) || 4));
      ghost.className = 'strip-ghost';
      ghost.style.width = `${size}px`;
      ghost.style.height = `${size}px`;
      ghost.style.borderWidth = `${frame}px`;
      // 오른쪽 줄의 초상화는 상대를 보게 뒤집혀 있으므로 끄는 아이콘도 같은 방향으로 (index.html 의 .team-strip-right img.strip-face)
      if (drag.side === 1 && face instanceof HTMLImageElement) ghost.style.transform = 'translate(-50%, -50%) scaleX(-1)';
      document.body.append(ghost);
      drag.ghost = ghost;
      drag.slot.classList.add('dragging');
    }
    // ghost 는 게임 화면(body) 기준 fixed 라서, 창 좌표에서 화면 위치를 빼고 창 배율로 나눈다.
    const frame = document.body.getBoundingClientRect();
    const scale = appScale();
    drag.ghost.style.left = `${(event.clientX - frame.left) / scale}px`;
    drag.ghost.style.top = `${(event.clientY - frame.top) / scale}px`;
    // 필드 위에 올라왔으면, 지금 놓아서 교체되는지를 테두리 색으로 알린다.
    const over = this.overField(event);
    // 직접 조작은 기술 시전 중에도 교체할 수 있다 (2026-10-22 사용자 지시).
    const ok = this.game.canSwitch(drag.side, true) || this.game.isChoosing(drag.side);
    this.field.classList.toggle('drop-ok', over && ok);
    this.field.classList.toggle('drop-no', over && !ok);
  }

  private onUp(event: PointerEvent, drop: boolean): void {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    const dragged = drag.ghost !== null;
    const game = this.game;
    this.cancelDrag();
    if (!drop || !dragged || !game || !this.overField(event)) return;
    if (!game.requestSwitch(drag.side, drag.index, true)) this.refuse(drag.side);
  }

  /** 교체가 거절됐음을 쿨타임 칸을 흔들어 알린다. */
  private refuse(side: Side): void {
    const box = this.strips[side].cooldown;
    box.classList.remove('refused');
    void box.offsetWidth; // 애니메이션을 처음부터 다시 돌리기 위해
    box.classList.add('refused');
  }

  private cancelDrag(): void {
    const drag = this.drag;
    this.drag = null;
    this.field.classList.remove('drop-ok', 'drop-no');
    if (!drag) return;
    drag.ghost?.remove();
    drag.slot.classList.remove('dragging');
  }
}
