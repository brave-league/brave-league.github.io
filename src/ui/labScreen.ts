// 훈련 > 연구소 (2026-10-26, 규칙 src/app/lab.ts). 탐험과 같은 세로 카드 화면.
// 카드(특성 변경 3,000G / 성격 변경 500G / 개체값 상승 10,000G) → 목장 포켓몬 고르기 → (개체값이면 능력치 고르기) → 확인 → 결과 팝업. 턴은 쓰지 않는다.
import { ranchOrder } from '../app/career';
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import { abilityName, IV_MAX, ivOf, LAB_PRICES, labBlockReason, natureName, STAT_KO, type LabService } from '../app/lab';
import { NATURES, STAT_KEYS, type StatKey } from '../game/build';
import type { CareerSaveV1 } from '../shared/types';
import { el } from './dom';
import { alertSky, confirmSky, skyButton, useSkyArt } from './skyDialog';
import './choiceCards.css';
import './explorationHub.css';
import './labScreen.css';

interface LabCard {
  id: LabService;
  ko: string;
  desc: string;
  art: string;
}

const CARDS: LabCard[] = [
  { id: 'ability', ko: '특성 변경', desc: '특성을 랜덤으로 변경합니다.', art: 'ability.webp' },
  { id: 'nature', ko: '성격 변경', desc: '성격을 랜덤으로 변경합니다.', art: 'nature.webp' },
  { id: 'iv', ko: '개체값 상승', desc: '개체값 하나를 최대(V)로 올립니다.', art: 'iv.webp' },
];

export interface LabScreenOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  /** 돈을 내고 바꾼다. 바뀐 세이브와 전·후 이름을 돌려준다 (못 하면 오류) */
  onUse: (service: LabService, monId: string, stat?: StatKey) => Promise<{ career: CareerSaveV1; from: string; to: string }>;
  onClose: () => void;
}

export class LabScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private service: LabService | null = null;
  /** 개체값 상승: 고른 포켓몬 (능력치 고르기 단계) */
  private ivMonId: string | null = null;
  private busy = false;
  private notice = '';

  constructor(private readonly options: LabScreenOptions) {
    this.career = options.career;
    this.root = el('div', 'explore-overlay lab-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '연구소');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root && !this.busy) this.close();
    });
    this.render();
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || this.busy) return;
    // 확인·결과 팝업이 떠 있으면 그쪽이 Esc 를 받는다
    if (document.querySelector('.sky-dialog-backdrop')) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.ivMonId) {
      this.ivMonId = null;
      this.notice = '';
      this.render();
      return;
    }
    if (this.service) {
      this.service = null;
      this.notice = '';
      this.render();
      return;
    }
    this.close();
  };

  private render(): void {
    const card = this.service ? CARDS.find((item) => item.id === this.service)! : null;
    const panel = el('section', 'explore-panel art-card-panel lab-panel');
    const head = el('header', 'explore-head');
    const titles = el('div', '');
    const money = `소지금 ${this.career.player.money.toLocaleString('ko-KR')}G`;
    titles.append(
      el('p', 'explore-kicker', '훈련 · 연구소'),
      el('h2', 'explore-title', card ? `${card.ko} · ${this.ivMonId ? '능력치 선택' : '포켓몬 선택'}` : '연구소'),
      el(
        'p',
        'explore-sub',
        card
          ? `${card.desc} ${LAB_PRICES[card.id].toLocaleString('ko-KR')}G · 턴을 쓰지 않습니다. · ${money}`
          : `턴을 쓰지 않습니다. · ${money}`,
      ),
    );
    const actions = el('div', 'explore-actions');
    if (card) {
      const back = skyButton('돌아가기');
      back.dataset.action = 'lab-back';
      back.disabled = this.busy;
      back.addEventListener('click', () => {
        if (this.ivMonId) this.ivMonId = null;
        else this.service = null;
        this.notice = '';
        this.render();
      });
      actions.append(back);
    }
    const close = skyButton('닫기');
    close.dataset.action = 'lab-close';
    close.disabled = this.busy;
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);
    const body = el('div', 'explore-body');
    if (card && card.id === 'iv' && this.ivMonId) body.append(this.ivPicker(card, this.ivMonId));
    else if (card) body.append(this.team(card));
    else for (const item of CARDS) body.append(this.card(item));
    panel.append(head, body);
    if (this.notice) panel.append(el('p', 'explore-notice lab-notice', this.notice));
    this.root.replaceChildren(panel);
  }

  private card(item: LabCard): HTMLElement {
    const price = LAB_PRICES[item.id];
    const card = el('button', `explore-card lab-card is-${item.id}`);
    card.type = 'button';
    card.dataset.lab = item.id;
    card.style.setProperty('--explore-art', `url("${ASSET_BASE}ui/lab/${item.art}")`);
    card.addEventListener('click', () => {
      this.service = item.id;
      this.notice = '';
      this.render();
    });
    const top = el('div', 'explore-card-top');
    const heading = el('div', 'explore-card-heading');
    heading.append(
      el('span', 'explore-card-place', '연구소'),
      el('strong', 'explore-card-title', item.ko),
      el('span', 'explore-card-days', `${price.toLocaleString('ko-KR')}G`),
    );
    top.append(heading);
    const foot = el('div', 'explore-card-foot lab-card-foot');
    foot.append(el('span', 'lab-card-desc', item.desc), el('span', 'explore-card-go', '포켓몬 고르기 →'));
    card.append(top, foot);
    return card;
  }

  private team(card: LabCard): HTMLElement {
    const wrap = el('div', 'explore-team');
    const price = LAB_PRICES[card.id];
    // 박스 화면 목장 칸 순서 (2026-10-31)
    const party = ranchOrder(this.career);
    if (party.length === 0) wrap.append(el('p', 'explore-empty', '목장에 포켓몬이 없습니다.'));
    for (const mon of party) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      const reason = labBlockReason(this.career, card.id, mon, entry) ?? (this.career.player.money < price ? '돈이 부족합니다' : null);
      const disabled = Boolean(reason) || this.busy;
      const row = el('button', `explore-member${disabled ? ' is-disabled' : ''}`);
      row.type = 'button';
      row.dataset.mon = mon.id;
      row.disabled = disabled;
      const img = document.createElement('img');
      img.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      img.alt = '';
      img.draggable = false;
      const text = el('span', 'explore-member-text');
      const now =
        card.id === 'ability'
          ? `특성 ${abilityName(mon.ability)}`
          : card.id === 'nature'
            ? `성격 ${natureName(mon.nature)}`
            : `개체값 ${STAT_KEYS.map((stat) => (ivOf(mon, stat) >= IV_MAX ? 'V' : ivOf(mon, stat))).join('/')}`;
      const line = el('span', '', `Lv.${mon.level} · ${now}`);
      if (card.id === 'nature') line.append(' ', natureEffect(mon.nature));
      text.append(el('strong', '', mon.nickname || entry.ko), line);
      if (reason) text.append(el('em', '', reason));
      row.append(img, text);
      row.addEventListener('click', () => {
        if (card.id === 'iv') {
          this.ivMonId = mon.id;
          this.notice = '';
          this.render();
          return;
        }
        void this.use(card, mon.id, mon.nickname || entry.ko);
      });
      wrap.append(row);
    }
    return wrap;
  }

  /** 개체값 상승: 여섯 능력치 중 하나 (이미 V 면 못 고른다) */
  private ivPicker(card: LabCard, monId: string): HTMLElement {
    const wrap = el('div', 'explore-team lab-iv-picker');
    const mon = this.career.owned.find((entry) => entry.id === monId);
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    if (!mon || !entry) {
      wrap.append(el('p', 'explore-empty', '포켓몬을 찾지 못했습니다.'));
      return wrap;
    }
    const name = mon.nickname || entry.ko;
    const poor = this.career.player.money < LAB_PRICES[card.id];
    for (const stat of STAT_KEYS) {
      const value = ivOf(mon, stat);
      const maxed = value >= IV_MAX;
      const disabled = maxed || poor || this.busy;
      const row = el('button', `explore-member lab-iv-stat${disabled ? ' is-disabled' : ''}${maxed ? ' is-v' : ''}`);
      row.type = 'button';
      row.dataset.stat = stat;
      row.disabled = disabled;
      const text = el('span', 'explore-member-text');
      text.append(el('strong', '', STAT_KO[stat]), el('span', '', maxed ? `개체값 V (${IV_MAX})` : `개체값 ${value} → ${IV_MAX}`));
      if (maxed) text.append(el('em', '', '이미 최대'));
      else if (poor) text.append(el('em', '', '돈이 부족합니다'));
      row.append(el('span', 'lab-iv-badge', maxed ? 'V' : String(value)), text);
      row.addEventListener('click', () => void this.use(card, mon.id, name, stat));
      wrap.append(row);
    }
    return wrap;
  }

  private async use(card: LabCard, monId: string, name: string, stat?: StatKey): Promise<void> {
    if (this.busy) return;
    const price = LAB_PRICES[card.id];
    const what = card.id === 'ability' ? '특성' : card.id === 'nature' ? '성격' : '개체값';
    const ok = await confirmSky(
      card.id === 'iv' && stat
        ? `${price.toLocaleString('ko-KR')}G를 내고 ${name}의 ${STAT_KO[stat]} 개체값을 최대(V)로 올릴까요?`
        : `${price.toLocaleString('ko-KR')}G를 내고 ${name}의 ${what}을 랜덤으로 바꿀까요?\n(지금과 다른 ${what}이 나옵니다)`,
      document.body,
      { yes: card.id === 'iv' ? '올리기' : '바꾸기', no: '그만두기' },
    );
    if (!ok) return;
    this.busy = true;
    this.render();
    try {
      const result = await this.options.onUse(card.id, monId, stat);
      this.career = result.career;
      this.notice = '';
      this.busy = false;
      // 개체값은 올린 뒤 포켓몬 목록으로 돌아간다
      this.ivMonId = null;
      this.render();
      await alertSky(
        card.id === 'iv'
          ? `${name}의 개체값이 올랐다!\n${result.from} → ${result.to}`
          : card.id === 'nature'
            ? natureResult(name, result.from, result.to)
            : `${name}의 ${what}이 바뀌었다!\n${result.from} → ${result.to}`,
        document.body,
      );
    } catch (error) {
      this.notice = `바꾸지 못했습니다: ${(error as Error).message}`;
      this.busy = false;
      this.render();
    }
  }
}

// ---- 성격 능력치 설명 (2026-10-31 사용자): '고집 (공격 업, 특공 다운)' — 올라가는 능력치는 빨강, 내려가는 능력치는 파랑 ----

const STAT_SHORT: Record<StatKey, string> = { hp: 'HP', atk: '공격', def: '방어', spa: '특공', spd: '특방', spe: '스피드' };

/** '(공격 업, 특공 다운)' / '(변화 없음)'. id 또는 한국어 이름을 받는다 */
function natureEffect(nature: string | undefined): HTMLElement {
  const def = NATURES.find((n) => n.id === nature || n.ko === nature);
  const wrap = el('span', 'lab-nature-effect');
  if (!def?.up || !def.down) {
    wrap.textContent = '(변화 없음)';
    return wrap;
  }
  wrap.append('(', el('span', 'lab-stat-up', `${STAT_SHORT[def.up]} 업`), ', ', el('span', 'lab-stat-down', `${STAT_SHORT[def.down]} 다운`), ')');
  return wrap;
}

/** 성격 변경 결과 창: 바뀌기 전·뒤 성격마다 능력치 설명 */
function natureResult(name: string, from: string, to: string): HTMLElement {
  const box = el('span', 'lab-nature-result');
  box.append(`${name}의 성격이 바뀌었다!`, document.createElement('br'), from, ' ', natureEffect(from), document.createElement('br'), '→ ', to, ' ', natureEffect(to));
  return box;
}
