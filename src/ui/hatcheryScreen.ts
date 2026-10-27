// 운영 > 목장 / 알 부화장 (2026-10-24, 2026-10-25 분리, 자료/계획/알 시스템.txt).
// - 둥지 그림은 자료/ui/부화장/egg in.png·empty.png (변환 없이 복사).
// - 알은 가방의 '알' 분류에서 하나씩 소모한다. 부화는 날짜가 바뀔 때만 진행된다.
import { itemIconEl } from '../assets/itemIcon';
import { DATA } from '../game/data';
import { ASSET_BASE, type RosterEntry } from '../assets/roster';
import { loadSpriteSet, type Anim } from '../assets/spriteSet';
import { seasonNameOf } from '../app/gameTime';
import {
  HATCHERY_UPGRADE_CATEGORIES,
  buyHatcheryUpgrade,
  eggIvRates,
  hatcheryDays,
  hatcheryEggs,
  hatcheryLevel,
  hatcheryRemainingDays,
  hatcherySetEgg,
  hatcherySlotCount,
  type HatcheryUpgradeId,
} from '../app/hatchery';
import { inventoryOf } from '../app/inventory';
import {
  RANCH_KINDS,
  RANCH_MAX_PER_KIND,
  buyRanchAnimal,
  ranchKindCount,
  ranchNextPrice,
  readyRanchProducts,
  type RanchKindDef,
} from '../app/ranch';
import type { CareerSaveV1, RanchAnimalKind } from '../shared/types';
import { el } from './dom';
import { FENCE_MATERIALS, fenceUrl } from './homeFacilities';
import { skyButton, useSkyArt } from './skyDialog';
import { UpgradePanel } from './upgradePanel';
import './choiceCards.css';
import './hatcheryScreen.css';

export interface HatcheryScreenOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  /** 목장과 알 부화장을 운영 메뉴에서 따로 연다 (2026-10-25). 기본은 목장. */
  tab?: 'ranch' | 'eggs';
  onSave: (career: CareerSaveV1) => Promise<void>;
  onClose: () => void;
}

interface RanchCardAnim {
  img: HTMLImageElement;
  anim: Anim;
  scale: number;
  tick: number;
  frame: number;
}

export class HatcheryScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private phase: 'slots' | 'upgrade' | 'fence' = 'slots';
  private readonly tab: 'ranch' | 'eggs';
  private upgradeCategory: HatcheryUpgradeId = 'temperature';
  private notice = '';
  private busy = false;
  private cardAnims: RanchCardAnim[] = [];
  private cardRaf = 0;
  private cardLast = 0;

  constructor(private readonly options: HatcheryScreenOptions) {
    this.career = options.career;
    this.tab = options.tab ?? 'ranch';
    this.root = el('div', 'hatchery-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', this.tab === 'eggs' ? '알 부화장' : '목장');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.root.querySelector<HTMLButtonElement>('[data-action="hatchery-close"]')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    window.removeEventListener('keydown', this.onKey, true);
    if (this.cardRaf) window.cancelAnimationFrame(this.cardRaf);
    this.cardRaf = 0;
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (this.phase === 'upgrade' || this.phase === 'fence') {
      this.phase = 'slots';
      this.notice = '';
      this.render();
      return;
    }
    this.close();
  };

  /** 가축 대형 울타리 재질 고르기 (12재질) */
  private fenceView(): HTMLElement {
    const current = this.career.ranch?.fence ?? 'wood';
    const grid = el('div', 'hatchery-fence-grid');
    for (const material of FENCE_MATERIALS) {
      const button = el('button', `hatchery-fence${material.id === current ? ' is-selected' : ''}`);
      button.type = 'button';
      button.dataset.fence = material.id;
      const img = document.createElement('img');
      img.src = fenceUrl(material.id, 's');
      img.alt = '';
      img.draggable = false;
      button.append(img, el('span', '', material.ko));
      button.disabled = this.busy;
      button.addEventListener('click', () => void this.pickFence(material.id));
      grid.append(button);
    }
    return grid;
  }

  private async pickFence(id: string): Promise<void> {
    if (this.busy) return;
    const ranch = { animals: this.career.ranch?.animals ?? [], ...this.career.ranch, fence: id };
    const next = { ...this.career, ranch, updatedAt: new Date().toISOString() };
    this.busy = true;
    try {
      await this.options.onSave(next);
      this.career = next;
      this.notice = '';
      this.phase = 'slots';
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private render(): void {
    if (this.cardRaf) window.cancelAnimationFrame(this.cardRaf);
    this.cardRaf = 0;
    this.cardAnims = [];
    const panel = el('section', 'hatchery-panel art-card-panel');
    const head = el('header', 'hatchery-head');
    const titles = el('div', 'hatchery-titles');
    const ranchCount = this.career.ranch?.animals.length ?? 0;
    const pending = readyRanchProducts(this.career).reduce((sum, row) => sum + row.count, 0);
    const title =
      this.phase === 'upgrade' ? '알 부화장 업그레이드' : this.phase === 'fence' ? '울타리 변경' : this.tab === 'ranch' ? '목장' : '알 부화장';
    const sub =
      this.phase === 'fence'
        ? '가축을 키우는 대형 울타리의 모양을 고릅니다.'
        : this.phase === 'upgrade'
        ? `부화 시설을 업그레이드합니다. · 소지금 ${this.career.player.money.toLocaleString('ko-KR')}G`
        : this.tab === 'ranch'
          ? `동물 ${ranchCount}마리 · 생산 대기 ${pending}개 · 보유 알 ${inventoryOf(this.career).egg ?? 0}개`
          : `보유 알 ${inventoryOf(this.career).egg ?? 0}개 · 부화 ${hatcheryDays(this.career)}일 · 둥지 ${hatcherySlotCount(this.career)}칸`;
    titles.append(
      el('p', 'hatchery-kicker', this.tab === 'eggs' ? '운영 · 알 부화장' : '운영 · 목장'),
      el('h2', 'hatchery-title', title),
      el('p', 'hatchery-sub', sub),
    );
    const actions = el('div', 'hatchery-head-actions');
    // 목장: 가축 대형 울타리 재질 바꾸기 (2026-10-27, 건축 모드와 무관)
    if (this.phase === 'slots' && this.tab === 'ranch') {
      const fence = skyButton('울타리변경');
      fence.dataset.action = 'ranch-fence-open';
      fence.addEventListener('click', () => {
        this.phase = 'fence';
        this.notice = '';
        this.render();
      });
      actions.append(fence);
    }
    if (this.phase === 'fence') {
      const back = skyButton('돌아가기');
      back.dataset.action = 'hatchery-back';
      back.addEventListener('click', () => {
        this.phase = 'slots';
        this.notice = '';
        this.render();
      });
      actions.append(back);
    }
    if (this.phase === 'slots' && this.tab === 'eggs') {
      const up = skyButton('업그레이드');
      up.dataset.action = 'hatchery-upgrade-open';
      up.addEventListener('click', () => {
        this.phase = 'upgrade';
        this.notice = '';
        this.render();
      });
      actions.append(up);
    } else if (this.phase === 'upgrade') {
      const back = skyButton('돌아가기');
      back.dataset.action = 'hatchery-back';
      back.addEventListener('click', () => {
        this.phase = 'slots';
        this.notice = '';
        this.render();
      });
      actions.append(back);
    }
    const close = skyButton('닫기');
    close.dataset.action = 'hatchery-close';
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);

    const body = el('div', `hatchery-body is-${this.phase}`);
    if (this.phase === 'fence') body.append(this.fenceView());
    else if (this.phase === 'slots' && this.tab === 'ranch') body.append(this.ranchView());
    else if (this.phase === 'slots') body.append(this.slots());
    else {
      body.append(
        new UpgradePanel({
          categories: HATCHERY_UPGRADE_CATEGORIES,
          levels: {
            temperature: hatcheryLevel(this.career, 'temperature'),
            nest: hatcheryLevel(this.career, 'nest'),
            environment: hatcheryLevel(this.career, 'environment'),
          },
          money: this.career.player.money,
          busy: this.busy,
          initialCategory: this.upgradeCategory,
          onCategory: (id) => {
            this.upgradeCategory = id as HatcheryUpgradeId;
          },
          onBuy: (id) => void this.buy(id as HatcheryUpgradeId),
        }).root,
      );
    }
    panel.append(head, body);
    if (this.notice) panel.append(el('p', 'hatchery-notice', this.notice));
    this.root.replaceChildren(panel);
  }

  /** 목장 카드도 배틀 스프라이트의 정면 Idle 을 쓴다 (2026-10-24). */
  private async mountCardSprite(figure: HTMLElement, entry: RosterEntry): Promise<void> {
    try {
      const set = await loadSpriteSet(entry);
      if (!figure.isConnected) return;
      const anim = set.anims.Idle;
      const art = el('div', 'hatchery-ranch-art');
      const sheet = document.createElement('img');
      sheet.className = 'hatchery-ranch-sheet';
      sheet.src = anim.image.src;
      sheet.alt = '';
      sheet.draggable = false;
      const scale = Math.min(220 / anim.meta.frameWidth, 180 / anim.meta.frameHeight);
      const state: RanchCardAnim = { img: sheet, anim, scale, tick: 0, frame: -1 };
      art.append(sheet);
      this.cardAnims.push(state);
      this.paintCardAnim(state);
      figure.replaceChildren(art);
      this.startCardAnim();
    } catch {
      if (!figure.isConnected) return;
      const image = document.createElement('img');
      image.src = `${ASSET_BASE}box/regular/${entry.no}.png`;
      image.alt = '';
      image.draggable = false;
      figure.replaceChildren(image);
    }
  }

  private paintCardAnim(state: RanchCardAnim): void {
    const art = state.img.parentElement;
    if (!art) return;
    const { frameWidth, frameHeight } = state.anim.meta;
    const width = frameWidth * state.scale;
    const height = frameHeight * state.scale;
    art.style.width = `${width}px`;
    art.style.height = `${height}px`;
    state.img.style.width = `${state.anim.image.naturalWidth * state.scale}px`;
    state.img.style.height = `${state.anim.image.naturalHeight * state.scale}px`;
    state.img.style.transform = `translate(${-state.frame * width}px, 0)`;
  }

  private startCardAnim(): void {
    if (this.cardRaf) return;
    this.cardLast = performance.now();
    const step = (now: number): void => {
      if (!this.root.isConnected || this.cardAnims.length === 0) {
        this.cardRaf = 0;
        return;
      }
      const dt = Math.min(80, now - this.cardLast);
      this.cardLast = now;
      for (const state of this.cardAnims) {
        const total = Math.max(1, state.anim.meta.totalTicks);
        state.tick = (state.tick + dt / (1000 / 60)) % total;
        const starts = state.anim.meta.frameStarts;
        let frame = starts.length - 1;
        while (frame > 0 && starts[frame] > state.tick) frame--;
        if (frame === state.frame) continue;
        state.frame = Math.max(0, frame);
        this.paintCardAnim(state);
      }
      this.cardRaf = window.requestAnimationFrame(step);
    };
    this.cardRaf = window.requestAnimationFrame(step);
  }

  private ranchView(): HTMLElement {
    const wrap = el('div', 'hatchery-ranch');
    const pending = new Map<string, number>();
    for (const row of readyRanchProducts(this.career)) pending.set(row.productId, row.count);
    wrap.append(
      el(
        'p',
        'hatchery-ranch-lead',
        '동물은 홀수 날(1·3·5일…)에 한 번씩 생산합니다. 받기 전에는 다음 생산을 하지 않으며, 홈 오른쪽 아이콘을 누르면 받을 수 있습니다.',
      ),
    );
    const grid = el('div', 'hatchery-ranch-grid');
    for (const def of RANCH_KINDS) grid.append(this.ranchCard(def, pending.get(def.productId) ?? 0));
    wrap.append(grid);
    return wrap;
  }

  private ranchCard(def: RanchKindDef, pending: number): HTMLElement {
    const count = ranchKindCount(this.career, def.kind);
    const nextPrice = ranchNextPrice(this.career, def.kind);
    const card = el('article', 'hatchery-ranch-card');
    card.dataset.ranch = def.kind;
    const figure = el('div', 'hatchery-ranch-figure');
    const entry = this.options.byKey.get(def.no);
    if (entry) void this.mountCardSprite(figure, entry);
    else {
      const image = document.createElement('img');
      image.src = `${ASSET_BASE}box/regular/${def.no}.png`;
      image.alt = '';
      image.draggable = false;
      figure.append(image);
    }
    const head = el('div', 'hatchery-ranch-head');
    head.append(el('h3', 'hatchery-ranch-name', def.ko), el('span', 'hatchery-ranch-count', `${count}/${RANCH_MAX_PER_KIND}`));
    // 생산물: 아이콘 + 이름(+대기) 밑에 설명 (2026-10-26 사용자 지시)
    const product = el('div', 'hatchery-ranch-product');
    const productLine = el('p', 'hatchery-ranch-product-line');
    const productIcon = el('span', 'hatchery-ranch-product-icon');
    productIcon.append(itemIconEl(def.productId));
    productLine.append(
      productIcon,
      el('span', 'hatchery-ranch-product-name', `${def.productKo}${pending > 0 ? ` · 생산 대기 ${pending}개` : ''}`),
    );
    product.append(productLine);
    const productDesc = DATA.items[def.productId]?.koDesc;
    if (productDesc) product.append(el('p', 'hatchery-ranch-product-desc', productDesc));
    const price = el(
      'p',
      'hatchery-ranch-price',
      count >= RANCH_MAX_PER_KIND ? '최대' : `${nextPrice.toLocaleString('ko-KR')}G`,
    );
    const button = el(
      'button',
      'hatchery-ranch-buy',
      count >= RANCH_MAX_PER_KIND ? '최대' : '구매',
    );
    button.type = 'button';
    button.dataset.ranchBuy = def.kind;
    button.disabled =
      this.busy || count >= RANCH_MAX_PER_KIND || this.career.player.money < nextPrice;
    button.addEventListener('click', () => void this.buyAnimal(def.kind));
    card.append(figure, head, product, price, button);
    return card;
  }

  private async buyAnimal(kind: RanchAnimalKind): Promise<void> {
    if (this.busy) return;
    const next = buyRanchAnimal(this.career, kind);
    if (!next) {
      this.notice = '돈이 부족하거나 최대 3마리까지 키울 수 있습니다.';
      this.render();
      return;
    }
    this.busy = true;
    this.notice = '';
    this.render();
    try {
      await this.options.onSave(next);
      this.career = next;
      this.notice = `${kind === 'miltank' ? '밀탱크' : kind === 'mareep' ? '메리프' : '폴리곤'}를 들였습니다.`;
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      if (this.root.isConnected) this.render();
    }
  }

  private slots(): HTMLElement {
    const wrap = el('div', 'hatchery-slots-wrap');
    const slots = el('div', 'hatchery-slots');
    const unlocked = hatcherySlotCount(this.career);
    const eggs = hatcheryEggs(this.career).eggs;
    const eggCount = inventoryOf(this.career).egg ?? 0;
    for (let slot = 0; slot < 3; slot++) {
      slots.append(this.slotCard(slot, slot < unlocked, eggs.find((egg) => egg.slot === slot), eggCount));
    }
    const rates = eggIvRates(this.career)
      .map((rate, index) => `${index + 3}V ${Math.round(rate * 100)}%`)
      .join(' · ');
    wrap.append(
      slots,
      el(
        'p',
        'hatchery-hint',
        `부화 개체값: ${rates} · 이로치 1/256 · 알은 탐험에서 얻습니다. 날짜가 바뀔 때마다 하루씩 줄어듭니다.`,
      ),
    );
    return wrap;
  }

  private slotCard(
    slot: number,
    unlocked: boolean,
    egg: ReturnType<typeof hatcheryEggs>['eggs'][number] | undefined,
    eggCount: number,
  ): HTMLElement {
    const card = el('article', `hatchery-slot${unlocked ? '' : ' is-locked'}${egg ? ' is-occupied' : ''}`);
    card.dataset.slot = String(slot);
    const image = document.createElement('img');
    image.src = `${ASSET_BASE}ui/hatchery/${egg ? 'egg-in' : 'empty'}.png`;
    image.alt = '';
    image.draggable = false;
    image.loading = 'lazy';
    const figure = el('div', 'hatchery-slot-figure');
    figure.append(image);
    if (!unlocked) figure.append(el('span', 'hatchery-slot-lock', '잠김'));
    const label = el('h3', 'hatchery-slot-title', `둥지 ${slot + 1}`);
    card.append(figure, label);
    if (!unlocked) {
      card.append(el('p', 'hatchery-slot-sub', '둥지 추가 업그레이드로 해금'));
      return card;
    }
    if (egg) {
      const remaining = hatcheryRemainingDays(this.career, egg);
      card.append(
        el('p', 'hatchery-slot-days', remaining <= 0 ? '곧 부화' : `부화까지 ${remaining}일`),
        el('p', 'hatchery-slot-sub', `${seasonNameOf(egg.hatchSeason)} ${egg.hatchDay}일 부화`),
      );
      return card;
    }
    card.append(el('p', 'hatchery-slot-sub', eggCount > 0 ? `보유 알 ${eggCount}개` : '보유 알 없음'));
    const button = el('button', 'hatchery-set-egg', eggCount > 0 ? '알 넣기' : '알 없음');
    button.type = 'button';
    button.dataset.action = 'hatchery-set-egg';
    button.dataset.slot = String(slot);
    button.disabled = this.busy || eggCount <= 0;
    button.addEventListener('click', () => void this.setEgg(slot));
    card.append(button);
    return card;
  }

  private async setEgg(slot: number): Promise<void> {
    if (this.busy) return;
    const next = hatcherySetEgg(this.career, slot);
    if (!next) {
      this.notice = '알이 없거나 이 둥지를 쓸 수 없습니다.';
      this.render();
      return;
    }
    this.busy = true;
    this.notice = '';
    this.render();
    try {
      await this.options.onSave(next);
      this.career = next;
      this.notice = '알을 둥지에 올렸습니다.';
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      if (this.root.isConnected) this.render();
    }
  }

  private async buy(id: HatcheryUpgradeId): Promise<void> {
    if (this.busy) return;
    const next = buyHatcheryUpgrade(this.career, id);
    if (!next) {
      this.notice = '돈이 부족하거나 최대 레벨입니다.';
      this.render();
      return;
    }
    this.busy = true;
    this.notice = '';
    this.render();
    try {
      await this.options.onSave(next);
      this.career = next;
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      if (this.root.isConnected) this.render();
    }
  }
}
