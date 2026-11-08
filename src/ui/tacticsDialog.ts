// 출전 선택 화면(프리배틀·타이틀매치·친선전/리그)에서 쓰는 작전 팝업 (2026-10-25).
// 포켓몬 목록의 작전 편집과 같은 TACTIC_AXES 를 쓰고, 저장하면 부모 화면이 커리어에 반영한다.
import { DATA } from '../game/data';
import { AUTO_MEGA_OPTIONS, DEFAULT_TACTICS, TACTIC_AXES, normalizeTactics, tacticsLabel, type Tactics } from '../game/tactics';
import type { OwnedPokemon } from '../shared/types';
import { ASSET_BASE } from '../assets/roster';
import { el } from './dom';
import { applyMoveBoxSkin } from './movePanel';
import { attachMoveTooltip } from './moveTooltip';
import './tacticsDialog.css';

const AXIS_ORDER = ['range', 'moves', 'stance'] as const;

export interface TacticsDialogOptions {
  /** '작전 · 파이리' 처럼 보여 줄 이름 */
  name: string;
  value?: Partial<Tactics> | null;
  /** 배운 기술 id (시작 기술 고르기에 쓴다). 없으면 시작 기술 항목을 보여 주지 않는다 */
  moves?: string[];
  /** 저장 버튼. 실패하면 던지고 팝업에 오류를 보여 준다. */
  onSave: (tactics: Tactics) => Promise<void> | void;
}

/** 작전 팝업을 연다. 배경을 누르거나 Esc·취소를 누르면 저장하지 않고 닫힌다. */
export function openTacticsDialog(options: TacticsDialogOptions): void {
  let draft = normalizeTactics(options.value);
  let busy = false;
  const overlay = el('div', 'tactics-dialog');
  const panel = el('section', 'tactics-dialog-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', `작전 · ${options.name}`);

  const head = el('header', 'tactics-dialog-head');
  const closeButton = el('button', 'tactics-dialog-close', '취소');
  closeButton.type = 'button';
  head.append(el('h3', '', `작전 · ${options.name}`), closeButton);

  const intro = el(
    'p',
    'tactics-dialog-intro',
    '배틀 중 포켓몬이 어떻게 움직일지 정합니다. 능력치는 바뀌지 않고, 기술을 고르는 기준과 거리 두는 방식만 달라집니다.',
  );

  const buttons = new Map<string, HTMLButtonElement>();
  const hints = new Map<keyof Tactics, HTMLElement>();
  const groups: HTMLElement[] = [];
  for (const axis of AXIS_ORDER) {
    const { label, options: choices } = TACTIC_AXES[axis];
    const group = el('section', 'tactics-dialog-group');
    const optionsRow = el('div', 'tactics-dialog-options');
    optionsRow.setAttribute('role', 'group');
    optionsRow.setAttribute('aria-label', label);
    for (const choice of choices) {
      const button = el('button', 'tactics-dialog-option', choice.label);
      button.type = 'button';
      button.title = choice.hint;
      button.dataset.tactic = `${axis}:${choice.id}`;
      button.addEventListener('click', () => {
        (draft as Record<(typeof AXIS_ORDER)[number], string>)[axis] = choice.id;
        refresh();
      });
      buttons.set(`${axis}:${choice.id}`, button);
      optionsRow.append(button);
    }
    const hint = el('p', 'tactics-dialog-hint');
    hints.set(axis, hint);
    group.append(el('h4', '', label), optionsRow, hint);
    groups.push(group);
  }

  // 시작 기술 (2026-11-03 사용자): 배운 기술 중 배틀에서 처음 쓸 기술. 첫 시전에만 쓴다.
  const moveIds = (options.moves ?? []).filter((id) => DATA.moves[id]);
  // 지금 배운 기술에 없는 시작 기술(기술을 바꾼 뒤)은 맡김으로 본다
  if (draft.opener && !moveIds.includes(draft.opener)) draft.opener = null;
  const openerHint = el('p', 'tactics-dialog-hint');
  if (moveIds.length > 0) {
    const group = el('section', 'tactics-dialog-group');
    // 맡김은 다른 작전과 같은 일반 버튼, 기술 칸은 배틀 화면의 기술 버튼(기술박스 v3)과 같은 모양 (2026-11-03 사용자)
    const autoRow = el('div', 'tactics-dialog-options');
    const optionsRow = el('div', 'opener-boxes');
    optionsRow.setAttribute('role', 'group');
    optionsRow.setAttribute('aria-label', '시작 기술');
    for (const id of [null, ...moveIds]) {
      const move = id ? DATA.moves[id] : null;
      const button = el('button', move ? 'opener-box' : 'tactics-dialog-option', move ? '' : '맡김');
      button.type = 'button';
      if (move) {
        const type = applyMoveBoxSkin(button, move.type);
        const icon = el('img', 'opener-box-icon');
        icon.alt = '';
        icon.draggable = false;
        icon.src = `${ASSET_BASE}ui/brave/types/${type}.png`;
        button.append(icon, el('span', 'opener-box-name', move.ko), el('span', 'opener-box-pp', `${move.pp}/${move.pp}`));
        attachMoveTooltip(button, move.id);
      }
      button.dataset.tactic = `opener:${id ?? ''}`;
      button.addEventListener('click', () => {
        draft.opener = id;
        refresh();
      });
      buttons.set(`opener:${id ?? ''}`, button);
      (move ? optionsRow : autoRow).append(button);
    }
    group.append(el('h4', '', '시작 기술'), autoRow, optionsRow, openerHint);
    groups.push(group);
  }

  // 출전 시 자동 메가진화 (2026-11-08 사용자)
  const megaHint = el('p', 'tactics-dialog-hint');
  {
    const group = el('section', 'tactics-dialog-group');
    const optionsRow = el('div', 'tactics-dialog-options');
    optionsRow.setAttribute('role', 'group');
    optionsRow.setAttribute('aria-label', '메가진화');
    for (const choice of AUTO_MEGA_OPTIONS) {
      const button = el('button', 'tactics-dialog-option', choice.label);
      button.type = 'button';
      button.title = choice.hint;
      button.dataset.tactic = `autoMega:${choice.id}`;
      button.addEventListener('click', () => {
        draft.autoMega = choice.id;
        refresh();
      });
      buttons.set(`autoMega:${choice.id}`, button);
      optionsRow.append(button);
    }
    group.append(el('h4', '', '메가진화'), optionsRow, megaHint);
    groups.push(group);
  }

  const error = el('p', 'tactics-dialog-error');
  const foot = el('footer', 'tactics-dialog-foot');
  const reset = el('button', 'tactics-dialog-reset', '기본값으로');
  reset.type = 'button';
  reset.addEventListener('click', () => {
    draft = { ...DEFAULT_TACTICS };
    refresh();
  });
  const save = el('button', 'tactics-dialog-save', '저장');
  save.type = 'button';
  save.addEventListener('click', () => void submit());
  foot.append(reset, save);

  panel.append(head, intro, ...groups, error, foot);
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

  async function submit(): Promise<void> {
    if (busy) return;
    busy = true;
    save.disabled = true;
    save.textContent = '저장 중…';
    error.textContent = '';
    try {
      await options.onSave({ ...draft });
      close();
    } catch (cause) {
      busy = false;
      save.disabled = false;
      save.textContent = '저장';
      error.textContent = `저장하지 못했습니다: ${cause instanceof Error ? cause.message : String(cause)}`;
    }
  }

  function refresh(): void {
    for (const axis of AXIS_ORDER) {
      const chosen = draft[axis];
      for (const choice of TACTIC_AXES[axis].options) {
        const pressed = choice.id === chosen;
        const button = buttons.get(`${axis}:${choice.id}`);
        button?.setAttribute('aria-pressed', String(pressed));
        if (pressed) hints.get(axis)!.textContent = choice.hint;
      }
    }
    for (const id of [null, ...moveIds]) {
      buttons.get(`opener:${id ?? ''}`)?.setAttribute('aria-pressed', String(draft.opener === id));
    }
    for (const choice of AUTO_MEGA_OPTIONS) {
      const pressed = choice.id === draft.autoMega;
      buttons.get(`autoMega:${choice.id}`)?.setAttribute('aria-pressed', String(pressed));
      if (pressed) megaHint.textContent = choice.hint;
    }
    openerHint.textContent = draft.opener
      ? `배틀에서 처음 시전할 때 ${DATA.moves[draft.opener]?.ko ?? draft.opener}을(를) 씁니다. 그 뒤로는 작전대로 고릅니다 (지금 쓸 수 없거나 상대에게 통하지 않으면 건너뜁니다).`
      : '첫 기술도 그때그때 가장 이득인 기술을 고릅니다.';
    const summary = tacticsLabel(draft);
    panel.dataset.summary = summary;
  }

  refresh();
  buttons.get(`range:${draft.range}`)?.focus({ preventScroll: true });
}

/** 출전 카드 오른쪽에 붙는 [작전] 버튼. 저장하면 그 개체의 tactics 를 갱신한다. */
export function tacticsButtonFor(
  mon: OwnedPokemon,
  name: string,
  onChange: (monId: string, tactics: Tactics) => Promise<void>,
): HTMLButtonElement {
  const button = el('button', 'tactics-open', '작전');
  button.type = 'button';
  button.dataset.tacticsFor = mon.id;
  const refresh = (): void => {
    const summary = tacticsLabel(normalizeTactics(mon.tactics));
    button.title = summary ? `작전: ${summary} (클릭해서 변경)` : '작전: 기본 (클릭해서 변경)';
  };
  refresh();
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    openTacticsDialog({
      name,
      value: mon.tactics,
      moves: mon.moves,
      onSave: async (tactics) => {
        await onChange(mon.id, tactics);
        mon.tactics = tactics;
        refresh();
      },
    });
  });
  return button;
}
