// 트레이너 승급 팝업 (2026-10-24): 시상식이 끝난 뒤 홈에서 표시.
import { sound } from '../app/sound';
import { RANK_TABLE, rankOf } from '../app/ranks';
import { el } from './dom';
import './promotionPopup.css';

export interface PromotionData {
  previousRank: string;
  rank: string;
  capacity: number;
  levelCap: number;
  /** 새로 열린 프리배틀 ('중급'·'마스터' 등, src/app/freeBattle.ts freeBattleUnlockedBy) */
  unlockedGroup: string | null;
  portrait: string | null;
  champion: boolean;
}

export class PromotionPopup {
  readonly root = el('div', 'promotion-popup-overlay');

  constructor(
    private readonly data: PromotionData,
    private readonly onClose: () => void,
  ) {
    this.render();
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    window.addEventListener('keydown', this.onKey, true);
  }

  state(): PromotionData & { title: string } {
    return { ...this.data, title: this.title() };
  }

  show(): void {
    document.body.append(this.root);
    void sound.playSfx('promotion');
    this.root.querySelector<HTMLButtonElement>('[data-action="promotion-done"]')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Enter' && event.code !== 'Space' && event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private title(): string {
    return this.data.champion ? '당신은 이제 챔피언이다!' : `${this.data.rank} 트레이너로 승급했다!`;
  }

  private render(): void {
    const panel = el('section', `promotion-popup-panel${this.data.champion ? ' is-champion' : ''}`);
    const badge = el('span', 'promotion-popup-badge', this.data.champion ? 'CHAMPION' : 'RANK UP');
    const portrait = el('div', 'promotion-popup-portrait');
    if (this.data.portrait) {
      const image = document.createElement('img');
      image.src = this.data.portrait;
      image.alt = '';
      image.draggable = false;
      portrait.append(image);
    } else {
      portrait.append(el('span', 'promotion-popup-empty', '?'));
    }
    const title = el('h2', 'promotion-popup-title', this.title());
    const body = el('div', 'promotion-popup-body');
    if (this.data.champion) {
      body.append(
        el('p', 'promotion-popup-line', `• 포켓몬의 레벨 제한이 Lv.${this.data.levelCap}까지 상승했다!`),
        el('p', 'promotion-popup-line', `• 사파리존에 Lv.${RANK_TABLE[rankOf(this.data.rank)].safariMax}까지의 포켓몬이 등장한다!`),
        // 챔피언 배틀 해금 (2026-10-28)
        ...(this.data.unlockedGroup ? [el('p', 'promotion-popup-line', `• 프리배틀에서 ${this.data.unlockedGroup}배틀이 해금됐다!`)] : []),
        // 사파리존 챔피언의 들판 (2026-10-29 사용자)
        el('p', 'promotion-popup-line', "• 사파리존의 '챔피언의 들판'이 해금되었다!"),
        el('p', 'promotion-popup-special', '앞으로도 목표를 향해 달려나가자!'),
      );
    } else {
      body.append(
        el('p', 'promotion-popup-line', `• 포켓몬의 레벨 제한이 Lv.${this.data.levelCap}까지 상승했다!`),
        el('p', 'promotion-popup-line', `• 목장 수용가능 포켓몬이 ${this.data.capacity}마리로 늘어났다!`),
        el('p', 'promotion-popup-line', '• 목장의 땅이 더 커졌다!'),
        // 사파리 야생 레벨 상한 (2026-10-27)
        el('p', 'promotion-popup-line', `• 사파리존에 Lv.${RANK_TABLE[rankOf(this.data.rank)].safariMax}까지의 포켓몬이 등장한다!`),
      );
      if (this.data.unlockedGroup) {
        body.append(el('p', 'promotion-popup-line', `• 프리배틀에서 ${this.data.unlockedGroup}배틀이 해금됐다!`));
      }
      // 브레이브부터 사파리에 전설류가 나온다 (2026-10-27, src/app/safari.ts safariSpecialUnlocked)
      if (this.data.rank === '브레이브') {
        body.append(el('p', 'promotion-popup-line', '• 이제 사파리존에서 전설/환상/울트라비스트 포켓몬이 출현합니다!'));
      }
    }
    const done = el('button', 'promotion-popup-done', '확인');
    done.type = 'button';
    done.dataset.action = 'promotion-done';
    done.addEventListener('click', () => this.close());
    panel.append(badge, portrait, title, body, done);
    this.root.replaceChildren(panel);
  }
}
