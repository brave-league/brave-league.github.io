// 탐험 귀환 팝업 (2026-10-24). 뉴스와 별개로 초상화를 가운데 두고 보상 아이콘·이름을 보여 준다.
import { itemIconEl } from '../assets/itemIcon';
import type { ItemGrade } from '../app/itemPrices';
import { sound } from '../app/sound';
import type { ExplorationKind } from '../shared/types';
import { DATA } from '../game/data';
import { explorationDef } from '../app/exploration';
import { el } from './dom';
import { itemGradeBadge } from './itemGradeBadge';
import './explorationReturnPopup.css';

export interface ExplorationReturnPopupOptions {
  monName: string;
  portrait: string | null;
  kind: ExplorationKind;
  itemId: string;
  grade: ItemGrade;
  /** 확정 보상 경험사탕 (2026-10-26) */
  candyId?: string;
  candyQty?: number;
  /** 함께 가져온 알 */
  egg: boolean;
  /** 빠른 발걸음으로 조기 귀환 */
  early: boolean;
  onClose: () => void;
}

function josa(word: string, withBatchim: string, withoutBatchim: string): string {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return withBatchim;
  return (code - 0xac00) % 28 > 0 ? withBatchim : withoutBatchim;
}

export class ExplorationReturnPopup {
  readonly root: HTMLElement;

  constructor(private readonly options: ExplorationReturnPopupOptions) {
    this.root = el('div', 'explore-return-overlay');
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '탐험 귀환');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      event.stopPropagation();
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  /** probe·디버그용 */
  state(): { monName: string; itemId: string; grade: string; egg: boolean; early: boolean } {
    return {
      monName: this.options.monName,
      itemId: this.options.itemId,
      grade: this.options.grade,
      egg: this.options.egg,
      early: this.options.early,
    };
  }

  show(): void {
    document.body.append(this.root);
    void sound.playSfx('exploration-return');
    window.addEventListener('keydown', this.onKey, true);
    this.root.querySelector<HTMLButtonElement>('[data-action="explore-return-done"]')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape' && event.code !== 'Enter' && event.code !== 'Space') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private render(): void {
    const item = DATA.items[this.options.itemId];
    const itemName = item?.ko ?? this.options.itemId;
    const level = explorationDef(this.options.kind);
    const panel = el('section', `explore-return-panel is-${this.options.grade}`);
    panel.dataset.grade = this.options.grade;

    const head = el('header', 'explore-return-head');
    head.append(
      el('span', 'explore-return-kicker', this.options.early ? '조기 귀환' : '탐험 귀환'),
      el('span', 'explore-return-place', level.place),
    );
    const close = el('button', 'explore-return-close', '×');
    close.type = 'button';
    close.dataset.action = 'explore-return-close';
    close.setAttribute('aria-label', '닫기');
    close.addEventListener('click', () => this.close());
    head.append(close);

    const portrait = el('div', 'explore-return-portrait');
    if (this.options.portrait) {
      const image = document.createElement('img');
      image.src = this.options.portrait;
      image.alt = '';
      image.draggable = false;
      portrait.append(image);
    } else {
      portrait.append(el('span', 'explore-return-portrait-empty', '?'));
    }

    const body = el('div', 'explore-return-body');
    body.append(
      portrait,
      el(
        'h2',
        'explore-return-title',
        this.options.early
          ? `${this.options.monName}${josa(this.options.monName, '이', '가')} 탐험에서 일찍 돌아왔다!`
          : `${this.options.monName}${josa(this.options.monName, '이', '가')} 탐험에서 돌아왔다!`,
      ),
      el(
        'p',
        'explore-return-lead',
        this.options.early ? `빠른 발걸음으로 ${level.ko}에서` : `${level.ko}에서`,
      ),
    );

    const reward = el('div', 'explore-return-reward');
    const icon = el('span', 'explore-return-item-icon');
    icon.append(itemIconEl(this.options.itemId));
    const copy = el('span', 'explore-return-item-copy');
    copy.append(itemGradeBadge(this.options.grade), el('strong', '', itemName));
    reward.append(icon, copy);
    body.append(reward, el('p', 'explore-return-tail', `${josa(itemName, '을', '를')} 가지고 왔다.`));
    if (this.options.candyId && (this.options.candyQty ?? 0) > 0) {
      const candyName = DATA.items[this.options.candyId]?.ko ?? this.options.candyId;
      const candyRow = el('div', 'explore-return-candy');
      const candyIcon = el('span', 'explore-return-candy-icon');
      candyIcon.append(itemIconEl(this.options.candyId));
      const candyCopy = el('span', 'explore-return-candy-copy');
      candyCopy.append(
        el('strong', '', `${candyName} ×${this.options.candyQty}`),
        el('span', '', '확정 보상 · 가방에서 포켓몬에게 사용하면 경험치를 얻는다.'),
      );
      candyRow.append(candyIcon, candyCopy);
      body.append(candyRow);
    }
    if (this.options.egg) {
      const eggRow = el('div', 'explore-return-egg');
      const eggIcon = el('span', 'explore-return-egg-icon');
      eggIcon.append(itemIconEl('egg'));
      const eggCopy = el('span', 'explore-return-egg-copy');
      eggCopy.append(el('strong', '', '포켓몬 알'), el('span', '', '함께 가져왔다! 부화장에서 부화시킬 수 있다.'));
      eggRow.append(eggIcon, eggCopy);
      body.append(eggRow);
    }

    const foot = el('footer', 'explore-return-foot');
    const done = el('button', 'explore-return-done', '확인');
    done.type = 'button';
    done.dataset.action = 'explore-return-done';
    done.addEventListener('click', () => this.close());
    foot.append(done);

    panel.append(head, body, foot);
    this.root.replaceChildren(panel);
  }
}
