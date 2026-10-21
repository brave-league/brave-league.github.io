// 목장 메뉴 [훈련 > 트레이닝] 팝업 (2026-10-20, 규칙 src/app/training.ts, 장면 src/ui/stageScene.ts).
// 배틀 로비와 같은 크기의 스카이 판.
//  고르기: 목장 포켓몬 카드 목록에서 한 마리 → [다음] / [그만두기](턴 없음)
//  준비: 테두리 친 훈련 배경(자료/ui/training), 왼쪽 내 포켓몬(샌드백 쪽=오른쪽을 봄)·오른쪽 샌드백 → [훈련 시작] / [뒤로]
//  훈련: 샌드백 앞으로 걸어가 공격 모션을 되풀이(샌드백이 흔들림), 아래 게이지 3초 + '훈련중...'. 버튼은 없다(사용자 지시).
//  결과: 모션이 멈추고 대성공!/성공!/실패... + 받은 노력치 → [다음]
//  투자: '노력치를 어떤 능력치에 투자할까요?' 여섯 능력치 세로, [+1][+5][+10], [초기화] [완료] (다 나눠야 완료, 한도에 막히면 남는 점수는 사라짐)
//  끝: 'ㅇㅇ의 훈련이 끝났다!' + 바뀐 노력치·능력치 → [닫기] = main.ts 가 턴을 넘긴다
// 화면은 1280×720 한 장 기준 px.
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE } from '../assets/roster';
import { normalizeOwned, partyMons } from '../app/career';
import {
  applyTraining,
  blockedByCap,
  canAdd,
  canFinish,
  emptyPlan,
  EV_STAT_MAX,
  evsOf,
  evTotal,
  pointsLeft,
  rollTraining,
  TRAINING_GRADES,
  type EvPlan,
  type TrainingOutcome,
  type TrainingRoll,
} from '../app/training';
import { STAT_KEYS, type StatKey } from '../game/build';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { turnCostIcon } from './battleLobby';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import { GROUND_Y, pickMonList, STAGE_SCALE, StageView } from './stageScene';
import './battleLobby.css';
import './trainingScreen.css';

export type TrainingPhase = 'pick' | 'ready' | 'training' | 'result' | 'allocate' | 'done';

const STAT_LABELS: Record<StatKey, string> = { hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' };
const STEPS = [1, 5, 10] as const;

/** 포켓몬이 서는 자리(가운데 x)와 샌드백 자리 */
const MON_HOME_X = 165;
const SANDBAG_X = 450;
/** 샌드백 배율 (21×22 → 76×79) */
const SANDBAG_SCALE = STAGE_SCALE * 1.5;

export interface TrainingScreenOptions {
  career: CareerSaveV1;
  byKey: Map<string, RosterEntry>;
  /** [완료]: 노력치를 더한 세이브를 저장한다 (턴은 아직) */
  onSave: (career: CareerSaveV1) => Promise<void>;
  /** 창이 닫혔다. 훈련을 마쳤으면 결과(턴을 넘길 것), 시작 전에 그만뒀으면 null */
  onClose: (outcome: TrainingOutcome | null) => void;
}

export class TrainingScreen {
  readonly root: HTMLElement;
  /** 결과 난수 (probe 가 바꿔 끼운다) */
  rng: () => number = Math.random;
  /** 게이지 시간 (ms, probe 가 줄일 수 있다) */
  gaugeMs = 3000;

  private readonly options: TrainingScreenOptions;
  private readonly panel: HTMLElement;
  private readonly mons: OwnedPokemon[];
  private index = 0;
  private phase: TrainingPhase = 'pick';
  private roll: TrainingRoll | null = null;
  private plan: EvPlan = emptyPlan();
  private outcome: TrainingOutcome | null = null;
  private busy = false;
  private error = '';

  private readonly view: StageView;
  private readonly sandbag: HTMLImageElement;
  private trainStart = 0;
  private gaugeValue = 0;

  constructor(options: TrainingScreenOptions) {
    this.options = options;
    this.mons = partyMons(options.career, options.byKey).filter((mon) => options.byKey.has(mon.speciesKey));
    this.root = el('div', 'sky-scene-backdrop training-backdrop');
    useSkyArt(this.root);
    this.root.hidden = true;
    this.panel = el('section', 'sky-scene is-training');
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-label', '훈련');
    this.root.append(this.panel);
    this.root.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.root.addEventListener('click', (event) => event.stopPropagation());

    this.view = new StageView('ui/training/training-bg.png', MON_HOME_X);
    this.sandbag = document.createElement('img');
    this.sandbag.className = 'training-sandbag';
    this.sandbag.src = `${ASSET_BASE}ui/training/sandbag.png`;
    this.sandbag.alt = '샌드백';
    this.sandbag.draggable = false;
    this.sandbag.style.width = `${21 * SANDBAG_SCALE}px`;
    this.sandbag.style.height = `${22 * SANDBAG_SCALE}px`;
    this.sandbag.style.left = `${SANDBAG_X - (21 * SANDBAG_SCALE) / 2}px`;
    this.sandbag.style.top = `${GROUND_Y + 4 - 22 * SANDBAG_SCALE}px`;
    this.view.stage.prepend(this.sandbag);
    this.view.onHit = () => this.hitSandbag();
    this.view.onTick = (_dt, now) => this.tickGauge(now);
  }

  get current(): OwnedPokemon | null {
    return this.mons[this.index] ?? null;
  }

  /** probe·디버그용 지금 상태 */
  state(): {
    phase: TrainingPhase;
    monId: string | null;
    anim: string;
    row: number;
    x: number;
    gauge: number;
    hits: number;
    frozen: boolean;
    roll: TrainingRoll | null;
    plan: EvPlan;
    left: number;
    loaded: boolean;
  } {
    const v = this.view.state();
    return {
      phase: this.phase,
      monId: this.current?.id ?? null,
      anim: v.anim,
      row: v.row,
      x: v.x,
      gauge: this.gaugeValue,
      hits: v.hits,
      frozen: v.frozen,
      roll: this.roll,
      plan: { ...this.plan },
      left: this.roll ? pointsLeft(this.roll.points, this.plan) : 0,
      loaded: v.loaded,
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
    this.options.onClose(this.phase === 'done' ? this.outcome : null);
  }

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    // 고르기는 그만두기, 준비는 뒤로, 끝난 뒤엔 닫기. 훈련·결과·투자 중에는 막는다.
    if (this.phase === 'pick' || (this.phase === 'done' && !this.busy)) this.close();
    else if (this.phase === 'ready') this.back();
  };

  // ---- 화면 ----

  private render(): void {
    this.panel.replaceChildren(this.renderHead(), this.renderBody());
    // 훈련 중에는 버튼 줄을 그리지 않는다 (누를 것이 없음, 사용자 지시)
    if (this.phase !== 'training') this.panel.append(this.renderFoot());
    this.panel.dataset.phase = this.phase;
    const primary = this.panel.querySelector<HTMLButtonElement>('.sky-scene-foot .is-primary:not(:disabled)');
    primary?.focus({ preventScroll: true });
  }

  private renderHead(): HTMLElement {
    const head = el('header', 'sky-scene-head');
    head.append(el('p', 'sky-scene-kicker', '훈련'));
    const title = el('h2', 'sky-scene-title training-title');
    title.append(turnCostIcon(), el('span', '', '트레이닝'));
    head.append(title);
    const lead =
      this.phase === 'pick'
        ? '훈련할 포켓몬을 고르세요.'
        : this.phase === 'ready'
          ? '샌드백을 치며 노력치를 얻습니다.'
          : this.phase === 'training'
            ? '훈련중...'
            : this.phase === 'result'
              ? '훈련 결과가 나왔다!'
              : this.phase === 'allocate'
                ? '노력치를 어떤 능력치에 투자할까요?'
                : '';
    if (lead) head.append(el('p', 'sky-scene-lead', lead));
    return head;
  }

  private renderBody(): HTMLElement {
    const body = el('div', 'sky-scene-body training-body');
    if (this.mons.length === 0) {
      body.append(el('p', 'sky-scene-note', '목장에 훈련할 포켓몬이 없습니다.'));
      return body;
    }
    if (this.phase === 'pick') {
      body.classList.add('is-pick');
      body.append(
        pickMonList({
          mons: this.mons,
          byKey: this.options.byKey,
          selectedId: this.current?.id ?? null,
          onPick: (id) => {
            this.index = Math.max(0, this.mons.findIndex((mon) => mon.id === id));
            this.render();
          },
          detail: (mon) => `노력치 ${evTotal(evsOf(mon))} / 510`,
        }),
      );
    } else if (this.phase === 'allocate') {
      body.append(this.renderAllocate());
    } else if (this.phase === 'done') {
      body.append(this.renderDone());
    } else {
      body.append(this.renderStage(), this.renderGauge());
    }
    if (this.error) body.append(el('p', 'sky-scene-error', this.error));
    return body;
  }

  private renderStage(): HTMLElement {
    // 장면(배경·샌드백·캔버스)은 다시 만들지 않고 이름표·결과 글자만 갈아 끼운다.
    const stage = this.view.stage;
    stage.querySelectorAll('.training-nameplate, .training-verdict').forEach((node) => node.remove());
    const mon = this.current;
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    if (mon && entry) {
      const plate = el('div', 'training-nameplate');
      plate.style.left = `${MON_HOME_X}px`;
      const name = el('span', 'training-name');
      name.append(el('strong', '', mon.nickname || entry.ko), el('span', 'training-level', ` Lv.${mon.level}`));
      plate.append(name);
      stage.append(plate);
    }
    if (this.phase === 'result' && this.roll) {
      const verdict = el('div', `training-verdict is-${this.roll.grade}`);
      verdict.append(
        el('strong', 'training-verdict-label', TRAINING_GRADES[this.roll.grade].label),
        el('span', 'training-verdict-points', `노력치 +${this.roll.points}`),
      );
      stage.append(verdict);
    }
    return this.view.frame;
  }

  private renderGauge(): HTMLElement {
    const wrap = el('div', 'training-gauge-row');
    if (this.phase === 'ready') {
      wrap.append(el('p', 'sky-scene-note training-hint', '[훈련 시작]을 누르면 3초 동안 훈련합니다.'));
      return wrap;
    }
    const track = el('div', 'training-gauge');
    const fill = el('div', 'training-gauge-fill');
    fill.style.width = `${Math.round(this.gaugeValue * 1000) / 10}%`;
    track.append(fill);
    wrap.append(track, el('span', 'training-gauge-text', this.phase === 'training' ? '훈련중...' : '훈련 끝!'));
    return wrap;
  }

  private renderAllocate(): HTMLElement {
    const mon = this.current!;
    const roll = this.roll!;
    const evs = evsOf(mon);
    const left = pointsLeft(roll.points, this.plan);
    const wrap = el('div', 'training-allocate');
    const summary = el('div', 'training-alloc-summary');
    summary.append(
      el('span', 'training-alloc-got', `받은 노력치 ${roll.points}`),
      el('strong', 'training-alloc-left', `남은 노력치 ${left}`),
    );
    summary.querySelector('.training-alloc-left')!.setAttribute('data-left', String(left));
    wrap.append(summary);

    const list = el('div', 'training-alloc-list');
    for (const key of STAT_KEYS) {
      const row = el('div', 'training-alloc-row');
      row.dataset.stat = key;
      const now = evs[key] ?? 0;
      const add = this.plan[key];
      const bar = el('div', 'training-alloc-bar');
      const base = el('span', 'training-alloc-bar-base');
      base.style.width = `${(now / EV_STAT_MAX) * 100}%`;
      const plus = el('span', 'training-alloc-bar-plus');
      plus.style.left = `${(now / EV_STAT_MAX) * 100}%`;
      plus.style.width = `${(add / EV_STAT_MAX) * 100}%`;
      bar.append(base, plus);
      const value = el('span', 'training-alloc-value');
      value.append(el('span', '', String(now)));
      if (add > 0) value.append(el('span', 'training-alloc-add', ` +${add}`));
      value.append(el('span', 'training-alloc-max', ` / ${EV_STAT_MAX}`));
      const buttons = el('div', 'training-alloc-steps');
      for (const step of STEPS) {
        const button = el('button', 'training-step', `+${step}`);
        button.type = 'button';
        button.dataset.step = String(step);
        button.disabled = !canAdd(evs, this.plan, roll.points, key, step);
        button.addEventListener('click', () => this.addPoints(key, step));
        buttons.append(button);
      }
      row.append(el('span', 'training-alloc-label', STAT_LABELS[key]), bar, value, buttons);
      list.append(row);
    }
    wrap.append(list);
    if (left > 0 && blockedByCap(evs, this.plan)) {
      const lost = el('p', 'training-alloc-lost', `노력치 한도(능력치당 ${EV_STAT_MAX} · 합계 510)에 닿아 남은 노력치 ${left}은(는) 사라집니다.`);
      lost.dataset.lost = String(left);
      wrap.append(lost);
    }
    return wrap;
  }

  private renderDone(): HTMLElement {
    const outcome = this.outcome!;
    const entry = this.options.byKey.get(outcome.mon.speciesKey);
    const name = outcome.mon.nickname || entry?.ko || '포켓몬';
    const wrap = el('div', 'training-done');
    wrap.append(el('p', 'training-done-title', `${name}의 훈련이 끝났다!`));
    const list = el('div', 'training-done-list');
    for (const key of STAT_KEYS) {
      const evBefore = outcome.evsBefore[key];
      const evAfter = outcome.evsAfter[key];
      if (evBefore === evAfter) continue;
      const row = el('div', 'training-done-row');
      row.dataset.stat = key;
      row.append(
        el('span', 'training-done-label', STAT_LABELS[key]),
        el('span', 'training-done-ev', `노력치 ${evBefore} → ${evAfter}`),
      );
      const statBefore = outcome.statsBefore[key];
      const statAfter = outcome.statsAfter[key];
      const stat = el('span', 'training-done-stat', `능력치 ${statBefore} → ${statAfter}`);
      stat.classList.toggle('is-up', statAfter > statBefore);
      row.append(stat);
      list.append(row);
    }
    if (!list.childElementCount) list.append(el('p', 'sky-scene-note', '노력치가 한도에 닿아 변한 것이 없습니다.'));
    wrap.append(list);
    return wrap;
  }

  private renderFoot(): HTMLElement {
    const foot = el('footer', 'sky-scene-foot');
    const add = (label: string, action: string, onClick: () => void, primary = false, disabled = false): void => {
      const button = skyButton(label, primary ? 'is-primary' : '');
      button.dataset.action = action;
      button.disabled = disabled || this.busy;
      button.addEventListener('click', onClick);
      foot.append(button);
    };
    if (this.phase === 'pick') {
      add('그만두기', 'quit', () => this.close());
      add('다음', 'choose', () => void this.toReady(), true, !this.current);
    } else if (this.phase === 'ready') {
      add('뒤로', 'back', () => this.back());
      add('훈련 시작', 'start', () => this.start(), true, !this.current || !this.view.loaded);
    } else if (this.phase === 'result') {
      add('다음', 'next', () => this.toAllocate(), true);
    } else if (this.phase === 'allocate') {
      const mon = this.current!;
      add('초기화', 'reset', () => this.resetPlan(), false, Object.values(this.plan).every((v) => v === 0));
      add('완료', 'finish', () => void this.finish(), true, !canFinish(evsOf(mon), this.plan, this.roll!.points));
    } else if (this.phase === 'done') {
      add('닫기', 'close', () => this.close(), true);
    }
    return foot;
  }

  // ---- 동작 ----

  /** 고른 포켓몬으로 장면을 연다 (그림을 불러오는 동안 [훈련 시작]은 막힌다) */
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

  private back(): void {
    if (this.phase !== 'ready') return;
    this.view.stop();
    this.phase = 'pick';
    this.error = '';
    this.render();
  }

  private start(): void {
    if (this.phase !== 'ready' || !this.current || !this.view.loaded) return;
    this.phase = 'training';
    this.gaugeValue = 0;
    this.trainStart = performance.now();
    // 샌드백 왼쪽 끝 앞까지 걸어가 공격
    this.view.startAttack(SANDBAG_X - (21 * SANDBAG_SCALE) / 2);
    this.render();
  }

  private tickGauge(now: number): void {
    if (this.phase !== 'training') return;
    this.gaugeValue = Math.min(1, (now - this.trainStart) / Math.max(1, this.gaugeMs));
    const fill = this.panel.querySelector<HTMLElement>('.training-gauge-fill');
    if (fill) fill.style.width = `${Math.round(this.gaugeValue * 1000) / 10}%`;
    if (this.gaugeValue >= 1) this.finishTraining();
  }

  private hitSandbag(): void {
    // 애니메이션을 처음부터 다시 걸려면 클래스를 뺐다가 다음 프레임에 붙인다
    this.sandbag.classList.remove('is-hit');
    void this.sandbag.offsetWidth;
    this.sandbag.classList.add('is-hit');
  }

  private finishTraining(): void {
    this.view.freeze();
    this.gaugeValue = 1;
    this.roll = rollTraining(this.rng);
    this.plan = emptyPlan();
    this.phase = 'result';
    this.render();
  }

  private toAllocate(): void {
    if (this.phase !== 'result') return;
    this.phase = 'allocate';
    this.view.stop();
    this.render();
  }

  private addPoints(stat: StatKey, n: number): void {
    const mon = this.current;
    if (this.phase !== 'allocate' || !mon || !this.roll) return;
    if (!canAdd(evsOf(mon), this.plan, this.roll.points, stat, n)) return;
    this.plan[stat] += n;
    this.render();
  }

  private resetPlan(): void {
    if (this.phase !== 'allocate') return;
    this.plan = emptyPlan();
    this.render();
  }

  private async finish(): Promise<void> {
    const mon = this.current;
    if (this.phase !== 'allocate' || !mon || !this.roll || this.busy) return;
    if (!canFinish(evsOf(mon), this.plan, this.roll.points)) return;
    const entry = this.options.byKey.get(mon.speciesKey);
    if (!entry) return;
    const outcome = applyTraining(this.options.career, mon.id, this.plan, entry);
    if (!outcome) return;
    this.busy = true;
    this.render();
    try {
      await this.options.onSave(outcome.career);
    } catch (error) {
      this.busy = false;
      this.error = `저장하지 못했습니다: ${(error as Error).message}`;
      this.render();
      return;
    }
    this.busy = false;
    this.error = '';
    this.outcome = outcome;
    this.mons[this.index] = normalizeOwned(outcome.mon, entry);
    this.phase = 'done';
    this.render();
  }
}
