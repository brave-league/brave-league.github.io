// 출전 선택 화면(VS 화면)의 [기술] 팝업 (2026-11-03 사용자).
// [작전] 팝업과 같은 모양으로, 배운 기술 넷의 타입·분류·위력·명중·PP 를 보여 준다.
// 기술 칸에 마우스를 올리거나 손가락으로 꾹 누르면 설명 툴팁(moveTooltip)이 뜬다.
import { DATA } from '../game/data';
import type { OwnedPokemon } from '../shared/types';
import { el } from './dom';
import { attachMoveTooltip } from './moveTooltip';
import './tacticsDialog.css';

const CATEGORY: Record<string, string> = { Physical: '물리', Special: '특수', Status: '변화' };

/** 기술 팝업을 연다. 배경을 누르거나 Esc·닫기를 누르면 닫힌다. */
export function openMovesDialog(name: string, moveIds: string[]): void {
  const overlay = el('div', 'tactics-dialog moves-dialog');
  const panel = el('section', 'tactics-dialog-panel moves-dialog-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', `기술 · ${name}`);

  const head = el('header', 'tactics-dialog-head');
  const closeButton = el('button', 'tactics-dialog-close', '닫기');
  closeButton.type = 'button';
  head.append(el('h3', '', `기술 · ${name}`), closeButton);

  const intro = el(
    'p',
    'tactics-dialog-intro',
    '기술에 마우스를 올리거나 손가락으로 꾹 누르면 설명이 나옵니다.',
  );

  const list = el('div', 'moves-dialog-list');
  for (const id of moveIds) {
    const move = DATA.moves[id];
    if (!move) continue;
    const row = el('div', 'moves-dialog-row');
    row.tabIndex = 0;
    row.dataset.move = id;
    const type = el('span', 'moves-dialog-type', DATA.types[move.type]?.ko ?? move.type);
    type.style.background = DATA.types[move.type]?.color ?? '#666';
    const stats = el(
      'span',
      'moves-dialog-stats',
      `${move.category === 'Status' ? '—' : `위력 ${move.power}`} · 명중 ${move.accuracy ?? '—'} · PP ${move.pp}`,
    );
    row.append(
      type,
      el('strong', 'moves-dialog-name', move.ko),
      el('span', 'moves-dialog-cat', CATEGORY[move.category] ?? move.category),
      stats,
    );
    attachMoveTooltip(row, id, { longPress: true });
    list.append(row);
  }
  if (list.childElementCount === 0) list.append(el('p', 'tactics-dialog-intro', '배운 기술이 없습니다.'));

  panel.append(head, intro, list);
  overlay.append(panel);
  document.body.append(overlay);

  const close = (): void => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };
  closeButton.addEventListener('click', close);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
  document.addEventListener('keydown', onKey);
  closeButton.focus({ preventScroll: true });
}

/** 출전 카드의 [기술] 버튼. 누르면 그 개체가 배운 기술 팝업을 연다 */
export function movesButtonFor(mon: OwnedPokemon, name: string): HTMLButtonElement {
  const button = el('button', 'tactics-open moves-open', '기술');
  button.type = 'button';
  button.dataset.movesFor = mon.id;
  button.title = '배운 기술 보기';
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    openMovesDialog(name, mon.moves);
  });
  return button;
}
