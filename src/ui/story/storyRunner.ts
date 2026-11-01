// 스토리 재생기 (2026-10-25, 자료/계획/튜토리얼2.txt).
// 스텝을 하나씩 실행한다. 게임 쪽 동작(배틀·날짜·목장 열기·저장)은 StoryHost(main.ts)가 맡고,
// 여기서는 순서·분기·변수·체크포인트·입력 막기·멈춤만 다룬다.
//
// 안정성 규칙 (2026-10-25 사용자 의견 반영)
// - 대사·선택지·팝업이 떠 있는 동안은 host.setFrozen(true): 배틀 틱·목장 입력·다른 팝업 타이머·단축키가 모두 멈춘다.
// - 스토리 내내 입력은 기본으로 모두 막고(storyGuard), 가이드·기다리기 스텝이 정한 곳만 연다.
// - 상태를 바꾸는 스텝(보상·배틀·날짜·플래그 등)은 '바꾼 세이브 + 끝냈다는 표시'를 한 번에 저장한다.
//   앱을 껐다 켜서 체크포인트부터 다시 재생해도 이미 끝낸 스텝은 건너뛰어 보상이 두 번 들어오지 않는다.
// - 가이드 대상이 15초 동안 화면에 없으면(화면 구조가 바뀐 경우) 잠금을 풀고 다음으로 넘어간다 (막힘 방지).
// - 스텝 하나가 오류를 내면 기록하고 다음 스텝으로. 스토리 전체가 멈추면 규칙을 풀고 목장으로 (host 가 처리).
import type { RosterEntry } from '../../assets/roster';
import { itemIconUrl } from '../../assets/itemIcon';
import { addInventory } from '../../app/inventory';
import { addDecorOwned } from '../../app/decor';
import { furnitureDef } from '../../app/furnitureCatalog';
import { FLOOR_THEMES } from '../homeFacilities';
import { floorTilesUrl, furnitureUrl } from '../homeDecor';
import { frontSpriteEl } from './frontSprite';
import { addCaught } from '../../app/safariCatch';
import { adjustFriendship } from '../../app/friendship';
import { applyBattleResult } from '../../app/freeBattle';
import { withUpdatedAt } from '../../app/career';
import { enemyOwned } from '../../app/titleMatch';
import { DAYS_PER_SEASON, seasonNameOf } from '../../app/gameTime';
import { DATA } from '../../game/data';
import { canParticipate } from '../../app/fatigue';
import { canSendMoreExploration } from '../../app/exploration';
import { TYPE_HELD_ITEMS } from '../../game/items';
import type { CareerSaveV1, OwnedPokemon } from '../../shared/types';
import {
  characterImageUrl,
  characterName,
  checkpointStoryProgress,
  learnableMoveIds,
  markStoryStepDone,
  mergeRules,
  renderStoryText,
  rulesBefore,
  startStoryProgress,
  stepIndexOf,
} from '../../app/story/storyData';
import {
  DEFAULT_RULES,
  type StoryCharacter,
  type StoryDef,
  type StoryMon,
  type StoryRank,
  type StoryReward,
  type StoryRules,
  type StoryBattleSelect,
  type StoryCheckKind,
  type StoryStep,
  type StoryUntil,
} from '../../app/story/storyTypes';
import { inGameView, storyGuard, visibleElement, type GuardPolicy } from './storyGuard';
import { StoryStage } from './storyStage';
import { isChunkLoadError } from '../../app/chunkError';

export type BattleOutcome = 'win' | 'lose' | 'draw';

/** 세이브에 '끝낸 스텝' 표시를 더하는 함수 (host 가 저장 직전에 부른다) */
export type Decorate = (career: CareerSaveV1) => CareerSaveV1;

export interface StoryBattleRequest {
  opponent: string;
  opponentImage: string | null;
  team: StoryMon[];
  player: 'starter' | 'party';
  count: number;
  map: string;
  bgm: string;
  exp: boolean;
  noFatigue: boolean;
  /** 양쪽 모두 Lv.50 으로 맞춘다 */
  level50: boolean;
  friendship: boolean;
  /** 출전 선택 화면 (대여 포함) */
  select: StoryBattleSelect | null;
  /** 몇 판 몇 선이면 지금까지의 결과 (VS 화면에 보인다). 단판이면 null */
  series: { total: number; results: SeriesResult[] } | null;
  counterLead: boolean;
  leadStatusOnly: boolean;
  resultScreen: boolean;
  /** 배틀이 스토리 변수를 넣는다 (@foeLead · @counter · @counterSlot) */
  setVar: (name: string, value: string) => void;
  /** 출전 선택 화면이나 배틀 화면이 스토리 배경을 덮은 직후 (그 사이 빈 화면이 비치지 않게) */
  onShown: () => void;
}

export interface StoryHost {
  /** 생성기 미리보기 (세이브를 쓰지 않는다) */
  readonly preview: boolean;
  career(): CareerSaveV1 | null;
  /** 세이브 반영: 메모리·저장·목장 HUD/파티/동물 갱신 */
  commit(next: CareerSaveV1): Promise<void>;
  byKey(): Map<string, RosterEntry>;
  /** 플레이어 초상화 (speaker 'player') */
  playerImage(): string | null;
  /** 첫 파트너 */
  starter(career: CareerSaveV1): OwnedPokemon | null;
  showHome(): Promise<void>;
  closeScreens(): Promise<void>;
  homeIdle(): boolean;
  mapImageUrl(key: string): Promise<string | null>;
  assetUrl(path: string): string;
  bgm(id: string): void;
  /** 지금 배경음을 ms 동안 줄여 끈다 (엔딩 크레딧). 없으면 바로 멈춘다 */
  bgmFade?(ms: number): Promise<void>;
  sfx(id: string): void;
  battle(request: StoryBattleRequest, decorate: (career: CareerSaveV1, outcome: BattleOutcome) => CareerSaveV1): Promise<BattleOutcome>;
  dayBanner(season: string, text: string, during: () => Promise<void>): Promise<void>;
  nextDay(decorate: Decorate): Promise<void>;
  advanceTurn(decorate: Decorate): Promise<void>;
  promotion(rank: StoryRank, promote: boolean, decorate: Decorate): Promise<void>;
  setRules(rules: StoryRules): void;
  setFrozen(frozen: boolean): void;
  /** 게임 사건 구독 (safari-done · heal-done · arena-done · ranch-collect …) */
  on(event: string, listener: (detail?: string) => void): () => void;
  log(message: string): void;
  /** 미리보기: '다음 ▶' 을 눌러 가이드·기다리기를 건너뛰었는지 (한 번 읽으면 지운다) */
  skipWait?(): boolean;
  /** 끝난 배틀 화면을 치운다 (배틀 뒤 배경을 바꿀 때) */
  clearBattle?(): void;
}

export interface StoryRunOptions {
  /** 이 체크포인트부터 (이어하기) */
  checkpoint?: string;
  vars?: Record<string, string>;
  doneSteps?: string[];
  /** 미리보기: 이 스텝부터 */
  startIndex?: number;
  /** 시작할 때 화면이 이미 검게 덮여 있다 (전투 튜토리얼 암전에서 바로 이어질 때) */
  startVeiled?: boolean;
  /** 스토리 암전 막이 덮인 직후 (넘겨준 쪽이 자기 막을 걷는다) */
  onReady?: () => void;
}

/** 이어하기 때 다시 하지 않는 스텝 (상태를 바꾼다) */
const STATEFUL = new Set<StoryStep['kind']>([
  // 선택지도 저장한다: 이어하기 때 다시 물어 다른 갈래로 가면 보상을 두 번 받을 수 있다
  'choice',
  'itemChoice',
  'give',
  'battle',
  'promotion',
  'setDate',
  'nextDay',
  'advanceTurn',
  'ranchReady',
  'flag',
]);

/**
 * 플레이어가 보고 눌러야 하는 스텝 (2026-10-28): 이 스텝이 올 때 암전 막이 덮여 있으면 먼저 걷는다.
 * 막(.story-veil, z-index 1650)은 대사창·선택지·VS 화면보다 위에 있고 클릭까지 받아서,
 * 덮인 채로 이 스텝이 오면 아무것도 안 보이고 넘길 수도 없다 (그대로 멈춘다).
 * 예) 체크포인트 없는 이벤트 스토리를 VS 화면에서 껐다가 '이어하기' → 검은 막 아래에서 첫 대사가 기다리던 문제.
 * 지금 스토리들은 막을 덮은 채 이 스텝을 쓰지 않으므로(암전 → 장면 → 밝아짐/날짜 연출) 원래 연출은 바뀌지 않는다.
 */
const NEEDS_SIGHT = new Set<StoryStep['kind']>(['say', 'system', 'choice', 'itemChoice', 'battle', 'promotion', 'guide']);

/** 자동 저장 체크포인트 이름 앞머리 (뒤는 끝난 waitFor 스텝 id) — 사용자가 짓는 체크포인트 이름과 겹치지 않게 */
const AUTO_CHECKPOINT = '@auto:';
/** 배틀 안에서 나는 사건 — 이것을 기다린 뒤에는 자동 저장하지 않는다 */
const BATTLE_EVENTS = new Set(['battle-switch-ready', 'battle-switched', 'battle-done']);

/** 어떤 선택자와도 맞지 않는 값: '모두 막기' */
const NOTHING = '.__story-nothing__';
const BLOCK_ALL: GuardPolicy = { allow: [NOTHING], deny: [] };
/** 가이드 대상이 이만큼 안 보이면 잠금을 풀고 넘어간다 */
const WATCHDOG_MS = 15000;
/** goto 무한 반복 방지 */
const MAX_STEPS = 5000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const wait50 = () => wait(50);

/** 스토리 몬스터 정보 → 세이브 개체 (상대 팀·보상 포켓몬 공용) */
export function storyMonOwned(mon: StoryMon, entry: RosterEntry): OwnedPokemon {
  const iv = Math.max(0, Math.min(31, Math.floor(Number(mon.iv) || 0)));
  // 종을 바꾼 뒤 남은 옛 특성·못 배우는 기술은 쓰지 않는다 (2026-10-26) — 특성은 첫 특성, 기술은 레벨 기술로
  const ability = entry.abilities.some((slot) => slot.id === mon.ability) ? mon.ability : '';
  const learnable = learnableMoveIds(entry.dataId);
  const moves = learnable ? mon.moves.filter((id) => learnable.has(id)) : [...mon.moves];
  return enemyOwned(
    {
      species: mon.species,
      level: Math.max(1, Math.min(100, Math.floor(mon.level) || 5)),
      nature: mon.nature,
      ability,
      moves,
      item: mon.item,
      ivs: { hp: iv, atk: iv, def: iv, spa: iv, spd: iv, spe: iv },
      evs: null,
      shiny: Boolean(mon.shiny),
      gender: mon.gender,
    },
    entry,
    {},
  );
}

/** '@스타터타입도구' → 스타터 첫 타입의 1.2배 지닌 도구 (실크스카프~요정의깃털, 플레이트 제외) */
export function starterTypeItem(entry: RosterEntry | undefined): string | null {
  const type = entry?.types[0];
  if (!type) return null;
  return Object.entries(TYPE_HELD_ITEMS).find(([, itemType]) => itemType === type)?.[0] ?? null;
}

export class StoryRunner {
  private vars: Record<string, string>;
  private readonly done: Set<string>;
  private rules: StoryRules = { ...DEFAULT_RULES, safariSpecies: [] };
  readonly stage = new StoryStage();
  private readonly guard = storyGuard();
  private frozen = false;
  private stopped = false;
  /** chain 스텝: 끝난 뒤 이어서 재생할 스토리 id */
  chainTo = '';
  /** 기다리지 않는 배틀(wait: false)이 진행 중 */
  private pendingBattle: Promise<void> | null = null;

  constructor(
    private readonly story: StoryDef,
    private readonly host: StoryHost,
    private readonly characters: readonly StoryCharacter[],
    private readonly options: StoryRunOptions = {},
  ) {
    this.vars = { ...(options.vars ?? {}) };
    this.done = new Set(options.doneSteps ?? []);
  }

  /** stop() 하면 끝까지 기다리는 연출(엔딩 크레딧)도 바로 걷는다 */
  private readonly halt = new AbortController();

  /** 미리보기 중단 등 */
  stop(): void {
    this.stopped = true;
    this.halt.abort();
  }

  /**
   * 끝까지 재생한다. 오류로 멈춰도 무대·막기·규칙은 반드시 걷는다.
   * 'stale' = 새 배포로 화면 파일을 못 받아 멈췄다 (2026-10-30) — 부르는 쪽은 끝낸 것으로 적지 않고 새로고침 뒤 이어하게 둔다.
   */
  async run(): Promise<'done' | 'error' | 'stale'> {
    const steps = this.story.steps;
    const labels = new Map<string, number>();
    steps.forEach((step, index) => {
      if (step.kind === 'label' && step.name) labels.set(step.name, index);
    });
    this.guard.setPolicy(BLOCK_ALL);
    let outcome: 'done' | 'error' | 'stale' = 'done';
    try {
      if (this.options.startVeiled) await this.stage.fade('out', 0);
      this.options.onReady?.();
      let index = this.options.startIndex ?? 0;
      // 미리보기를 중간부터: 그 앞의 배경·배경음·규칙을 먼저 깐다
      if (index > 0 && !this.options.checkpoint) await this.restoreBefore(index);
      if (this.options.checkpoint) {
        // 자동 저장 자리(행동이 끝난 waitFor 스텝 id)면 그 스텝 바로 다음부터 (아래 autoCheckpoint)
        const auto = this.options.checkpoint.startsWith(AUTO_CHECKPOINT) ? this.options.checkpoint.slice(AUTO_CHECKPOINT.length) : '';
        const at = auto ? steps.findIndex((row) => row.id === auto) : stepIndexOf(steps, 'checkpoint', this.options.checkpoint);
        if (at >= 0) {
          index = at + 1;
          await this.restoreAt(at);
        } else {
          this.host.log(`체크포인트 '${this.options.checkpoint}' 가 없어 처음부터 재생합니다.`);
        }
      }
      // 이어하기인데 되살릴 체크포인트가 없으면(첫 체크포인트 전에 껐다 — 체크포인트 없는 이벤트 스토리는 늘 이렇다)
      // 처음부터 다시 재생한다. 이어하기는 검은 막(startVeiled)을 덮고 시작하는데 restoreAt 처럼 걷어 줄 곳이 없어서,
      // 막은 첫 대사·VS 화면 직전에 아래 NEEDS_SIGHT 가 걷는다 (스스로 암전 → 밝아짐 하는 스토리는 그 연출대로).
      const restored = Boolean(this.options.checkpoint) && index > 0;
      // 이 첫 걷기는 정상이라 기록(host.log)에 적지 않는다
      let quietReveal = !restored && Boolean(this.options.checkpoint || this.options.doneSteps);
      // 새로 시작할 때만 진행을 처음으로 적는다 (이어하기는 저장된 '끝낸 스텝'을 지우면 안 된다)
      if (!this.host.preview && !this.options.checkpoint && !this.options.doneSteps) {
        const career = this.host.career();
        if (career) await this.host.commit(startStoryProgress(career, this.story.id));
      }
      let executed = 0;
      while (index < steps.length && !this.stopped) {
        if (++executed > MAX_STEPS) {
          this.host.log('스텝을 너무 많이 실행했습니다 (표지 이동이 끝없이 반복되는지 확인하세요).');
          break;
        }
        const step = steps[index];
        if (STATEFUL.has(step.kind) && this.done.has(step.id)) {
          index += 1;
          continue;
        }
        // 막이 덮인 채 대사·선택·배틀이 오면 먼저 걷는다 (위 NEEDS_SIGHT)
        if (NEEDS_SIGHT.has(step.kind) && this.stage.isVeiled()) {
          if (!quietReveal) this.host.log(`스텝 ${index + 1} (${step.kind}) 앞에서 화면이 검게 덮여 있어 걷습니다.`);
          quietReveal = false;
          await this.stage.fade('in', 300);
        }
        let jump: number | 'end' | null = null;
        try {
          jump = await this.exec(step, labels);
        } catch (error) {
          // 새 배포로 이 스텝의 화면 파일(크레딧·VS 창 등)을 못 받았다: 건너뛰지 말고 멈춘다 (새로고침 뒤 체크포인트부터)
          if (isChunkLoadError(error)) {
            outcome = 'stale';
            this.host.log(`스텝 ${index + 1} (${step.kind}): 새 버전이 올라와 화면을 불러오지 못해 멈춥니다.`);
            break;
          }
          this.host.log(`스텝 ${index + 1} (${step.kind}) 오류: ${error instanceof Error ? error.message : String(error)}`);
          console.error('스토리 스텝 오류', step, error);
        }
        if (jump === 'end') break;
        index = typeof jump === 'number' ? jump : index + 1;
      }
    } catch (error) {
      outcome = isChunkLoadError(error) ? 'stale' : 'error';
      this.host.log(`스토리 '${this.story.title}' 를 끝까지 재생하지 못했습니다: ${String(error)}`);
      console.error('스토리 재생 오류', error);
    } finally {
      this.freeze(false);
      this.guard.reset();
      this.host.setRules({ ...DEFAULT_RULES, safariSpecies: [] });
      // 검은 화면으로 끝났으면 이어지는 스토리가 그 화면에서 바로 시작하게 알려 둔다
      this.endedVeiled = this.stage.isVeiled();
      if (this.chainTo && this.endedVeiled) this.handoffVeil = this.stage.detachVeil();
      this.stage.destroy();
    }
    return outcome;
  }

  /** 끝날 때 화면이 검게 덮여 있었는지 (chain 으로 이어질 때 깜빡임 없이) */
  endedVeiled = false;
  /** chain 으로 넘겨줄 검은 막 (받는 쪽이 걷는다) */
  handoffVeil: HTMLElement | null = null;

  // ---- 공통 ----

  private freeze(on: boolean): void {
    if (this.frozen === on) return;
    this.frozen = on;
    this.host.setFrozen(on);
  }

  private career(): CareerSaveV1 {
    const career = this.host.career();
    if (!career) throw new Error('세이브가 없습니다.');
    return career;
  }

  private text(raw: string): string {
    const career = this.host.career();
    const starter = career ? this.host.starter(career) : null;
    const entry = starter ? this.host.byKey().get(starter.speciesKey) : undefined;
    return renderStoryText(raw, {
      player: career?.player.name ?? '',
      starter: starter?.nickname || entry?.ko || '',
      vars: this.vars,
    });
  }

  /** 선택자 안의 {var:이름}·{이름} 을 변수로 바꾼다 (조사 처리 없음) */
  private selector(raw: string): string {
    return raw.replace(/{(?:var:)?([^{}]+)}/g, (match, name: string) => this.vars[name.trim()] ?? match);
  }

  /** 상태 변경 스텝: 끝냈다는 표시를 같은 저장에 넣는다 */
  private decorate(stepId: string): Decorate {
    return (career) => {
      this.done.add(stepId);
      if (this.host.preview) return career;
      return markStoryStepDone(career, this.story.id, stepId, this.vars);
    };
  }

  private async commitStep(next: CareerSaveV1, stepId: string): Promise<void> {
    await this.host.commit(this.decorate(stepId)(next));
  }

  /** 체크포인트에서 이어할 때: 그 앞의 규칙·배경·배경음을 되살린다 */
  private async restoreAt(checkpointIndex: number): Promise<void> {
    const steps = this.story.steps;
    const checkpoint = steps[checkpointIndex];
    this.rules = rulesBefore(steps, checkpointIndex);
    this.host.setRules(this.rules);
    let bgm = '';
    let scene: Extract<StoryStep, { kind: 'scene' }> | null = null;
    for (let i = 0; i < checkpointIndex; i++) {
      const step = steps[i];
      if (step.kind === 'bgm') bgm = step.bgm;
      if (step.kind === 'say' && step.bgm) bgm = step.bgm;
      if (step.kind === 'scene') scene = step;
    }
    if (checkpoint.kind === 'checkpoint' && checkpoint.restore === 'scene' && scene && scene.scene !== 'home') {
      await this.exec(scene, new Map());
    } else {
      await this.host.showHome();
      this.stage.clearBackdrop();
    }
    if (bgm) this.host.bgm(bgm);
    if (this.stage.isVeiled()) await this.stage.fade('in', 400);
  }

  /** index 앞의 마지막 배경(맵·그림·검은 화면)·배경음과 규칙을 되살린다 (미리보기를 중간부터 시작할 때) */
  private async restoreBefore(index: number): Promise<void> {
    const steps = this.story.steps;
    this.rules = rulesBefore(steps, index);
    this.host.setRules(this.rules);
    let bgm = '';
    let scene: Extract<StoryStep, { kind: 'scene' }> | null = null;
    for (let i = 0; i < index; i++) {
      const step = steps[i];
      if (step.kind === 'bgm') bgm = step.bgm;
      if (step.kind === 'say' && step.bgm) bgm = step.bgm;
      if (step.kind === 'scene') scene = step;
    }
    if (scene && scene.scene !== 'home') await this.exec(scene, new Map());
    if (bgm) this.host.bgm(bgm);
  }

  private untilMet(until: StoryUntil, flag: { fired: boolean }): boolean {
    switch (until.kind) {
      case 'appear':
        return Boolean(visibleElement(until.selector));
      case 'gone':
        return !visibleElement(until.selector);
      case 'inView': {
        const node = visibleElement(until.selector);
        return Boolean(node && inGameView(node));
      }
      case 'home':
        return this.host.homeIdle();
      case 'event':
      case 'click':
        return flag.fired;
      default:
        return true;
    }
  }

  /** until 이 될 때까지 (event 면 구독). watchdogTarget 이 있으면 그 대상이 오래 안 보일 때 풀어 준다 */
  private async waitUntil(until: StoryUntil, flag: { fired: boolean }, watchdogTarget = '', timeoutMs = 0): Promise<void> {
    // 사건이 함께 알린 값(예: arena-done 의 win/lose/draw)은 변수 '@사건이름'에 넣어 분기에 쓴다
    const off =
      until.kind === 'event'
        ? this.host.on(until.event, (detail) => {
            flag.fired = true;
            if (detail !== undefined) this.vars[`@${until.event}`] = detail;
          })
        : null;
    try {
      let lastSeen = Date.now();
      const started = Date.now();
      while (!this.stopped) {
        if (this.untilMet(until, flag)) return;
        if (this.host.skipWait?.()) return;
        if (timeoutMs > 0 && Date.now() - started >= timeoutMs) return;
        if (watchdogTarget) {
          if (visibleElement(watchdogTarget)) lastSeen = Date.now();
          else if (Date.now() - lastSeen > WATCHDOG_MS && !document.querySelector('.loading-curtain, .day-transition')) {
            this.host.log(`가이드 대상 '${watchdogTarget}' 이(가) ${WATCHDOG_MS / 1000}초 동안 보이지 않아 넘어갑니다.`);
            return;
          }
        }
        await wait(100);
      }
    } finally {
      off?.();
    }
  }

  // ---- 스텝 ----

  private async exec(step: StoryStep, labels: Map<string, number>): Promise<number | 'end' | null> {
    const stage = this.stage;
    switch (step.kind) {
      case 'say': {
        let image: string | null = null;
        let name = step.name ?? '';
        let color: string | undefined;
        if (step.speaker === 'player') {
          image = this.host.playerImage();
          name ||= this.host.career()?.player.name ?? '';
        } else if (step.speaker) {
          image = characterImageUrl(this.characters, step.speaker, step.expression ?? '');
          name ||= characterName(this.characters, step.speaker);
          color = this.characters.find((entry) => entry.id === step.speaker)?.color;
        }
        if (step.bgm) this.host.bgm(step.bgm);
        if (step.sfx) this.host.sfx(step.sfx);
        this.freeze(true);
        await stage.say({ name: this.text(name), color, image, text: this.text(step.text), effect: step.effect ?? '' });
        return null;
      }
      case 'system':
        this.freeze(true);
        await stage.system(this.text(step.text));
        return null;
      case 'choice': {
        this.freeze(true);
        const byKey = this.host.byKey();
        const value = await stage.choice({
          title: this.text(step.title),
          style: step.style,
          options: step.options.map((option) => ({
            value: option.value,
            label: this.text(option.label),
            sub: option.sub ? this.text(option.sub) : undefined,
            image: option.character ? characterImageUrl(this.characters, option.character, option.expression ?? '') : null,
            mon: option.mon ? byKey.get(option.mon) ?? null : null,
            confirm: option.confirm ? this.text(option.confirm) : undefined,
          })),
        });
        this.vars[step.variable] = value;
        const chosen = step.options.find((option) => option.value === value);
        if (chosen) this.vars[`${step.variable}:label`] = this.text(chosen.label);
        // 고른 값을 바로 저장한다 (이어하기 때 같은 갈래로)
        const career = this.host.career();
        if (career) await this.commitStep(career, step.id);
        else this.done.add(step.id);
        return null;
      }
      case 'itemChoice': {
        // 아이템 선택지 (2026-10-26): 고른 도구를 받는다. 받은 것과 '끝냄'을 한 번에 저장해 두 번 받지 않는다
        this.freeze(true);
        const items = step.items.filter((entry) => entry.item && DATA.items[entry.item]);
        if (items.length === 0) {
          this.host.log('아이템 선택지에 고를 도구가 없습니다.');
          return null;
        }
        const picked = await stage.choice({
          title: this.text(step.title),
          style: step.style,
          options: items.map((entry) => {
            const info = DATA.items[entry.item];
            const qty = Math.max(1, Math.floor(entry.qty) || 1);
            return {
              value: entry.item,
              label: `${info?.ko ?? entry.item}${qty > 1 ? ` ×${qty}` : ''}`,
              sub: info?.koDesc,
              icon: itemIconUrl(entry.item),
              confirm: entry.confirm ? this.text(entry.confirm) : undefined,
            };
          }),
        });
        const chosen = items.find((entry) => entry.item === picked) ?? items[0];
        this.vars[step.variable || '@item'] = chosen.item;
        this.vars[`${step.variable || '@item'}:label`] = DATA.items[chosen.item]?.ko ?? chosen.item;
        await this.give({ kind: 'item', item: chosen.item, amount: Math.max(1, Math.floor(chosen.qty) || 1) }, step.popup, step.id);
        return null;
      }
      case 'label':
        return null;
      case 'goto': {
        const at = labels.get(step.label);
        if (at === undefined) throw new Error(`표지 '${step.label}' 가 없습니다.`);
        return at;
      }
      case 'branch': {
        const value = this.vars[step.variable] ?? '';
        const target = step.cases.find((entry) => entry.value === value)?.label ?? step.otherwise ?? '';
        if (!target) return null;
        const at = labels.get(target);
        if (at === undefined) throw new Error(`표지 '${target}' 가 없습니다.`);
        return at;
      }
      case 'setVar':
        this.vars[step.variable] = this.text(step.value);
        return null;
      case 'check':
        this.vars[step.variable] = checkGame(this.career(), step.check);
        return null;
      case 'flag': {
        const career = this.career();
        const raw = step.value;
        const value: boolean | number | string =
          raw === 'true' ? true : raw === 'false' ? false : raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw;
        await this.commitStep(withUpdatedAt({ ...career, flags: { ...career.flags, [step.key]: value } }), step.id);
        return null;
      }
      case 'bgm':
        this.host.bgm(step.bgm);
        return null;
      case 'sfx':
        this.host.sfx(step.sfx);
        return null;
      case 'wait':
        await wait(Math.max(0, step.ms));
        return null;
      case 'fade':
        await stage.fade(step.mode, Math.max(0, step.ms));
        return null;
      case 'effect':
        stage.effect(step.effect);
        return null;
      case 'credits':
        await this.credits(step);
        return null;
      case 'scene': {
        // 끝난 배틀 화면이 남아 있으면 치운다
        if (!this.pendingBattle) this.host.clearBattle?.();
        if (step.scene === 'home') {
          stage.hideDialog();
          await this.host.showHome();
          stage.clearBackdrop();
          return null;
        }
        if (step.scene === 'none') {
          await stage.setBackdrop(null, step.dim ?? 0);
          return null;
        }
        const url =
          step.scene === 'map' ? await this.host.mapImageUrl(step.value ?? '') : this.host.assetUrl(step.value ?? '');
        await stage.setBackdrop(url, step.dim ?? 0);
        return null;
      }
      case 'dateBanner': {
        stage.hideDialog();
        const career = this.host.career();
        const season = step.season || (career ? seasonNameOf(career.player.season) : '');
        await this.host.dayBanner(this.text(season), this.text(step.text), async () => {
          // 검은 날짜 화면이 덮고 있는 동안 스토리 암전 막을 걷는다 (끝나면 바로 화면이 보이게)
          if (stage.isVeiled()) await stage.fade('in', 0);
        });
        return null;
      }
      case 'setDate': {
        const career = this.career();
        const player = { ...career.player };
        // 계절 길이(14일)를 넘는 날은 마지막 날로 (2026-10-27, 예전 21일 스토리)
        if (step.day != null) player.day = Math.max(0, Math.min(DAYS_PER_SEASON, Math.floor(step.day)));
        if (step.period) player.period = step.period;
        if (step.label !== undefined && step.label !== null) {
          if (step.label) player.dayLabel = step.label;
          else delete player.dayLabel;
        }
        await this.commitStep(withUpdatedAt({ ...career, player }), step.id);
        return null;
      }
      case 'nextDay':
        stage.hideDialog();
        await this.host.nextDay(this.decorate(step.id));
        return null;
      case 'advanceTurn':
        stage.hideDialog();
        await this.host.advanceTurn(this.decorate(step.id));
        return null;
      case 'battle':
        await this.battle(step);
        return null;
      case 'give':
        await this.give(step.reward, step.popup, step.id);
        return null;
      case 'promotion':
        stage.hideDialog();
        this.freeze(true);
        // 승급 팝업의 [확인]만 누를 수 있게 연다
        this.guard.setPolicy({ allow: ['.promotion-popup-overlay'], deny: [] });
        try {
          await this.host.promotion(step.rank, step.promote, this.decorate(step.id));
        } finally {
          this.guard.setPolicy(BLOCK_ALL);
        }
        return null;
      case 'guide':
        await this.guide(step);
        return null;
      case 'waitFor': {
        const fired = await this.waitFor(step);
        await this.autoCheckpoint(step, fired);
        return null;
      }
      case 'rule':
        this.rules = mergeRules(this.rules, step.rules);
        this.host.setRules(this.rules);
        return null;
      case 'ranchReady': {
        const career = this.career();
        const animals = (career.ranch?.animals ?? []).map((animal) =>
          animal.kind === step.animal ? { ...animal, ready: true } : animal,
        );
        await this.commitStep(withUpdatedAt({ ...career, ranch: { animals } }), step.id);
        return null;
      }
      case 'checkpoint': {
        if (this.host.preview) return null;
        const career = this.career();
        await this.host.commit(checkpointStoryProgress(career, this.story.id, step.name, this.vars));
        return null;
      }
      case 'closeScreens':
        stage.hideDialog();
        await this.host.closeScreens();
        return null;
      case 'end':
        return 'end';
      case 'chain':
        this.chainTo = step.story;
        return 'end';
      default:
        return null;
    }
  }

  /**
   * 엔딩 크레딧 (2026-10-28). 걷는 포켓몬은 잡은 순서(acquiredAt) — 박스까지 전부 또는 목장만.
   * 그림·포켓몬을 못 불러와도 건너뛰고 끝까지 간다. 끝나면(건너뛰기 포함) 배경음을 줄여 끈다.
   */
  private async credits(step: Extract<StoryStep, { kind: 'credits' }>): Promise<void> {
    this.stage.hideDialog();
    this.freeze(true);
    const career = this.host.career();
    const byKey = this.host.byKey();
    let mons: OwnedPokemon[] = [];
    if (career && step.walkers !== 'none') {
      const party = new Set(career.party);
      mons = career.owned.filter((mon) => step.walkers === 'all' || party.has(mon.id));
      // 잡은 순서 (같은 시각이면 세이브 순서)
      mons = mons
        .map((mon, index) => ({ mon, index, at: Date.parse(mon.acquiredAt) || 0 }))
        .sort((a, b) => a.at - b.at || a.index - b.index)
        .map((entry) => entry.mon);
    }
    const walkers = mons.flatMap((mon) => {
      const entry = byKey.get(mon.speciesKey);
      return entry ? [{ entry, shiny: Boolean(mon.shiny), female: mon.gender === 'female' }] : [];
    });
    // 액자 장면: 배경·인물 그림 주소와 대사(치환)를 풀어 둔다. 못 찾은 배경은 검은 화면으로
    const scenes = await Promise.all(
      (Array.isArray(step.scenes) ? step.scenes : []).map(async (scene) => {
        const bgValue = (scene.bgValue ?? '').trim();
        const bg =
          scene.bg === 'map' && bgValue
            ? await this.host.mapImageUrl(bgValue).catch(() => null)
            : scene.bg === 'image' && bgValue
              ? this.host.assetUrl(bgValue)
              : null;
        const lines = this.text(scene.text ?? '').split('\n').map((line) => line.trimEnd()).filter((line) => line.length > 0);
        let portrait: string | null = null;
        let name = scene.name ?? '';
        let color: string | undefined;
        if (scene.speaker === 'player') {
          portrait = this.host.playerImage();
          name ||= this.host.career()?.player.name ?? '';
        } else if (scene.speaker) {
          portrait = characterImageUrl(this.characters, scene.speaker, scene.expression ?? '');
          name ||= characterName(this.characters, scene.speaker);
          color = this.characters.find((entry) => entry.id === scene.speaker)?.color;
        }
        return { bg, portrait, name: this.text(name), color, lines };
      }),
    );
    const sections = (step.sections ?? [])
      .map((section) => ({ title: this.text(section.title ?? ''), names: (section.names ?? []).map((name) => this.text(name)).filter(Boolean) }))
      .filter((section) => section.title || section.names.length > 0);
    if (step.bgm) this.host.bgm(step.bgm);
    const { playCredits } = await import('./storyCredits');
    await playCredits({
      scenes,
      frame: step.frame ?? 'polaroid',
      holdMs: Math.max(500, Number(step.holdMs) || 3500),
      walkers,
      sections,
      textMs: Math.max(300, Number(step.textMs) || 1500),
      // 맨 끝 큰 글자: 칸이 없으면(예전 스텝) THE END, 비우면 없음
      endText: this.text(step.endText ?? 'THE END').trim(),
      endMs: Math.max(500, Number(step.endMs) || 3500),
    }, this.halt.signal);
    // 멈췄으면 배경음은 건드리지 않는다 (그사이 다른 미리보기가 튼 곡을 줄여 끄지 않게)
    if (this.stopped) return;
    const fade = Math.max(0, Number(step.fadeOutMs) || 0);
    if (fade > 0) {
      if (this.host.bgmFade) await this.host.bgmFade(fade);
      else this.host.bgm('stop');
    }
  }

  private async battle(step: Extract<StoryStep, { kind: 'battle' }>): Promise<void> {
    const stage = this.stage;
    stage.hideDialog();
    this.freeze(false);
    // 배틀 화면은 배틀 UI(교체·배속·항복)를 그대로 쓴다
    this.guard.setPolicy(null);
    const select = step.select ?? null;
    // 출전 선택 화면이 있으면 그 화면이 뜬 뒤에 배경을 걷는다 (그 사이 다른 화면이 비치지 않게)
    if (!select) stage.setHidden(true);
    this.vars['@opponent'] = this.text(step.opponent);
    const wait = step.wait !== false;
    // 몇 판 몇 선 (2026-10-26): games 판 중 과반을 먼저 이기면 끝. 기다리지 않는 배틀(교체 실습)은 늘 단판
    const total = wait ? seriesGames(step.games) : 1;
    const results: SeriesResult[] = [];
    this.vars['@forfeit'] = '';
    const forfeited = (): boolean => this.vars['@forfeit'] === 'yes';
    const playOne = (): Promise<BattleOutcome> =>
      this.host.battle(
        {
          opponent: this.text(step.opponent),
          opponentImage: step.opponentCharacter ? characterImageUrl(this.characters, step.opponentCharacter) : null,
          team: step.team,
          player: select ? 'party' : step.player,
          count: select ? Math.max(1, select.pick) : Math.max(1, step.count || 1),
          map: step.map ?? '',
          bgm: step.bgm ?? '',
          exp: step.exp,
          noFatigue: step.noFatigue,
          level50: step.level50 === true,
          friendship: step.friendship,
          select: select ? { ...select, title: this.text(select.title), subtitle: this.text(select.subtitle) } : null,
          series: total > 1 ? { total, results: [...results] } : null,
          counterLead: Boolean(step.counterLead),
          leadStatusOnly: Boolean(step.leadStatusOnly),
          resultScreen: step.resultScreen !== false,
          setVar: (name, value) => {
            this.vars[name] = value;
          },
          onShown: () => stage.setHidden(true),
        },
        (career, outcome) => {
          this.vars['@game'] = outcome;
          const score = seriesScore([...results, toSeriesResult(outcome)], total);
          // 시리즈가 끝나는 판에서만 결과를 변수에 넣고 스텝을 끝낸 것으로 적는다 (중간에 끄면 시리즈를 처음부터).
          // 기권이면 남은 판도 모두 진 것으로 곧바로 끝난다.
          if (!score.done && !forfeited()) return career;
          this.vars[step.variable || '@battle'] = forfeited() ? 'lose' : score.outcome;
          return this.decorate(step.id)(career);
        },
      );
    if (wait) {
      try {
        for (;;) {
          const outcome = await playOne();
          results.push(toSeriesResult(outcome));
          if (forfeited()) {
            while (!seriesScore(results, total).done) results.push('L');
          }
          const score = seriesScore(results, total);
          this.vars['@seriesWins'] = String(score.wins);
          this.vars['@seriesLosses'] = String(score.losses);
          if (score.done) break;
        }
      } finally {
        stage.setHidden(false);
        this.guard.setPolicy(BLOCK_ALL);
      }
      return;
    }
    const finished = playOne().then(() => undefined);
    // 기다리지 않는 배틀: 다음 스텝(배틀 중 대사·교체 실습)으로 바로. 끝나면 battle-done 사건(host)이 알린다.
    this.pendingBattle = finished
      .catch((error) => this.host.log(`배틀 오류: ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => {
        this.pendingBattle = null;
        stage.setHidden(false);
      });
    // 출전 선택 화면이 뜰 때까지는 다음 스텝(가이드)이 그 화면을 찾을 수 있게 잠깐 기다린다
    await wait50();
  }

  private async give(reward: StoryReward, popup: boolean, stepId: string): Promise<void> {
    const career = this.career();
    const byKey = this.host.byKey();
    const starter = this.host.starter(career);
    const targets =
      reward.target === 'party' ? [...career.party] : starter ? [starter.id] : career.party.slice(0, 1);
    const amount = Math.floor(Number(reward.amount) || 0);
    let next = career;
    let title = '';
    let icon: string | HTMLElement | null = null;
    switch (reward.kind) {
      case 'item': {
        const raw = reward.item ?? '';
        const id = raw === '@스타터타입도구' ? starterTypeItem(starter ? byKey.get(starter.speciesKey) : undefined) : raw;
        if (!id) throw new Error('줄 도구를 정하지 못했습니다.');
        const qty = Math.max(1, amount || 1);
        next = addInventory(career, id, qty);
        const ko = DATA.items[id]?.ko ?? id;
        this.vars['@item'] = ko;
        icon = id;
        title = this.text(`아이템 '${ko}'(을)를 획득했다!${qty > 1 ? ` ×${qty}` : ''}`);
        break;
      }
      case 'facility': {
        const id = reward.item || 'fence_s';
        const qty = Math.max(1, amount || 1);
        next = addInventory(career, id, qty);
        const ko = DATA.items[id]?.ko ?? id;
        this.vars['@item'] = ko;
        icon = id;
        title = this.text(`시설 '${ko}'(을)를 획득했다!${qty > 1 ? ` ×${qty}` : ''}`);
        break;
      }
      case 'furniture': {
        const key = reward.item ?? '';
        const theme = key.startsWith('floor:') ? FLOOR_THEMES.find((entry) => `floor:${entry.id}` === key) : undefined;
        const def = furnitureDef(key);
        if (!def && !theme) throw new Error('줄 가구를 정하지 못했습니다.');
        const qty = Math.max(1, amount || 1);
        next = addDecorOwned(career, key, qty);
        const ko = def ? def.name : `${theme!.ko} 바닥 타일`;
        this.vars['@item'] = ko;
        // 팝업 그림: 가구는 그 그림, 바닥 타일은 타일 한 칸 (2026-10-27)
        if (def) {
          const img = document.createElement('img');
          img.className = 'story-item-furniture';
          img.src = furnitureUrl(def);
          img.alt = '';
          img.draggable = false;
          icon = img;
        } else {
          const tile = document.createElement('span');
          tile.className = 'story-item-tile';
          tile.style.backgroundImage = `url("${floorTilesUrl(theme!.id)}")`;
          icon = tile;
        }
        title = this.text(`'${ko}'(을)를 획득했다!${qty > 1 ? ` ×${qty}` : ''} (건축 모드 보관함)`);
        break;
      }
      case 'money':
        next = withUpdatedAt({ ...career, player: { ...career.player, money: Math.max(0, career.player.money + amount) } });
        title = amount >= 0 ? `${amount.toLocaleString('ko-KR')}G를 받았다!` : `${(-amount).toLocaleString('ko-KR')}G를 잃었다…`;
        break;
      case 'egg':
        next = addInventory(career, 'egg', Math.max(1, amount || 1));
        icon = 'egg';
        title = '포켓몬의 알을 받았다!';
        break;
      case 'pokemon': {
        const mon = reward.mon;
        const entry = mon ? byKey.get(mon.species) : undefined;
        if (!mon || !entry) throw new Error('줄 포켓몬이 없습니다.');
        const owned = storyMonOwned(mon, entry);
        const result = addCaught(career, owned, entry);
        next = result.career;
        // 팝업 그림: 받은 포켓몬 앞모습 (2026-10-27)
        icon = frontSpriteEl(entry, 3, Boolean(owned.shiny), owned.gender === 'female');
        title = this.text(`${entry.ko}(을)를 받았다!${result.place === 'box' ? ' (박스로 보냈다)' : ''}`);
        break;
      }
      case 'exp': {
        next = applyBattleResult(career, byKey, targets, [], true, 1, 0, Math.max(0, amount)).career;
        title = `경험치 ${Math.max(0, amount).toLocaleString('ko-KR')}를 얻었다!`;
        break;
      }
      case 'friendship':
        next = adjustFriendship(career, targets, amount);
        title = amount >= 0 ? `친밀도가 ${amount} 올랐다!` : `친밀도가 ${-amount} 내려갔다…`;
        break;
      case 'fatigue': {
        const set = new Set(targets);
        next = withUpdatedAt({
          ...career,
          owned: career.owned.map((mon) =>
            set.has(mon.id) ? { ...mon, fatigue: Math.max(0, Math.min(100, (mon.fatigue ?? 0) + amount)) } : mon,
          ),
        });
        title = amount <= 0 ? `피로도가 ${-amount} 회복됐다!` : `피로도가 ${amount} 쌓였다…`;
        break;
      }
      default:
        return;
    }
    // 저장을 먼저 끝내고 팝업을 띄운다 (팝업 중 앱을 꺼도 보상은 남고, 다시 주지 않는다)
    await this.commitStep(next, stepId);
    if (popup && title) {
      this.freeze(true);
      this.host.sfx('item-get');
      await this.stage.itemPopup(title, icon);
    }
  }

  private async guide(step: Extract<StoryStep, { kind: 'guide' }>): Promise<void> {
    this.stage.hideDialog();
    this.freeze(Boolean(step.freeze));
    const allow = step.allow?.length ? step.allow : [NOTHING];
    this.guard.setPolicy({ allow, deny: step.deny ?? [] });
    const until: StoryUntil = step.until ?? { kind: 'click' };
    const flag = { fired: false };
    const target = this.selector(step.target);
    this.guard.setTarget(
      target,
      until.kind === 'click' ? () => (flag.fired = true) : null,
      step.spotlight !== false,
      // 대상 말고도 눌러야 할 곳(allow)이 있으면 어둡게 덮지 않는다
      !step.allow?.length,
    );
    this.guard.showHint(this.text(step.text));
    try {
      // 대상이 아직 안 떴으면(화면을 불러오는 중) 먼저 뜰 때까지 기다린다 — 'gone' 조건이 바로 참이 되지 않게
      if (until.kind !== 'click' && !visibleElement(target)) {
        await this.waitUntil({ kind: 'appear', selector: target }, { fired: false }, '', WATCHDOG_MS);
      }
      await this.waitUntil(until.kind === 'click' ? { kind: 'click' } : until, flag, target, step.timeoutMs ?? 0);
    } finally {
      this.guard.clearTarget();
      this.guard.hideHint();
      this.guard.setPolicy(BLOCK_ALL);
    }
  }

  /**
   * 행동 직후 자동 저장 (2026-10-29 사용자: 튜토리얼·스토리에서 새로고침해도 진행이 막히지 않게).
   * 사건을 기다리는 waitFor 스텝이 그 사건으로 끝나면(투기장 결과·프리배틀·탐험 보냄·회복 등 플레이어가 한 행동) 그 자리를 체크포인트처럼 저장한다.
   * 새로고침하면 그 다음 스텝부터 이어 가서, 이미 한 행동(하루 1회 카지노·이미 보낸 탐험 등)을 다시 시키다 막히는 일이 없다.
   * 사건이 함께 알린 값(@arena-done 등, 분기에 씀)도 vars 로 같이 저장된다.
   * 배틀 안의 사건(교체 가능·교체함·배틀 끝)과 기다리지 않는 배틀이 진행 중일 때는 저장하지 않는다 — 이어 하면 배틀이 사라지므로.
   */
  private async autoCheckpoint(step: Extract<StoryStep, { kind: 'waitFor' }>, fired: boolean): Promise<void> {
    if (this.host.preview || this.stopped || !fired || step.until.kind !== 'event') return;
    if (BATTLE_EVENTS.has(step.until.event) || this.pendingBattle) return;
    const career = this.host.career();
    if (!career) return;
    await this.host
      .commit(checkpointStoryProgress(career, this.story.id, `${AUTO_CHECKPOINT}${step.id}`, this.vars))
      .catch((error) => this.host.log(`자동 저장을 하지 못했습니다: ${String(error)}`));
  }

  /** @returns 기다리던 사건·조건이 실제로 일어났는지 (시간 초과·건너뜀이면 false) */
  private async waitFor(step: Extract<StoryStep, { kind: 'waitFor' }>): Promise<boolean> {
    this.stage.hideDialog();
    this.freeze(Boolean(step.freeze));
    this.guard.setPolicy({ allow: step.allow ?? [], deny: step.deny ?? [] });
    if (step.text) this.guard.showHint(this.text(step.text));
    const flag = { fired: false };
    try {
      await this.waitUntil(step.until, flag, '', step.timeoutMs ?? 0);
    } finally {
      this.guard.hideHint();
      this.guard.setPolicy(BLOCK_ALL);
    }
    return flag.fired && !this.stopped;
  }
}

/** 게임 상태 확인 스텝 (2026-10-26): yes/no 또는 숫자 문자열 */
function checkGame(career: CareerSaveV1, check: StoryCheckKind): string {
  const party = career.party
    .map((id) => career.owned.find((mon) => mon.id === id))
    .filter((mon): mon is OwnedPokemon => Boolean(mon));
  switch (check) {
    case 'explored':
      return career.flags.exploredOnce || career.exploration || career.explorations?.length ? 'yes' : 'no';
    case 'canExplore':
      // 더 보낼 수 있는가 (동료 모집으로 여러 탐험, 2026-10-26)
      return canSendMoreExploration(career) && party.some((mon) => canParticipate(mon)) ? 'yes' : 'no';
    case 'canTrain':
      return party.some((mon) => canParticipate(mon)) ? 'yes' : 'no';
    case 'partyCount':
      return String(party.length);
    default:
      return '';
  }
}

/** 시리즈 한 판 결과 (친선전과 같은 W/L/D) */
export type SeriesResult = 'W' | 'L' | 'D';

function toSeriesResult(outcome: BattleOutcome): SeriesResult {
  return outcome === 'win' ? 'W' : outcome === 'lose' ? 'L' : 'D';
}

/** 판 수: 1·3·5·7 (짝수·범위 밖은 가까운 홀수로) */
export function seriesGames(games: number | null | undefined): number {
  const n = Math.max(1, Math.min(7, Math.floor(Number(games) || 1)));
  return n % 2 === 0 ? n + 1 : n;
}

/** 과반을 먼저 이긴 쪽이 이긴다. 판을 다 했는데 갈리지 않으면 승수로, 같으면 무승부 */
export function seriesScore(results: SeriesResult[], total: number): { wins: number; losses: number; done: boolean; outcome: BattleOutcome } {
  const need = Math.floor(total / 2) + 1;
  const wins = results.filter((result) => result === 'W').length;
  const losses = results.filter((result) => result === 'L').length;
  const done = wins >= need || losses >= need || results.length >= total;
  const outcome: BattleOutcome = wins >= need ? 'win' : losses >= need ? 'lose' : wins > losses ? 'win' : losses > wins ? 'lose' : 'draw';
  return { wins, losses, done, outcome };
}

