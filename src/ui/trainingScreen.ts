// 목장 메뉴 [훈련 > 트레이닝] 팝업 (2026-10-20, 규칙 src/app/training.ts, 장면 src/ui/stageScene.ts).
// 배틀 로비와 같은 크기의 스카이 판.
//  고르기: 목장 포켓몬 카드 목록에서 1~N마리 → [다음] / [그만두기](턴 없음)
//  준비: 테두리 친 훈련 배경(자료/ui/training), 왼쪽 내 포켓몬(샌드백 쪽=오른쪽을 봄)·오른쪽 샌드백 → [훈련 시작] / [뒤로]
//  훈련: 샌드백 앞으로 걸어가 공격 모션을 되풀이(샌드백이 흔들림), 아래 게이지 3초 + '훈련중...'. 버튼은 없다(사용자 지시).
//  결과: 선택한 N마리 각자의 대성공!/성공!/실패... + 받은 노력치 → [다음]
//  투자: '노력치를 어떤 능력치에 투자할까요?' 여섯 능력치 세로, [+1][+5][+10], [초기화] [완료/다음]
//  끝: 'ㅇㅇ의 훈련이 끝났다!' + 바뀐 노력치·능력치 → [닫기] = main.ts 가 턴을 넘긴다
//  업그레이드: 훈련 팝업의 [업그레이드] → 왼쪽 시설 목록 + 오른쪽 LV 목록/구매 (2026-10-23).
// 화면은 1280×720 한 장 기준 px.
import type { RosterEntry } from '../assets/roster';
import { ASSET_BASE, portraitUrl } from '../assets/roster';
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
  WEATHER_BONUS_MULTIPLIER,
  WEATHER_SUCCESS_PENALTY,
  type EvPlan,
  type TrainingOutcome,
  type TrainingRoll,
} from '../app/training';
import { trainingWeatherFor, type TrainingWeather } from '../app/weather';
import { applyActionFatigue, canParticipate, FATIGUE_COST, participationBlockReason } from '../app/fatigue';
import {
  buyTrainingUpgrade,
  gearBonus,
  nextUpgradeLevel,
  safetyBonus,
  TRAINING_UPGRADE_DEFS,
  trainingCapacity,
  trainingUpgradesOf,
  upgradeDef,
  upgradeLevel,
  type TrainingUpgradeId,
} from '../app/trainingUpgrades';
import { DATA } from '../game/data';
import { STAT_KEYS, type StatKey } from '../game/build';
import type { CareerSaveV1, OwnedPokemon } from '../shared/types';
import { turnCostIcon } from './battleLobby';
import { el } from './dom';
import { skyButton, useSkyArt } from './skyDialog';
import { GROUND_Y, pickMonList, STAGE_SCALE, StageView } from './stageScene';
import { frontSpriteEl } from './story/frontSprite';
import './battleLobby.css';
import './trainingScreen.css';

export type TrainingPhase = 'pick' | 'ready' | 'training' | 'result' | 'allocate' | 'done' | 'upgrade';

const STAT_LABELS: Record<StatKey, string> = { hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' };
const STEPS = [1, 5, 10] as const;

/** 포켓몬이 서는 자리(가운데 x)와 샌드백 자리 */
const MON_HOME_X = 165;
const SANDBAG_X = 450;
/** 샌드백 배율 (21×22 → 76×79) */
const SANDBAG_SCALE = STAGE_SCALE * 1.5;

interface RolledMon {
  monId: string;
  roll: TrainingRoll;
  points: number;
  weather: TrainingWeather | null;
}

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
  private career: CareerSaveV1;
  /** 고른 순서 (최대 trainingCapacity). 첫 마리가 연출의 대표다. */
  private selectedIds: string[] = [];
  private squad: OwnedPokemon[] = [];
  private rolls: RolledMon[] = [];
  private outcomes: TrainingOutcome[] = [];
  private pendingCareer: CareerSaveV1 | null = null;
  private index = 0;
  private phase: TrainingPhase = 'pick';
  private upgradeCategory: TrainingUpgradeId = 'gear';
  private upgradeReturnPhase: TrainingPhase = 'pick';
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
    this.career = options.career;
    this.mons = partyMons(options.career, options.byKey).filter((mon) => options.byKey.has(mon.speciesKey));
    const first = this.mons.find((mon) => canParticipate(mon));
    this.selectedIds = first ? [first.id] : [];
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
    if (this.phase === 'pick' || this.phase === 'upgrade') {
      return this.mons.find((mon) => mon.id === this.selectedIds[0]) ?? this.mons[0] ?? null;
    }
    return this.squad[this.index] ?? this.squad[0] ?? null;
  }

  private get capacity(): number {
    return trainingCapacity(this.career);
  }

  private get currentPoints(): number {
    return this.rolls[this.index]?.points ?? this.roll?.points ?? 0;
  }

  private selectedMons(): OwnedPokemon[] {
    return this.selectedIds
      .map((id) => this.mons.find((mon) => mon.id === id))
      .filter((mon): mon is OwnedPokemon => Boolean(mon));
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
    selectedIds: string[];
    squad: string[];
    index: number;
    capacity: number;
    rolls: Array<{ monId: string; grade: string; points: number }>;
    money: number;
    upgrades: { gear: number; safety: number; space: number };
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
      left: this.roll ? pointsLeft(this.currentPoints, this.plan) : 0,
      loaded: v.loaded,
      selectedIds: [...this.selectedIds],
      squad: this.squad.map((mon) => mon.id),
      index: this.index,
      capacity: this.capacity,
      rolls: this.rolls.map((entry) => ({ monId: entry.monId, grade: entry.roll.grade, points: entry.points })),
      money: this.career.player.money,
      upgrades: { ...trainingUpgradesOf(this.career) },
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
    // 업그레이드는 닫기, 고르기는 그만두기, 준비는 뒤로, 끝난 뒤엔 닫기. 훈련·결과·투자 중에는 막는다.
    if (this.phase === 'upgrade') this.closeUpgrade();
    else if (this.phase === 'pick' || (this.phase === 'done' && !this.busy)) this.close();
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
    if (this.phase === 'upgrade') {
      const head = el('header', 'sky-scene-head training-upgrade-head');
      head.append(el('p', 'training-upgrade-kicker', '훈련'));
      head.append(el('h2', 'training-upgrade-title', '훈련장 업그레이드'));
      head.append(el('p', 'training-upgrade-lead', '시설을 업그레이드해 훈련 효율을 높이세요.'));
      head.append(
        el('span', 'training-upgrade-money', `소지금 ${this.career.player.money.toLocaleString('ko-KR')}G`),
      );
      return head;
    }
    const head = el('header', 'sky-scene-head');
    head.append(el('p', 'sky-scene-kicker', '훈련'));
    const title = el('h2', 'sky-scene-title training-title');
    title.append(turnCostIcon(), el('span', '', '트레이닝'));
    head.append(title);
    const lead =
      this.phase === 'pick'
        ? `훈련할 포켓몬을 고르세요.${this.capacity > 1 ? ` (최대 ${this.capacity}마리)` : ''}`
        : this.phase === 'ready'
          ? this.squad.length > 1
            ? `${this.squad.length}마리가 함께 훈련합니다.`
            : '샌드백을 치며 노력치를 얻습니다.'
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
    if (this.phase === 'upgrade') {
      body.classList.add('is-upgrade');
      body.append(this.renderUpgrade());
      return body;
    }
    const weather = this.currentWeather();
    if (weather) body.append(this.renderWeather(weather));
    if (this.phase === 'pick') {
      body.classList.add('is-pick');
      body.append(
        pickMonList({
          mons: this.mons,
          byKey: this.options.byKey,
          selectedId: this.selectedIds[0] ?? null,
          showTypes: true,
          badges: (_mon, entry) => this.weatherBadges(entry),
          disabledReason: (mon) => (canParticipate(mon) ? null : (participationBlockReason(mon) ?? '행동불가')),
          selectedIds: this.selectedIds,
          maxSelected: this.capacity,
          onPick: (id) => this.togglePick(id),
          detail: (mon) => `노력치 ${evTotal(evsOf(mon))} / 510`,
        }),
      );
    } else if (this.phase === 'allocate') {
      body.classList.add('is-allocate');
      body.append(this.renderAllocate());
    } else if (this.phase === 'done') {
      body.append(this.renderDone());
    } else if (this.squad.length > 1) {
      body.append(this.renderTeamStack(), this.renderGauge());
      if (this.phase === 'result') body.append(this.renderResults());
    } else {
      body.append(this.renderStage(), this.renderGauge());
    }
    if (this.error) body.append(el('p', 'sky-scene-error', this.error));
    return body;
  }

  /** 이번 주 날씨가 지금 훈련 중인 포켓몬에 어떻게 걸리는지 */
  private currentWeather(): TrainingWeather | null {
    const mon = this.current;
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    return entry ? trainingWeatherFor(this.career, entry.types) : null;
  }

  private renderWeather(weather: TrainingWeather): HTMLElement {
    const wrap = el('div', 'training-weather');
    const head = el('div', 'training-weather-head');
    head.append(el('span', 'training-weather-kicker', '날씨'), el('strong', 'training-weather-name', weather.weather.name));
    wrap.append(head, this.weatherTypes('노력치 2배', weather.weather.typesUp, 'up'), this.weatherTypes('성공률 15% 감소', weather.weather.typesDown, 'down'));
    return wrap;
  }

  private weatherBadges(entry: RosterEntry): Array<{ text: string; tone: 'up' | 'down' }> {
    const weather = trainingWeatherFor(this.career, entry.types);
    const badges: Array<{ text: string; tone: 'up' | 'down' }> = [];
    if (weather?.bonus) badges.push({ text: '노력치 2배', tone: 'up' });
    if (weather?.penalty) badges.push({ text: '성공률 감소', tone: 'down' });
    return badges;
  }

  private renderBadges(row: HTMLElement, badges: Array<{ text: string; tone: 'up' | 'down' }>): HTMLElement {
    for (const badge of badges) row.append(el('span', `training-badge is-${badge.tone}`, badge.text));
    return row;
  }

  private weatherTypes(label: string, types: string[], tone: 'up' | 'down'): HTMLElement {
    const row = el('div', `training-weather-row is-${tone}`);
    row.append(el('span', 'training-weather-label', label));
    const list = el('span', 'training-weather-types');
    for (const type of types) {
      const info = DATA.types[type];
      const chip = el('span', 'training-weather-type');
      chip.style.setProperty('--type-color', info?.color ?? '#8a86a0');
      const icon = document.createElement('img');
      icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
      icon.alt = '';
      icon.draggable = false;
      chip.append(icon, el('span', '', info?.ko ?? type));
      list.append(chip);
    }
    row.append(list);
    return row;
  }

  /** 2/3마리: 훈련 장면을 세로로 잘라 스택한다 (한 칸일 때는 기존 StageView). */
  private renderTeamStack(): HTMLElement {
    const stack = el('div', `training-team-stack ${this.squad.length === 2 ? 'is-two' : 'is-three'}`);
    if (this.phase === 'training') stack.classList.add('is-training');
    this.squad.forEach((mon, index) => {
      const entry = this.options.byKey.get(mon.speciesKey);
      if (!entry) return;
      const strip = el('div', 'training-team-strip');
      strip.style.backgroundImage = `url("${ASSET_BASE}ui/training/training-bg.png")`;
      const name = el('span', 'training-team-name');
      name.append(el('b', '', `${mon.nickname || entry.ko}`));
      for (const type of entry.types) {
        const icon = document.createElement('img');
        icon.className = 'training-team-type';
        icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
        icon.alt = '';
        icon.draggable = false;
        name.append(icon);
      }
      name.append(el('span', 'training-team-lv', ` Lv.${mon.level}`));
      const order = el('span', 'training-team-order', String(index + 1));
      // 여러 마리 훈련도 한 마리 훈련처럼 도트 스프라이트로 (2026-10-26: 초상화로 뜨던 문제). 샌드백 쪽(오른쪽)을 본다
      const portrait = frontSpriteEl(entry, 3, mon.shiny, mon.gender === 'female', {
        row: 2,
        fitHeight: this.squad.length === 2 ? 116 : 84,
      });
      portrait.classList.add('training-team-mon');
      portrait.style.animationDelay = `${index * 0.09}s`;
      const bag = document.createElement('img');
      bag.className = 'training-team-bag';
      bag.src = `${ASSET_BASE}ui/training/sandbag.png`;
      bag.alt = '';
      bag.draggable = false;
      const badges = this.weatherBadges(entry);
      const badgeRow = badges.length > 0 ? this.renderBadges(el('span', 'training-team-badges'), badges) : null;
      strip.append(name, order, portrait, bag, el('span', 'training-team-impact'));
      if (badgeRow) strip.append(badgeRow);
      stack.append(strip);
    });
    return stack;
  }

  private renderResults(): HTMLElement {
    const wrap = el('div', 'training-results');
    this.rolls.forEach(({ monId, roll, points, weather }) => {
      const mon = this.squad.find((entry) => entry.id === monId);
      const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
      const row = el('div', `training-result-row is-${roll.grade}`);
      row.dataset.mon = monId;
      const face = document.createElement('img');
      if (entry && mon) face.src = portraitUrl(entry, mon.shiny, mon.gender === 'female');
      face.alt = '';
      face.draggable = false;
      const name = el('span', 'training-result-name', mon?.nickname || entry?.ko || '포켓몬');
      const grade = el('span', 'training-result-grade', TRAINING_GRADES[roll.grade].label);
      const gain = el('span', 'training-result-points', `노력치 +${points}`);
      const tags = el('span', 'training-result-tags');
      if (weather?.bonus) tags.append(el('span', 'training-result-tag is-up', '날씨 2배'));
      if (weather?.penalty) tags.append(el('span', 'training-result-tag is-down', '성공률 -15%'));
      row.append(face, name, grade, gain, tags);
      wrap.append(row);
    });
    return wrap;
  }

  private renderUpgrade(): HTMLElement {
    const wrap = el('div', 'training-upgrade');
    const nav = el('nav', 'training-upgrade-nav');
    for (const def of TRAINING_UPGRADE_DEFS) {
      const level = upgradeLevel(this.career, def.id);
      const button = el('button', `training-upgrade-cat${def.id === this.upgradeCategory ? ' is-active' : ''}`);
      button.type = 'button';
      button.dataset.upgrade = def.id;
      button.append(
        el('strong', '', def.ko),
        el('small', '', `현재 LV.${level}`),
        el('small', '', `최대 LV.${def.levels.length - 1}`),
      );
      button.addEventListener('click', () => {
        this.upgradeCategory = def.id;
        this.error = '';
        this.render();
      });
      nav.append(button);
    }

    const def = upgradeDef(this.upgradeCategory);
    const level = upgradeLevel(this.career, def.id);
    const next = nextUpgradeLevel(this.career, def.id);
    const detail = el('section', 'training-upgrade-detail');
    detail.append(
      el('h3', 'training-upgrade-cat-title', def.ko),
      el('p', 'training-upgrade-desc', def.desc),
    );
    const levels = el('div', 'training-upgrade-levels');
    for (const entry of def.levels) {
      const row = el('div', 'training-upgrade-level');
      row.dataset.level = String(entry.level);
      row.classList.toggle('is-owned', entry.level < level);
      row.classList.toggle('is-current', entry.level === level);
      row.classList.toggle('is-locked', entry.level > level);
      row.append(
        el('b', '', `LV.${entry.level}`),
        el('span', '', entry.effect),
        el('em', '', entry.level === 0 ? '기본' : `${entry.price.toLocaleString('ko-KR')}G`),
      );
      levels.append(row);
    }
    detail.append(levels);
    const foot = el('div', 'training-upgrade-foot');
    const nextText = el('span', 'training-upgrade-next');
    if (next) {
      nextText.append(el('span', '', `다음 LV.${next.level}`), el('span', '', next.effect));
    } else {
      nextText.append(el('span', '', '최대 레벨입니다.'));
    }
    foot.append(nextText);
    const buy = skyButton(next ? `${next.price.toLocaleString('ko-KR')}G 구매` : '최대', 'is-primary');
    buy.dataset.action = 'buy-upgrade';
    buy.disabled = !next || this.busy || this.career.player.money < next.price;
    buy.addEventListener('click', () => void this.buyCurrentUpgrade());
    foot.append(buy);
    detail.append(foot);
    wrap.append(nav, detail);
    return wrap;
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
      name.append(el('strong', '', mon.nickname || entry.ko));
      for (const type of entry.types) {
        const icon = document.createElement('img');
        icon.className = 'training-type-icon';
        icon.src = `${ASSET_BASE}ui/brave/types/${type.toLowerCase()}.png`;
        icon.alt = '';
        icon.draggable = false;
        name.append(icon);
      }
      name.append(el('span', 'training-level', ` Lv.${mon.level}`));
      plate.append(name);
      const badges = this.weatherBadges(entry);
      if (badges.length > 0) {
        plate.append(this.renderBadges(el('span', 'training-plate-badges'), badges));
      }
      stage.append(plate);
    }
    if (this.phase === 'result' && this.roll) {
      const verdict = el('div', `training-verdict is-${this.roll.grade}`);
      verdict.append(
        el('strong', 'training-verdict-label', TRAINING_GRADES[this.roll.grade].label),
        el('span', 'training-verdict-points', `노력치 +${this.currentPoints}`),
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
    const points = this.currentPoints;
    const evs = evsOf(mon);
    const left = pointsLeft(points, this.plan);
    const wrap = el('div', 'training-allocate');
    const summary = el('div', 'training-alloc-summary');
    const entry = this.options.byKey.get(mon.speciesKey);
    if (this.squad.length > 1) {
      summary.append(
        el(
          'span',
          'training-alloc-who',
          `${this.index + 1}/${this.squad.length} · ${mon.nickname || entry?.ko || '포켓몬'}`,
        ),
      );
    }
    summary.append(
      el('span', 'training-alloc-got', `받은 노력치 ${points}`),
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
        button.disabled = !canAdd(evs, this.plan, points, key, step);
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
    const outcomes = this.outcomes.length > 0 ? this.outcomes : this.outcome ? [this.outcome] : [];
    const wrap = el('div', 'training-done');
    if (outcomes.length <= 1) {
      const outcome = outcomes[0];
      if (!outcome) return wrap;
      const entry = this.options.byKey.get(outcome.mon.speciesKey);
      const name = outcome.mon.nickname || entry?.ko || '포켓몬';
      wrap.append(el('p', 'training-done-title', `${name}의 훈련이 끝났다!`));
      wrap.append(this.doneList(outcome));
      return wrap;
    }
    wrap.append(el('p', 'training-done-title', `${outcomes.length}마리의 훈련이 끝났다!`));
    for (const outcome of outcomes) {
      const entry = this.options.byKey.get(outcome.mon.speciesKey);
      const name = outcome.mon.nickname || entry?.ko || '포켓몬';
      const group = el('section', 'training-done-group');
      group.append(el('h3', 'training-done-group-title', name), this.doneList(outcome));
      wrap.append(group);
    }
    return wrap;
  }

  private doneList(outcome: TrainingOutcome): HTMLElement {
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
    return list;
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
      add('업그레이드', 'open-upgrade', () => this.openUpgrade());
      const label = this.capacity > 1 ? `다음 (${this.selectedIds.length}/${this.capacity})` : '다음';
      add(label, 'choose', () => void this.toReady(), true, this.selectedIds.length === 0);
    } else if (this.phase === 'ready') {
      add('뒤로', 'back', () => this.back());
      add('업그레이드', 'open-upgrade', () => this.openUpgrade());
      add('훈련 시작', 'start', () => this.start(), true, this.squad.length === 0 || !this.view.loaded);
    } else if (this.phase === 'result') {
      add('다음', 'next', () => this.toAllocate(), true);
    } else if (this.phase === 'allocate') {
      const mon = this.current!;
      add('초기화', 'reset', () => this.resetPlan(), false, Object.values(this.plan).every((v) => v === 0));
      const last = this.index >= this.squad.length - 1;
      add(last ? '완료' : '다음', 'finish', () => void this.finish(), true, !canFinish(evsOf(mon), this.plan, this.currentPoints));
    } else if (this.phase === 'done') {
      add('닫기', 'close', () => this.close(), true);
    } else if (this.phase === 'upgrade') {
      add('닫기', 'close-upgrade', () => this.closeUpgrade(), true);
    }
    return foot;
  }

  // ---- 동작 ----

  private togglePick(id: string): void {
    if (this.phase !== 'pick') return;
    const picked = this.mons.find((mon) => mon.id === id);
    if (!picked || !canParticipate(picked)) {
      this.error = '피로도가 100인 포켓몬은 행동할 수 없습니다.';
      this.render();
      return;
    }
    if (this.capacity <= 1) {
      this.selectedIds = [id];
    } else {
      const at = this.selectedIds.indexOf(id);
      if (at >= 0) this.selectedIds.splice(at, 1);
      else if (this.selectedIds.length < this.capacity) this.selectedIds.push(id);
      else {
        this.error = `최대 ${this.capacity}마리까지 고를 수 있습니다.`;
        this.render();
        return;
      }
    }
    this.error = '';
    this.render();
  }

  /** 고른 포켓몬으로 장면을 연다 (그림을 불러오는 동안 [훈련 시작]은 막힌다) */
  private async toReady(): Promise<void> {
    const squad = this.selectedMons();
    const mon = squad[0];
    const entry = mon ? this.options.byKey.get(mon.speciesKey) : undefined;
    if (this.phase !== 'pick' || !mon || !entry || squad.length === 0) return;
    this.squad = squad;
    this.index = 0;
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
    const gear = gearBonus(this.career);
    const safety = safetyBonus(this.career);
    this.rolls = this.squad.map((mon) => {
      const entry = this.options.byKey.get(mon.speciesKey);
      const weather = entry ? trainingWeatherFor(this.career, entry.types) : null;
      const roll = rollTraining(this.rng, weather?.penalty ? WEATHER_SUCCESS_PENALTY : 0, safety);
      const gearPoints = roll.grade === 'fail' ? 0 : gear;
      const points = (roll.points + gearPoints) * (weather?.bonus ? WEATHER_BONUS_MULTIPLIER : 1);
      return { monId: mon.id, roll, points, weather };
    });
    this.index = 0;
    this.roll = this.rolls[0]?.roll ?? null;
    this.plan = emptyPlan();
    this.phase = 'result';
    this.render();
  }

  private toAllocate(): void {
    if (this.phase !== 'result') return;
    this.phase = 'allocate';
    this.view.stop();
    this.index = 0;
    this.pendingCareer = this.career;
    this.outcomes = [];
    this.plan = emptyPlan();
    this.roll = this.rolls[0]?.roll ?? null;
    this.render();
  }

  private addPoints(stat: StatKey, n: number): void {
    const mon = this.current;
    if (this.phase !== 'allocate' || !mon || !this.roll) return;
    if (!canAdd(evsOf(mon), this.plan, this.currentPoints, stat, n)) return;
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
    if (!canFinish(evsOf(mon), this.plan, this.currentPoints)) return;
    const entry = this.options.byKey.get(mon.speciesKey);
    if (!entry) return;
    const base = this.pendingCareer ?? this.career;
    const outcome = applyTraining(base, mon.id, this.plan, entry);
    if (!outcome) return;

    if (this.index + 1 < this.squad.length) {
      this.pendingCareer = outcome.career;
      this.outcomes.push(outcome);
      this.outcome = outcome;
      this.index += 1;
      this.plan = emptyPlan();
      this.roll = this.rolls[this.index]?.roll ?? null;
      this.error = '';
      this.phase = 'allocate';
      this.render();
      return;
    }

    this.busy = true;
    this.render();
    // 훈련 참여 N마리 피로도 +5 + 부상 판정 (행동 전 피로도 기준). 마지막 포켓몬 저장 때 한 번만.
    const fatigued = applyActionFatigue(outcome.career, this.squad.map((member) => member.id), FATIGUE_COST.training, this.rng);
    const finalOutcome = { ...outcome, career: fatigued.career };
    try {
      await this.options.onSave(finalOutcome.career);
    } catch (error) {
      this.busy = false;
      this.error = `저장하지 못했습니다: ${(error as Error).message}`;
      this.render();
      return;
    }
    this.busy = false;
    this.error = '';
    this.career = finalOutcome.career;
    this.outcomes.push(finalOutcome);
    this.outcome = finalOutcome;
    const at = this.mons.findIndex((entryMon) => entryMon.id === mon.id);
    if (at >= 0) this.mons[at] = normalizeOwned(outcome.mon, entry);
    this.phase = 'done';
    this.render();
  }

  private openUpgrade(): void {
    if (this.phase !== 'pick' && this.phase !== 'ready') return;
    this.upgradeReturnPhase = this.phase;
    this.phase = 'upgrade';
    this.error = '';
    this.render();
  }

  private closeUpgrade(): void {
    if (this.phase !== 'upgrade') return;
    this.phase = this.upgradeReturnPhase;
    this.error = '';
    this.render();
  }

  private async buyCurrentUpgrade(): Promise<void> {
    if (this.phase !== 'upgrade' || this.busy) return;
    const result = buyTrainingUpgrade(this.career, this.upgradeCategory);
    if (!result) {
      const next = nextUpgradeLevel(this.career, this.upgradeCategory);
      this.error = next ? '돈이 부족합니다.' : '최대 레벨입니다.';
      this.render();
      return;
    }
    this.busy = true;
    this.error = '';
    this.render();
    try {
      await this.options.onSave(result.career);
    } catch (error) {
      this.busy = false;
      this.error = `저장하지 못했습니다: ${(error as Error).message}`;
      this.render();
      return;
    }
    this.busy = false;
    this.career = result.career;
    this.render();
  }
}
