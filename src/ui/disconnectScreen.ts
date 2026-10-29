// 끊김 화면 (2026-10-29 동시 실행 방지, src/app/playSession.ts).
// 다른 기기(창)가 이 세이브로 들어왔거나 그 사이 저장해, 이 화면은 더 저장하지 않는다.
// 게임을 덮고 [새로고침] 만 둔다 — 닫을 수 없다 (계속 진행해도 저장되지 않아 헷갈리지 않게).
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import './disconnectScreen.css';

let shown = false;

export function showDisconnected(message: string): void {
  if (shown) return;
  shown = true;
  const backdrop = el('div', 'sky-dialog-backdrop disconnect-backdrop');
  useSkyArt(backdrop);
  const dialog = el('div', 'sky-dialog is-alert');
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-modal', 'true');
  const reload = skyButton('새로고침', 'is-yes');
  reload.dataset.action = 'disconnect-reload';
  reload.addEventListener('click', () => window.location.reload());
  const actions = el('div', 'sky-dialog-actions');
  actions.append(reload);
  dialog.append(el('p', 'sky-dialog-message', message), actions);
  backdrop.append(dialog);
  // 뒤의 게임으로 클릭·키가 가지 않게 막는다 (브라우저 새로고침 키는 그대로)
  backdrop.addEventListener('pointerdown', (event) => event.stopPropagation());
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r')) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Enter') window.location.reload();
    },
    true,
  );
  document.body.append(backdrop);
  reload.focus({ preventScroll: true });
}
