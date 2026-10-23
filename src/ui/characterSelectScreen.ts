// 첫 시작 캐릭터 선택 (2026-10-23): 로그인 배경 위에서 남주/여주 전신도트를 골라 프로필을 정한다.
// 그림을 누르면 그 캐릭터만 가운데에 보이고 예/아니오 확인 → 이름 입력 → 이름 확인 → 스타팅 선택으로.
import { ASSET_BASE } from '../assets/roster';
import { el } from './dom';
import './characterSelectScreen.css';

export type PlayerCharacter = 'male' | 'female';

export interface CharacterSelectOptions {
  /** 로그인 프로필 이름이 있으면 이름 칸에 미리 채운다 */
  defaultName?: string;
  onDone: (character: PlayerCharacter, name: string) => void | Promise<void>;
}

export class CharacterSelectScreen {
  readonly root: HTMLElement;
  private phase: 'choose' | 'confirm' | 'name' | 'name-confirm' = 'choose';
  private picked: PlayerCharacter = 'male';
  private name = '';
  private busy = false;

  constructor(private readonly options: CharacterSelectOptions) {
    this.root = el('div', 'character-select');
    this.root.style.backgroundImage = `url("${ASSET_BASE}ui/brave/login.png")`;
    this.name = (options.defaultName ?? '').trim();
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '당신은 어느 쪽?');
    this.render();
    document.body.append(this.root);
  }

  close(): void {
    this.root.remove();
  }

  private render(): void {
    const stage = el('div', 'character-stage');
    if (this.phase === 'choose') {
      const title = el('h1', 'character-title', '당신은 어느 쪽?');
      const choices = el('div', 'character-choices');
      choices.append(this.choiceButton('male'), this.choiceButton('female'));
      const hint = el('p', 'character-hint', '캐릭터 그림을 눌러 선택하세요');
      stage.append(title, choices, hint);
    } else if (this.phase === 'confirm') {
      const title = el('h1', 'character-title is-confirm', '이쪽을 선택하시겠습니까?');
      const figure = el('div', 'character-confirm-figure');
      figure.append(this.fullImage(this.picked));
      const actions = el('div', 'character-confirm-actions');
      const yes = el('button', 'character-answer is-yes', '예');
      yes.type = 'button';
      yes.dataset.answer = 'yes';
      yes.disabled = this.busy;
      yes.addEventListener('click', () => {
        this.phase = 'name';
        this.render();
      });
      const no = el('button', 'character-answer is-no', '아니오');
      no.type = 'button';
      no.dataset.answer = 'no';
      no.disabled = this.busy;
      no.addEventListener('click', () => {
        if (this.busy) return;
        this.phase = 'choose';
        this.render();
      });
      actions.append(yes, no);
      stage.append(title, figure, actions);
    } else if (this.phase === 'name') {
      const title = el('h1', 'character-title', '당신의 이름은?');
      const box = el('div', 'character-name-box');
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'character-name-input';
      input.maxLength = 12;
      input.placeholder = '이름을 입력하세요';
      input.value = this.name;
      input.setAttribute('aria-label', '당신의 이름');
      input.addEventListener('input', () => {
        this.name = input.value;
        next.disabled = this.name.trim().length === 0;
      });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          this.submitName();
        }
      });
      const next = el('button', 'character-name-next', '확인');
      next.type = 'button';
      next.disabled = this.name.trim().length === 0;
      next.addEventListener('click', () => this.submitName());
      box.append(input, next);
      stage.append(title, box);
      requestAnimationFrame(() => {
        input.focus({ preventScroll: true });
        input.setSelectionRange(input.value.length, input.value.length);
      });
    } else {
      const title = el('h1', 'character-title', '이 이름이 맞습니까?');
      const name = el('p', 'character-name-display', this.name.trim());
      const actions = el('div', 'character-confirm-actions');
      const yes = el('button', 'character-answer is-yes', '예');
      yes.type = 'button';
      yes.dataset.answer = 'yes';
      yes.disabled = this.busy;
      yes.addEventListener('click', () => void this.finish());
      const no = el('button', 'character-answer is-no', '아니오');
      no.type = 'button';
      no.dataset.answer = 'no';
      no.disabled = this.busy;
      no.addEventListener('click', () => {
        if (this.busy) return;
        this.phase = 'name';
        this.render();
      });
      actions.append(yes, no);
      stage.append(title, name, actions);
    }
    this.root.replaceChildren(stage);
  }

  private submitName(): void {
    if (this.name.trim().length === 0) return;
    this.name = this.name.trim();
    this.phase = 'name-confirm';
    this.render();
  }

  private async finish(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.render();
    try {
      await this.options.onDone(this.picked, this.name.trim());
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private fullImage(character: PlayerCharacter): HTMLImageElement {
    const img = document.createElement('img');
    img.src = this.fullUrl(character);
    img.alt = character === 'male' ? '남주 캐릭터' : '여주 캐릭터';
    img.draggable = false;
    return img;
  }

  /** 선택 단계: 버튼 테두리 없이 전신도트만 보이는 그림 버튼 */
  private choiceButton(character: PlayerCharacter): HTMLButtonElement {
    const button = el('button', `character-choice is-${character}`);
    button.type = 'button';
    button.dataset.character = character;
    button.setAttribute('aria-label', character === 'male' ? '남주 캐릭터 선택' : '여주 캐릭터 선택');
    const img = document.createElement('img');
    img.src = this.fullUrl(character);
    img.alt = '';
    img.draggable = false;
    button.append(img);
    button.addEventListener('click', () => {
      this.picked = character;
      this.phase = 'confirm';
      this.render();
    });
    return button;
  }

  private fullUrl(character: PlayerCharacter): string {
    return `${ASSET_BASE}ui/character/${character}-full.png`;
  }
}

export function characterPortraitUrl(character: PlayerCharacter): string {
  return `${ASSET_BASE}ui/character/${character}-portrait.png`;
}
