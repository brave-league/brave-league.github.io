// 플레이어 목장 오른쪽 세로 알림 아이콘 (별 = 진화할 수 있는 포켓몬, 전구 = 새 기술이 있는 포켓몬).
// - 해당하는 포켓몬이 한 마리라도 있으면 그 아이콘이 뜨고, 숫자는 마릿수다.
// - 아이콘을 누르면 왼쪽으로 목록이 펼쳐지고, 포켓몬을 누르면 그 알림 창(진화/기술 습득)이 열린다.
// - 말풍선에서 '나중에'를 누른 알림도 여기에는 남는다 (목록에 '나중에' 표시).
// 크기는 1280×720 화면 px (말풍선과 달리 지도 밖 화면에 붙어 있어 줌과 무관하다).
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import type { OwnedPokemon, PokemonNoticeKind } from '../shared/types';
import { el } from './dom';
import { useSkyArt } from './skyDialog';
import { injuryDef, injuriesOf } from '../app/fatigue';

/** 탐험 나간 포켓몬 (오른쪽 아이콘에 초상화, 누르면 남은 일수 팝업, 2026-10-26) */
export interface HomeExploring {
  owned: OwnedPokemon;
  entry: RosterEntry;
  daysLeft: number;
}

export interface HomeAlertItem {
  kind: PokemonNoticeKind;
  owned: OwnedPokemon;
  entry: RosterEntry;
  /** evolve: 진화할 종 */
  target?: RosterEntry | null;
  /** 말풍선에서 '나중에'를 눌렀다 */
  snoozed: boolean;
}

const KINDS: { kind: PokemonNoticeKind; icon: string; title: string }[] = [
  { kind: 'evolve', icon: 'star', title: '진화할 수 있는 포켓몬' },
  { kind: 'learn', icon: 'lightbulb', title: '새 기술을 배울 수 있는 포켓몬' },
  { kind: 'injury', icon: 'bandage', title: '부상당한 포켓몬' },
];

export class HomeAlerts {
  private readonly dock: HTMLElement;
  private readonly buttons = new Map<PokemonNoticeKind, HTMLButtonElement>();
  private readonly list: HTMLElement;
  private items: HomeAlertItem[] = [];
  private openKind: PokemonNoticeKind | null = null;
  /** 탐험 나간 포켓몬마다 초상화 아이콘 하나 (동료 모집으로 여러 마리, 2026-10-26) */
  private readonly exploreWrap: HTMLElement;
  private exploreKey = '';

  constructor(
    parent: HTMLElement,
    private readonly onPick: (kind: PokemonNoticeKind, owned: OwnedPokemon) => void,
    private readonly onExploring?: (exploring: HomeExploring) => void,
  ) {
    this.dock = el('div', 'home-alerts');
    useSkyArt(this.dock);
    this.dock.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.dock.addEventListener('wheel', (event) => event.stopPropagation());
    for (const { kind, icon, title } of KINDS) {
      const button = el('button', `sky-button home-alert-button is-${kind}`);
      button.type = 'button';
      button.dataset.alert = kind;
      button.setAttribute('aria-label', title);
      button.setAttribute('aria-expanded', 'false');
      button.hidden = true;
      const img = document.createElement('img');
      img.className = 'home-alert-icon';
      img.src = `${ASSET_BASE}ui/icons/${icon}.webp`;
      img.alt = '';
      img.draggable = false;
      button.append(img, el('span', 'home-alert-count', '0'));
      button.addEventListener('click', () => this.toggle(kind));
      this.buttons.set(kind, button);
      this.dock.append(button);
    }
    // 탐험 중: 아이콘 대신 그 포켓몬 초상화 (마리마다 하나)
    this.exploreWrap = el('div', 'home-alerts-explore');
    this.dock.append(this.exploreWrap);
    this.list = el('section', 'home-alerts-list');
    this.list.hidden = true;
    this.list.setAttribute('role', 'dialog');
    this.dock.append(this.list);
    parent.append(this.dock);
  }

  /** 지금 걸려 있는 알림 전체로 아이콘·숫자·열린 목록을 고친다. */
  update(items: HomeAlertItem[]): void {
    this.items = items;
    for (const { kind } of KINDS) {
      const count = items.filter((item) => item.kind === kind).length;
      const button = this.buttons.get(kind)!;
      button.hidden = count === 0;
      button.querySelector('.home-alert-count')!.textContent = count > 9 ? '9+' : String(count);
    }
    if (this.openKind) {
      if (items.some((item) => item.kind === this.openKind)) this.renderList();
      else this.close();
    }
  }

  /** 탐험 나간 포켓몬들 (비면 아이콘이 없다) */
  setExploring(list: HomeExploring[]): void {
    const key = list.map((item) => `${item.owned.id}:${item.owned.speciesKey}:${item.daysLeft}`).join('|');
    if (key === this.exploreKey) return;
    this.exploreKey = key;
    this.exploreWrap.replaceChildren(
      ...list.map((exploring) => {
        const button = el('button', 'sky-button home-alert-button is-explore');
        button.type = 'button';
        button.dataset.alert = 'explore';
        button.dataset.mon = exploring.owned.id;
        const face = document.createElement('img');
        face.className = 'home-alert-face';
        face.alt = '';
        face.draggable = false;
        face.src = portraitUrl(exploring.entry, exploring.owned.shiny, exploring.owned.gender === 'female');
        button.append(face);
        const name = exploring.owned.nickname || exploring.entry.ko;
        button.title = `${name} 탐험 중 (남은 일수: ${exploring.daysLeft})`;
        button.setAttribute('aria-label', button.title);
        button.addEventListener('click', () => {
          this.close();
          this.onExploring?.(exploring);
        });
        return button;
      }),
    );
  }

  close(): void {
    if (!this.openKind) return;
    this.buttons.get(this.openKind)?.setAttribute('aria-expanded', 'false');
    this.openKind = null;
    this.list.hidden = true;
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('pointerdown', this.onOutside, true);
  }

  private toggle(kind: PokemonNoticeKind): void {
    if (this.openKind === kind) {
      this.close();
      return;
    }
    this.close();
    this.openKind = kind;
    this.buttons.get(kind)?.setAttribute('aria-expanded', 'true');
    this.renderList();
    this.list.hidden = false;
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('pointerdown', this.onOutside, true);
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private onOutside = (event: PointerEvent): void => {
    if (!this.dock.contains(event.target as Node)) this.close();
  };

  private renderList(): void {
    const kind = this.openKind;
    if (!kind) return;
    const meta = KINDS.find((item) => item.kind === kind)!;
    // 먼저 생긴 알림부터 (말풍선에 떠 있는 것과 '나중에' 한 것을 함께)
    const rows = this.items
      .filter((item) => item.kind === kind)
      .sort((a, b) => (a.owned.notices?.[kind]?.at ?? 0) - (b.owned.notices?.[kind]?.at ?? 0));
    const head = el('h3', 'home-alerts-title', meta.title);
    const body = el('div', 'home-alerts-rows');
    for (const item of rows) {
      const row = el('button', 'home-alerts-row');
      row.type = 'button';
      row.dataset.mon = item.owned.id;
      const face = el('span', 'home-alerts-face');
      const img = document.createElement('img');
      img.src = portraitUrl(item.entry, item.owned.shiny, item.owned.gender === 'female');
      img.alt = '';
      img.draggable = false;
      face.append(img);
      const text = el('span', 'home-alerts-text');
      text.append(
        el('strong', 'home-alerts-name', `${item.owned.nickname || item.entry.ko} Lv.${item.owned.level}`),
        el(
          'span',
          'home-alerts-detail',
          kind === 'evolve'
            ? '진화할 수 있다!'
            : kind === 'injury'
              ? injuriesOf(item.owned).map((type) => injuryDef(type).ko).join(' · ')
              : `새 기술 ${(item.owned.pendingMoves ?? []).length}개`,
        ),
      );
      row.append(face, text);
      if (item.snoozed) row.append(el('span', 'home-alerts-later', '나중에'));
      row.addEventListener('click', () => {
        this.close();
        this.onPick(kind, item.owned);
      });
      body.append(row);
    }
    this.list.replaceChildren(head, body);
  }
}
