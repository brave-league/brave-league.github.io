// 전투 튜토리얼의 이야기 대화창과 비차단 가이드 배너 (2026-10-25).
// 대화창은 시상식의 차콜+골드 메세지 창 스타일을 따르고, 배너는 클릭을 막지 않는다.
import { ASSET_BASE } from '../assets/roster';
import { el } from './dom';
import './tutorialDialog.css';

export interface TutorialDialogOptions {
  /** 페이지별 대사 줄 (페이지마다 한 번에 보여 주고 클릭으로 넘긴다) */
  pages: string[][];
  /** 대사창 오른쪽 위 캐릭터 그림 (assets 기준 경로) */
  image?: string;
  /** 대사창 왼쪽 위 이름표 */
  tag?: string;
  /** 마지막 페이지를 넘기면 불린다 */
  onDone: () => void;
  /** 배경을 더 어둡게 할지 (인트로는 지도가 보이게, 결과는 어둡게) */
  dark?: boolean;
}

export class TutorialDialog {
  readonly root = el('div', 'tutorial-dialog-overlay');
  private page = 0;
  private closed = false;

  constructor(private readonly options: TutorialDialogOptions) {
    this.root.classList.toggle('is-dark', Boolean(options.dark));
    this.root.addEventListener('click', () => this.advance());
    this.root.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.advance();
      }
    });
    this.render();
    document.body.append(this.root);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.root.remove();
  }

  private advance(): void {
    if (this.closed) return;
    this.page += 1;
    if (this.page >= this.options.pages.length) {
      this.close();
      this.options.onDone();
      return;
    }
    this.render();
  }

  private render(): void {
    const window = el('section', 'tutorial-dialog-window');
    window.setAttribute('role', 'dialog');
    window.setAttribute('aria-modal', 'true');
    if (this.options.tag) window.append(el('p', 'tutorial-dialog-tag', this.options.tag));
    if (this.options.image) {
      const image = document.createElement('img');
      image.className = 'tutorial-dialog-image';
      image.src = this.options.image.startsWith('http') || this.options.image.startsWith('data')
        ? this.options.image
        : `${ASSET_BASE}${this.options.image}`;
      image.alt = this.options.tag ?? '';
      image.draggable = false;
      window.append(image);
    }
    const lines = el('div', 'tutorial-dialog-lines');
    for (const line of this.options.pages[this.page] ?? []) {
      lines.append(el('p', 'tutorial-dialog-line', line));
    }
    // 아래를 보는 노란 삼각형: 눌러서 넘긴다는 표시 (2026-10-25 사용자 지시)
    window.append(lines, el('span', 'tutorial-dialog-next'));
    this.root.replaceChildren(window);
  }
}

/** 비차단 안내 배너: 화면 아래 중앙. 클릭을 막지 않고 단계가 끝나면 숨긴다. */
export class TutorialHint {
  readonly root = el('div', 'tutorial-hint');
  private readonly text = el('p', 'tutorial-hint-text');
  private readonly arrow = el('span', 'tutorial-hint-arrow');

  constructor() {
    this.root.append(this.arrow, this.text);
    this.root.hidden = true;
  }

  show(text: string, direction: 'up' | 'down' = 'up'): void {
    this.text.textContent = text;
    this.root.dataset.arrow = direction;
    this.root.hidden = false;
    if (!this.root.isConnected) document.body.append(this.root);
  }

  hide(): void {
    this.root.hidden = true;
  }

  remove(): void {
    this.root.remove();
  }
}
