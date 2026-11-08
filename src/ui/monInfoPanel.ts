// 목장(홈) 포켓몬 정보창: 포켓몬을 클릭 → 머리 위 [정보] → 화면 오른쪽 아래에 뜬다 (ui/devHomeScreen.ts).
// 얼굴 초상화 · 이름/성별/레벨/성격 · 실제 능력치 육각형(레벨·개체값·노력치·성격 반영, HP 는 현재/최대) ·
// 특성(이름 + 설명, 길어도 줄이지 않고 판이 위로 늘어난다) · 기술 4개(배틀 기술박스 v3 그림 + 이름 + PP).
// 성격으로 오른 능력은 빨강, 내린 능력은 파랑 글자. 판은 배틀 UI 느낌의 어두운 판 (후보 5개 중 E, 사용자 결정).
// 2026-10-20(사용자 요청): 능력치 숫자 밑엔 개체값 저지 등급, 이름 옆엔 'nV'(31 인 능력치 수) 배지.
// 육각형은 평소엔 예전 그대로이고, 오른쪽 아래 [노력치 확인]을 누르면 원작 소드·실드식으로 바뀐다:
// 능력치 면은 옅게, 그 위에 노력치를 진한 노란 면(축 끝 = 252)으로, 252 를 채운 축 끝엔 반짝이. 다시 누르면 돌아온다.
import { itemIconEl } from '../assets/itemIcon';
import { ASSET_BASE, portraitUrl, type RosterEntry } from '../assets/roster';
import { NATURES, type StatKey } from '../game/build';
import { DATA } from '../game/data';
import { EXP_LEVEL_MAX, expForLevel } from '../game/exp';
import { fatigueBand, injuriesOf, injuryDef } from '../app/fatigue';
import { abilityDescription } from '../game/abilityText';
import { GENDER_SYMBOLS } from '../game/gender';
import { ownedStats } from '../app/career';
import type { OwnedPokemon } from '../shared/types';
import { el } from './dom';
import { attachMoveTooltip } from './moveTooltip';
import './monInfoPanel.css';

/** 육각형 꼭짓점 순서: HP(위) → 공격(오른쪽 위) → 방어(오른쪽 아래) → 스피드(아래) → 특수방어(왼쪽 아래) → 특수공격(왼쪽 위) */
const HEX_ORDER: readonly StatKey[] = ['hp', 'atk', 'def', 'spe', 'spd', 'spa'];
/** 육각형 라벨 (보내 준 시안처럼 특수공격·특수방어는 풀어 쓴다) */
const HEX_LABELS: Record<StatKey, string> = { hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' };
const SVG_NS = 'http://www.w3.org/2000/svg';
/** 노력치 한 능력치 최대 (육각형 축 끝) */
const EV_MAX = 252;
/** 개체값 최대 */
const IV_MAX = 31;

/**
 * 원작 저지 등급 (개체값 0~31): 31 최고 / 30 훌륭함 / 26~29 꽤 좋음 / 16~25 괜찮음 / 1~15 그럭저럭 / 0 별로.
 * tone 은 글자 색 단계 (best 금색, bad 흐리게).
 */
export function ivJudge(iv: number): { label: string; tone: 'best' | 'great' | 'good' | 'ok' | 'low' | 'bad' } {
  if (iv >= 31) return { label: '최고', tone: 'best' };
  if (iv >= 30) return { label: '훌륭함', tone: 'great' };
  if (iv >= 26) return { label: '꽤 좋음', tone: 'good' };
  if (iv >= 16) return { label: '괜찮음', tone: 'ok' };
  if (iv >= 1) return { label: '그럭저럭', tone: 'low' };
  return { label: '별로', tone: 'bad' };
}

/** 개체값이 31 인 능력치 수 (6V 등). 개체값이 없는 옛 세이브는 31 로 본다 (normalizeOwned 와 같다). */
export function perfectIvCount(mon: OwnedPokemon): number {
  return HEX_ORDER.filter((key) => (mon.ivs?.[key] ?? IV_MAX) >= IV_MAX).length;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

/** 꼭짓점 i 의 방향 (위에서 시작해 시계 방향 60도씩) */
function corner(i: number, radius: number, cx: number, cy: number): [number, number] {
  const angle = -Math.PI / 2 + (i * Math.PI) / 3;
  return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
}

/**
 * 능력치 육각형 (SVG).
 * - 능력치 면: 실제 능력치. 축 최대는 그 포켓몬의 가장 높은 능력치의 1.1배라 모양이 그 포켓몬의 강약을 보여 준다.
 * - 노력치 면(진한 노랑, 축 끝 = 252)과 252 축의 반짝이도 함께 만들어 두지만, 상자(.mi-hex-box)가 .is-ev 일 때만 보인다
 *   ([노력치 확인]). 그때 능력치 면은 옅어진다. 노력치가 모두 0 이면 노력치 면 대신 '아직 노력치가 없습니다'.
 * 꼭짓점 바깥에 라벨 · 숫자(HP 는 `현재/최대`) · 개체값 저지 등급을 세 줄로 둔다.
 */
function statHexagon(stats: Record<StatKey, number>, mon: OwnedPokemon, hp: number, nature: string): SVGSVGElement {
  const W = 240;
  const H = 236;
  const cx = W / 2;
  const cy = H / 2 + 2;
  const R = 62;
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mi-hex' });
  // 바탕: 바깥 육각형 + 안쪽 눈금 2단 + 중심선
  for (const k of [1, 2 / 3, 1 / 3]) {
    const points = HEX_ORDER.map((_, i) => corner(i, R * k, cx, cy).join(',')).join(' ');
    root.append(svg('polygon', { points, class: k === 1 ? 'mi-hex-frame' : 'mi-hex-grid' }));
  }
  HEX_ORDER.forEach((_, i) => {
    const [x, y] = corner(i, R, cx, cy);
    root.append(svg('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'mi-hex-grid' }));
  });
  // 능력치 면 (옅게)
  const max = Math.max(...HEX_ORDER.map((key) => stats[key])) * 1.1;
  const points = HEX_ORDER.map((key, i) => corner(i, (R * stats[key]) / max, cx, cy).join(',')).join(' ');
  root.append(svg('polygon', { points, class: 'mi-hex-fill' }));
  // 노력치 면 (진하게, 축 끝 = 252)
  const evs = HEX_ORDER.map((key) => Math.max(0, Math.min(EV_MAX, Math.floor(mon.evs?.[key] ?? 0))));
  if (evs.some((ev) => ev > 0)) {
    const evPoints = evs.map((ev, i) => corner(i, (R * ev) / EV_MAX, cx, cy).join(',')).join(' ');
    const evShape = svg('polygon', { points: evPoints, class: 'mi-hex-ev' });
    root.append(evShape);
    evShape.setAttribute('aria-label', `노력치 ${HEX_ORDER.map((key, i) => `${HEX_LABELS[key]} ${evs[i]}`).join(', ')}`);
    // 252 를 채운 축: 꼭짓점 둘레에 반짝이 셋
    evs.forEach((ev, i) => {
      if (ev < EV_MAX) return;
      const [vx, vy] = corner(i, R, cx, cy);
      const angle = -Math.PI / 2 + (i * Math.PI) / 3;
      const spots: [number, number, number][] = [
        [Math.cos(angle) * 11, Math.sin(angle) * 11, 6.5],
        [Math.cos(angle + 1.5) * 12, Math.sin(angle + 1.5) * 12, 4.2],
        [Math.cos(angle - 1.5) * 12, Math.sin(angle - 1.5) * 12, 3.6],
      ];
      spots.forEach(([dx, dy, size], n) => {
        const star = svg('path', { d: sparkle(vx + dx, vy + dy, size), class: 'mi-hex-sparkle' });
        star.style.animationDelay = `${n * 0.35}s`;
        star.dataset.stat = HEX_ORDER[i];
        root.append(star);
      });
    });
  }
  if (!evs.some((ev) => ev > 0)) {
    const none = svg('text', { x: cx, y: cy + 4, class: 'mi-hex-ev-none', 'text-anchor': 'middle' });
    none.textContent = '아직 노력치가 없습니다';
    root.append(none);
  }
  // 라벨 + 숫자 + 저지 등급 (꼭짓점 바깥). 맨 위·맨 아래는 세 줄이 육각형에 붙지 않게 위/아래로 민다.
  const info = NATURES.find((n) => n.id === nature);
  HEX_ORDER.forEach((key, i) => {
    const [x, y0] = corner(i, R + 24, cx, cy);
    const y = i === 0 ? y0 - 10 : i === 3 ? y0 + 2 : y0;
    const mark = info?.up === key ? 'is-up' : info?.down === key ? 'is-down' : '';
    const label = svg('text', { x, y: y - 8, class: `mi-hex-label ${mark}`.trim(), 'text-anchor': 'middle' });
    label.textContent = HEX_LABELS[key];
    const value = svg('text', { x, y: y + 7, class: 'mi-hex-value', 'text-anchor': 'middle' });
    value.textContent = key === 'hp' ? `${hp}/${stats.hp}` : String(stats[key]);
    const judge = ivJudge(mon.ivs?.[key] ?? IV_MAX);
    const grade = svg('text', { x, y: y + 20, class: `mi-hex-judge is-${judge.tone}`, 'text-anchor': 'middle' });
    grade.textContent = judge.label;
    grade.dataset.stat = key;
    root.append(label, value, grade);
    // 꼭짓점 점
    const [px, py] = corner(i, R, cx, cy);
    root.append(svg('circle', { cx: px, cy: py, r: 2.4, class: 'mi-hex-dot' }));
  });
  return root;
}

/** (x, y) 가운데 네 갈래 반짝이 path */
function sparkle(x: number, y: number, r: number): string {
  const k = r * 0.28;
  return `M${x} ${y - r}L${x + k} ${y - k}L${x + r} ${y}L${x + k} ${y + k}L${x} ${y + r}L${x - k} ${y + k}L${x - r} ${y}L${x - k} ${y - k}Z`;
}

/** 기술 한 줄: 배틀 기술박스 v3 그림(타입 색 알약 · 왼쪽 원에 타입 아이콘 · 오른쪽 PP 칸) + 이름 + PP */
function moveRow(id: string, pp: number | undefined): HTMLElement {
  const move = DATA.moves[id];
  const type = (move?.type ?? 'Normal').toLowerCase();
  const row = el('div', 'mi-move');
  row.dataset.type = type;
  // 배틀 기술박스 v3 의 3조각 그림 (src/ui/movePanel.ts 와 같은 그림, 원·PP 칸은 그대로 가운데만 늘린다)
  for (const piece of ['l', 'm', 'r']) {
    row.style.setProperty(`--mi-box-${piece}`, `url("${ASSET_BASE}ui/movebox/${type}_normal-${piece}.png")`);
  }
  const icon = el('img', 'mi-move-icon');
  icon.src = `${ASSET_BASE}ui/brave/types/${type}.png`;
  icon.alt = '';
  icon.draggable = false;
  const maxPp = move?.pp ?? 0;
  row.append(icon, el('span', 'mi-move-name', move?.ko ?? id), el('span', 'mi-move-pp', `${pp ?? maxPp}/${maxPp}`));
  // 마우스를 올리면 기술 설명 (2026-10-26)
  attachMoveTooltip(row, id);
  return row;
}

export interface MonInfoPanelOptions {
  /** 기술 칸을 끌어다 놓았을 때 (from, to) */
  onMoveReorder?: (from: number, to: number) => void;
  /** 기술 칸 오른쪽에 세로로 붙일 버튼 묶음 (기술 변경·도구) */
  moveActions?: () => HTMLElement;
  /** 이름 옆 [이름바꾸기] 를 눌렀을 때 (2026-10-29, 별명). 없으면 버튼을 그리지 않는다 */
  onRename?: (mon: OwnedPokemon) => void;
  /** 도감에 있는 종이면 이름 옆에 몬스터볼 (사파리, 2026-11-08). 없으면 그리지 않는다 */
  inDex?: (mon: OwnedPokemon) => boolean;
}

export class MonInfoPanel {
  readonly root = el('section', 'mi-panel');

  constructor(container: HTMLElement, private readonly options: MonInfoPanelOptions = {}) {
    this.root.hidden = true;
    this.root.setAttribute('aria-label', '포켓몬 정보');
    // 창 안을 눌러도 지도 끌기·닫기로 이어지지 않게 한다.
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    container.append(this.root);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** 이 포켓몬의 정보를 띄운다 */
  open(entry: RosterEntry, mon: OwnedPokemon): void {
    const stats = ownedStats(entry, mon);
    const nature = NATURES.find((n) => n.id === mon.nature);
    const ability = DATA.abilities[mon.ability];

    const face = el('img', 'mi-face');
    face.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
    face.alt = entry.ko;
    face.draggable = false;
    const gender = mon.gender === 'none' ? '' : ` ${GENDER_SYMBOLS[mon.gender]}`;
    const title = el('div', 'mi-title');
    title.append(
      el('span', 'mi-name', `${mon.shiny ? '★ ' : ''}${mon.nickname ?? entry.ko}${gender}`),
      el('span', 'mi-level', `Lv.${mon.level}`),
    );
    if (this.options.inDex?.(mon)) {
      // 게임은 브라우저 기본 말풍선(title)을 막으므로(noTooltips.ts) data-tip + CSS 말풍선으로 띄운다
      const ball = el('span', 'mi-dex-ball');
      ball.dataset.tip = '도감에 등록된 포켓몬입니다';
      ball.tabIndex = 0;
      ball.setAttribute('aria-label', '도감에 등록된 포켓몬입니다');
      const img = document.createElement('img');
      img.src = `${ASSET_BASE}item/pokeball.png`;
      img.alt = '';
      img.draggable = false;
      ball.append(img);
      title.firstChild!.after(ball);
    }
    if (mon.exploring) title.append(el('span', 'mi-exploring', '탐험중'));
    if ((mon.hospitalTurns ?? 0) > 0) title.append(el('span', 'mi-hospital', '입원중'));
    // 개체값 31 인 능력치 수 (1V~6V). 6V 는 금색, 0V 면 붙이지 않는다.
    const perfect = perfectIvCount(mon);
    if (perfect > 0) {
      const badge = el('span', `mi-v-badge${perfect === 6 ? ' is-six' : ''}`, `${perfect}V`);
      badge.setAttribute('aria-label', `개체값 최고 ${perfect}개`);
      title.append(badge);
    }
    // [이름바꾸기] (2026-10-29 사용자): 이름·성별·레벨(·배지)은 예전 자리 그대로 두고 그 오른쪽에 붙인다.
    // 줄은 가운데 정렬이라 버튼이 자리를 차지하면 이름이 밀리므로, 줄 내용을 한 묶음으로 감싸고 버튼은 그 묶음 오른쪽에 띄운다.
    if (this.options.onRename) {
      const rename = el('button', 'mi-rename', '이름바꾸기');
      rename.type = 'button';
      rename.dataset.action = 'rename';
      rename.title = '이름 바꾸기';
      rename.setAttribute('aria-label', '이름 바꾸기');
      rename.addEventListener('click', () => this.options.onRename?.(mon));
      const main = el('span', 'mi-title-main');
      main.append(...title.childNodes, rename);
      title.replaceChildren(main);
    }
    const sub = el('div', 'mi-sub', `${nature?.ko ?? mon.nature} 성격`);
    const head = el('div', 'mi-head');
    const headText = el('div', 'mi-head-text');
    // 이름 밑 한 줄: 타입(가로) + 오른쪽 성격 (사용자 지시 2026-10-21, 목장·박스 정보창 공통).
    // 타입 칸은 두 개 폭으로 고정해 타입이 하나든 둘이든 성격 자리가 같다.
    const types = el('div', 'mi-types');
    for (const type of entry.types) {
      const badge = el('span', 'mi-type');
      badge.dataset.type = type;
      badge.style.setProperty('--type-color', DATA.types[type]?.color ?? '#8a8f9c');
      const icon = el('img', 'mi-type-icon');
      icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
      icon.alt = '';
      icon.draggable = false;
      badge.append(icon, el('span', '', DATA.types[type]?.ko ?? type));
      types.append(badge);
    }
    const typeRow = el('div', 'mi-type-row');
    typeRow.append(types, sub);
    const friendship = Math.max(0, Math.min(255, Math.floor(mon.friendship ?? 0)));
    headText.append(title, typeRow, el('p', 'mi-friendship', `친밀도 ${friendship}`));
    if (mon.item && DATA.items[mon.item]) {
      const item = DATA.items[mon.item];
      const held = el('div', 'mi-item');
      held.title = item.koDesc;
      held.setAttribute('aria-label', `지닌 도구: ${item.ko} — ${item.koDesc}`);
      held.append(itemIconEl(mon.item), el('span', 'mi-item-name', item.ko));
      headText.append(held);
    }
    head.append(face, headText);

    // 경험치 게이지: 현재 레벨 구간에서 다음 레벨까지 얼마나 찼는지
    const level = Math.max(1, Math.min(EXP_LEVEL_MAX, mon.level));
    const startExp = expForLevel(entry.no, level);
    const endExp = level >= EXP_LEVEL_MAX ? startExp : expForLevel(entry.no, level + 1);
    const needExp = Math.max(0, endExp - startExp);
    const gotExp = Math.max(0, Math.min(needExp, (mon.exp ?? startExp) - startExp));
    const ratio = needExp > 0 ? gotExp / needExp : 1;
    const gauges = el('div', 'mi-gauges');
    const expRow = el('div', 'mi-gauge-row');
    expRow.append(el('span', 'mi-gauge-label', '경험치'));
    const expTrack = el('div', 'mi-exp-track');
    const expFill = el('div', 'mi-exp-fill');
    expFill.style.width = `${Math.round(ratio * 1000) / 10}%`;
    expTrack.append(expFill);
    expRow.append(expTrack, el('span', 'mi-gauge-value mi-exp-value', level >= EXP_LEVEL_MAX ? 'MAX' : `${gotExp.toLocaleString('ko-KR')} / ${needExp.toLocaleString('ko-KR')}`));
    const fatigue = Math.max(0, Math.min(100, Math.floor(mon.fatigue) || 0));
    const band = fatigueBand(fatigue);
    const fatRow = el('div', `mi-gauge-row mi-fatigue-row is-${band.key}`);
    fatRow.append(el('span', 'mi-gauge-label', '피로도'));
    const fatTrack = el('div', 'mi-fatigue-track');
    fatTrack.dataset.band = band.key;
    const fatFill = el('div', 'mi-fatigue-fill');
    fatFill.style.width = `${fatigue}%`;
    fatFill.style.background = band.color;
    fatTrack.append(fatFill);
    const fatigueText = fatigue >= 100 ? '100 · 행동불가' : `${fatigue} · 부상확률 ${Math.round(band.chance * 100)}%`;
    fatRow.append(fatTrack, el('span', 'mi-gauge-value mi-fatigue-value', fatigueText));
    gauges.append(expRow, fatRow);

    const injuries = injuriesOf(mon);
    const injuryRow = el('div', 'mi-injuries');
    for (const type of injuries) {
      const def = injuryDef(type);
      const chip = el('span', 'mi-injury');
      const icon = document.createElement('img');
      icon.src = `${ASSET_BASE}ui/icons/bandage.webp`;
      icon.alt = '';
      icon.draggable = false;
      chip.title = `${def.ko} — ${def.effect}`;
      chip.setAttribute('aria-label', `${def.ko}: ${def.effect}`);
      chip.append(icon, el('span', '', def.ko));
      injuryRow.append(chip);
    }

    const abilityBox = el('div', 'mi-ability');
    abilityBox.append(
      el('span', 'mi-ability-label', '특성'),
      el('span', 'mi-ability-name', ability?.ko ?? mon.ability),
      el('p', 'mi-ability-desc', (abilityDescription(mon.ability) ?? ability?.koDesc ?? '').trim()),
    );
    const moves = el('div', 'mi-moves');
    mon.moves.slice(0, 4).forEach((id, i) => {
      const row = moveRow(id, mon.pp[i]);
      if (this.options.onMoveReorder) {
        row.draggable = true;
        row.dataset.moveIndex = String(i);
        row.addEventListener('dragstart', (event) => {
          event.dataTransfer?.setData('text/plain', String(i));
          if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
          row.classList.add('is-dragging');
        });
        row.addEventListener('dragend', () => row.classList.remove('is-dragging'));
        row.addEventListener('dragover', (event) => event.preventDefault());
        row.addEventListener('drop', (event) => {
          event.preventDefault();
          const from = Number(event.dataTransfer?.getData('text/plain'));
          if (Number.isInteger(from) && from !== i) this.options.onMoveReorder?.(from, i);
        });
      }
      moves.append(row);
    });

    const moveArea = el('div', 'mi-move-area');
    moveArea.append(moves);
    const moveActions = this.options.moveActions?.();
    if (moveActions) moveArea.append(moveActions);

    const hex = el('div', 'mi-hex-box');
    hex.append(statHexagon(stats, mon, Math.min(mon.hp, stats.hp), mon.nature ?? 'hardy'));
    // 오른쪽 아래 [노력치 확인]: 누를 때마다 노력치 보기 ↔ 원래 보기. 창을 새로 열면 원래 보기.
    const evToggle = el('button', 'mi-ev-toggle', '노력치 확인');
    evToggle.type = 'button';
    evToggle.setAttribute('aria-pressed', 'false');
    evToggle.addEventListener('click', () => {
      const on = hex.classList.toggle('is-ev');
      evToggle.setAttribute('aria-pressed', String(on));
      evToggle.textContent = on ? '능력치 보기' : '노력치 확인';
    });
    hex.append(evToggle);

    this.root.dataset.key = entry.key;
    this.root.replaceChildren(head, gauges, injuryRow, hex, abilityBox, moveArea);
    this.root.hidden = false;
  }

  close(): void {
    this.root.hidden = true;
  }

}
