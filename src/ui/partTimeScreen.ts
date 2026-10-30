// 외출 > 아르바이트 팝업 (2026-10-20, 규칙 src/app/partTime.ts, 장면 src/ui/stageScene.ts).
// 배틀 로비와 같은 크기의 스카이 판, 제목 앞 모래시계.
//  알바 고르기: 4+3 카드(시설 배경 미리보기·이름·우대 타입(시급 +20%)·수당) → 누르면 포켓몬 고르기 / [뒤로] = 닫기(턴 없음)
//  포켓몬 고르기: 목장 포켓몬 카드(우대 타입이면 '우대') → [다음] / [뒤로]
//  준비: 시설 배경 위 포켓몬 → [아르바이트 시작] / [뒤로]
//  일하는 중: 5초 좌우 왕복 + 게이지 + '아르바이트 중...', 게이지 밑에 1초마다 문구 한 줄(실패 문구는 빨강). 버튼 없음.
//  결과: 모션이 멈추고 배틀 기술명과 같은 팝업으로 대성공!/성공!/실패.../대실패... + 번 돈 → [닫기] = main.ts 가 돈·턴
// 화면은 1280×720 한 장 기준 px.
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE } from '../assets/roster';
import { sound } from '../app/sound';
import { partyMons } from '../app/career';
import {
  isPreferred,
  PART_TIME_GRADES,
  PART_TIME_JOBS,
  PART_TIME_LINE_COUNT,
  rollPartTime,
  type PartTimeJob,
  type PartTimeRoll,
} from '../app/partTime';
import { isEconomyDown, multiplierLabel, partTimeMultiplier } from '../app/economy';
import { canParticipate, participationBlockReason } from '../app/fatigue';
import { partTimeSkillBonus, partTimeWageMultiplier } from '../app/partTimeUpgrades';
import { PART_TIME_UPGRADE_CATEGORIES, buyPartTimeUpgrade, partTimeLevel, type PartTimeUpgradeId } from '../app/partTimeUpgrades';
import { UpgradePanel } from './upgradePanel';
import { DATA } from '../game/data';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { turnCostIcon } from './battleLobby';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import { pickMonList, StageView } from './stageScene';
import './battleLobby.css';
import './trainingScreen.css';
import './partTimeScreen.css';

export type PartTimePhase = 'jobs' | 'pick' | 'ready' | 'working' | 'result' | 'upgrade';

/** 포켓몬이 서는 자리와 왕복 범위 (판 px) */
const MON_HOME_X = 300;
const PACE_MIN = 110;
const PACE_MAX = 490;

export interface PartTimeOutcome {
  jobId: string;
  monId: string;
  roll: PartTimeRoll;
}

export interface PartTimeScreenOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  /** 업그레이드 구매를 바로 저장한다 */
  onSave: (career: CareerSaveV1) => Promise<void>;
  /** 창이 닫혔다. 일을 마쳤으면 결과(돈을 넣고 턴을 넘길 것), 시작 전에 그만뒀으면 null */
  onClose: (outcome: PartTimeOutcome | null) => void;
}

const typeKo = (type: string): string => DATA.types[type]?.ko ?? type;

export class PartTimeScreen {
  readonly root: HTMLElement;
  /** 결과 난수 (probe 가 바꿔 끼운다) */
  rng: () => number = Math.random;
  /** 일하는 시간 (ms, probe 가 줄일 수 있다) */
  workMs = 5000;

  private readonly options: PartTimeScreenOptions;
  private career: CareerSaveV1;
  private upgrading = false;
  private readonly panel: HTMLElement;
  private readonly mons: OwnedPokemon[];
  private phase: PartTimePhase = 'jobs';
  private job: PartTimeJob | null = null;
  private monId: string | null = null;
  private roll: PartTimeRoll | null = null;
  private shown = 0;
  private workStart = 0;
  private gaugeValue = 0;
  private error = '';
  private readonly view: StageView;

  constructor(options: PartTimeScreenOptions) {
    this.options = options;
    this.career = options.career;
    this.mons = partyMons(options.career, options.byKey).filter((mon) => options.byKey.has(mon.speciesKey));
    this.monId = this.mons.find((mon) => canParticipate(mon))?.id ?? null;
    this.root = el('div', 'sky-scene-backdrop parttime-backdrop');
    useSkyArt(this.root);
    this.root.hidden = true;
    this.panel = el('section', 'sky-scene is-training is-parttime');
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-label', '아르바이트');
    this.root.append(this.panel);
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => event.stopPropagation());
    this.view = new StageView(`ui/parttime/${PART_TIME_JOBS[0].id}.png`, MON_HOME_X);
    this.view.onTick = (_dt, now) => this.tick(now);
  }

  get current(): OwnedPokemon | null {
    return this.mons.find((mon) => mon.id === this.monId) ?? null;
  }

  /** probe·디버그용 */
  state(): {
    phase: PartTimePhase;
    jobId: string | null;
    monId: string | null;
    gauge: number;
    shown: number;
    roll: PartTimeRoll | null;
    stage: ReturnType<StageView['state']>;
  } {
    return {
      phase: this.phase,
      jobId: this.job?.id ?? null,
      monId: this.monId,
      gauge: this.gaugeValue,
      shown: this.shown,
      roll: this.roll,
      stage: this.view.state(),
    };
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
    this.view.stop();
    window.removeEventListener('keydown', this.onKey, true);
    this.root.remove();
    const done = this.phase === 'result' && this.roll && this.job && this.monId;
    this.options.onClose(done ? { jobId: this.job!.id, monId: this.monId!, roll: this.roll! } : null);
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (this.phase === 'upgrade') {
      this.closeUpgrade();
      return;
    }
    // 고르기·준비 단계는 한 단계 뒤로(첫 단계면 닫기), 결과는 닫기. 일하는 중에는 막는다.
    if (this.phase === 'jobs' || this.phase === 'result') this.close();
    else if (this.phase !== 'working') this.back();
  };

  // ---- 화면 ----

  private render(): void {
    this.panel.replaceChildren(this.renderHead(), this.renderBody());
    // 일하는 중에는 버튼 줄을 그리지 않는다
    if (this.phase !== 'working') this.panel.append(this.renderFoot());
    this.panel.dataset.phase = this.phase;
    const primary = this.panel.querySelector<HTMLButtonElement>('.sky-scene-foot .is-primary:not(:disabled)');
    primary?.focus({ preventScroll: true });
  }

  private renderHead(): HTMLElement {
    if (this.phase === 'upgrade') {
      const head = el('header', 'sky-scene-head training-upgrade-head');
      head.append(el('p', 'training-upgrade-kicker', '아르바이트'));
      head.append(el('h2', 'training-upgrade-title', '아르바이트 업그레이드'));
      head.append(el('p', 'training-upgrade-lead', '시설을 업그레이드해 아르바이트 효율을 높이세요.'));
      head.append(el('span', 'training-upgrade-money', `소지금 ${this.career.player.money.toLocaleString('ko-KR')}G`));
      return head;
    }
    const head = el('header', 'sky-scene-head');
    const title = el('h2', 'sky-scene-title training-title');
    title.append(turnCostIcon(), el('span', '', this.job && this.phase !== 'jobs' ? `아르바이트 · ${this.job.name}` : '아르바이트'));
    // 장면 단계는 판이 빠듯해 위 작은 글자·안내를 뺀다
    const compact = this.phase === 'working' || this.phase === 'result';
    if (!compact) head.append(el('p', 'sky-scene-kicker', '외출'));
    head.append(title);
    const lead =
      this.phase === 'jobs'
        ? '어떤 아르바이트를 할까요?'
        : this.phase === 'pick'
          ? '일할 포켓몬을 고르세요. 우대 타입이면 시급이 20% 오릅니다.'
          : this.phase === 'ready'
            ? '[아르바이트 시작]을 누르면 5초 동안 일합니다.'
            : '';
    if (lead) head.append(el('p', 'sky-scene-lead', lead));
    return head;
  }

  private renderBody(): HTMLElement {
    const body = el('div', 'sky-scene-body training-body');
    if (this.phase === 'upgrade') {
      body.classList.add('is-upgrade');
      const panel = new UpgradePanel({
        categories: PART_TIME_UPGRADE_CATEGORIES,
        levels: {
          career: partTimeLevel(this.career, 'career'),
          skill: partTimeLevel(this.career, 'skill'),
          knowhow: partTimeLevel(this.career, 'knowhow'),
        },
        money: this.career.player.money,
        busy: this.upgrading,
        onBuy: (id) => void this.buyUpgrade(id as PartTimeUpgradeId),
      });
      body.append(panel.root);
      return body;
    }
    if (this.phase === 'jobs') {
      body.append(this.renderJobs());
    } else if (this.mons.length === 0) {
      body.append(el('p', 'sky-scene-note', '목장에 일할 포켓몬이 없습니다.'));
    } else if (this.phase === 'pick') {
      const job = this.job!;
      body.append(
        pickMonList({
          mons: this.mons,
          byKey: this.options.byKey,
          selectedId: this.monId,
          onPick: (id) => {
            const picked = this.mons.find((mon) => mon.id === id);
            if (!picked || !canParticipate(picked)) return;
            this.monId = id;
            this.render();
          },
          disabledReason: (mon) => (canParticipate(mon) ? null : (participationBlockReason(mon) ?? '행동불가')),
          showFatigue: true,
          detail: (_mon, entry) => entry.types.map(typeKo).join(' · '),
          badge: (_mon, entry) => (isPreferred(entry, job) ? '우대' : null),
        }),
      );
    } else {
      body.append(this.renderStage());
      if (this.phase !== 'result') body.append(this.renderGauge());
      if (this.phase !== 'ready') body.append(this.renderLog());
    }
    if (this.error) body.append(el('p', 'sky-scene-error', this.error));
    return body;
  }

  private renderJobs(): HTMLElement {
    const grid = el('div', 'parttime-jobs');
    const currentEntry = this.current ? this.options.byKey.get(this.current.speciesKey) : undefined;
    for (const job of PART_TIME_JOBS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'parttime-card';
      card.dataset.job = job.id;
      const thumb = document.createElement('img');
      thumb.className = 'parttime-thumb';
      thumb.src = `${ASSET_BASE}ui/parttime/${job.id}.png`;
      thumb.alt = '';
      thumb.draggable = false;
      thumb.decoding = 'async';
      const economy = partTimeMultiplier(this.career, job.id);
      const wage = currentEntry ? partTimeWageMultiplier(this.career, currentEntry, job) : 1;
      const multiplier = economy * wage;
      // 대실패에도 기본급이 있다 (2026-10-30): 최소 ~ 최대
      const pay = el('span', 'parttime-pay', `하루 ${Math.round(PART_TIME_GRADES.disaster.min * multiplier).toLocaleString('ko-KR')} ~ ${Math.round(PART_TIME_GRADES.great.max * multiplier).toLocaleString('ko-KR')}G`);
      let payMult: HTMLElement | null = null;
      if (multiplier !== 1) {
        const specialDown = isEconomyDown(this.career, job.id);
        const label = specialDown ? `÷${(1 / multiplier).toFixed(1)}` : multiplierLabel(multiplier);
        payMult = el(
          'span',
          `parttime-pay-mult ${multiplier > 1 ? 'is-up' : 'is-down'}`,
          `${label} ${multiplier > 1 ? '상승' : '하락'}`,
        );
      }
      const pref = el('div', 'parttime-pref');
      pref.append(el('span', 'parttime-pref-label', '우대'));
      const types = el('span', 'parttime-types');
      for (const type of job.preferred) {
        const info = DATA.types[type];
        const pill = el('span', 'parttime-type-pill');
        pill.style.setProperty('--type-color', info?.color ?? '#8a86a0');
        const icon = document.createElement('img');
        icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
        icon.alt = '';
        icon.draggable = false;
        pill.append(icon, el('span', '', info?.ko ?? type));
        types.append(pill);
      }
      pref.append(types);
      card.append(
        thumb,
        el('strong', 'parttime-name', job.name),
        pref,
        el('span', 'parttime-bonus', '시급 +20%'),
        pay,
      );
      if (payMult) card.append(payMult);
      card.addEventListener('click', () => this.chooseJob(job));
      grid.append(card);
    }
    return grid;
  }

  private renderStage(): HTMLElement {
    const stage = this.view.stage;
    stage.querySelectorAll('.training-nameplate').forEach((node) => node.remove());
    const mon = this.current;
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    if (mon && entry && this.phase === 'ready') {
      const plate = el('div', 'training-nameplate');
      plate.style.left = `${MON_HOME_X}px`;
      const name = el('span', 'training-name');
      name.append(el('strong', '', mon.nickname || entry.ko), el('span', 'training-level', ` Lv.${mon.level}`));
      if (this.job && isPreferred(entry, this.job)) name.append(el('span', 'parttime-plate-pref', ' 우대'));
      plate.append(name);
      stage.append(plate);
    }
    return this.view.frame;
  }

  private renderGauge(): HTMLElement {
    const wrap = el('div', 'training-gauge-row');
    if (this.phase === 'ready') {
      const job = this.job!;
      const entry = this.current ? this.options.byKey.get(this.current.speciesKey) : undefined;
      const pref = entry && isPreferred(entry, job);
      wrap.append(el('p', 'sky-scene-note training-hint', pref ? '우대 타입! 시급이 20% 오릅니다.' : `우대 타입: ${job.preferred.map(typeKo).join('·')}`));
      return wrap;
    }
    const track = el('div', 'training-gauge');
    const fill = el('div', 'training-gauge-fill');
    fill.style.width = `${Math.round(this.gaugeValue * 1000) / 10}%`;
    track.append(fill);
    wrap.append(track, el('span', 'training-gauge-text', '아르바이트 중...'));
    return wrap;
  }

  private renderLog(): HTMLElement {
    const log = el('ol', 'parttime-log');
    const lines = this.roll?.lines ?? [];
    for (let i = 0; i < Math.min(this.shown, lines.length); i++) {
      const line = lines[i];
      const li = el('li', `parttime-line${line.bad ? ' is-bad' : line.good ? ' is-good' : ''}`, line.text);
      li.dataset.bad = String(line.bad);
      log.append(li);
    }
    return log;
  }

  private renderFoot(): HTMLElement {
    const foot = el('footer', 'sky-scene-foot');
    const add = (label: string, action: string, onClick: () => void, primary = false, disabled = false): void => {
      const button = skyButton(label, primary ? 'is-primary' : '');
      button.dataset.action = action;
      button.disabled = disabled;
      button.addEventListener('click', onClick);
      foot.append(button);
    };
    if (this.phase === 'upgrade') {
      add('닫기', 'close-upgrade', () => this.closeUpgrade(), true);
      return foot;
    }
    if (this.phase === 'jobs' || this.phase === 'ready') add('업그레이드', 'open-upgrade', () => this.openUpgrade());
    if (this.phase === 'jobs') {
      add('뒤로', 'quit', () => this.close());
    } else if (this.phase === 'pick') {
      add('뒤로', 'back', () => this.back());
      add('다음', 'choose', () => void this.toReady(), true, !this.current);
    } else if (this.phase === 'ready') {
      add('뒤로', 'back', () => this.back());
      add('아르바이트 시작', 'start', () => this.start(), true, !this.view.loaded || !this.current || !canParticipate(this.current));
    } else if (this.phase === 'result') {
      add('닫기', 'close', () => this.close(), true);
    }
    return foot;
  }

  // ---- 동작 ----

  private openUpgrade(): void {
    if (this.phase !== 'jobs' && this.phase !== 'ready') return;
    this.phase = 'upgrade';
    this.error = '';
    this.render();
  }

  private closeUpgrade(): void {
    if (this.phase !== 'upgrade') return;
    this.phase = 'jobs';
    this.error = '';
    this.render();
  }

  private async buyUpgrade(id: PartTimeUpgradeId): Promise<void> {
    if (this.upgrading) return;
    const next = buyPartTimeUpgrade(this.career, id);
    if (!next) {
      this.error = '돈이 부족하거나 최대 레벨입니다.';
      this.render();
      return;
    }
    this.upgrading = true;
    this.error = '';
    this.render();
    try {
      await this.options.onSave(next);
      this.career = next;
    } catch (error) {
      this.error = `저장하지 못했습니다: ${(error as Error).message}`;
    } finally {
      this.upgrading = false;
      this.render();
    }
  }

  private chooseJob(job: PartTimeJob): void {
    if (this.phase !== 'jobs') return;
    this.job = job;
    this.view.setBackground(`ui/parttime/${job.id}.png`);
    this.phase = 'pick';
    this.render();
  }

  private back(): void {
    if (this.phase === 'pick') {
      this.phase = 'jobs';
    } else if (this.phase === 'ready') {
      this.view.stop();
      this.phase = 'pick';
    } else {
      return;
    }
    this.error = '';
    this.render();
  }

  private async toReady(): Promise<void> {
    const mon = this.current;
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    if (this.phase !== 'pick' || !mon || !entry) return;
    this.phase = 'ready';
    this.error = '';
    this.render();
    this.view.start();
    try {
      await this.view.setMon(mon, entry);
    } catch (error) {
      this.error = `그림을 불러오지 못했습니다: ${(error as Error).message}`;
    }
    if (this.phase === 'ready' && this.current?.id === mon.id) this.render();
  }

  private start(): void {
    const mon = this.current;
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    if (this.phase !== 'ready' || !mon || !entry || !this.job || !this.view.loaded || !canParticipate(mon)) return;
    // 결과는 처음부터 정해 두고, 문구가 그 결과에 맞게 나온다.
    // 이번 주 경제 배율은 결과 금액에 바로 곱해 화면과 저장 금액을 맞춘다.
    const roll = rollPartTime(this.job, entry, mon.nickname || entry.ko, this.rng, partTimeSkillBonus(this.career));
    const multiplier = partTimeMultiplier(this.career, this.job.id) * partTimeWageMultiplier(this.career, entry, this.job);
    this.roll = multiplier === 1 ? roll : { ...roll, money: Math.max(0, Math.round(roll.money * multiplier)) };
    this.phase = 'working';
    this.shown = 0;
    this.gaugeValue = 0;
    this.workStart = performance.now();
    this.view.startPace(PACE_MIN, PACE_MAX);
    this.render();
  }

  private tick(now: number): void {
    if (this.phase !== 'working' || !this.roll) return;
    const elapsed = now - this.workStart;
    this.gaugeValue = Math.min(1, elapsed / Math.max(1, this.workMs));
    const fill = this.panel.querySelector<HTMLElement>('.training-gauge-fill');
    if (fill) fill.style.width = `${Math.round(this.gaugeValue * 1000) / 10}%`;
    // 문구: 1초 간격(일하는 시간 ÷ 5)의 가운데마다 한 줄 (0.5초·1.5초 … 4.5초)
    const interval = this.workMs / PART_TIME_LINE_COUNT;
    const due = Math.min(PART_TIME_LINE_COUNT, Math.floor(elapsed / interval + 0.5));
    if (due > this.shown) {
      this.shown = due;
      const log = this.panel.querySelector('.parttime-log');
      if (log) log.replaceWith(this.renderLog());
    }
    if (this.gaugeValue >= 1) this.finish();
  }

  private finish(): void {
    const roll = this.roll!;
    this.view.freeze();
    this.shown = PART_TIME_LINE_COUNT;
    this.gaugeValue = 1;
    this.phase = 'result';
    this.render();
    const grade = PART_TIME_GRADES[roll.grade];
    void sound.playSfx(roll.grade === 'great' ? 'great-success' : roll.grade === 'good' ? 'success' : 'failure');
    this.view.announce(grade.label, grade.color, { size: 50 });
    this.view.announce(`+${roll.money.toLocaleString('ko-KR')}G`, roll.money > 0 ? '#1a7f37' : '#8fa7c9', { size: 30, y: 343 * 0.36 + 64 });
  }
}
