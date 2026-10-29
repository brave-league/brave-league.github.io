// 운영 > 포켓몬센터 (2026-10-23, 자료/계획/포켓몬센터.txt).
// 회복/입원 카드를 고른 뒤 포켓몬을 고른다 (2026-10-23). 회복은 1턴, 입원은 턴 없이 3턴 뒤 퇴원.
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
import { sound } from '../app/sound';
import {
  CENTER_CATEGORIES,
  buyCenterUpgrade,
  centerHealAmount,
  centerLevel,
  healAtCenter,
  healAtCenterMany,
  hospitalTurnsFor,
  hospitalizeAtCenter,
  isHospitalized,
} from '../app/center';
import { fatigueBand, injuriesOf, injuryDef } from '../app/fatigue';
import { partyMons } from '../app/career';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import { UpgradePanel } from './upgradePanel';
import './choiceCards.css';
import './centerScreen.css';

export interface CenterScreenOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  onSave: (career: CareerSaveV1) => Promise<void>;
  /** 회복 1턴: 날짜 전환까지 main 이 처리한다. null 이면 팝업이 닫힌 것 */
  onHealTurn?: (career: CareerSaveV1) => Promise<CareerSaveV1 | null>;
  onClose: () => void;
}

export class CenterScreen {
  readonly root: HTMLElement;
  private career: CareerSaveV1;
  private phase: 'services' | 'heal' | 'hospital' | 'upgrade' = 'services';
  private notice = '';
  private busy = false;
  private selectedHeal = new Set<string>();
  private healScene: HTMLElement | null = null;
  private healTimer = 0;
  private healReady = false;
  private pendingHeal: { ids: string[]; next: CareerSaveV1 } | null = null;

  constructor(private readonly options: CenterScreenOptions) {
    this.career = options.career;
    this.root = el('div', 'center-overlay');
    useSkyArt(this.root);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '포켓몬센터');
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    this.render();
  }

  show(): void {
    document.body.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    this.root.querySelector<HTMLButtonElement>('[data-action="center-close"]')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root.isConnected) return;
    if (this.healScene) {
      window.clearTimeout(this.healTimer);
      this.healTimer = 0;
      this.healScene.remove();
      this.healScene = null;
    }
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    this.options.onClose();
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (this.healScene) {
      if (this.healReady) void this.finishHealScene();
      return;
    }
    this.close();
  };

  /** 마지막으로 그린 단계 (같은 단계를 다시 그릴 때만 목록 스크롤을 이어 간다) */
  private renderedPhase: string | null = null;

  private render(): void {
    const panel = el('section', 'center-panel art-card-panel');
    const head = el('header', 'center-head');
    const titles = el('div', 'center-titles');
    const service = this.phase === 'heal' || this.phase === 'hospital' ? this.phase : null;
    const title =
      this.phase === 'upgrade'
        ? '포켓몬센터 업그레이드'
        : service === 'heal'
          ? '회복'
          : service === 'hospital'
            ? '입원'
            : '포켓몬센터';
    const sub =
      this.phase === 'upgrade'
        ? `소지금 ${this.career.player.money.toLocaleString('ko-KR')}G`
        : service === 'heal'
          ? `피로도를 ${centerHealAmount(this.career)} 회복합니다. (최대 3마리 · 1턴 소모)`
          : service === 'hospital'
            ? `부상을 치료하고 ${hospitalTurnsFor(this.career)}턴 입원합니다. (턴 소모 없음)`
            : `회복 ${centerHealAmount(this.career)} · 입원 ${hospitalTurnsFor(this.career)}턴`;
    const titleEl = el('h2', 'center-title');
    if (service === 'heal') titleEl.append(this.hourglass());
    titleEl.append(document.createTextNode(title));
    titles.append(el('p', 'center-kicker', '운영 · 포켓몬센터'), titleEl, el('p', 'center-sub', sub));
    const actions = el('div', 'center-head-actions');
    if (this.phase === 'services') {
      const up = skyButton('업그레이드');
      up.dataset.action = 'center-upgrade';
      up.addEventListener('click', () => {
        this.phase = 'upgrade';
        this.notice = '';
        this.render();
      });
      actions.append(up);
    } else {
      const back = skyButton('돌아가기');
      back.dataset.action = 'center-back';
      back.addEventListener('click', () => {
        this.phase = 'services';
        this.notice = '';
        this.render();
      });
      actions.append(back);
    }
    const close = skyButton('닫기');
    close.dataset.action = 'center-close';
    close.addEventListener('click', () => this.close());
    actions.append(close);
    head.append(titles, actions);

    const body = el('div', `center-body is-${this.phase}`);
    if (this.phase === 'services') {
      const row = el('div', 'art-choice-row');
      row.append(this.choiceCard('heal'), this.choiceCard('hospital'));
      body.append(row);
    } else if (this.phase === 'upgrade') {
      body.append(
        new UpgradePanel({
          categories: CENTER_CATEGORIES,
          levels: {
            facility: centerLevel(this.career, 'facility'),
            nurse: centerLevel(this.career, 'nurse'),
          },
          money: this.career.player.money,
          busy: this.busy,
          onBuy: (id) => void this.buy(id),
        }).root,
      );
    } else {
      body.append(this.renderService(this.phase));
    }
    if (this.notice) body.append(el('p', 'center-notice', this.notice));
    panel.append(head, body);
    // 같은 목록을 다시 그릴 때(포켓몬을 골랐을 때 등)는 스크롤 위치를 그대로 둔다 (2026-10-26: 맨 위로 튀던 문제)
    const oldList = this.root.querySelector<HTMLElement>('.center-list');
    const keepScroll = oldList && this.renderedPhase === this.phase ? oldList.scrollTop : 0;
    this.root.replaceChildren(panel);
    this.renderedPhase = this.phase;
    const list = panel.querySelector<HTMLElement>('.center-list');
    if (list && keepScroll) list.scrollTop = keepScroll;
  }

  /** 참고 그림처럼 그림이 크게 보이는 선택 카드. 누르면 그 서비스의 포켓몬 고르기로 간다. */
  private choiceCard(kind: 'heal' | 'hospital'): HTMLElement {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'art-choice-card';
    card.dataset.action = `center-${kind}`;
    const label = kind === 'heal' ? '회복' : '입원';
    card.setAttribute('aria-label', `${label}할 포켓몬 고르기`);
    const figure = el('div', 'art-choice-figure');
    const img = document.createElement('img');
    img.src = `${ASSET_BASE}ui/center/${kind}.png`;
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    const empty = el('span', 'art-choice-empty', kind === 'heal' ? '회복 이미지' : '입원 이미지');
    img.addEventListener('load', () => {
      img.hidden = false;
      empty.hidden = true;
    });
    img.addEventListener('error', () => {
      img.hidden = true;
      empty.hidden = false;
    });
    figure.append(img, empty);
    const labelEl = el('strong', 'art-choice-label');
    if (kind === 'heal') labelEl.append(this.hourglass());
    labelEl.append(document.createTextNode(label));
    card.append(
      figure,
      labelEl,
      el(
        'p',
        'art-choice-sub',
        kind === 'heal' ? '포켓몬의 피로도를 회복합니다.' : '포켓몬의 부상을 치료합니다.',
      ),
    );
    card.addEventListener('click', () => {
      this.phase = kind;
      this.notice = '';
      this.render();
    });
    return card;
  }

  /** 턴을 쓰는 행동 표시 (모래시계) */
  private hourglass(): HTMLImageElement {
    const img = document.createElement('img');
    img.className = 'turn-hourglass';
    img.src = `${ASSET_BASE}ui/icons/timer-icon.png`;
    img.alt = '';
    img.draggable = false;
    return img;
  }

  /** 회복/입원을 고른 다음 단계: 목장 포켓몬 중 대상 하나를 고른다. */
  private renderService(kind: 'heal' | 'hospital'): HTMLElement {
    const wrap = el('section', 'center-service-card');
    wrap.append(
      el('h3', 'center-service-title', kind === 'heal' ? '회복할 포켓몬을 고르세요' : '입원할 포켓몬을 고르세요'),
      el(
        'p',
        'center-service-hint',
        kind === 'heal' ? '피로도가 0인 포켓몬은 회복할 필요가 없습니다.' : '부상당한 포켓몬만 보입니다. 입원하면 부상을 치료합니다.',
      ),
    );
    const list = el('div', 'center-list');
    const party = partyMons(this.career, this.options.byKey);
    for (const mon of party) {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) continue;
      // 입원 목록에는 부상당한 포켓몬만 (2026-10-29 사용자). 입원 중이어도 부상은 퇴원할 때 나으므로 그대로 보인다
      if (kind === 'hospital' && injuriesOf(mon).length === 0) continue;
      list.append(this.row(kind, mon, entry));
    }
    if (!list.childElementCount) {
      list.append(el('p', 'center-service-empty', kind === 'hospital' && party.length > 0 ? '부상당한 포켓몬이 없습니다.' : '목장에 포켓몬이 없습니다.'));
    }
    wrap.append(list);
    if (kind === 'heal') {
      const partyIds = new Set(party.map((mon) => mon.id));
      for (const id of [...this.selectedHeal]) if (!partyIds.has(id)) this.selectedHeal.delete(id);
      const foot = el('div', 'center-heal-foot');
      const hint = el(
        'p',
        'center-heal-hint',
        `피로도를 ${centerHealAmount(this.career)} 회복합니다. 최대 3마리까지 고를 수 있습니다.`,
      );
      const count = el('span', 'center-heal-count', `선택 ${this.selectedHeal.size} / 3`);
      const done = skyButton(`회복하기 (${this.selectedHeal.size}/3)`, 'is-primary');
      done.dataset.action = 'center-heal-selected';
      done.disabled = this.busy || this.selectedHeal.size === 0;
      done.addEventListener('click', () => void this.applyHeal());
      const actions = el('div', 'center-heal-actions');
      actions.append(count, done);
      foot.append(hint, actions);
      wrap.append(foot);
    }
    return wrap;
  }

  private row(kind: 'heal' | 'hospital', mon: OwnedPokemon, entry: RosterEntry): HTMLElement {
    const row = el('div', 'center-row');
    row.dataset.mon = mon.id;
    const face = document.createElement('img');
    face.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
    face.alt = '';
    face.draggable = false;
    const info = el('div', 'center-row-info');
    info.append(el('strong', '', mon.nickname || entry.ko), el('span', '', `Lv.${mon.level}`));
    if (isHospitalized(mon)) info.append(el('span', 'center-warn', `입원 ${mon.hospitalTurns}턴`));
    if (injuriesOf(mon).length) {
      info.append(el('span', 'center-injuries', injuriesOf(mon).map((type) => injuryDef(type).ko).join(' · ')));
    }
    if (kind === 'heal') {
      row.classList.add('is-heal');
      const fatigue = Math.max(0, Math.min(100, Math.floor(mon.fatigue) || 0));
      info.append(
        el(
          'span',
          'center-fatigue',
          `피로도 ${fatigue} / 100 · 부상확률 ${Math.round(fatigueBand(fatigue).chance * 100)}%`,
        ),
      );
      const gauge = el('div', 'center-fatigue-gauge');
      const fill = el('span', 'center-fatigue-fill');
      fill.style.width = `${fatigue}%`;
      fill.classList.add(fatigue >= 80 ? 'is-danger' : fatigue >= 50 ? 'is-warn' : fatigue >= 20 ? 'is-mid' : 'is-ok');
      gauge.append(fill);
      info.append(gauge);
      const selected = this.selectedHeal.has(mon.id);
      row.classList.toggle('is-selected', selected);
      row.setAttribute('role', 'button');
      row.setAttribute('aria-pressed', String(selected));
      row.tabIndex = 0;
      const check = el('span', `center-row-select${fatigue <= 0 ? ' is-disabled' : ''}`, selected ? '선택됨' : '선택');
      row.append(face, info, check);
      const toggle = (): void => this.toggleHeal(mon.id);
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        toggle();
      });
      return row;
    }
    const button = skyButton('입원', 'is-primary');
    button.dataset.action = 'hospital';
    button.disabled = isHospitalized(mon) || injuriesOf(mon).length === 0 || this.busy;
    button.addEventListener('click', () => void this.apply('hospital', mon));
    row.append(face, info, button);
    return row;
  }

  private toggleHeal(monId: string): void {
    if (this.busy) return;
    const mon = this.career.owned.find((row) => row.id === monId);
    if (!mon || mon.fatigue <= 0) return;
    if (this.selectedHeal.has(monId)) {
      this.selectedHeal.delete(monId);
    } else if (this.selectedHeal.size >= 3) {
      this.notice = '피로도 회복은 최대 3마리까지 선택할 수 있습니다.';
      this.render();
      return;
    } else {
      this.selectedHeal.add(monId);
    }
    this.notice = '';
    this.render();
  }

  private async applyHeal(): Promise<void> {
    if (this.busy || this.selectedHeal.size === 0) return;
    const ids = [...this.selectedHeal];
    const next = healAtCenterMany(this.career, ids);
    if (!next) return;
    if (this.options.onHealTurn) {
      this.busy = true;
      this.pendingHeal = { ids, next };
      this.selectedHeal.clear();
      this.showHealScene(ids);
      return;
    }
    this.busy = true;
    try {
      await this.options.onSave(next);
      this.career = next;
      this.selectedHeal.clear();
      void sound.playSfx('success');
      this.notice = `${ids.length}마리의 피로도를 회복했습니다.`;
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  /** 회복 연출: 센터 배경 위에서 3초 진행한 뒤 닫기 → 턴 넘김 (훈련 결과창과 같은 방식). */
  private showHealScene(ids: readonly string[]): void {
    const scene = el('div', 'center-heal-scene');
    scene.style.setProperty('--center-heal-art', `url("${ASSET_BASE}ui/center/hospital.png")`);
    scene.addEventListener('pointerdown', (event) => event.stopPropagation());
    const panel = el('section', 'center-heal-panel');
    useSkyArt(panel);
    const kicker = el('p', 'center-heal-kicker', '포켓몬센터');
    const title = el('h2', 'center-heal-title', '포켓몬을 회복하는 중...');
    const portraits = el('div', 'center-heal-portraits');
    for (const id of ids) {
      const mon = this.career.owned.find((row) => row.id === id);
      if (!mon) continue;
      const entry = this.options.byKey.get(mon.speciesKey);
      const figure = el('figure', 'center-heal-mon');
      const frame = el('div', 'center-heal-portrait');
      if (entry) {
        const image = document.createElement('img');
        image.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
        image.alt = '';
        image.draggable = false;
        frame.append(image);
      }
      figure.append(frame, el('figcaption', '', mon.nickname || entry?.ko || '포켓몬'));
      portraits.append(figure);
    }
    const bar = el('div', 'center-heal-bar');
    bar.append(el('span', ''));
    const status = el('p', 'center-heal-status', '회복하는 중...');
    const done = skyButton('닫기', 'is-primary');
    done.type = 'button';
    done.dataset.action = 'center-heal-done';
    done.disabled = true;
    done.addEventListener('click', () => void this.finishHealScene());
    panel.append(kicker, title, portraits, bar, status, done);
    scene.append(panel);
    document.body.append(scene);
    this.healScene = scene;
    this.healReady = false;

    this.healTimer = window.setTimeout(() => {
      this.healTimer = 0;
      if (!this.healScene?.isConnected) return;
      this.healReady = true;
      scene.classList.add('is-ready');
      title.textContent = '회복 완료!';
      status.textContent = `${ids.length}마리의 피로도를 회복했습니다.`;
      done.disabled = false;
      done.focus({ preventScroll: true });
      void sound.playSfx('center-heal');
    }, 3000);
  }

  private async finishHealScene(): Promise<void> {
    const scene = this.healScene;
    const pending = this.pendingHeal;
    if (!scene || !pending || !this.healReady) return;
    this.healReady = false;
    if (this.healTimer) window.clearTimeout(this.healTimer);
    this.healTimer = 0;
    scene.remove();
    this.healScene = null;
    this.pendingHeal = null;
    this.busy = true;
    try {
      const before = this.career.player;
      const advanced = await this.options.onHealTurn?.(pending.next);
      if (!advanced) return;
      this.career = advanced;
      // 스토리 예외 규칙(튜토리얼 회복은 턴을 쓰지 않음)이면 '(1턴)'을 붙이지 않는다
      const turnUsed = advanced.player.period !== before.period || advanced.player.day !== before.day;
      this.notice = `${pending.ids.length}마리의 피로도를 회복했습니다.${turnUsed ? ' (1턴)' : ''}`;
      this.busy = false;
      this.render();
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
      this.busy = false;
      this.render();
    }
  }

  private async apply(kind: 'heal' | 'hospital', mon: OwnedPokemon): Promise<void> {
    if (this.busy) return;
    const next = kind === 'heal' ? healAtCenter(this.career, mon.id) : hospitalizeAtCenter(this.career, mon.id);
    if (!next) return;
    this.busy = true;
    try {
      if (kind === 'heal' && this.options.onHealTurn) {
        const advanced = await this.options.onHealTurn(next);
        if (!advanced) return;
        this.career = advanced;
        void sound.playSfx('center-heal');
        this.notice = `${mon.nickname || '포켓몬'}의 피로도를 회복했습니다. (1턴)`;
        return;
      }
      await this.options.onSave(next);
      this.career = next;
      void sound.playSfx(kind === 'heal' ? 'success' : 'success');
      this.notice = kind === 'heal' ? `${mon.nickname || '포켓몬'}의 피로도를 회복했습니다.` : `${mon.nickname || '포켓몬'}을 입원시켰습니다.`;
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async buy(id: string): Promise<void> {
    if (this.busy) return;
    const next = buyCenterUpgrade(this.career, id as 'facility' | 'nurse');
    if (!next) {
      this.notice = '돈이 부족하거나 최대 레벨입니다.';
      this.render();
      return;
    }
    this.busy = true;
    try {
      await this.options.onSave(next);
      this.career = next;
      this.notice = '';
    } catch (error) {
      this.notice = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }
}
