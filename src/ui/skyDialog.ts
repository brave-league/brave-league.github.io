// 스카이 UI 확인창 (홈 스카이 메뉴와 같은 그림, CSS 는 skyDialog.css).
// 화면을 어둡게 덮고 가운데 판에 글과 YES / NO 버튼을 띄운다. Esc·바깥 클릭은 NO, Enter 는 포커스된 버튼.
import { el } from './dom';
import { useSkyArt } from './skyArt';
import './skyDialog.css';

export { useSkyArt };

/** 스카이 그림 버튼 하나 */
export function skyButton(label: string, className = ''): HTMLButtonElement {
  const button = el('button', `sky-button ${className}`.trim(), label);
  button.type = 'button';
  return button;
}

/**
 * YES / NO 확인창을 띄우고 고른 답을 돌려준다.
 * @param message 판에 적을 글 (\n 으로 줄을 나눈다)
 * @param parent 덮을 화면 (기본 body)
 */
export function confirmSky(
  message: string,
  parent: HTMLElement = document.body,
  labels: { yes?: string; no?: string } = {},
  signal?: AbortSignal,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const backdrop = el('div', 'sky-dialog-backdrop');
    useSkyArt(backdrop);
    const dialog = el('div', 'sky-dialog');
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    const text = el('p', 'sky-dialog-message', message);
    const yes = skyButton(labels.yes ?? 'YES', 'is-yes');
    const no = skyButton(labels.no ?? 'NO', 'is-no');
    yes.dataset.answer = 'yes';
    no.dataset.answer = 'no';
    const actions = el('div', 'sky-dialog-actions');
    actions.append(yes, no);
    dialog.append(text, actions);
    backdrop.append(dialog);

    let settled = false;
    const onAbort = (): void => finish(false);
    const finish = (answer: boolean): void => {
      if (settled) return;
      settled = true;
      window.removeEventListener('keydown', onKey, true);
      signal?.removeEventListener('abort', onAbort);
      backdrop.remove();
      resolve(answer);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.code !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    };
    yes.addEventListener('click', () => finish(true));
    no.addEventListener('click', () => finish(false));
    // 판 바깥(어두운 곳)을 누르면 NO
    backdrop.addEventListener('pointerdown', (event) => {
      if (event.target === backdrop) finish(false);
    });
    window.addEventListener('keydown', onKey, true);
    signal?.addEventListener('abort', onAbort, { once: true });
    parent.append(backdrop);
    yes.focus({ preventScroll: true });
  });
}

/**
 * 확인 버튼 하나짜리 알림창 (2026-10-26: 가방 소모품 사용 결과).
 * Esc·Enter·바깥 클릭·확인 모두 닫는다. icon 을 주면 글 위에 그린다.
 */
export function alertSky(
  message: string | Node,
  parent: HTMLElement = document.body,
  options: { label?: string; icon?: HTMLElement } = {},
): Promise<void> {
  return new Promise((resolve) => {
    const backdrop = el('div', 'sky-dialog-backdrop');
    useSkyArt(backdrop);
    const dialog = el('div', 'sky-dialog is-alert');
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    if (options.icon) {
      const icon = el('div', 'sky-dialog-icon');
      icon.append(options.icon);
      dialog.append(icon);
    }
    const ok = skyButton(options.label ?? '확인', 'is-yes');
    ok.dataset.answer = 'ok';
    const actions = el('div', 'sky-dialog-actions');
    actions.append(ok);
    const text = el('p', 'sky-dialog-message');
    // 요소를 넘기면 그대로 넣는다 (2026-10-31: 연구소 성격 결과의 색 글씨)
    if (typeof message === 'string') text.textContent = message;
    else text.append(message);
    dialog.append(text, actions);
    backdrop.append(dialog);
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      window.removeEventListener('keydown', onKey, true);
      backdrop.remove();
      resolve();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.code !== 'Escape' && event.code !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    };
    ok.addEventListener('click', finish);
    backdrop.addEventListener('pointerdown', (event) => {
      if (event.target === backdrop) finish();
    });
    window.addEventListener('keydown', onKey, true);
    parent.append(backdrop);
    ok.focus({ preventScroll: true });
  });
}
