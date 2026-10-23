// 첫 시작 캐릭터 선택 (2026-10-23): 로그인 배경 위에서 남주/여주 전신도트를 골라 프로필을 정한다.
// 그림을 누르면 그 캐릭터만 가운데에 보이고 예/아니오 확인 → 예면 스타팅 선택으로.
import { ASSET_BASE } from '../assets/roster';
import { el } from './dom';
import './characterSelectScreen.css';

export type PlayerCharacter = 'male' | 'female';

export interface CharacterSelectOptions {
  onDone: (character: PlayerCharacter) => void | Promise<void>;
}

export class CharacterSelectScreen {
  readonly root: HTMLElement;
  private phase: 'choose' | 'confirm' = 'choose';
  private picked: PlayerCharacter = 'male';
  private busy = false;

  constructor(private readonly options: CharacterSelectOptions) {
    this.root = el('div', 'character-select');
    this.root.style.backgroundImage = `url("${ASSET_BASE}ui/brave/login.png")`;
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
    } else {
      const title = el('h1', 'character-title is-confirm', '이쪽을 선택하시겠습니까?');
      const figure = el('div', 'character-confirm-figure');
      const img = document.createElement('img');
      img.src = this.fullUrl(this.picked);
      img.alt = this.picked === 'male' ? '남주 캐릭터' : '여주 캐릭터';
      img.draggable = false;
      figure.append(img);
      const actions = el('div', 'character-confirm-actions');
      const yes = el('button', 'character-answer is-yes', '예');
      yes.type = 'button';
      yes.dataset.answer = 'yes';
      yes.disabled = this.busy;
      yes.addEventListener('click', () => void this.confirm());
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
    }
    this.root.replaceChildren(stage);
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

  private async confirm(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.render();
    try {
      await this.options.onDone(this.picked);
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private fullUrl(character: PlayerCharacter): string {
    return `${ASSET_BASE}ui/character/${character}-full.png`;
  }
}

export function characterPortraitUrl(character: PlayerCharacter): string {
  return `${ASSET_BASE}ui/character/${character}-portrait.png`;
}
