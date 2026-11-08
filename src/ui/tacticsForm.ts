// 포켓몬 목록의 작전 편집 폼 (2026-10-25).
// 개발 모드 선택 화면의 작전 탭과 같은 TACTIC_AXES 를 쓴다. 버튼을 누르면 초안만 바뀌고,
// [저장]을 눌렀을 때 PokemonListScreen 이 세이브에 반영한다.
import { AUTO_MEGA_OPTIONS, DEFAULT_TACTICS, TACTIC_AXES, normalizeTactics, type Tactics } from '../game/tactics';
import { el } from './dom';

const AXIS_ORDER = ['range', 'moves', 'stance'] as const;

export class TacticsForm {
  readonly root = el('div', 'pl-tactics-form');
  private draft: Tactics;
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly hints = new Map<keyof Tactics, HTMLElement>();
  private readonly megaHint = el('p', 'pl-tactic-hint');

  constructor(value?: Partial<Tactics> | null) {
    this.draft = normalizeTactics(value);
    this.build();
  }

  /** 지금 고른 작전 (복사본) */
  value(): Tactics {
    return { ...this.draft };
  }

  /** 세 축을 모두 기본값으로 되돌린다 (아직 저장 전) */
  reset(): void {
    this.draft = { ...DEFAULT_TACTICS };
    this.refresh();
  }

  private build(): void {
    this.root.append(
      el(
        'p',
        'pl-tactics-intro',
        '배틀 중 포켓몬이 어떻게 움직일지 정합니다. 능력치는 바뀌지 않고, 기술을 고르는 기준과 거리 두는 방식만 달라집니다.',
      ),
    );
    for (const axis of AXIS_ORDER) {
      const { label, options } = TACTIC_AXES[axis];
      const group = el('section', 'pl-tactic-group');
      const buttons = el('div', 'pl-tactic-options');
      buttons.setAttribute('role', 'group');
      buttons.setAttribute('aria-label', label);
      for (const option of options) {
        const button = el('button', 'pl-tactic-option', option.label);
        button.type = 'button';
        button.title = option.hint;
        button.dataset.tactic = `${axis}:${option.id}`;
        button.addEventListener('click', () => {
          (this.draft as Record<(typeof AXIS_ORDER)[number], string>)[axis] = option.id;
          this.refresh();
        });
        this.buttons.set(`${axis}:${option.id}`, button);
        buttons.append(button);
      }
      const hint = el('p', 'pl-tactic-hint');
      this.hints.set(axis, hint);
      group.append(el('h4', 'pl-tactic-label', label), buttons, hint);
      this.root.append(group);
    }
    // 출전 시 자동 메가진화 (2026-11-08 사용자)
    const group = el('section', 'pl-tactic-group');
    const buttons = el('div', 'pl-tactic-options');
    buttons.setAttribute('role', 'group');
    buttons.setAttribute('aria-label', '메가진화');
    for (const option of AUTO_MEGA_OPTIONS) {
      const button = el('button', 'pl-tactic-option', option.label);
      button.type = 'button';
      button.title = option.hint;
      button.dataset.tactic = `autoMega:${option.id}`;
      button.addEventListener('click', () => {
        this.draft.autoMega = option.id;
        this.refresh();
      });
      this.buttons.set(`autoMega:${option.id}`, button);
      buttons.append(button);
    }
    group.append(el('h4', 'pl-tactic-label', '메가진화'), buttons, this.megaHint);
    this.root.append(group);
    this.refresh();
  }

  private refresh(): void {
    for (const axis of AXIS_ORDER) {
      const chosen = this.draft[axis];
      for (const option of TACTIC_AXES[axis].options) {
        const pressed = option.id === chosen;
        const button = this.buttons.get(`${axis}:${option.id}`);
        button?.setAttribute('aria-pressed', String(pressed));
        if (pressed) this.hints.get(axis)!.textContent = option.hint;
      }
    }
    for (const option of AUTO_MEGA_OPTIONS) {
      const pressed = option.id === this.draft.autoMega;
      this.buttons.get(`autoMega:${option.id}`)?.setAttribute('aria-pressed', String(pressed));
      if (pressed) this.megaHint.textContent = option.hint;
    }
  }
}
