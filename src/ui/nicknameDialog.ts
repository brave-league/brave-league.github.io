// 별명 짓기 창 (2026-10-29): 확인 창(skyDialog)과 같은 판에 입력칸 하나. 규칙은 src/app/nickname.ts.
// [확인] 입력한 별명(비우면 별명 없음) · [원래 이름] 별명 지우기 · [취소]/Esc/바깥 → 그대로.
import { NICKNAME_MAX } from '../app/nickname';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import './nicknameDialog.css';

/**
 * @returns 새 별명(문자열) · null(원래 이름으로) · undefined(취소)
 */
export function promptNickname(current: string | undefined, speciesKo: string): Promise<string | null | undefined> {
  return new Promise((resolve) => {
    const backdrop = el('div', 'sky-dialog-backdrop');
    useSkyArt(backdrop);
    const dialog = el('div', 'sky-dialog nickname-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'nickname-input';
    input.maxLength = NICKNAME_MAX;
    input.value = current ?? '';
    input.placeholder = speciesKo;
    input.setAttribute('aria-label', '별명');
    const count = el('span', 'nickname-count');
    const updateCount = (): void => {
      count.textContent = `${[...input.value].length}/${NICKNAME_MAX}`;
    };
    updateCount();
    input.addEventListener('input', updateCount);
    const field = el('div', 'nickname-field');
    field.append(input, count);
    const ok = skyButton('확인', 'is-yes');
    ok.dataset.answer = 'yes';
    const reset = skyButton('원래 이름', 'is-no');
    reset.dataset.answer = 'reset';
    const cancel = skyButton('취소', 'is-no');
    cancel.dataset.answer = 'no';
    const actions = el('div', 'sky-dialog-actions');
    actions.append(ok, reset, cancel);
    dialog.append(
      el('p', 'sky-dialog-message', '새 이름을 지어 주세요'),
      el('p', 'nickname-hint', `최대 ${NICKNAME_MAX}글자 · 비우면 원래 이름(${speciesKo})`),
      field,
      actions,
    );
    backdrop.append(dialog);
    let settled = false;
    const finish = (value: string | null | undefined): void => {
      if (settled) return;
      settled = true;
      window.removeEventListener('keydown', onKey, true);
      backdrop.remove();
      resolve(value);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish(undefined);
      } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        // 한글 조합 중 Enter 는 조합을 끝내는 데 쓴다
        if (event.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        finish(input.value);
      }
    };
    ok.addEventListener('click', () => finish(input.value));
    reset.addEventListener('click', () => finish(null));
    cancel.addEventListener('click', () => finish(undefined));
    backdrop.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      if (event.target === backdrop) finish(undefined);
    });
    window.addEventListener('keydown', onKey, true);
    document.body.append(backdrop);
    input.focus({ preventScroll: true });
    input.select();
  });
}
