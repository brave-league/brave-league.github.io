// 외출 > 사파리존: 맵 목록 창 (맵 10개, 가격 오름차순).
// - 카드: 미리보기(320×196 썸네일, 원본 4320×2640 은 받지 않는다. 잠긴 맵도 원래 색) · 이름 · 'n타입이 등장합니다.'
//   · '등장 포켓몬 수 n마리' · 입장 / 해금.
// - 가격 0 인 맵(야생의 들판)은 처음부터 열려 있고, 나머지는 돈으로 해금한다(확인창 → 돈 차감 → 저장).
// - 들어갔다 나오는 행동은 턴을 쓴다(나올 때 넘어간다) → 제목 앞 모래시계(battleLobby.ts turnCostIcon).
// - 판 그림은 로비와 같은 스카이 9조각(.sky-scene). 배치는 가로 5×2 격자 (세로 목록과 비교해 사용자가 골랐다).
// - 뒤로·Esc 로 닫는다.
import { DATA } from '../game/data';
import { ASSET_BASE } from '../assets/roster';
import {
  isSafariUnlocked,
  safariThumb,
  SAFARI_MAP_RULES,
  sortSafariMaps,
  type SafariMap,
} from '../app/safari';
import type { CareerSaveV1 } from '../shared/types';
import { safariSpawnCount } from '../app/safariUpgrades';
import { turnCostIcon } from './battleLobby';
import { el } from './dom';
import { confirmSky, skyButton, useSkyArt } from './skyDialog';
import './battleLobby.css';
import './safariLobby.css';

export interface SafariLobbyOptions {
  maps: SafariMap[];
  /** 지금 세이브 (돈·해금 상태) */
  career: CareerSaveV1;
  /** 해금: 돈을 내고 저장한 새 세이브를 돌려준다. 오류를 던지면 창에 보여 준다. */
  onUnlock: (map: SafariMap) => Promise<CareerSaveV1>;
  /** 입장: 사파리 화면을 연다 (턴은 퇴장할 때 쓴다). 성공하면 창이 닫힌다. */
  onEnter: (map: SafariMap) => Promise<void>;
  /** 업그레이드 팝업을 연다 */
  onUpgrade?: () => void;
  /** 뒤로·Esc 로 닫았을 때 (목장 입력 재개) */
  onClose: () => void;
}

/** 'n타입이 등장합니다.' (타입 둘이면 '불꽃·드래곤 타입이 등장합니다.') */
export function safariTypeText(map: SafariMap): string {
  const note = SAFARI_MAP_RULES[map.id]?.note;
  const types = map.types.includes('all')
    ? '모든 타입이 등장합니다.'
    : `${map.types.map((type) => DATA.types[type]?.ko ?? type).join('·')} 타입이 등장합니다.`;
  return note ? `${types} ${note}` : types;
}

const gold = (value: number): string => `${value.toLocaleString('ko-KR')}G`;

/** 받침이 있으면 '을', 없으면 '를' */
function object(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `${word}${hasFinal ? '을' : '를'}`;
}

export class SafariLobby {
  readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly options: SafariLobbyOptions;
  private career: CareerSaveV1;
  private busy = false;
  private error = '';
  private headingId = `safari-lobby-${Math.random().toString(36).slice(2, 8)}`;

  constructor(options: SafariLobbyOptions) {
    this.options = options;
    this.career = options.career;
    this.root = el('div', 'sky-scene-backdrop');
    useSkyArt(this.root);
    this.root.hidden = true;
    this.panel = el('section', 'sky-scene is-safari');
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-labelledby', this.headingId);
    this.root.append(this.panel);
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => event.stopPropagation());
    this.root.addEventListener('wheel', (event) => event.stopPropagation());
  }

  show(): void {
    if (this.root.isConnected) return;
    document.body.append(this.root);
    this.root.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
    this.render();
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  /** 입장한 뒤 닫는다 (onClose 를 부르지 않는다: 목장은 사파리 화면이 대신한다). */
  private dismiss(): void {
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape' || this.busy) return;
    // 확인창이 떠 있으면 그쪽이 Esc 를 받는다.
    if (document.querySelector('.sky-dialog-backdrop')) return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  setCareer(career: CareerSaveV1): void {
    this.career = career;
    this.render();
  }

  private render(): void {
    const scroll = this.panel.querySelector('.safari-list')?.scrollTop ?? 0;
    const head = el('header', 'sky-scene-head');
    head.append(el('p', 'sky-scene-kicker', '외출'));
    const title = el('h2', 'sky-scene-title safari-title');
    title.id = this.headingId;
    title.append(turnCostIcon(), el('span', '', '사파리존'));
    // 제목 줄 오른쪽에 보유 금액 (목록 자리를 넓히려고 한 줄에 둔다)
    const titleRow = el('div', 'safari-title-row');
    titleRow.append(title, el('p', 'safari-money', `보유 금액 ${gold(this.career.player.money)}`));
    head.append(titleRow);

    const list = el('div', 'safari-list');
    for (const map of sortSafariMaps(this.options.maps)) list.append(this.card(map));
    const body = el('div', 'sky-scene-body');
    body.append(list);
    if (this.error) body.append(el('p', 'sky-scene-error', this.error));

    const foot = el('footer', 'sky-scene-foot');
    const back = skyButton('뒤로');
    back.dataset.action = 'back';
    back.disabled = this.busy;
    back.addEventListener('click', () => this.close());
    if (this.options.onUpgrade) {
      const upgrade = skyButton('업그레이드');
      upgrade.dataset.action = 'upgrade';
      upgrade.disabled = this.busy;
      upgrade.addEventListener('click', () => this.options.onUpgrade?.());
      foot.append(upgrade);
    }
    foot.append(back);
    this.panel.replaceChildren(head, body, foot);
    list.scrollTop = scroll;
  }

  /** 타입은 아이콘 + 타입색 둥근 테두리 (2026-10-23, 아르바이트와 같은 UI). */
  private typeDescription(map: SafariMap): HTMLElement {
    const desc = el('span', 'safari-desc');
    const types = el('span', 'safari-types');
    if (map.types.includes('all')) {
      types.append(el('span', 'safari-type-pill is-all', '모든 타입'));
    } else {
      for (const type of map.types) {
        const info = DATA.types[type];
        const pill = el('span', 'safari-type-pill');
        pill.style.setProperty('--type-color', info?.color ?? '#8a86a0');
        const icon = document.createElement('img');
        icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
        icon.alt = '';
        icon.draggable = false;
        pill.append(icon, el('span', '', info?.ko ?? type));
        types.append(pill);
      }
    }
    desc.append(types);
    const note = SAFARI_MAP_RULES[map.id]?.note;
    desc.append(el('span', 'safari-desc-text', map.types.includes('all') ? '이 등장합니다.' : '타입이 등장합니다.'));
    if (note) desc.append(el('span', 'safari-rule', note));
    return desc;
  }

  private card(map: SafariMap): HTMLElement {
    const unlocked = isSafariUnlocked(this.career, map);
    // 챔피언의 들판(등급으로 열리는 맵)은 금색 테두리·배지로 야생의 들판(같은 그림)과 구분한다 (2026-10-29)
    const card = el('article', `safari-card${unlocked ? '' : ' is-locked'}${map.rank ? ' is-champion' : ''}`);
    card.dataset.map = map.id;
    const thumb = document.createElement('img');
    thumb.className = 'safari-thumb';
    thumb.src = safariThumb(map);
    thumb.alt = '';
    thumb.draggable = false;
    thumb.decoding = 'async';
    const text = el('div', 'safari-text');
    const name = el('strong', 'safari-name', map.name);
    if (map.rank) name.append(el('span', 'safari-badge', map.rank));
    text.append(
      name,
      this.typeDescription(map),
      el('span', 'safari-count', `등장 포켓몬 수 ${safariSpawnCount(this.career)}마리`),
    );
    const action = el('div', 'safari-action');
    if (unlocked) {
      const enter = skyButton('입장', 'is-primary');
      enter.dataset.action = 'enter';
      enter.disabled = this.busy;
      enter.addEventListener('click', () => void this.enter(map));
      action.append(enter);
    } else if (map.rank) {
      // 돈으로 못 연다: 그 등급이 되면 열린다
      action.append(el('span', 'safari-need', `${map.rank} 트레이너부터`));
    } else if (this.career.player.money >= map.price) {
      const unlock = skyButton(`해금 ${gold(map.price)}`);
      unlock.dataset.action = 'unlock';
      unlock.disabled = this.busy;
      unlock.addEventListener('click', () => void this.unlock(map));
      action.append(unlock);
    } else {
      // 돈이 모자라면 누를 수 없다.
      action.append(el('span', 'safari-need', `${gold(map.price)} 필요`));
    }
    card.append(thumb, text, action);
    return card;
  }

  private async unlock(map: SafariMap): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const ok = await confirmSky(`${object(map.name)} ${gold(map.price)}에 해금할까요?`, this.root);
    if (!ok) {
      this.busy = false;
      return;
    }
    this.error = '';
    try {
      this.career = await this.options.onUnlock(map);
    } catch (error) {
      console.error('사파리 맵을 해금하지 못했습니다', error);
      this.error = error instanceof Error ? error.message : '해금하지 못했습니다.';
    }
    this.busy = false;
    this.render();
  }

  private async enter(map: SafariMap): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.render();
    try {
      await this.options.onEnter(map);
      this.dismiss();
    } catch (error) {
      console.error('사파리존에 들어가지 못했습니다', error);
      this.busy = false;
      this.error = error instanceof Error ? error.message : '들어가지 못했습니다.';
      this.render();
    }
  }
}
