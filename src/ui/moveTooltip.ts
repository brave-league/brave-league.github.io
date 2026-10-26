// 기술 설명 툴팁 (2026-10-26): 포켓몬 정보창의 기술 칸에 마우스를 올리면 이름·타입·분류·위력/명중/PP·설명.
// 화면에 하나만 두고 위치만 옮겨 쓴다. 설명은 이 게임의 실제 동작으로 적은 moveDescription (기술 배우기 창과 같은 글).
import { DATA } from '../game/data';
import { moveDescription } from '../game/moveText';
import { appScale, el } from './dom';
import './moveTooltip.css';

const CATEGORY: Record<string, string> = { Physical: '물리', Special: '특수', Status: '변화' };

let tip: HTMLElement | null = null;
let owner: HTMLElement | null = null;

function tooltip(): HTMLElement {
  if (!tip) {
    tip = el('div', 'move-tip');
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
  }
  if (!tip.isConnected) document.body.append(tip);
  return tip;
}

function hide(from: HTMLElement): void {
  if (owner !== from || !tip) return;
  tip.hidden = true;
  owner = null;
}

function show(target: HTMLElement, moveId: string): void {
  const move = DATA.moves[moveId];
  if (!move) return;
  const box = tooltip();
  const head = el('div', 'move-tip-head');
  const type = el('span', 'move-tip-type', DATA.types[move.type]?.ko ?? move.type);
  type.style.background = DATA.types[move.type]?.color ?? '#666';
  head.append(type, el('strong', 'move-tip-name', move.ko), el('span', 'move-tip-cat', CATEGORY[move.category] ?? move.category));
  const numbers = el(
    'div',
    'move-tip-numbers',
    `${move.category === 'Status' ? '변화' : `위력 ${move.power}`} · 명중 ${move.accuracy ?? '—'} · PP ${move.pp}`,
  );
  box.replaceChildren(head, numbers, el('p', 'move-tip-desc', moveDescription(move)));
  box.hidden = false;
  owner = target;
  // 기술 칸 위(자리가 없으면 아래)에, 게임 화면 밖으로 나가지 않게.
  // body 는 1280×720 한 장이 --app-scale 로 확대·축소되고(transform), fixed 인 툴팁은 그 body 기준 CSS px 로 놓인다.
  // 그래서 창 좌표(getBoundingClientRect)를 body 기준으로 되돌린 뒤 body 크기 안으로 가둔다 (2026-10-26: 창 px 로 계산해 오른쪽이 잘리던 문제).
  const body = document.body;
  const bodyRect = body.getBoundingClientRect();
  const scale = appScale() || 1;
  const toLocal = (r: DOMRect) => ({
    left: (r.left - bodyRect.left) / scale,
    top: (r.top - bodyRect.top) / scale,
    width: r.width / scale,
    height: r.height / scale,
  });
  const rect = toLocal(target.getBoundingClientRect());
  const tipRect = toLocal(box.getBoundingClientRect());
  const screenW = body.offsetWidth || window.innerWidth;
  const screenH = body.offsetHeight || window.innerHeight;
  const margin = 8;
  let left = rect.left + rect.width / 2 - tipRect.width / 2;
  left = Math.max(margin, Math.min(screenW - tipRect.width - margin, left));
  let top = rect.top - tipRect.height - 6;
  if (top < margin) top = rect.top + rect.height + 6;
  top = Math.max(margin, Math.min(screenH - tipRect.height - margin, top));
  box.style.left = `${Math.round(left)}px`;
  box.style.top = `${Math.round(top)}px`;
}

/** 이 칸에 마우스를 올리면(키보드로 포커스해도) 기술 설명을 띄운다 */
export function attachMoveTooltip(target: HTMLElement, moveId: string): void {
  if (!DATA.moves[moveId]) return;
  target.addEventListener('mouseenter', () => show(target, moveId));
  target.addEventListener('mouseleave', () => hide(target));
  target.addEventListener('focus', () => show(target, moveId));
  target.addEventListener('blur', () => hide(target));
  // 끌기를 시작하면 닫는다
  target.addEventListener('pointerdown', () => hide(target));
  target.addEventListener('dragstart', () => hide(target));
  watchDetached();
}

/** 툴팁을 띄운 칸이 화면에서 사라졌으면(창 닫기·다시 그리기) 닫는다 — 전역 리스너 하나 */
let watching = false;
function watchDetached(): void {
  if (watching) return;
  watching = true;
  const check = (): void => {
    if (owner && !owner.isConnected) hide(owner);
  };
  window.addEventListener('pointermove', check, { passive: true });
  window.addEventListener('pointerdown', check, true);
  window.addEventListener('keydown', check, true);
  window.addEventListener('wheel', () => owner && hide(owner), { passive: true, capture: true });
}
