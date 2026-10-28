// 스폰서 계약 화면 (2026-10-27, 규칙 src/app/sponsor.ts). 배치는 사용자가 준 화면을 따른다 (색은 이 게임 판 색).
// - [계약] 왼쪽: 후보 스폰서 3열 격자 · 아래 '선택한 스폰서 n / 슬롯' · [계약하기] · 남은 슬롯 경고
//          오른쪽: 고른 스폰서의 '계약 조건'과 '목표 달성시 보상'(지원 금액, 기본보다 오르면 빨강 % · 내리면 파랑 %)
// - [현황] 계약한 스폰서의 미션 진행
// - [업그레이드] 슬롯 확장 (계약 가능 스폰서 +1 / +2)
// - 강제로 열렸을 때(프리시즌 마지막 날 · 업데이트 안내)는 [계약 거절]이 함께 보인다.
import { ASSET_BASE } from '../assets/roster';
import {
  canPickSponsor,
  offerChange,
  SPONSOR_SLOT_PRICES,
  SPONSORS,
  sponsorCondition,
  sponsorDef,
  sponsorSlots,
  type SponsorDef,
} from '../app/sponsor';
import { DATA } from '../game/data';
import type { CareerSaveV1 } from '../shared/types';
import { el } from './dom';
import { confirmSky, skyButton, useSkyArt } from './skyDialog';
import { UpgradePanel } from './upgradePanel';
import './sponsorScreen.css';

type Tab = 'contract' | 'status' | 'upgrade';

export interface SponsorScreenOptions {
  career: CareerSaveV1;
  /** 강제로 열렸다 (계약 거절 버튼 · 안내 문구) */
  forced?: boolean;
  /** 맨 위 안내 (예: 스폰서 기능이 업데이트되었습니다) */
  notice?: string;
  onContract: (ids: string[]) => Promise<CareerSaveV1>;
  onRefuse: () => Promise<CareerSaveV1>;
  onBuySlot: () => Promise<CareerSaveV1>;
  onClose: () => void;
}

const typeKo = (type: string): string => DATA.types[type]?.ko ?? type;

export class SponsorScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private tab: Tab;
  private selected: string[];
  private focus: string;
  private busy = false;
  private message = '';

  constructor(private readonly options: SponsorScreenOptions) {
    this.career = options.career;
    const state = this.career.sponsor;
    this.selected = [...(state?.contracts ?? [])];
    this.focus = this.selected[0] ?? SPONSORS[0].id;
    this.tab = canPickSponsor(this.career) ? 'contract' : 'status';
    this.root = el('div', 'sponsor-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '스폰서 계약');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.render();
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    // 붙인 뒤에도 몸통이 비었거나 크기가 0이면 한 번 다시 그리고, 상태를 콘솔에 남긴다 (빈 화면 제보 원인 찾기용)
    requestAnimationFrame(() => {
      const body = this.root.querySelector<HTMLElement>('.sponsor-body');
      const empty = !body || body.childElementCount === 0 || body.getBoundingClientRect().height < 4;
      if (!empty || !this.root.isConnected) return;
      console.warn('스폰서 창 몸통이 비어 다시 그립니다', {
        tab: this.tab,
        children: body?.childElementCount ?? null,
        height: body?.getBoundingClientRect().height ?? null,
        sponsor: this.career.sponsor,
      });
      this.render();
    });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || this.busy || document.querySelector('.sky-dialog-backdrop')) return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
  };

  private get slots(): number {
    return sponsorSlots(this.career);
  }

  private render(): void {
    const panel = el('section', 'sponsor-panel');
    const head = el('header', 'sponsor-head');
    head.append(el('h2', 'sponsor-title', '스폰서 계약'));
    const tabs = el('nav', 'sponsor-tabs');
    for (const [id, label] of [['contract', '계약'], ['status', '현황'], ['upgrade', '업그레이드']] as [Tab, string][]) {
      const button = el('button', `sponsor-tab${this.tab === id ? ' is-active' : ''}`, label);
      button.type = 'button';
      button.dataset.tab = id;
      button.addEventListener('click', () => {
        this.tab = id;
        this.message = '';
        this.render();
      });
      tabs.append(button);
    }
    head.append(tabs);
    const body = el('div', `sponsor-body is-${this.tab}`);
    // 빈 화면 방어 (2026-10-29 제보: 계약 탭 몸통이 통째로 비어 보임, 원인 미확인).
    // 내용을 그리다 오류가 나거나 아무것도 안 그려지면 빈 판 대신 안내 + [다시 시도]를 띄우고 원인을 콘솔에 남긴다.
    try {
      if (this.tab === 'contract') body.append(...this.contractTab());
      else if (this.tab === 'status') body.append(this.statusTab());
      else body.append(this.upgradeTab());
    } catch (error) {
      console.error('스폰서 창 내용을 그리지 못했습니다', { tab: this.tab, sponsor: this.career.sponsor }, error);
      body.replaceChildren();
    }
    if (body.childElementCount === 0) body.append(this.failBox());
    const foot = el('footer', 'sponsor-foot');
    if (this.message) foot.append(el('p', 'sponsor-message', this.message));
    if (this.options.forced && canPickSponsor(this.career)) {
      const refuse = skyButton('계약 거절', 'sponsor-refuse');
      refuse.dataset.action = 'sponsor-refuse';
      refuse.disabled = this.busy;
      refuse.addEventListener('click', () => void this.refuse());
      foot.append(refuse);
    }
    const close = skyButton('닫기', 'sponsor-close');
    close.dataset.action = 'sponsor-close';
    close.disabled = this.busy;
    close.addEventListener('click', () => this.close());
    foot.append(close);
    panel.append(head);
    if (this.options.notice) panel.append(el('p', 'sponsor-notice', this.options.notice));
    panel.append(body, foot);
    this.root.replaceChildren(panel);
  }

  /** 내용을 못 그렸을 때 빈 판 대신 (다시 시도 = 같은 탭을 다시 그림) */
  private failBox(): HTMLElement {
    const box = el('div', 'sponsor-fail');
    const retry = skyButton('다시 시도', 'sponsor-retry');
    retry.addEventListener('click', () => this.render());
    box.append(el('p', 'sponsor-fail-text', '스폰서 목록을 불러오지 못했습니다.\n다시 시도해도 안 되면 새로고침해 주세요.'), retry);
    return box;
  }

  private logo(def: SponsorDef, className: string): HTMLImageElement {
    const img = document.createElement('img');
    img.className = className;
    img.src = `${ASSET_BASE}ui/sponsor/${def.logo}`;
    img.alt = '';
    img.draggable = false;
    return img;
  }

  private contractTab(): HTMLElement[] {
    const state = this.career.sponsor;
    const pickable = canPickSponsor(this.career);
    const left = el('div', 'sponsor-left');
    left.append(
      el(
        'p',
        'sponsor-lead',
        pickable ? '이번 시즌의 스폰서 계약 후보 목록입니다. 어떤 스폰서와 계약할지 결정해 주세요.' : '정규 시즌에는 계약을 할 수 없습니다.',
      ),
    );
    const grid = el('div', 'sponsor-grid');
    for (const def of SPONSORS) {
      const picked = this.selected.includes(def.id);
      const card = el('button', `sponsor-card${picked ? ' is-picked' : ''}${this.focus === def.id ? ' is-focus' : ''}`);
      card.type = 'button';
      card.dataset.sponsor = def.id;
      card.disabled = !pickable && !picked;
      card.append(this.logo(def, 'sponsor-card-logo'), el('span', 'sponsor-card-name', def.ko));
      if (picked) card.append(el('span', 'sponsor-card-check', '✔'));
      card.addEventListener('click', () => this.toggle(def.id));
      card.addEventListener('mouseenter', () => {
        if (this.focus === def.id) return;
        this.focus = def.id;
        this.renderDetail();
      });
      grid.append(card);
    }
    const bar = el('div', 'sponsor-bar');
    bar.append(el('span', 'sponsor-count', `선택한 스폰서: ${this.selected.length} / ${this.slots}`));
    const contract = skyButton(state?.decided && state.contracts.length > 0 ? '계약 변경' : '계약하기', 'is-primary sponsor-contract');
    contract.dataset.action = 'sponsor-contract';
    contract.disabled = !pickable || this.busy || this.selected.length === 0 || sameSet(this.selected, state?.contracts ?? []);
    contract.addEventListener('click', () => void this.contract());
    bar.append(contract);
    if (pickable && this.selected.length < this.slots) bar.append(el('span', 'sponsor-warn', '계약할 수 있는 스폰서가 남아 있습니다.'));
    left.append(grid, bar);
    const right = el('div', 'sponsor-right');
    right.dataset.sponsorDetail = '';
    this.fillDetail(right);
    return [left, right];
  }

  private renderDetail(): void {
    const right = this.root.querySelector<HTMLElement>('[data-sponsor-detail]');
    if (right) this.fillDetail(right);
    for (const card of this.root.querySelectorAll<HTMLElement>('.sponsor-card')) {
      card.classList.toggle('is-focus', card.dataset.sponsor === this.focus);
    }
  }

  private fillDetail(box: HTMLElement): void {
    const def = sponsorDef(this.focus) ?? SPONSORS[0];
    const state = this.career.sponsor;
    const gold = state?.offers[def.id] ?? 10000;
    const change = offerChange(gold);
    const condition = el('section', 'sponsor-box');
    const who = el('div', 'sponsor-who');
    const text = el('div', 'sponsor-who-text');
    text.append(el('strong', 'sponsor-who-name', def.ko), el('span', 'sponsor-who-season', '- 정규 시즌'), el('p', 'sponsor-who-cond', sponsorCondition(def.id, state?.maniaTypes ?? [], typeKo)));
    who.append(this.logo(def, 'sponsor-who-logo'), text);
    condition.append(el('h3', 'sponsor-box-title', '계약 조건'), who);
    const reward = el('section', 'sponsor-box');
    const line = el('p', 'sponsor-reward');
    line.append(el('span', '', '지원 금액'), el('b', 'sponsor-gold', `${gold.toLocaleString('ko-KR')}G`));
    if (change !== 0) line.append(el('span', `sponsor-change ${change > 0 ? 'is-up' : 'is-down'}`, `${change > 0 ? '▲' : '▼'} ${Math.abs(change)}%`));
    reward.append(el('h3', 'sponsor-box-title', '목표 달성시 보상'), line);
    box.replaceChildren(condition, reward);
  }

  private toggle(id: string): void {
    if (!canPickSponsor(this.career) || this.busy) return;
    this.focus = id;
    if (this.selected.includes(id)) this.selected = this.selected.filter((entry) => entry !== id);
    else if (this.selected.length < this.slots) this.selected = [...this.selected, id];
    else if (this.slots === 1) this.selected = [id];
    else this.message = `스폰서는 ${this.slots}곳까지 계약할 수 있습니다. 다른 스폰서를 먼저 빼 주세요.`;
    this.render();
  }

  private async contract(): Promise<void> {
    if (this.busy || this.selected.length === 0) return;
    const names = this.selected.map((id) => sponsorDef(id)?.ko ?? id).join(', ');
    const ok = await confirmSky(`${names}와(과) 계약할까요?\n(프리시즌 동안은 바꿀 수 있습니다)`, document.body, { yes: '계약', no: '취소' });
    if (!ok) return;
    this.busy = true;
    try {
      this.career = await this.options.onContract(this.selected);
      this.message = '계약했습니다! 정규 시즌의 리그 공식전에서 목표를 채우면 지원금을 받습니다.';
    } catch (error) {
      this.message = `계약하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async refuse(): Promise<void> {
    if (this.busy) return;
    const ok = await confirmSky('이번 시즌에는 스폰서와 계약하지 않습니다.\n정규 시즌에는 계약할 수 없습니다. 거절하시겠습니까?', document.body, { yes: '거절', no: '취소' });
    if (!ok) return;
    this.busy = true;
    try {
      this.career = await this.options.onRefuse();
      this.busy = false;
      this.close();
    } catch (error) {
      this.message = `처리하지 못했습니다: ${(error as Error).message}`;
      this.busy = false;
      this.render();
    }
  }

  private statusTab(): HTMLElement {
    const state = this.career.sponsor;
    const wrap = el('div', 'sponsor-status');
    const contracts = state?.contracts ?? [];
    if (contracts.length === 0) {
      wrap.append(el('p', 'sponsor-empty', canPickSponsor(this.career) ? '아직 계약한 스폰서가 없습니다. [계약] 탭에서 골라 주세요.' : '이번 시즌에 계약한 스폰서가 없습니다.'));
      return wrap;
    }
    wrap.append(el('p', 'sponsor-lead', '정규 시즌의 리그 공식전(정규 경기·결승)에서 셉니다.'));
    for (const id of contracts) {
      const def = sponsorDef(id);
      if (!def) continue;
      const row = el('div', 'sponsor-row');
      row.dataset.sponsor = id;
      const value = state?.progress[id] ?? 0;
      const paid = state?.paid.includes(id);
      const center = id === 'center';
      const info = el('div', 'sponsor-row-info');
      info.append(el('strong', '', def.ko), el('span', 'sponsor-row-cond', sponsorCondition(id, state?.maniaTypes ?? [], typeKo)));
      const gauge = el('div', 'sponsor-gauge');
      const fill = el('div', `sponsor-gauge-fill${center ? ' is-center' : ''}`);
      fill.style.width = `${Math.min(100, Math.round((value / def.target) * 100))}%`;
      gauge.append(fill);
      const count = center ? `부상 ${value}회 / ${def.target}회 미만` : `${Math.min(value, def.target)} / ${def.target}`;
      const status = paid
        ? '달성 · 지급 완료'
        : center
          ? value < def.target ? '정규 시즌이 끝나면 판정' : '실패'
          : '진행 중';
      const side = el('div', 'sponsor-row-side');
      side.append(el('span', 'sponsor-row-count', count), el('span', `sponsor-row-status${paid ? ' is-paid' : ''}`, status), el('span', 'sponsor-row-gold', `${(state?.offers[id] ?? 0).toLocaleString('ko-KR')}G`));
      info.append(gauge);
      row.append(this.logo(def, 'sponsor-row-logo'), info, side);
      wrap.append(row);
    }
    return wrap;
  }

  private upgradeTab(): HTMLElement {
    const level = Math.max(0, Math.floor(this.career.sponsorUpgrades?.slots ?? 0));
    return new UpgradePanel({
      categories: [
        {
          id: 'slots',
          ko: '슬롯 확장',
          desc: '계약 가능한 스폰서 수를 늘립니다.',
          levels: [
            { level: 0, effect: '기본', price: 0 },
            { level: 1, effect: '계약 가능 스폰서 +1', price: SPONSOR_SLOT_PRICES[0] },
            { level: 2, effect: '계약 가능 스폰서 +2', price: SPONSOR_SLOT_PRICES[1] },
          ],
        },
      ],
      levels: { slots: level },
      money: this.career.player.money,
      busy: this.busy,
      onBuy: () => void this.buySlot(),
    }).root;
  }

  private async buySlot(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      this.career = await this.options.onBuySlot();
      this.message = `이제 스폰서를 ${this.slots}곳까지 계약할 수 있습니다.`;
    } catch (error) {
      this.message = `구매하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}
