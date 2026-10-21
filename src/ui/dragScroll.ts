// 끌어서 스크롤 (2026-10-21, 모바일 대응). 마우스 휠이 없는 기기를 생각해, 스크롤되는 목록은 마우스·펜으로 눌러 끌어도 움직인다.
// - 문서 전체에 한 번 건다(installDragScroll). 누른 자리에서 위로 올라가며 실제로 넘치는(스크롤되는) 상자를 찾는다.
// - 6px 넘게 움직여야 끌기로 본다. 끌기가 끝나면 바로 뒤의 click 은 삼킨다(카드를 끌다 놓아도 눌리지 않게).
// - 손가락(터치)은 브라우저가 원래 스크롤해 주므로 건드리지 않는다 (같이 움직이면 두 배로 움직인다).
// - 입력칸·선택칸·범위 막대, 자기 끌기가 있는 곳(박스 칸·목장 지도·배틀 옆줄 등, data-no-drag-scroll 또는 아래 OWN_DRAG)은 빼다.
import { appScale } from './dom';

const THRESHOLD = 6;
/** 이 안에서 시작한 누르기는 끌어서 스크롤하지 않는다 (자기 끌기가 있거나 글을 고르는 칸) */
const OWN_DRAG = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[data-no-drag-scroll]',
  '.box-slot',
  '.dev-home-mon',
  '.strip-slot',
].join(',');

function scrollableAncestor(start: Element | null): HTMLElement | null {
  for (let node = start; node && node !== document.body; node = node.parentElement) {
    if (!(node instanceof HTMLElement)) continue;
    const style = getComputedStyle(node);
    const y = (style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1;
    const x = (style.overflowX === 'auto' || style.overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 1;
    if (y || x) return node;
  }
  return null;
}

let installed = false;

export function installDragScroll(): void {
  if (installed) return;
  installed = true;
  let press: { id: number; box: HTMLElement; x: number; y: number; top: number; left: number; moved: boolean } | null = null;
  let swallowClick = false;

  window.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType === 'touch' || event.button !== 0) return;
      const target = event.target as Element | null;
      if (!target || target.closest(OWN_DRAG)) return;
      const box = scrollableAncestor(target);
      if (!box) return;
      press = { id: event.pointerId, box, x: event.clientX, y: event.clientY, top: box.scrollTop, left: box.scrollLeft, moved: false };
      swallowClick = false;
    },
    true,
  );
  window.addEventListener(
    'pointermove',
    (event) => {
      if (!press || event.pointerId !== press.id) return;
      // 창 좌표 → 1280×720 한 장 기준 (body 가 --app-scale 로 확대·축소된다)
      const scale = appScale() || 1;
      const dx = (event.clientX - press.x) / scale;
      const dy = (event.clientY - press.y) / scale;
      if (!press.moved) {
        if (Math.hypot(dx, dy) < THRESHOLD) return;
        press.moved = true;
        press.box.classList.add('is-drag-scrolling');
      }
      event.preventDefault();
      press.box.scrollTop = press.top - dy;
      press.box.scrollLeft = press.left - dx;
    },
    true,
  );
  const end = (event: PointerEvent): void => {
    if (!press || event.pointerId !== press.id) return;
    if (press.moved) {
      swallowClick = true;
      press.box.classList.remove('is-drag-scrolling');
      // click 이 오지 않는 경우(바깥에서 뗌)에도 다음 누르기를 막지 않게 곧 푼다
      window.setTimeout(() => (swallowClick = false), 0);
    }
    press = null;
  };
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
  window.addEventListener(
    'click',
    (event) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
}
